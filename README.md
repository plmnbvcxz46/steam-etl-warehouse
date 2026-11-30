# steamsales-warehouse

基于 ETL 的 Steam 游戏销量估算与分析系统。在 steamsales-estimator（定稿见 tag `v1.0`）的基础上改造：原项目只用公开数据估算单款游戏的销量，输出估计值、80% 预测区间和置信标签；这里要再加 MySQL 数仓、ETL、FineBI 看板和 Web 展示。正在改造中，下面的命令和成绩都是原项目的估算部分。

设计见 [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md)，选型理由见 [docs/TECH_CHOICES.md](docs/TECH_CHOICES.md)。原项目的文档归档在 [docs/archive/](docs/archive/)，只作参考。

## 结构

```
steamsales-warehouse/
├── src/                    代码
│   ├── common/             路径、日志、时钟
│   ├── etl/                ETL
│   │   ├── crawler/        采集，写 SQLite 的 raw_* 表
│   │   ├── pipeline/       清洗，写 cleaned_* 表和样本表
│   │   └── warehouse/      SQLite → MySQL 装载；sql/ 是建表和视图
│   ├── model/              建模
│   │   ├── analysis/       训练、交叉验证、校准、冻结
│   │   ├── query/          单款估算
│   │   └── viz/            模型训练图，画到 docs/figures/model/
│   └── web/                Flask 网站
├── tests/                  测试，按 etl/、model/、web/ 分
├── data/                   数据库、冻结模型、日志、外部原件
├── docs/                   设计、讲稿、决策记录；figures/ 是模型训练图和 FineBI 截图
└── video/                  讲解视频：script.md 是剧本，scenes/ 画面，tools/ 制作脚本，audio/ 声音
```

数据库 `data/steam.db` 和冻结模型 `data/models/frozen.joblib` 不入 git。

## 安装与运行

```bash
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
pip install -e .                        # 把 src/ 下的代码装成可导入的包，之后 python -m etl.crawler 这样运行
```

运行（当前能跑的）：

```bash
python -m etl.crawler.sources.ars            # 导入 Ars 2018 年玩家数表（只需一次）
python -m etl.crawler [--workers 路数]      # 采集全部数据源到 steam.db 的 raw_* 表：真值、商店、价格、在线人数、评测；已采过的自动跳过（要 .env 里的 ITAD 密钥）
python -m etl.pipeline                      # 清洗并建样本表，写 cleaned_* 表；单独重建一张用 python -m etl.pipeline.games 等
python -m model.analysis.baselines            # 两个对照（固定倍数、线性回归）的五折交叉验证成绩
python -m model.analysis.signal_a             # 三种方法的五折交叉验证，写 result_cv_* 表
python -m model.viz.k_by_reviews              # 图表到 docs/figures/；另有 model.viz.reviews_vs_players
python -m model.viz.method_comparison         # 三种方法的对比图（要先跑 model.analysis.signal_a）
python -m model.analysis.tree_params          # 树模型参数比较，写 result_cv_scores（约 5 分钟）
python -m model.viz.tree_params               # 参数比较的曲线图（要先跑 model.analysis.tree_params）
python -m model.analysis.feature_importance   # 特征按组重要性，写 result_cv_scores（约 1 分钟）
python -m model.viz.feature_importance        # 重要性图（要先跑 model.analysis.feature_importance 和 model.analysis.signal_a）
python -m model.analysis.signal_b             # 信号 B 的五折成绩，和 A 比（要先跑 model.analysis.signal_a）
python -m model.viz.signal_b_fit              # 信号 B 的拟合图；另有 model.viz.signal_b_comparison（要先跑 model.analysis.signal_b）
python -m model.analysis.fusion               # 两路按评测数分档加权融合的五折成绩（要先跑 model.analysis.signal_b）
python -m model.viz.fusion_comparison         # 融合的对比图；另有 model.viz.fusion_by_reviews（要先跑 model.analysis.fusion）
python -m model.analysis.calibration          # 校准集上两路的校准、融合和留一法成绩，并把最终模型冻结到 data/models/frozen.joblib（要先跑 model.analysis.signal_b）
python -m model.viz.calibration_comparison    # 校准的对比图；另有 model.viz.calibration_age（要先跑 model.analysis.calibration）
pytest                                  # 测试
```

新增近年真值：在 `data/source/sales_truth_manual.csv` 里加一行（出处链接和原话必填），再依次跑 `python -m etl.crawler`、`python -m etl.pipeline`、`python -m model.analysis.calibration`。

单款查询（要先跑过 `model.analysis.calibration`，要 .env 里的 ITAD 密钥）：

```bash
python -m model.query <appid>                 # 现场采这一款、重跑清洗，打印估计销量、80% 区间和置信标签（约 1 分钟）
```

装进 MySQL 数仓（要 .env 里的 MYSQL_*，可以随时重跑）：

```bash
python -m etl.warehouse                     # 建表、把 steam.db 装进 steam_dw、建 5 个视图，每张表的读写丢行数记进 etl_log
```

网页和 MCP（要先装好数仓）：

```bash
python -m web                               # 网页，浏览器打开 http://127.0.0.1:5000
claude mcp add steam-sales -- python -m web.mcp_server   # 在 Claude Code 里注册 MCP：搜索、单款和批量估算、反馈审核
```

## 估算部分的成绩

- **数据**：商店信息、评测计数、评测抽样、价格历史、在线人数（SteamCharts）已采集并清洗。样本表的训练集是 2018 年的 11716 款，信号 A 的四类特征都已算好。
- **三种方法的五折成绩**（均方根误差、±30% 命中率）：固定倍数 1.018、26.1%；线性回归 0.824、36.3%；树模型 0.696、46.0%（参数已比较选定）。
- **特征重要性**：8 组特征都有用，最重要的是游戏年龄、Steam 内购买占比、价格。
- **信号 B**：训练集评测 10 条以上的游戏里 3722 款能算。同这 3722 款上，信号 A 0.601、52.6%，信号 B 0.578、49.4%。
- **融合**（两路按评测数分档加权）：同这 3722 款上 0.445、63.6%；全部 9623 款上 0.650、50.2%（只用 A 为 0.696、46.0%）。
- **校准**：校准集用 Gamalytic 博客的公开销量对照表（评测 10 条以上的 116 款，其中两路都有的 78 款）。留一法成绩：全部 116 款上固定倍数 0.730、34.5%，信号 A 校准后 0.638、37.1%，融合 0.575、37.1%；两路都有的 78 款上信号 A 0.531、46.2%，信号 B 0.478、52.6%，融合 0.411、46.2%，差两倍以上的比例从 A 的 21.8%、B 的 15.4% 降到 6.4%。
- **预测区间**：80%，取留一法误差的第 10、第 90 百分位。有 B 的 0.59 到 1.70 倍，没有 B 的 0.43 到 3.29 倍。
- **置信标签**：按两路分歧和评测数分高、中、低，留一法下“高”的 41 款命中 61%。
- **查询**：模型已冻结，单款查询 `python -m model.query <appid>` 可用。
