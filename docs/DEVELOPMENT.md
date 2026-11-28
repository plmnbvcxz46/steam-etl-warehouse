# 开发文档

存储选型的理由见 `TECH_CHOICES.md`。

## 1. 业务主线

项目：Steam 销量/玩家数量预测和分析系统，分预测和分析两部分。

| | 预测 | 分析 |
|---|---|---|
| 做什么 | 机器学习建模，估一款游戏卖了多少 | 数仓：探讨销量和各个维度的关系、分布 |
| 文档 | 原项目做的，见 `docs/archive/DEVELOPMENT.md` | 本文档 |

现在做的是分析部分。

## 2. 数据流

建模那条线见 `docs/archive/DEVELOPMENT.md` 的 2.1，这里只写数仓这条。

```mermaid
flowchart LR
    S[(SQLite<br/>steam.db)] -- 装载：取出事实表 --> M[(MySQL<br/>steam_dw)]
    M --> F[FineBI 看板]
    W[网页] -- 查一款游戏：先查 --> M
    W -- 没有 query 样本 --> Q[单款查询<br/>现场采、清洗、套冻结模型]
    Q <-->|采进、清洗| S
    Q -- 预测结果 --> M
    W -- 写反馈 --> M
    M -- 校验通过：写回真值 --> S
```

1. 装载：从 SQLite 取出事实表，装进 MySQL。
2. 分析：FineBI 读 MySQL 画图。
3. 预测：网页上查一款游戏，先查 MySQL 里有没有它今天的 `query` 样本；没有，就走原项目的单款查询（现场把这一款采进 SQLite、清洗、套冻结模型），预测结果写进 MySQL。一款游戏只留一个 `query` 样本，再查就覆盖：商店信息、价格史、月度在线、评测都重采，旧的 `query` 样本连同它的评测、汇总和估算一起删掉，截止日记的是这次采集的日期。
4. 反馈：网页上写反馈，存进 MySQL。一条反馈是一份快照，挂在游戏上、不挂在样本上：带着截至哪天（`report_date`）、当时的估算值、评价，可附带真值。覆盖 `query` 样本不动反馈，一款游戏可以攒多条。校验通过采纳后，按快照日期是否匹配这款的 `query` 样本分流更新 MySQL，并将真值回流写回 SQLite（`raw_truth_manual`）和 `data/source/sales_truth_manual.csv`，同时在 `etl_log` 记录本次回流。

## 3. 数仓表

共 11 张，约 362 万行；估算表和反馈表随使用增长。

命名：前缀说明表的角色，`fact_` 存数，`dim_` 存描述；后面说明一行是什么。中心表 `fact_sales` 一行是一款游戏在一个截止日的销量；汇总表以 `_summary` 结尾，一行对应中心表的一行，和明细表成对，如 `fact_price_summary` 和 `fact_price_history`。它们用 `sample_id` 连在一起。`sample_id` 沿用宽表 `cleaned_samples` 的主键，是组别、appid、截止日拼成的一列；用它而不用 `(appid, cutoff_date)` 当主键，是为了汇总表只用一列连回中心表。appid 加截止日在各组样本里不重复，中心表上另设唯一约束守住这一点。

**中心和汇总：** 来源 `cleaned_samples`，一个样本一行（`fact_language_summary` 除外）。`train`、`calib` 共 11833 行，另有 2 个之前在命令行查过的 `query` 样本（Hades II、Vampire Survivors），网页第一次打开时用冻结模型补算了预测值。一款游戏只留一个 `query` 样本（`query:appid:采集那天`），再查就覆盖。每个样本在每张汇总表里都有一行，缺数据的列为空。

| 表 | 主键 | 字段 |
| --- | --- | --- |
| `fact_sales` | `sample_id`；另设唯一约束 `(appid, cutoff_date)` | `appid`（→ `dim_game`）、`cutoff_date`、`split`（`train` / `calib` / `query`）、`truth_value`（`query` 行先为空，用户给的真值核实采纳后写进来）、`estimate`（预测销量，只有 `query` 行有）、`total_reviews`（截止日前的评测总数）、`game_age_years`（截止日时上架几年；年龄是影响 k 最大的因素，所在模块只算这一列，所以留在中心表） |
| `fact_review_summary` | `sample_id` | `positive_rate`（好评率）、`steam_purchase_ratio`（Steam 内购买的评测占比） |
| `fact_language_summary` | `(sample_id, lang_code)` | `lang_name`（中文名，如“简体中文”）、`share`（这种语言的评测占比）。宽表的 14 列 `share_*`（13 种语言加 `other`）转成 14 行，FineBI 才能按语言分组；条数等于 `total_reviews × share`，不另存 |
| `fact_price_summary` | `sample_id` | `price_at_cutoff_usd`（截止日原价，免费为 0。ITAD 偶尔把原价记成别的包：Team Fortress 2 一直免费，2018-05-30 到 11-07 却被记成 19.99，正好盖住训练集的截止日。原价跳出去又原样跳回来、不超过 180 天的一截算记错，清洗建样本表时改用前后的原价，日志里逐个记下；现在改了 82 个训练样本，模型按改过的重训过）、`avg_price_usd`（截止日前按天加权的实付价）、`frac_time_cut25`、`frac_time_cut50`、`frac_time_cut75`（截止日前折扣不低于 25%、50%、75% 的时间占比） |

**维度：**

| 表 | 主键 | 字段 | 来源 |
| --- | --- | --- | --- |
| `dim_game` | `appid` | `name`、`release_date`（上架日） | `cleaned_games`，12407 行 |
| `dim_game_tag` | `(appid, tag_name)` | `tag_rank`（按权重排第几，从 1 开始） | `cleaned_games.tags` 按 `\|` 拆开，约 14.2 万行、421 种标签 |

标签和语言都只有名字、没有别的属性，所以不另设标签维度、语言维度，名字直接放进 `dim_game_tag` 和 `fact_language_summary`。`dim_game_tag` 里一款游戏有几个标签就有几行。按标签分组没有问题，但连上这张表以后不能再数游戏总数，会按标签个数重复计算。

**明细事实：**

| 表 | 主键 | 字段 | 来源 |
| --- | --- | --- | --- |
| `fact_price_history` | `(appid, started_at)` | 拉链表，一段价格一行：`price`（实付价）、`regular`（原价）、`cut`（折扣百分比）、`started_at`、`ended_at`、`is_current`（是否当前这一段）。ITAD 有 490 处同一时刻记了两段价格（137 款），装载时留原价高的一段，丢掉的记进 `etl_log` | `cleaned_prices`，115 万行 |
| `fact_players_monthly` | `(appid, month)` | `avg_players`（当月平均同时在线人数）、`days`（当月天数）、`player_hours`（当月玩家小时） | `cleaned_charts_monthly`，43.5 万行 |
| `fact_review` | `(appid, cutoff_date, review_id)` | 抽到的评测，一条一行：`window_no`（截止日前五段时间里的第几段；`window` 是 MySQL 的保留字，所以改名）、`created_at`、`playtime_at_review_min`（写评测时已玩分钟数）、`playtime_forever_min`（至今总分钟数）。不存评测正文 | `raw_reviews`，只装上面各组样本的评测，约 173 万行 |

**预测和反馈：** 由 Flask 网站写入。`fact_estimate` 跟着 `query` 样本走，一个样本一行，估计值放在中心表的 `estimate` 列，样本被覆盖时一起删；`fact_feedback` 挂在游戏上，不随样本删。

| 表 | 主键 | 字段 |
| --- | --- | --- |
| `fact_estimate` | `sample_id` | `model_version`、`estimated_at`、`interval_low`、`interval_high`（80% 区间）、`confidence_label`（置信标签）、`signal_a`、`signal_b`（两路信号各自的估计） |
| `fact_feedback` | `feedback_id`（自增） | 一条意见一行，自带快照：`appid`（→ `dim_game`）、`submitted_at`、`report_date`（截至哪天：用户给了真值的公布日期就用它，没给就是当时展示的样本截止日）、`estimate_shown`（当时展示的估算值，后端从 `fact_sales.estimate` 抄）、`verdict`（偏高 / 偏低 / 差不多，相对 `estimate_shown`）、`claimed_value`（用户给的真值，可空）、`source_note`（真值的来源说明，填了 `claimed_value` 时必填）、`status`（待核实 / 采纳 / 驳回） |

采纳一条反馈时的处理规则：
- 若未提供 `claimed_value`（仅定性反馈）：仅将 `fact_feedback.status` 更新为 `采纳`，不改真值也不回流。
- 若提供了 `claimed_value`：
  - **MySQL 侧（同一事务）**：将 `fact_feedback.status` 更新为 `采纳`。若 `report_date` 等于这款 `query` 样本的 `cutoff_date`，同时更新这个样本的 `fact_sales.truth_value`；若不等于（历史日期快照，或样本已被覆盖），不动 `query` 样本的 `truth_value`（避免旧销量配新评测数造成时间错位），仅在 `fact_sales` 恰好已有 `(appid, report_date)` 这一行时顺手更新该行。
  - **SQLite 回流与日志**：按 `(appid, report_date)` 写入 SQLite 的 `raw_truth_manual`（`INSERT OR REPLACE`）并同步追加到 `data/source/sales_truth_manual.csv`（防止下次 `python -m crawler` 整表覆盖丢失），同时向 `etl_log` 写入一条回流记录（成功/失败及摘要）。后续重跑 `crawler → pipeline → warehouse` 时，历史快照会自动补齐该日期的特征并作为 `calib` 样本入仓。

**运维表：** 记录 ETL 每次运行的情况，不算核心业务表。

| 表 | 主键 | 字段 |
| --- | --- | --- |
| `etl_log` | `log_id`（自增） | 一次运行装一张表记一行：`table_name`、`started_at`、`finished_at`、`status`（成功 / 失败）、`rows_read`（读了多少行）、`rows_written`（写入多少行）、`rows_dropped`（丢了多少行）、`message`（丢行的原因或失败信息） |

## 4. 视图

FineBI 读视图，原始表只在自助数据集里连进来。视图现查底下的表，新样本和核实过的真值不用重新装载就能进看板。需要窗口函数、对 170 万行的 `fact_review` 求中位数、或者分好几步才能算出来的，写成 SQL 视图，一共 5 个。只是连几张表再分组的，FineBI 自己能做，不写视图，在 FineBI 里用自助数据集建在 `v_market` 加原始表上（见本节末）。

视图只输出图要用的列：款数用 `appid` 数，`sales_source` 只留在 `v_market`。分档的序号用 `CASE` 算一次，档名用 `ELT(序号, …)` 按序号取，分界只写一遍。

| 视图 | 一行是 | 字段 | 规则 |
| --- | --- | --- | --- |
| `v_market` | 市场里的一款游戏 | `sample_id`、`appid`、`cutoff_date`、`game_age_years`、`sales`、`sales_source`（真值 / 预测值）、`sales_tier`（档位名）、`sales_tier_no`（档位序号，排序用） | 从 `fact_sales` 取有真值或预测值的行；同一款游戏只留截止日最新的一行；`sales` 有真值用真值，没有用预测值；按 1 万、5 万、10 万、50 万、100 万切成六档。`sample_id`、`cutoff_date`、`game_age_years` 给下游视图连表和过滤用 |
| `v_discount` | 市场里打过折的一款付费游戏 | `appid`、`sales`、`game_age_years`、`discounts_per_year`（一年打几次折）、`avg_cut`（打折时平均降价，%）、`freq_tier`、`freq_tier_no`、`cut_tier`、`cut_tier_no` | 从 `fact_price_history` 取截止日前的各段价格：`LAG` 找出从不打折变成打折的段，次数除以有价格记录的年数，最少按半年算；打折段的降价按天数加权平均，跨截止日的段只算到截止日。上架年数从 `v_market` 带过来，连 `fact_price_summary` 只留原价大于 0 的；从没打过折的不进来。次数按 2、4、8 次切四档，降价按 30%、50%、75% 切四档。"上架 2–6 年"在 FineBI 里过滤 |
| `v_season` | 一年里的一个月 | `yr`、`mon`、`vs_year_avg`（比当年月平均多多少，0.06 是多 6%） | `fact_players_monthly` 连 `dim_game`，只算当年 1 月 1 日已上架满 2 年的游戏，免得新游戏刚上架的高峰把月份抬高；按年、月把 `avg_players` 加起来，除以当年 12 个月的平均；只留 12 个月都有数据的年份。各年取平均交给 FineBI |
| `v_playtime` | 市场里带时长的评测至少 20 条的一款游戏 | `appid`、`sales`、`review_n`（有时长的评测条数）、`playtime_hrs`（写评测时游玩小时的中位数）、`playtime_tier`、`playtime_tier_no` | `v_market` 用 `appid` 和 `cutoff_date` 连 `fact_review`，只取有时长的评测；每款按时长用 `ROW_NUMBER` 编号、`COUNT(*) OVER` 数条数，取正中间一条，偶数条取中间两条的平均。建模用的是按段加权的中位数，加权要用每段评测总数，没装进数仓，这里算普通中位数；两者相关系数 0.98。按 1、2、5、10、20、50 小时切七档。只留评测至少 20 条的：评测太少，时长的中位数靠不住。这条写在视图里，FineBI 组件里过滤不了明细行 |
| `v_language` | 市场里一款游戏的一种语言的一个标签 | `appid`、`sales`、`lang_name`、`lang_sales`（`sales × share`）、`market_share`（这种语言在全市场的占比）、`tag_name` | `v_market` 用 `sample_id` 连 `fact_language_summary`，再用 `appid` 连 `dim_game_tag`，只取 `tag_rank` ≤ 5。`market_share` 在连标签之前按语言算好，`SUM(lang_sales) / SUM(sales)`，免得标签多的游戏被多算。FineBI 里偏好倍数 = `SUM(lang_sales) / SUM(sales) / AVG(market_share)`；过滤至少 150 款的标签、去掉两个成人内容标签和"其他"等小语种。不能用这个视图数游戏或加总 `sales` |

**FineBI 自助数据集：** 价格档、标签、上架月份三张图只是连表加分组，FineBI 直接做，都建在 `v_market` 上。

| 数据集 | 对应的图 | 步骤 |
| --- | --- | --- |
| `价格` | 图 2 | `v_market` → 其他表添加列 `fact_price_summary` 的 `price_at_cutoff_usd`（按 `sample_id` 对应）→ 新增赋值列 `price_tier`，分成免费、<$5、$5–10、$10–20、$20–40、$40–60、$60+ 七档（免费是价格等于 0，$60+ 的线划在 59，让 59.99 的 3A 落进去）→ 过滤掉没有价格的 |
| `标签` | 图 3 | `v_market` 左右合并 `dim_game_tag`（按 `appid`）→ 过滤 `tag_rank` ≤ 5 → 新增汇总列：每个 `appid` 的标签数 → 新增列 `sales_share` = `sales` ÷ 标签数。一款游戏的销量平分给它的几个标签，按标签加起来等于整个市场；不能用这个数据集数游戏总数或加总 `sales`，会重复计算 |
| `上架月份` | 图 5 上半张 | `v_market` → 其他表添加列 `dim_game` 的 `release_date`（按 `appid`）→ 过滤 `release_date` 不为空、`game_age_years` 在 2–6 之间 → 新增列 `release_month` = `MONTH(release_date)` |

## 5. 装载

`python -m warehouse` 依次：建表（`sql/01_tables.sql`，已有的表不动）、逐张装载（`warehouse/load.py`）、建视图（`sql/02_views.sql`），最后打印各表行数。可以随时重跑。

`python -m warehouse --appid <appid>` 只装一款，给网页现场查询用：从 SQLite 只读这一款，各表只删、只写这一款的行，不建视图、不统计行数（视图现查，不用重建）。各表还是一张一个事务、一张记一行 `etl_log`。

```mermaid
flowchart LR
    S[(SQLite)] --> D["维度<br/>dim_game、dim_game_tag"] --> C["中心和汇总<br/>fact_sales 和 3 张 _summary"] --> X["明细<br/>价格、在线、评测"] --> V["建视图"]
```

先装维度，再装中心表，最后装挂在它们下面的表，外键才对得上。

- **一张表一个事务**：写完才提交，出错就回滚，这张表保持上一次的样子。每张表在 `etl_log` 记一行：读了多少、写了多少、丢了多少、为什么丢。
- **重跑不冲掉网页写的数据**：`dim_game`、`fact_sales` 和 3 张汇总表有就更新、没有就插入，不删行；`fact_sales` 的 `estimate` 不动，SQLite 里真值为空时也不覆盖 MySQL 里已有的真值。`dim_game_tag` 和 3 张明细表没有别的表指向它们，每次在一个事务里整张删掉重装（`--appid` 时只删这一款）。
- **`query` 样本按 SQLite 对齐**：装 `fact_sales` 时，MySQL 里有、SQLite 里已经没有的 `query` 样本（被覆盖掉的旧样本），连同它的评测、汇总和 `fact_estimate` 一起删掉；`--appid` 时这一款的 `query` 样本全删了重插，`estimate` 回到空，网页打开时重算。
- **对不上外键的行不装**：价格历史、月度在线里有些游戏不在 `dim_game`（清洗时筛掉的），装载时丢掉，记进 `etl_log`，现在分别约 3.7 万行、7530 行。
- **其他转换**：标签按 `|` 拆开、去掉首尾空格；语言占比的 14 列转成 14 行；价格历史同一时刻两段的留原价高的一段，每款最后一段标成当前段；评测只装样本里那些游戏在那个截止日抽到的。

## 6. 网页

`python -m web` 启动，浏览器打开 `http://127.0.0.1:5000`。Flask 一个文件（`web/app.py`），页面分三个文件：`web/templates/index.html`、`web/static/style.css`、`web/static/app.js`。页面设计见 `web/DESIGN.md`。

首页往下拉是市场看板：水位降到底部，水上露出 7 张市场图，口径和 FineBI 看板一样（讲稿第 4 节）。数据由 `web/board.py` 从 MySQL 的视图现算，页面用 ECharts 画（`web/static/board.js`；ECharts 5.5.1 下载在 `web/static/vendor/`，没网也能画），鼠标移上去显示款数、中位数、玩家合计。算一趟约 1 分钟（主要花在 `v_playtime`），所以不在打开页面时算：网页启动时算一次，之后每次现场查询装进 MySQL 后在后台重算，看板右上角写着款数和算好的时间。

| 接口 | 做什么 | 读写 |
| --- | --- | --- |
| `GET /api/market` | 全市场销量分布：log10(销量) 从 1 到 8 每 0.025 一格的款数、中位数、款数 | 读 `v_market` |
| `GET /api/board` | 市场看板 7 张图的数据，最近一次算好的结果 | 读 5 个视图和 `dim_game_tag`、`dim_game`、`fact_price_summary` |
| `GET /api/search?q=` | 按名字或 appid 找游戏，最多 10 个：先列数仓里有的（评测多的排前），带 `steam=1` 时再补 Steam 商店搜索（`/api/storesearch`，中英文名都行）搜到、数仓里没有的。问 Steam 要 1~3 秒，网页先不带它出候选，再带上补全 | 读 `dim_game`、`fact_sales`；问 Steam |
| `GET /api/game/<appid>` | 这款游戏今天的 `query` 样本（不是今天的返回 404，前端转去现场查询）：商店、价格、在线、评测数据和估算。价格和在线只取到截止日 | 读维度、中心、汇总和明细表；模型输入从 SQLite 的 `cleaned_samples` 读 |
| `POST /api/query/<appid>` | 没有今天的 `query` 样本的游戏：后台依次跑 `python -m query`（清掉这款旧的 `query` 数据、并行采集、只清洗这一款）和 `python -m warehouse --appid`（只装这一款） | 写 SQLite、MySQL |
| `GET /api/query/<appid>` | 上面那个任务走到第几步、成功还是失败 | — |
| `POST /api/feedback` | 实测反馈，状态"待核实"。评价必填；填了销量就必须填来源。前端传样本编号，后端从它查出 appid、截止日和估算值 | 写 `fact_feedback` |
| `GET /api/recent` | 最近查过的 5 款（`query` 样本，新的在前），首页水上列出来，点了直接打开 | 读 `fact_sales`、`dim_game`、`fact_estimate` |
| `GET`、`POST`、`DELETE /api/admin` | 管理员登录状态、登录、退出。只有一个管理员，密码在 `.env` 的 `ADMIN_PASSWORD`，登录状态记在 Flask 签了名的 cookie 里 | — |
| `GET /api/admin/feedback` | 反馈列表，待核实的在前，最多 50 条（要登录） | 读 `fact_feedback`、`dim_game` |
| `POST /api/admin/feedback/<id>` | 采纳或驳回一条待核实的反馈（要登录），规则见第 3 节"采纳一条反馈时的处理规则"，代码在 `web/review.py`。写进真值后看板在后台重算 | 写 `fact_feedback`、`fact_sales`、`etl_log`；回流写 SQLite 的 `raw_truth_manual` 和 `data/source/sales_truth_manual.csv` |

- **只估今天**：打开一款游戏取它的 `query` 样本；没有，或者不是今天（UTC）采的，就现场查询一次，覆盖旧样本。`train`、`calib` 样本的真值是历史快照，不上网页。
- **估算现算**：每次打开都用冻结模型重算（几毫秒），模型页要的两路信号、权重、区间倍数一起给出。`query` 样本第一次算出来时写进 `fact_sales.estimate` 和 `fact_estimate`（一个事务），之后就进了 `v_market` 和看板。
- **在线人数有缺月**：`fact_players_monthly` 里一半多的游戏中间缺几个月，接口按月补齐、缺的记空，页面跳过空月画线。
- **现场查询约 10 秒**：页面每 1.5 秒问一次进度。11-28 重查 Stardew Valley 共约 10 秒：

  | 步骤 | 用时 | 说明 |
  | --- | --- | --- |
  | 采集这一款 | 约 7 秒 | 联网。5 路同时采：商店信息→评测抽样、标签名单、ITAD 编号→价格历史、月度在线、评测数；限速按网站算，所有线程一起排队。碰上断网重试会慢到 20 秒左右 |
  | `python -m pipeline --appid` | 不到 1 秒 | 只重算这一款：各 cleaned 表只删这一款的行再写，跳过销量真值。各款的清洗互不依赖，结果和全量重建后这一款的行一样（拿真实库对过 5 款，6 张 cleaned 表逐行无差异） |
  | `python -m warehouse --appid` | 约 1 秒 | 只装这一款：9 张表共约 1800 行 |

  改之前采集一路一路串着跑约 19–28 秒，清洗全量重建约 40 秒，装载全量约 3 分 16 秒，整趟约 4.5 分钟。清洗改成单款以后每步只有几十毫秒，不再并行。
- **审核**：右上角钥匙登录，登录后首页往上推（滚轮往下、触控板往上滑、PageUp 或点顶上的箭头），水位升到顶，水下是审核表。采纳带真值的反馈时先在 MySQL 一个事务里改状态、写 `fact_sales.truth_value`（只写 `(appid, report_date)` 恰好有的那一行），提交后回流：`raw_truth_manual` 同一款同一天替换，CSV 同一款同一天替换那一行、没有就加一行（先写临时文件再改名）。回流成功、失败都在 `etl_log` 记一行（`table_name` 为 `raw_truth_manual`）；回流失败不撤销采纳。来源说明里有链接就当出处链接、整格当原话，没有链接出处记成 `feedback:<编号>`。
