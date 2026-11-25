# 开发文档

改造部分（数仓、ETL、展示）的设计。原项目估算部分的设计见 `docs/archive/DEVELOPMENT.md`，存储选型的理由见 `TECH_CHOICES.md`。

## 1. 背景信息

### 1.1 目标

原项目只有建模这一块，估的是单款游戏卖了多少。改造照参考项目（第 02 组）补上数仓、ETL、FineBI 看板和 Flask 网站。整个业务分成预测和分析两部分：

| | 预测 | 分析 |
|---|---|---|
| 回答 | 一款游戏到今天卖了多少 | 整体趋势：什么游戏玩家多，各因素怎么影响 k |
| 怎么做 | Python：原项目的建模和计算，销量 = 评测数 × k | ETL 装进 MySQL 数仓 |
| 产出 | 建模过程的图（`viz/`，原样保留）；接 Flask 前端做单款预测 | FineBI 看板 |

### 1.2 术语

样本：一款游戏加一个截止日，一切输入只取截止日之前的数据。编号 `sample_id` 形如 `calib:4000:2021-09-20`（组别:appid:截止日）。

真值 `truth_value`：训练组（`train`，11716 款）是 2018-07-01 的玩家数，来自 Ars Technica 的表；校准组（`calib`，117 款）是公开的销量。两组含义不同，画图时分开或注明。

倍数 k：真值 ÷ 评测数。例：Garry's Mod 截至 2021-09-20 卖了 2000 万份、有 67 万条评测，k ≈ 30。k 就是每条评测背后有几个玩家，反过来 1/k 是评测率：训练组 k 的中位数是 74，约 1.4% 的玩家写评测。k 反映玩家写不写评测，不直接说明卖得好坏；卖得多不多看真值本身。

玩家人次：按标签加总玩家数时，一款游戏计入它的前 5 个标签，所以各标签的人次加起来超过总数，不能当市场份额。

免费：截止日原价为 0（`price_at_cutoff_usd = 0`），沿用原项目的口径。

事实表：存数，能加、能平均、能比大小，如真值、评测数、价格。维度表：存描述，拿来分组、筛选，如游戏名、标签、语言。查询都可以说成“按维度看事实”，如“按标签看 k 的中位数”。

汇总表和明细事实：汇总表一行是一个样本；明细事实一行更细（一段价格、一个月、一条评测），按截止日汇总起来就是汇总表里的数。例：Garry's Mod 截止日前有 111 段价格，汇总成平均价 9.27 美元、折扣不低于五折的时间占 11%。

拉链表：每行记一个开始时间和一个结束时间，用来保存会变的值的历史；最后一段标为当前。

## 2. 架构

### 2.1 六层

和参考项目（第 02 组）同样分六层，从下往上：

| 层 | 内容 | 来源 |
|---|---|---|
| 6 应用展示 | FineBI 看板（整体趋势）、Flask 网站（单款估算） | 新做 |
| 5 计算分析 | 信号 A、信号 B、融合与校准、特征重要性 | 原项目 |
| 4 数仓 | MySQL `steam_dw`：销量样本和汇总表、维度、明细事实、ETL 日志、视图 | 新做 |
| 3 ETL | 抽取（爬虫写 SQLite 原始表）→ 清洗 → 转换（拼宽表）→ 装载（写 MySQL） | 前三步原项目，装载新做 |
| 2 数据源 | Steam 商店、Steam 评测、SteamCharts、ITAD、Ars Technica、公开销量 | 原项目，已采好 |
| 1 公共支撑 | Python、PyCharm、`.env` 配置、日志、pytest | 已有 |

### 2.2 分叉

- 起点是原项目的数据流，按表名前缀分三段：`raw_*` 是爬虫采来的原始表；`cleaned_*` 是 pipeline 清洗后的表，最后拼成宽表 `cleaned_samples`，一行一个样本；`result_cv_*` 是模型交叉验证的估计值和成绩。模型只读宽表。
- 分叉点在宽表 `cleaned_samples` 之后。训练组的真值和游玩时长只在宽表里，清洗表里没有；只装清洗表的话，宏观的图要在 SQL 里把宽表的算法重写一遍。数仓这一路把宽表拆开，再从清洗表补上拼宽表时丢掉的明细：每段价格、每月在线人数、抽到的每条评测。

## 3. 数仓设计

### 3.1 原则

- 销量样本在中心。汇总表用 `sample_id` 连到销量样本，维度和明细事实用 `appid` 连到游戏，每张表都连得到销量。
- 宽表按 `pipeline/samples/` 的特征模块拆，一个模块一张汇总表；特征的算法只在 Python 里实现一次，SQL 不重写。
- 原项目算过 8 组特征对 k 的重要性，8 组在数仓里都有落脚处：年龄、评测数在 `fact_sample_sales`，Steam 内购买、好评率在 `fact_sample_review`，价格在 `fact_sample_price`，语言在 `fact_sample_language`，游玩时长在 `fact_sample_play`，标签在 `dim_game_tag`。
- 画市场的图时，每款游戏取日期最新的那个样本，有真值用真值，没有就用预测值；这条规则写成视图。算 k 只用有真值的样本：预测值本身是"评测数 × 模型的 k"，拿它算 k 等于模型自己证明自己。预测值也不进模型训练，进训练的只有真值。
- 整体是星座模型：销量样本事实和价格、在线人数、评测三张明细事实共用游戏维度。销量样本事实按特征类别垂直拆成 1 张中心表和 4 张汇总表，用 `sample_id` 关联；`dim_game` → `dim_game_tag` 是一处雪花。垂直拆分是为了按主题分清楚，不是为了性能，1.2 万行用不着分表。

### 3.2 数据表

共 12 张，约 370 万行；估算表和反馈表随使用增长。

命名：前缀说明表的角色，`fact_` 存数，`dim_` 存描述；后面说明一行是什么。`sample` 只指样本，`fact_sample_` 开头的表一行一个样本，用 `sample_id` 连在一起。`sample_id` 就是组别、appid、截止日拼成的一列；用它而不用 `(appid, cutoff_date)` 当主键，是为了汇总表只用一列连回中心表。appid 加截止日在各组样本里不重复，中心表上另设唯一约束守住这一点。

**中心和汇总：** 来源 `cleaned_samples`，一个样本一行（`fact_sample_language` 除外）。`train`、`calib` 共 11833 行；此后每预测一款游戏，多一个 `query` 样本（`query:appid:预测当天`）。每个样本在每张汇总表里都有一行，缺数据的列为空。

| 表 | 主键 | 字段 |
| --- | --- | --- |
| `fact_sample_sales` | `sample_id`；另设唯一约束 `(appid, cutoff_date)` | `appid`（→ `dim_game`）、`cutoff_date`、`split`（`train` / `calib` / `query`）、`truth_value`（`query` 行先为空，用户给的真值核实采纳后写进来）、`estimate`（预测销量，只有 `query` 行有）、`total_reviews`（截止日前的评测总数）、`game_age_years`（截止日时上架几年；年龄是影响 k 最大的因素，所在模块只算这一列，所以留在中心表） |
| `fact_sample_review` | `sample_id` | `positive_rate`（好评率）、`steam_purchase_ratio`（Steam 内购买的评测占比） |
| `fact_sample_language` | `(sample_id, lang_code)` | `lang_name`（中文名，如“简体中文”）、`share`（这种语言的评测占比）。宽表的 14 列 `share_*`（13 种语言加 `other`）转成 14 行，FineBI 才能选一种语言看 k；条数等于 `total_reviews × share`，不另存 |
| `fact_sample_price` | `sample_id` | `price_at_cutoff_usd`（截止日原价，免费为 0）、`avg_price_usd`（截止日前按天加权的实付价）、`frac_time_cut25`、`frac_time_cut50`、`frac_time_cut75`（截止日前折扣不低于 25%、50%、75% 的时间占比） |
| `fact_sample_play` | `sample_id` | `charts_total_hours`（截止日前各月在线小时之和）、`playtime_median_hrs`（评测者写评测时游玩小时的加权中位数）、`sample_n`（抽到且有时长的评测条数）。前两列是信号 B 的原料 |

**维度：**

| 表 | 主键 | 字段 | 来源 |
| --- | --- | --- | --- |
| `dim_game` | `appid` | `name`、`release_date`（上架日） | `cleaned_games`，12407 行 |
| `dim_game_tag` | `(appid, tag_name)` | `tag_rank`（按权重排第几，从 1 开始） | `cleaned_games.tags` 按 `\|` 拆开，约 14.2 万行、421 种标签 |

标签和语言都只有名字、没有别的属性，所以不另设标签维度、语言维度，名字直接放进 `dim_game_tag` 和 `fact_sample_language`。`dim_game_tag` 里一款游戏有几个标签就有几行。按标签分组没有问题，但连上这张表以后不能再数游戏总数，会按标签个数重复计算。

**明细事实：**

| 表 | 主键 | 字段 | 来源 |
| --- | --- | --- | --- |
| `fact_price_history` | `(appid, started_at, regular, price)` | 拉链表，一段价格一行：`price`（实付价）、`regular`（原价）、`cut`（折扣百分比）、`started_at`、`ended_at`、`is_current`（是否当前这一段） | `cleaned_prices`，115 万行 |
| `fact_players_monthly` | `(appid, month)` | `avg_players`（当月平均同时在线人数）、`days`（当月天数）、`player_hours`（当月玩家小时） | `cleaned_charts_monthly`，43.5 万行 |
| `fact_review` | `(appid, cutoff_date, review_id)` | 抽到的评测，一条一行：`window`（截止日前五段时间里的第几段）、`created_at`、`playtime_at_review_min`（写评测时已玩分钟数）、`playtime_forever_min`（至今总分钟数）。不存评测正文 | `raw_reviews`，只装上面各组样本的评测，约 173 万行 |

**预测和反馈：** 一款游戏被预测后才有，由 Flask 网站写入。每预测一次就是一个新的 `query` 样本，估计值放在中心表的 `estimate` 列，其余信息放在下面这张表，一个样本一行。

| 表 | 主键 | 字段 |
| --- | --- | --- |
| `fact_sample_estimate` | `sample_id` | `model_version`、`estimated_at`、`interval_low`、`interval_high`（80% 区间）、`confidence_label`（置信标签）、`signal_a`、`signal_b`（两路信号各自的估计） |
| `fact_feedback` | `feedback_id`（自增） | 一条意见一行：`sample_id`（→ `fact_sample_sales`，对哪次预测提的）、`submitted_at`、`verdict`（偏高 / 偏低 / 差不多）、`claimed_value`（用户给的真值，可空）、`source_note`（真值的来源说明）、`status`（待核实 / 采纳 / 驳回） |

**运维表：** 记录 ETL 每次运行的情况，不算核心业务表。字段等 ETL 设计定了再细化。

| 表 | 主键 | 字段 |
| --- | --- | --- |
| `etl_log` | `log_id`（自增） | 一次运行装一张表记一行：`table_name`、`started_at`、`finished_at`、`status`（成功 / 失败）、`rows_read`（读了多少行）、`rows_written`（写入多少行）、`rows_dropped`（丢了多少行）、`message`（丢行的原因或失败信息） |
