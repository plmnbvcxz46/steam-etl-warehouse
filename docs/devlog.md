# devlog

按日期记录改造阶段（数仓、Web、FineBI 联动）的决策、改动与踩坑。原项目估算部分的记录见 `docs/archive/devlog.md`。

## 2026-11-28（现场查询提速、query 样本覆盖、反馈挂到游戏上）

- 一款游戏只留一个 `query` 样本，再查就覆盖。`python -m query` 采集前先清掉这款旧的 `query` 数据（`raw_query_targets`、旧日期的评测数和评测抽样、对应的采集记录）；日期正好是这款 train / calib 截止日的不清。截止日记的是采集那天。
- 加 `python -m warehouse --appid`：只读、只删、只写这一款，不建视图、不统计行数，网页现场查询改用它。装 `fact_sales` 时删掉被覆盖的 `query` 样本，连同评测、汇总、`fact_estimate`。重查 Stardew Valley 整趟从约 4.5 分钟降到约 63 秒，装载约 1 秒。
- 加 `python -m pipeline --appid`：各清洗脚本读数时加 appid 条件，cleaned 表只删这一款的行再写（`pipeline/scope.py`），跳过销量真值。拿真实库副本对 5 款跑单款清洗，6 张 cleaned 表和全量结果逐行一致。单款清洗每款约 0.02 秒，所以清洗不做并行。
- 采集改成 5 路线程同时跑，每路各开 SQLite 连接；有先后的两处（商店信息→评测抽样、ITAD 编号→价格历史）放在同一路。限速本来就按网站全局排队。整趟现场查询约 10 秒。
- `fact_feedback` 从挂样本改成挂游戏（`appid` → `dim_game`），`report_date` 必填（没给就用展示的样本截止日），加 `estimate_shown`（当时展示的估算值，评价相对它）。反馈是快照，覆盖样本不动它。表是空的，本机直接删了重建。

## 2026-11-26（Web 并行分支与反馈快照回流设计 · Antigravity）

- 从 `feat/warehouse` 切出 `feat/web` 分支，与另一边的 FineBI 看板工作并行推进：FineBI 侧主要产出看板文件及必要时微调视图/讲稿，Web 侧主要开发 `web/` 模块，文件互不重叠；开发测试阶段注意不要让测试 `query` 行污染 FineBI 共用库里的 `v_market`。
- `fact_feedback` 新增 `report_date DATE` 列（可空，位于 `claimed_value` 之后），已在 `sql/01_tables.sql`、`docs/DEVELOPMENT.md` 和本地 MySQL `steam_dw` 同步更新。
  - 原因：Steam 官方公布的销量大多是某个历史日期的快照，用户查的是今天的预测，但手头的官方真值可能是几个月前的数字；若直接把旧销量覆盖到今天的预测行，会出现“旧销量配新评测数”的时间错位，污染看板和后续模型校准。
- 确定反馈采纳时的分流与回流规则：
  - 未填 `claimed_value`（仅定性评价）：只把 `fact_feedback.status` 改为 `采纳`，不动真值也不回流。
  - 填了 `claimed_value`（前端要求同时填 `source_note`，以满足手填表导入校验）：
    - **MySQL 侧（同一事务）**：改 `fact_feedback.status = '采纳'`；若 `report_date` 为空或等于当前样本的 `cutoff_date`，同时更新该样本的 `fact_sales.truth_value`；若 `report_date` 与 `cutoff_date` 不同，不覆盖当前样本的 `truth_value`，仅当 `fact_sales` 恰好已有 `(appid, report_date)` 对应行时更新那一行。
    - **SQLite 回流**：按 `COALESCE(report_date, cutoff_date)` 写入 `raw_truth_manual`（`INSERT OR REPLACE`），并同步原子追加到 `data/source/sales_truth_manual.csv`（因为 `crawler/sources/manual_truth.py` 每次运行都会用 CSV 整表替换 `raw_truth_manual`，只写 SQLite 下次重跑爬虫会被清空）。
- 回流与网页增量入库的运维日志直接复用现有 `etl_log` 表，不另建新表，保持“11 张业务表 + 1 张 `etl_log`”的数仓结构；后端常规运行日志走 `common.log.setup_logging("web.log")`。
