# 讲解思路

做答辩 PPT、视频和讲稿时用的底稿。预测部分（原项目）的讲解稿见 [PRESENTATION.md](PRESENTATION.md)，设计细节见 [DEVELOPMENT.md](DEVELOPMENT_warehouse.md)。

结构图用 Mermaid 直接写在文中，GitHub 和 PyCharm 的 Markdown 预览都能显示（PyCharm 要在 Markdown 设置里打开 Mermaid）；做 PPT 时导出成图片。FineBI 的数据图是看板截图，放在 `docs/img/`。

## 1. 出发点

```mermaid
flowchart TB
    P["Steam 销量/玩家数量预测和分析系统"]
    P --> A["预测<br/>机器学习建模，估一款游戏卖了多少<br/>原项目做的"]
    P --> B["分析<br/>数仓：销量和各个维度的关系、分布<br/>这次做的"]
    classDef new fill:#bcd6ff,stroke:#1f5fbf,stroke-width:2px
    class B new
```
预测和分析很容易可以看出其目的，预测面向需要预测单个游戏的需求，分析面向整个市场的需求。
预测部分在archive里已经说了。这里是分析部分，也就是我们需要找出来销量到底有什么规律？

**引出的下一个问题**：数据从哪来，怎么流到数仓？

## 2. ETL

### 2.1 起点

起点是原项目，数据都在 SQLite（`data/steam.db`）里，按 raw → pipeline → result 三段流动，表名前缀和三段对应：

- `raw_*`：爬虫采来的原始表。
- `cleaned_*`：pipeline 清洗后的表。最终成果是宽表 `cleaned_samples`，一行一个样本（一款游戏在一个截止日），真值和特征都在这一行里。
- `result_cv_*`：模型交叉验证的估计值和成绩。

### 2.2 数据流

```mermaid
flowchart LR
    S[(SQLite<br/>steam.db)] -- 装载：取出事实表 --> M[(MySQL<br/>steam_dw)]
    M --> F[FineBI 看板]
    M --> WB[网页市场看板<br/>ECharts]
    W[网页] -- 查一款游戏：先查 --> M
    W -- MySQL 里没有 --> Q[单款查询<br/>现场采、清洗、套冻结模型]
    Q <-->|采进、清洗| S
    Q -- 预测结果 --> M
    W -- 写反馈；管理员审核 --> M
    M -- 采纳的真值：写回 --> S
```

**图上能读出什么**

1. 装载：从 SQLite 取出事实表，装进 MySQL。
2. 分析：FineBI 读 MySQL 画图；网页首页往下拉出的市场看板也读 MySQL，用 ECharts 画同样的 7 张图。
3. 预测：网页上查一款游戏，先查 MySQL 里有没有它今天的预测；没有，就走原项目的单款查询：清掉这款旧的查询数据、几路同时采集这一款进 SQLite、只清洗这一款、只把这一款装进 MySQL，整趟约 10 秒；打开结果页时套冻结模型，预测结果写进 MySQL。
4. 反馈：网页上写反馈，存进 MySQL，挂在这款游戏上，状态"待核实"。管理员登录后在网页上审核：采纳带真值的一条，MySQL 里更新这款游戏那天的真值，再写回 SQLite 和手填真值表（第 6 节）。

**结论**：SQLite 管采集、清洗和建模，MySQL 管分析和网页；两边靠装载和写回连起来。

**引出的下一个问题**：数仓里放哪些表？

### 2.3 数仓

```mermaid
flowchart TB
    subgraph A["宽表拆成中心和汇总"]
        W["cleaned_samples<br/>宽表，一行一个样本"]
        S["fact_sales（中心）<br/>真值、预测值、评测数、年龄"]
        R["fact_review_summary<br/>好评率、Steam 内购买占比"]
        LG["fact_language_summary<br/>一行销量 × 一种语言"]
        P["fact_price_summary<br/>截止日价格、平均价、打折时间"]
        W --> S & R & LG & P
    end
    subgraph B["维度和明细"]
        CG["cleaned_games"] --> G["dim_game<br/>游戏名、上架日"] & T["dim_game_tag<br/>一款游戏 × 一个标签"]
        CP["cleaned_prices"] --> PH["fact_price_history<br/>一段价格（拉链表）"]
        CC["cleaned_charts_monthly"] --> PM["fact_players_monthly<br/>一款游戏 × 一个月"]
        CR["raw_reviews"] --> RV["fact_review<br/>抽到的一条评测"]
    end
    subgraph C["预测和反馈，网页写入"]
        WEB["网页"] --> E["fact_estimate<br/>一次预测：区间、置信标签"] & FB["fact_feedback<br/>一条反馈：截至哪天、当时估算、偏高偏低、用户给的真值"]
    end
    A ~~~ B ~~~ C
    classDef src fill:#eeeeee,stroke:#999999,color:#555555
    classDef sales fill:#d8f0d8,stroke:#3a7a3a
    class W,CG,CP,CC,CR,WEB src
    class S sales
```

灰色是来源，其余是 MySQL 里的表，字段见 [DEVELOPMENT.md](DEVELOPMENT_warehouse.md) 第 3 节。

**图上能读出什么**

- 中心表 `fact_sales` 一行是一款游戏某天的销量，真值和预测值都在这里。
- 3 张汇总表（评测、语言、价格）以 `_summary` 结尾，用 `sample_id` 连回中心表。
- 2 张维度表（游戏、标签）和 3 张明细表（价格历史、月度在线、抽到的评测）用 `appid` 连到游戏。
- 预测和反馈由网页写入：一款游戏只留一个 `query` 样本，再查就覆盖；反馈挂在游戏上，自带截至哪天和当时的估算，覆盖样本不动它。
- 一共 11 张表、约 362 万行；ETL 日志表另算。

## 3. MySQL

讲数仓在 MySQL 里怎么落：建表、装载、给 FineBI 用的视图和数据集。建表和装载的规则见 [DEVELOPMENT.md](DEVELOPMENT_warehouse.md) 第 5 节，`python -m warehouse` 一条命令跑完。

给 FineBI 的数据分两种：5 个写成 SQL 视图，3 个在 FineBI 里用自助数据集建。价格档、标签、上架月份这三张图只是连一两张表再分组，FineBI 自己就能做；其余五个要用窗口函数、对 170 万行的 `fact_review` 求中位数，或者分好几步算，放在 SQL 里。下面各节和第 4 节的数都是在 MySQL 里跑出来的。

| 视图或数据集 | 给哪张图 | 一行是 | 查哪些表 |
|---|---|---|---|
| `v_market` | 图 1，也是其他视图的起点 | 一款游戏 | `fact_sales` |
| 数据集 `价格` | 图 2 | 一款游戏 | `v_market`、`fact_price_summary` |
| 数据集 `标签` | 图 3 | 一款游戏的一个标签 | `v_market`、`dim_game_tag` |
| `v_discount` | 图 4 | 一款打过折的付费游戏 | `v_market`、`fact_price_history`、`fact_price_summary` |
| 数据集 `上架月份` | 图 5 上半张 | 一款游戏 | `v_market`、`dim_game` |
| `v_season` | 图 5 下半张 | 一年里的一个月 | `fact_players_monthly`、`dim_game` |
| `v_playtime` | 图 6 | 一款游戏 | `v_market`、`fact_review` |
| `v_language` | 图 7 | 一款游戏的一种语言的一个标签 | `v_market`、`fact_language_summary`、`dim_game_tag` |

11 张表里用到 8 张。另外 3 张：`fact_estimate`、`fact_feedback` 是网页写入的预测和反馈，不属于市场分析，用在网页那边：采纳一条反馈，要在一个事务里同时改 `fact_feedback` 的状态和 `fact_sales` 的真值；`fact_feedback.appid` 是指向 `dim_game` 的外键，反馈挂在游戏上，样本被覆盖也还在。`fact_review_summary` 里的好评率、Steam 内购买占比看过，规律不干净，没画。

视图只输出图要用的列。款数用 `appid` 数；`sales_source` 只留在 `v_market`，下游视图不带；上架年数在 `v_market` 里带上，下游不用再连一次 `fact_sales`。

### 3.1 视图 v_market

视图是存在 MySQL 里的一条查询，自己不存数据，FineBI 每次读它，它就现查一遍 `fact_sales`。新游戏写进来、反馈核实了真值，看板一刷新就带上了，不用重新装载。

`v_market` 就是"市场"：一款游戏一行，分析的图都从它出发。

```mermaid
flowchart LR
    S[("fact_sales<br/>一个样本一行")] --> A["只取有真值<br/>或预测值的行"] --> B["同一款游戏<br/>只留最新一行"] --> C["销量：有真值用真值<br/>没有用预测值<br/>贴上档位"] --> V["v_market<br/>一款游戏一行"]
    classDef sales fill:#d8f0d8,stroke:#3a7a3a
    class S,V sales
```

| 列 | 是什么 |
|---|---|
| `sample_id`、`appid`、`cutoff_date` | 从 `fact_sales` 原样带过来，下游视图连表用 |
| `game_age_years` | 截止日时上架几年，图 4、图 5 用它过滤 |
| `sales` | 销量：有真值用真值，没有用预测值 |
| `sales_source` | 这一行是真值还是预测值 |
| `sales_tier` | 档位名，如"1 万以下" |
| `sales_tier_no` | 档位序号 1–6，FineBI 默认按文字排序，靠它排对 |

```sql
CREATE VIEW v_market AS
WITH latest AS (
    SELECT s.*, COALESCE(truth_value, estimate) AS sales,
           ROW_NUMBER() OVER (PARTITION BY appid
                              ORDER BY cutoff_date DESC) AS rn
    FROM fact_sales s
    WHERE truth_value IS NOT NULL OR estimate IS NOT NULL
),
tiered AS (
    SELECT l.*,
           CASE WHEN sales < 10000   THEN 1
                WHEN sales < 50000   THEN 2
                WHEN sales < 100000  THEN 3
                WHEN sales < 500000  THEN 4
                WHEN sales < 1000000 THEN 5
                ELSE 6 END AS sales_tier_no
    FROM latest l
    WHERE rn = 1
)
SELECT sample_id, appid, cutoff_date, game_age_years, sales,
       IF(truth_value IS NOT NULL, '真值', '预测值') AS sales_source,
       ELT(sales_tier_no, '1 万以下', '1–5 万', '5–10 万',
           '10–50 万', '50–100 万', '100 万以上') AS sales_tier,
       sales_tier_no
FROM tiered;
```

`ELT(n, …)` 取后面第 n 个字符串。档位的分界只在 `CASE` 里写一遍，档名按序号取，改分界时不会对错位。后面几个视图的档都这么写。

11-28 有 11804 行：11797 行是真值，7 行是网页查询写进来的预测值（Counter-Strike 2、Left 4 Dead 2、Hollow Knight 等）。

### 3.2 数据集 价格

给图 2 用，在 FineBI 里建，不写 SQL：`v_market` → 其他表添加列，从 `fact_price_summary` 按 `sample_id` 取 `price_at_cutoff_usd`（截止日原价）→ 新增赋值列 `price_tier`，分成免费、<$5、$5–10、$10–20、$20–40、$40–60、$60+ 七档 → 过滤掉没有价格的。

分档的线：免费是价格等于 0，$60+ 从 59 起，让 59.99 的 3A 落进去。一款游戏一行，中位数、玩家总数、款数都交给 FineBI 分组汇总。现在 11739 行，查不到截止日原价的 62 款不进来。


### 3.3 数据集 标签

给图 3 用，在 FineBI 里建，不写 SQL：`v_market` 左右合并 `dim_game_tag`（按 `appid`）→ 过滤 `tag_rank` ≤ 5 → 新增汇总列，数每个 `appid` 留下几个标签 → 新增列 `sales_share` = `sales` ÷ 标签数。

一个标签一行。一款游戏会算进好几个标签，矩形树图的格子要拼成整个市场，所以用 `sales_share` 把这款游戏的玩家平分给它的几个标签，大多是 5 个，有 2390 款不到 5 个。按标签把 `sales_share` 加起来，所有标签合计就是整个市场。中位数仍然用完整的 `sales` 算。

不能用这个数据集数游戏总数或加总 `sales`，一款游戏出现好几行，会重复计算。现在 54669 行、399 个标签；有 2 款游戏没有标签，不进来。


### 3.4 视图 v_discount

给图 4 用。一款付费游戏一行，从价格历史 `fact_price_history` 里算出截止日前它是怎么打折的：

- **一年打几次折**：价格历史是一段一段的，用 `LAG` 看上一段，从不打折变成打折算一次，再除以截止日前有价格记录的年数，不足半年按半年算。
- **打折时平均降价多少**：只看打折的那几段，按每段的天数加权平均。跨过截止日的那一段只算到截止日。

价格历史装载时已经去重：ITAD 有 490 处同一时刻记了两段价格，不去重的话 `LAG` 排不出先后，天数也会算两遍。

上架年数从 `v_market` 带过来；再连 `fact_price_summary`，只留截止日原价大于 0 的付费游戏。从没打过折的游戏没有平均降价，不进来。"只看上架 2–6 年"放在 FineBI 里过滤，不写死在视图里。

| 列 | 是什么 |
|---|---|
| `appid`、`sales` | 从 `v_market` 带过来 |
| `game_age_years` | 截止日时上架几年，FineBI 用它过滤 |
| `discounts_per_year` | 一年打几次折 |
| `avg_cut` | 打折时平均降价多少，单位 % |
| `freq_tier`、`freq_tier_no` | 次数档：一年不到 2 次、2–4 次、4–8 次、8 次以上 |
| `cut_tier`、`cut_tier_no` | 降价档：30% 以内、31–50%、51–75%、75% 以上 |

```sql
CREATE VIEW v_discount AS
WITH seg AS (
    SELECT m.appid, m.cutoff_date, h.started_at, h.cut,
           TIMESTAMPDIFF(SECOND, h.started_at,
               LEAST(COALESCE(h.ended_at, m.cutoff_date), m.cutoff_date)) / 86400 AS days,
           LAG(h.cut, 1, 0) OVER (PARTITION BY m.appid
                                  ORDER BY h.started_at) AS prev_cut
    FROM v_market m
    JOIN fact_price_history h
      ON h.appid = m.appid AND h.started_at < m.cutoff_date
),
per_game AS (
    SELECT appid,
           SUM(cut > 0 AND prev_cut = 0)
             / GREATEST(DATEDIFF(MAX(cutoff_date), MIN(started_at)) / 365, 0.5)
             AS discounts_per_year,
           SUM(IF(cut > 0, cut * days, 0)) / NULLIF(SUM(IF(cut > 0, days, 0)), 0)
             AS avg_cut
    FROM seg
    GROUP BY appid
),
tiered AS (
    SELECT m.appid, m.sales, m.game_age_years,
           d.discounts_per_year, d.avg_cut,
           CASE WHEN d.discounts_per_year < 2 THEN 1
                WHEN d.discounts_per_year < 4 THEN 2
                WHEN d.discounts_per_year < 8 THEN 3
                ELSE 4 END AS freq_tier_no,
           CASE WHEN d.avg_cut <= 30 THEN 1
                WHEN d.avg_cut <= 50 THEN 2
                WHEN d.avg_cut <= 75 THEN 3
                ELSE 4 END AS cut_tier_no
    FROM v_market m
    JOIN per_game d           ON d.appid = m.appid
    JOIN fact_price_summary p ON p.sample_id = m.sample_id
    WHERE p.price_at_cutoff_usd > 0 AND d.avg_cut IS NOT NULL
)
SELECT appid, sales, game_age_years, discounts_per_year, avg_cut,
       ELT(freq_tier_no, '一年不到 2 次', '2–4 次', '4–8 次', '8 次以上') AS freq_tier,
       freq_tier_no,
       ELT(cut_tier_no, '30% 以内', '31–50%', '51–75%', '75% 以上') AS cut_tier,
       cut_tier_no
FROM tiered;
```

`LAG` 的默认值给 0，所以上架第一段就在打折，也就是首发折扣，算一次。现在约 1.07 万行，上架 2–6 年的 4012 款。

### 3.5 数据集 上架月份

给图 5 上半张用，在 FineBI 里建，不写 SQL：`v_market` → 其他表添加列，从 `dim_game` 按 `appid` 取 `release_date` → 过滤掉 `release_date` 为空的，只留上架 2–6 年的（`game_age_years` 在 2–6 之间，4283 行）→ 新增列 `release_month` = `MONTH(release_date)`。

一款游戏一行，免费游戏也在里面；`month` 本身是数字 1–12，FineBI 直接按它排序。"只看上架 2–6 年"用 `v_market` 带来的 `game_age_years` 在 FineBI 里过滤。现在 11801 行，每款游戏都有上架日；上架 2–6 年的 4283 款。


### 3.6 视图 v_season

给图 5 下半张用。从 `fact_players_monthly` 算玩家一年里哪几个月在线多、哪几个月少，一行是某一年的某个月：

- **只算老游戏**：只取当年 1 月 1 日时已经上架满 2 年的游戏。新游戏刚上架那几个月人最多，算进来会把它上架的月份抬高。
- **和当年比**：同一年里，把这些游戏每个月的平均在线人数加起来，再除以当年 12 个月的平均。Steam 一年比一年人多，和当年比才能把各年放在一起。
- **只留整年**：12 个月都有数据的年份才留下，现在是 2013–2025 年。各年取平均交给 FineBI。

| 列 | 是什么 |
|---|---|
| `yr`、`mon` | 年、月 |
| `vs_year_avg` | 这个月的在线人数比当年月平均多多少，0.06 就是多 6%，负数是少 |

```sql
CREATE VIEW v_season AS
WITH monthly AS (
    SELECT CAST(LEFT(p.month, 4) AS UNSIGNED)        AS yr,
           CAST(SUBSTRING(p.month, 6, 2) AS UNSIGNED) AS mon,
           SUM(p.avg_players)                         AS players
    FROM fact_players_monthly p
    JOIN dim_game g ON g.appid = p.appid
    WHERE g.release_date < MAKEDATE(CAST(LEFT(p.month, 4) AS UNSIGNED) - 2, 1)
    GROUP BY yr, mon
)
SELECT yr, mon,
       players / AVG(players) OVER (PARTITION BY yr) - 1 AS vs_year_avg
FROM monthly
WHERE yr IN (SELECT yr FROM monthly GROUP BY yr HAVING COUNT(*) = 12);
```

`month` 和源表一样存成"2018-07"这样的文字。`MAKEDATE(年, 1)` 是那一年的 1 月 1 日，上架日早于两年前的 1 月 1 日，就是当年年初已经满 2 年。现在 156 行，13 年 × 12 个月。

### 3.7 视图 v_playtime

给图 6 用。一款游戏一行，从评测明细 `fact_review` 现算：这款游戏的评测者写评测时已经玩了几小时，取中位数。

建模时用的是加权中位数：评测按截止日前的五段时间抽，每段最多 100 条，各段一共有多少条不一样，所以按段加权。每段的评测总数没装进数仓，视图就在明细上算普通中位数，和加权的相关系数 0.98，92% 的游戏相差不到 20%，按档画出来几乎一样。

MySQL 没有求中位数的函数，用窗口函数算：

1. `v_market` 用 `appid` 和 `cutoff_date` 连 `fact_review`，取这款游戏在这个截止日抽到的、有时长的评测。
2. 每款游戏按时长从小到大编号，`ROW_NUMBER`；同时数出一共几条，`COUNT(*) OVER`。
3. 只留编号在正中间的那一条；条数是偶数时留中间两条，取平均。

| 列 | 是什么 |
|---|---|
| `appid`、`sales` | 从 `v_market` 带过来 |
| `review_n` | 有时长的评测条数，FineBI 用它过滤 |
| `playtime_hrs` | 写评测时游玩小时的中位数 |
| `playtime_tier` | 时长档名，如"2–5 小时" |
| `playtime_tier_no` | 时长档序号 1–7，排序用 |

```sql
CREATE VIEW v_playtime AS
WITH r AS (
    SELECT m.appid, m.sales,
           f.playtime_at_review_min / 60 AS hrs,
           ROW_NUMBER() OVER (PARTITION BY m.appid
                              ORDER BY f.playtime_at_review_min) AS rn,
           COUNT(*) OVER (PARTITION BY m.appid) AS review_n
    FROM v_market m
    JOIN fact_review f
      ON f.appid = m.appid AND f.cutoff_date = m.cutoff_date
    WHERE f.playtime_at_review_min IS NOT NULL
),
per_game AS (
    SELECT appid, sales, review_n, AVG(hrs) AS playtime_hrs
    FROM r
    WHERE rn IN (FLOOR((review_n + 1) / 2), CEIL((review_n + 1) / 2))
    GROUP BY appid, sales, review_n
),
tiered AS (
    SELECT g.*,
           CASE WHEN playtime_hrs < 1  THEN 1
                WHEN playtime_hrs < 2  THEN 2
                WHEN playtime_hrs < 5  THEN 3
                WHEN playtime_hrs < 10 THEN 4
                WHEN playtime_hrs < 20 THEN 5
                WHEN playtime_hrs < 50 THEN 6
                ELSE 7 END AS playtime_tier_no
    FROM per_game g
)
SELECT appid, sales, review_n, playtime_hrs,
       ELT(playtime_tier_no, '不到 1 小时', '1–2 小时', '2–5 小时', '5–10 小时',
           '10–20 小时', '20–50 小时', '50 小时以上') AS playtime_tier,
       playtime_tier_no
FROM tiered
WHERE review_n >= 20;
```

条数是奇数时，`(review_n + 1) / 2` 正好是整数，向下、向上取整都是它，留一条；是偶数时，比如 4 条，得 2.5，留第 2、3 条。最后只留评测至少 20 条的，现在 8262 行：评测太少，时长的中位数靠不住。这个视图每次要扫一遍 `fact_review`，FineBI 刷新嫌慢的话，改用抽取模式，先把数据拉进 FineBI 自己的缓存。

### 3.8 视图 v_language

给图 7 用。一行是一款游戏 × 一种语言 × 一个标签：在 `v_market` 上连 `fact_language_summary`，一款游戏 14 种语言 14 行；再连 `dim_game_tag`，只取前 5 个标签。

图上要的是"偏好倍数"：这类游戏的玩家里这门语言占多少，除以这门语言在全市场占多少。分子交给 FineBI 按标签、语言分组算；分母是全市场的数，不能在连了标签以后算，否则标签多的游戏会被多算几遍，所以在视图里先单独算好，放进 `market_share` 一列。

| 列 | 是什么 |
|---|---|
| `appid`、`sales` | 从 `v_market` 带过来 |
| `lang_name` | 语言的中文名，如"简体中文" |
| `lang_sales` | `sales` 乘这款游戏的评测里这种语言的占比，就是这款游戏大约有多少这种语言的玩家 |
| `market_share` | 这种语言在全市场占多少，按玩家加权 |
| `tag_name` | 标签，取前 5 个 |

```sql
CREATE VIEW v_language AS
WITH lang AS (
    SELECT m.appid, m.sales, l.lang_code, l.lang_name,
           m.sales * l.share AS lang_sales
    FROM v_market m
    JOIN fact_language_summary l ON l.sample_id = m.sample_id
),
lang_market AS (
    SELECT lang_code, SUM(lang_sales) / SUM(sales) AS market_share
    FROM lang
    GROUP BY lang_code
)
SELECT g.appid, g.sales, g.lang_name, g.lang_sales, k.market_share, t.tag_name
FROM lang g
JOIN lang_market k  ON k.lang_code = g.lang_code
JOIN dim_game_tag t ON t.appid = g.appid
WHERE t.tag_rank <= 5;
```

FineBI 里的偏好倍数是 `SUM(lang_sales) / SUM(sales) / AVG(market_share)`。现在约 76.5 万行：`标签`数据集的 54669 行，每行再乘 14 种语言。

## 4. FineBI

FineBI 读 MySQL 里的视图和 FineBI 自助数据集，画销量和各个维度的关系、分布。一共 7 张图：4.1 讲市场全貌，其余每张回答开发者要做的一个决定。

网页首页往下拉，也是这 7 张图，口径相同：`web/board.py` 用 pandas 读同样的视图算好，ECharts 画，鼠标移上去显示款数、中位数、玩家总数。网页启动时算一次，之后每次现场查询装进 MySQL 就在后台重算（约 1 分钟），所以新查的游戏会出现在网页看板里。下面的数和截图是 FineBI 看板的；网页看板的数会随着查询写进来的预测值略有变化。

| 图 | 问的是 | 图形 |
|---|---|---|
| 4.1 销量分档 | 市场长什么样 | 百分比堆积条形图 |
| 4.2 价格档 | 定什么价 | 气泡图 |
| 4.3 标签 | 做什么类型 | 矩形树图 |
| 4.4 打折 | 上架后怎么打折 | 热力图 |
| 4.5 上架月份 | 几月上架 | 上下两张柱状图 |
| 4.6 游玩时长 | 做多耐玩 | 折线图 |
| 4.7 语言 | 先做哪种语言 | 热力图 |

**口径**：所有游戏合在一起当作整个市场，不区分截止日。市场里既有真值，也有网页预测出来的预测值；预测值经反馈核实后换成真值。这些数来自不同日期，单看某一款会有偏差；但项目在运行：新游戏写进样本、网页反馈采纳的真值，都会让市场越来越大、真值越来越多，看板会逐渐被校准。

### 4.1 销量分档

![销量分档](../../figures/finebi/finebi-1-sales-tier.png)

百分比堆积条形图，读视图 `v_market`（3.1）。两根条都是 100%，从左到右是六个档，颜色由浅到深：

| 档 | 游戏数 | 占游戏 | 占玩家 |
|---|---|---|---|
| 1 万以下 | 6938 | 59% | 0.9% |
| 1–5 万 | 2335 | 20% | 3.2% |
| 5–10 万 | 754 | 6.4% | 3.0% |
| 10–50 万 | 1184 | 10% | 14% |
| 50–100 万 | 251 | 2.1% | 9.9% |
| 100 万以上 | 339 | 2.9% | 69% |

**图上能读出什么**

- 六成游戏在 1 万以下，加起来只分到不到 1% 的玩家。
- 100 万以上的游戏不到 3%，拿走了 69% 的玩家。换个说法：前 1% 的游戏占 49%，前 10% 占 88%。
- 中位数 5471，平均数 15.2 万，差了近 28 倍。

**结论**：销量集中在少数爆款上。后面按维度分组看销量时用中位数，用平均数会被几款爆款带偏。

### 4.2 价格档

![价格档](../../figures/finebi/finebi-2-price.png)

气泡图，读数据集 `价格`（3.2）。一个泡是一个价格档：横轴是每款销量的中位数，代表一款游戏的竞争力，用对数刻度；纵轴是这一档所有游戏的玩家加起来，代表市场；泡的大小是游戏数，鼠标移上去显示款数。免费单独用灰色，其余是蓝色。免费和 $20–40 两个泡挨得近，标签一个放上、一个放下。

| 档 | 游戏数 | 每款销量中位数 | 玩家总数 |
|---|---|---|---|
| 免费 | 688 | 4.9 万 | 3.97 亿 |
| <$5 | 4553 | 2189 | 1.41 亿 |
| $5–10 | 3358 | 4408 | 2.84 亿 |
| $10–20 | 2383 | 1.1 万 | 5.83 亿 |
| $20–40 | 624 | 4.0 万 | 3.00 亿 |
| $40–60 | 67 | 10.2 万 | 0.16 亿 |
| $60+ | 66 | 24.6 万 | 0.65 亿 |

按截止日原价分档。Steam 的标价都以 .99 结尾，3A 的标准价是 59.99，所以 $40–60 和 $60+ 的线划在 59。现在的截止日绝大多数在 2018 年，那时 3A 还是 59.99；以后 69.99 的新游戏进来，也落在 $60+。

**图上能读出什么**

- 付费档从 <$5 到 $10–20，泡往右上走：单款越来越能卖，整档的市场也越来越大。$10–20 的市场最大，5.83 亿玩家。
- 过了 $20，泡往右下走：单款还在变强，$60+ 的中位数到了 24.6 万，但游戏少，市场不到 1 亿。
- <$5 的泡最大：4553 款挤在一起，单款最弱。
- 免费的真值是玩家数，不是销量。领一份不花钱，门槛低，所以不能拿它和付费档直接比，只说明不收钱能拉到多少人。

**结论**：要大市场，看 $10–20；单款最能卖的是 $60+。但贵的卖得多，是因为 3A 本来就是大厂大作，体量大才定得起这个价，不是涨价能多卖。

$40–60 和 $60+ 各只有六七十款，中位数会受个别游戏影响。截止日原价来自 ITAD，它偶尔把原价记成别的包，如 Team Fortress 2 在 2018 年夏天被记成 19.99；清洗时改回了 82 款，规则认不出的可能还有。

### 4.3 标签

![标签](../../figures/finebi/finebi-3-tag.png)

矩形树图，读数据集 `标签`（3.3）。一个格子是一个标签，每款游戏取前 5 个标签。格子的面积是玩家数，一款游戏的玩家平分给它的几个标签，所有格子拼起来就是整个市场；颜色是每款销量的中位数，按 3000、5500、1 万、3 万、10 万分六段，越深单款越能卖（5500 约是整个市场的中位数）；鼠标移上去显示款数。399 个标签全部画出，FineBI 里可以加"前 N 个"过滤只看大标签，但截掉的部分不会并成"其他"，格子就拼不满市场了。

玩家最多的 10 个标签，合计占市场的 42%：

| 标签 | 游戏数 | 每款销量中位数 | 分到的玩家 |
|---|---|---|---|
| Multiplayer | 788 | 10.7 万 | 1.62 亿 |
| Action | 4801 | 4184 | 1.46 亿 |
| FPS | 323 | 4.4 万 | 0.82 亿 |
| Shooter | 345 | 1.2 万 | 0.68 亿 |
| Open World | 281 | 12.7 万 | 0.57 亿 |
| Indie | 7514 | 3088 | 0.56 亿 |
| Co-op | 261 | 8.3 万 | 0.47 亿 |
| Strategy | 1955 | 7733 | 0.45 亿 |
| RPG | 1574 | 7553 | 0.43 亿 |
| Survival | 275 | 2.8 万 | 0.42 亿 |

**图上能读出什么**

- 又大又深：Multiplayer、Open World、Co-op、FPS，市场大，单款也能卖。
- 大而浅：Action、Indie 靠游戏多撑起大格子，单款很弱。Indie 有 7514 款，中位数 3088，比整个市场的 5471 还低；Casual 3643 款，中位数只有 2266。
- 小而极深：Hero Shooter 颜色最深，中位数 65 万，但只有 10 款。

**结论**：能一起玩、开放世界的游戏，市场大，单款也卖得好；休闲和小独立游戏数量最多，单款最弱。

标签是玩家投票打的，不等于类型。Multiplayer、FPS 的中位数高，是因为 CS、PUBG 这类大作把它们排在前面，不是加个多人模式就能多卖。款数很少的标签颜色不可靠，要看悬停里的款数。

### 4.4 打折

![打折](../../figures/finebi/finebi-4-discount.png)

热力图，读视图 `v_discount`（3.4）。只看上架 2–6 年的付费游戏，在 FineBI 里过滤：太新的还没来得及打折。行是一年打几次折，列是打折时平均降价多少，格子的颜色是每款销量的中位数，越深越能卖；鼠标移上去显示款数。款数不到 30 的格子置灰，颜色不作数，一共 3 格。

| 一年打几次 \ 平均降价 | 30% 以内 | 31–50% | 51–75% | 75% 以上 | 整行 |
|---|---|---|---|---|---|
| 不到 2 次 | 1620 | 3273 | 3531 | 3.1 万 | 3097 |
| 2–4 次 | 5090 | 9048 | 1.3 万 | 1.2 万 | 1.0 万 |
| 4–8 次 | 8936 | 1.7 万 | 3.2 万 | 2.6 万 | 2.5 万 |
| 8 次以上 | 3.1 万 | 2.5 万 | 3.7 万 | 8.6 万 | 4.0 万 |
| 整列 | 5602 | 1.1 万 | 2.6 万 | 4.1 万 | |

格子里是每款销量的中位数，一共 4005 款。款数最多的是"4–8 次、降 51–75%"，1356 款；最少的"不到 2 次、降 75% 以上"只有 6 款。

**图上能读出什么**

- 几乎都打折：上架 2–6 年的付费游戏 4041 款，只有 36 款从没打过折。所以问题不是打不打，是怎么打。
- 打得勤影响最大：一年不到 2 次的中位数 3097，8 次以上 4 万，差 13 倍。一年 4–8 次差不多就是每次 Steam 季节大促都参加。
- 打得深影响第二：平均降价 30% 以内的中位数 5602，降 51–75% 的 2.6 万。但在最常见的一年 4–8 次里，降 75% 以上的 2.6 万反而不如降 51–75% 的 3.2 万。
- 最主流的打法是一年 4–8 次、降 51–75%，占三分之一。

**结论**：卖得好的游戏，靠的是跟着大促勤打折、降到半价左右，不是一味往深里砍。

这不全是打折带来销量：卖得好的游戏，发行商也更有动力参加每一次活动；一年打不到 2 次的，很多是开发者已经不怎么经营了。首发一周内打折的中位数 1.29 万，不打的 1.08 万，差别不大，所以没画。

### 4.5 上架月份

![上架月份](../../figures/finebi/finebi-5-month.png)

上下两张柱状图，共用月份横轴，各用各的纵轴。

- 上面读数据集 `上架月份`（3.5）：按上架月份分组，柱高是每款销量的中位数。只看上架 2–6 年的游戏，在数据集里过滤；鼠标移上去显示款数和玩家合计。
- 下面读视图 `v_season`（3.6）：每个月在线玩家比当年月平均多还是少，13 年取平均。多的柱子往上长，少的往下长。

| 月 | 这个月上架的游戏 | 每款销量中位数 | 在线玩家比全年平均 |
|---|---|---|---|
| 1 月 | 303 | 1.9 万 | +6% |
| 2 月 | 363 | 1.6 万 | 0 |
| 3 月 | 406 | 1.8 万 | −1% |
| 4 月 | 464 | 2.0 万 | −1% |
| 5 月 | 489 | 2.0 万 | −3% |
| 6 月 | 423 | 1.4 万 | +1% |
| 7 月 | 289 | 2.1 万 | +6% |
| 8 月 | 311 | 2.6 万 | +1% |
| 9 月 | 299 | 2.8 万 | −6% |
| 10 月 | 361 | 2.8 万 | −6% |
| 11 月 | 296 | 2.7 万 | −4% |
| 12 月 | 279 | 2.1 万 | +7% |

**图上能读出什么**

- 9、10 月上架的游戏卖得最好，中位数 2.8 万；6 月最差，1.4 万，差一倍。8 到 11 月都在 2.6 万以上。
- 不是秋天大作扎堆带出来的：$40 以上的游戏每个月都不到 2%；只看 $20 以下的游戏，9 月 2.3 万、6 月 1.3 万，规律还在。
- 玩家在线正好反过来：12 月、1 月、7 月最多，比全年平均多 6%–7%，是寒暑假；9、10 月最少，少 6%，正是开学。
- 玩家最少的月份，上架卖得最好。

**结论**：上架选 9、10 月，避开 6 月。人多的时候上架不一定好卖：Steam 夏季大促在 6 月底，冬季大促在 12 月底，那时玩家都在买打折的老游戏，新游戏容易被淹没。

上架月份开发者能自己选，但为什么秋天卖得好，大促那条只是推测，数据只说明两者对不上。每个月只有三四百款，中位数会抖一点。下面那张只算我们样本里上架满 2 年的老游戏，不是整个 Steam；2020 年 4 月疫情那个月在线多了 24%，13 年一平均，影响不大。

### 4.6 游玩时长

![游玩时长](../../figures/finebi/finebi-6-playtime.png)

折线图，读视图 `v_playtime`（3.7）。横轴是评测者写评测时已经玩了几小时，取这款游戏的中位数，分七档；每档一个点，高度是每款销量的中位数，从几千到上百万，纵轴用对数刻度；鼠标移上去显示款数和玩家合计。七档从短到长有先后，连成线看得出一路往上；柱子放在对数轴上长短不代表大小，所以不用柱状图。只看评测至少 20 条的游戏，视图里已经过滤：评测太少，时长的中位数靠不住。

| 档 | 游戏数 | 每款销量中位数 | 占游戏 | 占玩家 |
|---|---|---|---|---|
| 不到 1 小时 | 964 | 4112 | 12% | 1.3% |
| 1–2 小时 | 1517 | 7395 | 18% | 3.7% |
| 2–5 小时 | 3004 | 1.4 万 | 36% | 15% |
| 5–10 小时 | 1487 | 2.6 万 | 18% | 17% |
| 10–20 小时 | 838 | 6.5 万 | 10% | 20% |
| 20–50 小时 | 371 | 18.7 万 | 4.5% | 21% |
| 50 小时以上 | 81 | 135 万 | 1.0% | 22% |

一共 8262 款。

**图上能读出什么**

- 玩得越久，卖得越多，一路往上没有拐弯：每升一档，中位数涨 1.8 到 7 倍，最长一档是最短一档的 300 多倍。
- 玩家很集中：玩不到 2 小时的游戏占 30%，只分到 5% 的玩家；玩 20 小时以上的只占 5.5%，分到 43%。
- 不是多人游戏带出来的：去掉前 5 个标签里有多人、合作、MMO、PvP 的付费游戏，不到 1 小时的中位数 2619，10–20 小时 4 万，50 小时以上 127 万。只看上架 2–6 年的付费游戏也一样，从 4572 涨到 173 万。
- Steam 玩不到 2 小时可以退款。评测者普遍玩不到 2 小时的两档，卖得最差。

**结论**：耐玩的游戏卖得好；少数玩得久的游戏，占了市场近一半的玩家。

这不全是因果：时长一部分是开发者能定的，比如内容量、能不能反复玩；另一部分是游戏好玩，大家才玩得久。时长是写评测那一刻的，写完还接着玩的不算。评测里另有一列"至今一共玩了多久"，是采集当天的数，比截止日晚了好几年，和销量对不上时间，所以没用。

### 4.7 语言

![语言](../../figures/finebi/finebi-7-language.png)

热力图，读视图 `v_language`（3.8）。行是标签，列是语言，格子里是偏好倍数：这类游戏的玩家里这门语言占多少，除以这门语言在全市场占多少。1 是和平常一样；大于 1 偏蓝，这门语言的玩家偏爱这类游戏；小于 1 偏橙，不太玩。鼠标移上去显示款数和占比。

在 FineBI 里过滤三样：
- 只留至少 150 款游戏的标签，按 `appid` 去重计数，共 65 个；截图里放差别最明显的 18 个。
- 去掉 Sexual Content、Nudity 两个成人内容标签。
- 语言放 12 种，去掉"其他"（一堆小语种合在一起，说不清是谁的口味）和只占 0.1% 的拉美西语。

各语言在全市场的占比，按玩家加权：

| 英语 | 俄语 | 简中 | 西语 | 巴葡 | 德语 | 法语 | 波兰 | 土耳其 | 韩语 | 繁中 | 日语 |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 51.2% | 12.4% | 7.8% | 4.4% | 4.2% | 3.9% | 3.2% | 2.4% | 2.2% | 1.7% | 0.7% | 0.6% |

图上这 18 类里，各语言最偏爱和最不玩的：

| 语言 | 最偏爱 | 最不玩 |
|---|---|---|
| 英语 | 都在 1 附近，它本身就是半个市场 | |
| 俄语 | 暴力 1.6、FPS 1.2、恐怖 1.2 | 休闲放松 0.5 |
| 简中 | 视觉小说 2.8、动漫 2.4、休闲放松 1.9、生存 1.7 | 赛车 0.5、MMO 0.5 |
| 繁中 | 动漫 2.6、视觉小说 2.1 | 赛车 0.4、体育 0.6、暴力 0.6 |
| 西语 | 僵尸 1.5、平台跳跃 1.3 | 视觉小说 0.5 |
| 巴葡 | MMO 1.6、赛车 1.5、休闲放松 1.5 | 视觉小说 0.4 |
| 德语 | 经营 1.7、即时战略 1.6、模拟 1.5、策略 1.3 | 视觉小说 0.4 |
| 法语 | 赛车 1.5、体育 1.4、即时战略 1.3 | 视觉小说 0.4 |
| 波兰 | FPS 1.3、MMO 1.3 | 视觉小说 0.3 |
| 土耳其 | 赛车 1.5、体育 1.4 | 视觉小说 0.1 |
| 韩语 | 休闲放松 2.1、肉鸽 2.0 | 体育 0.4、赛车 0.4 |
| 日语 | 动漫 2.5、解谜 1.8、视觉小说 1.7 | 即时战略 0.6、MMO 0.6 |

**图上能读出什么**

- 每种语言口味很鲜明：中文玩家（简中、繁中都是）偏爱视觉小说和二次元，俄语偏爱暴力射击，德语偏爱经营和策略，法语、土耳其、巴葡偏爱赛车和体育，韩语偏爱休闲和肉鸽。
- 视觉小说两极分化最厉害：中文 2.8 倍、日语 1.7 倍，欧洲各语言都只有平常的一半不到。
- 英语哪一类都在 1 附近：它占了半个市场，本身就是平均。

**结论**：做什么类型的游戏，就优先做对应语言的本地化。做经营、策略先做德语，做视觉小说、二次元先做中文，做赛车、体育先做法语和土耳其语。

评测用什么语言，不等于玩家买的是哪个版本；没做某种语言的游戏，本来就少有那门语言的玩家，因果分不清。按玩家加权，大作影响大：生存类的中文占比主要来自几款大作。日语只占 0.6%、繁中 0.7%、韩语 1.7%，这几列现在会抖，样本多了会稳。

**引出的下一个问题**：网页上查一款新游戏，后台怎么把它现场采进来、送进数仓？

## 5. 现场查询

在网页上点开一款游戏，后台会把这一款现场走一遍 ETL：采集（E）、清洗（T）、装载（L），最后估算。下面用 11-28 查 Stardew Valley（appid 413150）这次做例子，整趟约 10 秒。

### 5.1 总览

```mermaid
flowchart TB
    Q0["搜索框打名字或 appid<br/>候选：数仓里的 + Steam 商店搜到的"] --> U
    U["点开一款游戏"] --> G{"① MySQL 里有它<br/>今天的 query 样本？"}
    G -- 有 --> R
    G -- 没有 --> C0["② 清掉这款旧的查询数据<br/>记下（这款, 今天）"]
    C0 --> E["③ 采集：5 路同时联网<br/>写 SQLite 的 raw 表"]
    E --> T["④ 清洗：只重算这一款<br/>raw → cleaned → 样本行"]
    T --> L["⑤ 装载：只装这一款<br/>SQLite → MySQL 9 张表"]
    L --> R["⑥ 打开结果页<br/>套冻结模型估算，写回估算"]
    classDef db fill:#bcd6ff,stroke:#1f5fbf
    class G,L,R db
```

| 步骤 | 在哪 | 用时 |
|---|---|---|
| ① 先查 MySQL | MySQL | 不到 1 秒 |
| ② 清旧数据 | SQLite | 瞬间 |
| ③ 采集 | 联网 → SQLite | 约 7 秒 |
| ④ 清洗 | SQLite | 不到 1 秒 |
| ⑤ 装载 | SQLite → MySQL | 约 1 秒 |
| ⑥ 估算 | MySQL、SQLite | 不到 1 秒 |

页面每 1.5 秒问一次后台走到哪了。进度不画进度条，用水位表示：从首页的水位往结果页的水位涨，采集与清洗（②③④）涨到六成，装进数仓（⑤）涨到八成多，估算（⑥）涨到九成多，进结果页时涨满。

**图上能读出什么**

- 只有 ③ 要联网，其余都在本机。
- ②④⑤ 都只动这一款：装载写约 1800 行，不再整库重写 360 万行。
- 隔天再点同一款，① 查不到今天的样本，就重走一遍，把旧样本覆盖掉。

### 5.2 先查 MySQL

点开之前要先找到这款游戏的 appid。搜索框里打名字或 appid，候选分两步出：先列数仓 `dim_game` 里名字匹配的（评测多的排前，马上出来）；再问 Steam 商店的搜索接口（`/api/storesearch`），补上数仓里还没有的（要 1～3 秒）。Steam 接口按中文名、英文名都能搜，比如打"双人成行"能找到 1426210；中文名要 Steam 上有官方中文名才搜得到。

网页拿 appid 去 MySQL 找这款今天的 `query` 样本：`dim_game` 连 `fact_sales`，条件是 `split = 'query'`、截止日是今天（UTC）。

- 找到了：直接跳到 ⑥ 画页面。
- 没找到，或者找到的是以前的：后台开一个线程跑 ②–⑤，跑完再走 ⑥。

### 5.3 清掉旧的查询数据

一款游戏只留一个 `query` 样本，截止日就是采集那天。所以采之前，先在 SQLite 里清掉这款以前查询留下的东西：

| 表 | 清什么 |
|---|---|
| `raw_query_targets` | 这款以前的查询记录，清完记一行（413150, 2026-11-28） |
| `raw_review_counts`、`raw_review_windows`、`raw_reviews` | 这款在以前查询日期下的评测数和评测抽样 |
| `raw_crawl_log` | 上面这些的采集记录，以及商店信息、价格历史、月度在线的"采过了"标记，不清就会被跳过、不重采 |

有一个例外：某个日期正好也是这款 train 或 calib 样本的截止日，那天的评测是它们的，不清。

### 5.4 采集（E）

5 路线程同时联网，每路各开一个 SQLite 连接。只有两处有先后，放在同一路里按顺序跑：评测抽样要用商店信息里的上架时间，价格历史要先把 appid 换成 ITAD 的编号。

```mermaid
flowchart TB
    S["开始采集"] --> L1 & L2 & L3 & L4 & L5
    subgraph L1["第 1 路"]
        A1["商店信息"] --> A2["评测抽样"]
    end
    subgraph L2["第 2 路"]
        B1["标签名单"]
    end
    subgraph L3["第 3 路"]
        C1["ITAD 编号"] --> C2["价格历史"]
    end
    subgraph L4["第 4 路"]
        D1["月度在线"]
    end
    subgraph L5["第 5 路"]
        E1["评测数"]
    end
    L1 & L2 & L3 & L4 & L5 --> F["5 路都完成，进入清洗"]
```

| 采什么 | 从哪 | 发几次请求 | 写进哪张表、怎么写 | Stardew 这次 |
|---|---|---|---|---|
| 商店信息 | Steam 商店 | 1 | `raw_store_items` 有就替换；`raw_store_tags` 删这款再插 | 1 行、20 个标签 |
| 标签名单 | Steam 商店 | 1 | `raw_tag_names` 整张替换（全站的标签编号和英文名） | 446 个标签 |
| ITAD 编号 | IsThereAnyDeal | 1（已有就跳过） | `raw_itad_ids` 有就替换 | 1 行 |
| 价格历史 | IsThereAnyDeal | 1 | `raw_price_history` 删这款再插，一次价格变动一行 | 121 行 |
| 月度在线 | SteamCharts | 1 | `raw_charts_monthly` 删这款再插，一个月一行 | 131 个月 |
| 评测数 | Steam 评测接口 | 15（全部、Steam 内购买、13 种语言各一次） | `raw_review_counts`，（这款, 今天, 口径）一行 | 15 行 |
| 评测抽样 | Steam 评测接口 | 5（上架到今天切成 5 段，每段抽最多 100 条） | `raw_review_windows` 记每段一共多少条，`raw_reviews` 记抽到的每条 | 5 段、500 条 |

每发完一次请求，`raw_crawl_log` 记一行结局，中断了重跑能接着来。同一个网站的请求，所有线程一起排队限速，并行不会把网站压垮。最慢的一路是评测数：15 次请求，4 路同时发。

### 5.5 清洗（T）

`python -m pipeline --appid 413150`：6 个清洗脚本依次跑，每个都只读这一款的 raw 行，cleaned 表里删掉这一款的行再写。各款游戏的清洗互不依赖，所以结果和全量重建后这一款的行完全一样（拿真实库对过 5 款，6 张 cleaned 表逐行无差异）。

```mermaid
flowchart LR
    R1["raw_store_items<br/>raw_store_tags<br/>raw_tag_names"] --> G["cleaned_games"]
    R2["raw_price_history"] --> P["cleaned_prices"]
    R3["raw_review_counts"] --> RC["cleaned_review_counts"]
    R4["raw_charts_monthly"] --> C["cleaned_charts_monthly"]
    R5["raw_reviews<br/>raw_review_windows"] --> S
    G & P & RC & C --> S["cleaned_samples<br/>一款游戏 × 一个截止日一行"]
    Q["raw_query_targets"] --> S
```

| 脚本 | 读 | 做什么 | 写 | Stardew 这次 |
|---|---|---|---|---|
| `games` | 商店信息、标签、抽到的评测 | 只留游戏，去掉 DLC、原声带；上架日取商店上架时刻、最早上架时刻、最早一条评测三者里最早的；标签按权重排好，去掉"抢先体验""免费"这类状态词，用 \| 连起来 | `cleaned_games` | 1 行：上架日 2016-02-26，20 个标签 |
| `prices` | `raw_price_history` | 把"价格变动点"变成"时间段"：每段到下一次变动为止，最后一段到采集时刻为止。只切段，不删行 | `cleaned_prices` | 121 段 |
| `review_counts` | `raw_review_counts` | 一个截止日的 15 个口径合成一行；评测数为 0 的不要 | `cleaned_review_counts` | 3 行（2018-07-01、2022-05-15、今天） |
| `charts` | `raw_charts_monthly` | 每个月的玩家小时 = 平均在线人数 × 当月天数 × 24 | `cleaned_charts_monthly` | 131 行 |
| `sales_truth` | 真值的 raw 表 | 和单款查询无关，`--appid` 时跳过 | — | — |
| `samples.build` | 上面 4 张 cleaned 表、评测抽样、查询记录 | 这一款的每个截止日算一行特征，训练、校准、查询三组走同一段代码 | `cleaned_samples` | 3 行（train、calib、query 各一） |

`cleaned_samples` 是模型唯一要读的表，Stardew 今天这一行（`query:413150:2026-11-28`）一共 32 列：

| 一类 | 列 | 怎么算 | Stardew 今天 |
|---|---|---|---|
| 身份 | `sample_id`、`appid`、`cutoff_date`、`split` | 组别、appid、截止日拼成编号 | query、2026-11-28 |
| 评测计数 | `total_reviews`、`positive_rate`、`steam_purchase_ratio`、14 列 `share_*` | 15 个口径的条数相除 | 105.4 万条评测，好评 98.5%，Steam 内购买 86.1%，英语 44.7%、简中 21.1% |
| 评测抽样 | `playtime_median_hrs`、`sample_n` | 抽到的评测写评测时玩了多久，按 5 段各自的总数加权取中位数 | 中位 54.3 小时，499 条有时长 |
| 商店信息 | `game_age_years`、`tags` | 上架日到截止日几年；标签照搬 | 上架 10.8 年 |
| 价格 | `price_at_cutoff_usd`、`avg_price_usd`、3 列 `frac_time_cut*` | 截止日前的价格段：截止日原价、按天加权的实付价、折扣不低于 25%/50%/75% 的时间占比；ITAD 记错原价的一截改用前后的原价 | 原价 14.99，平均实付 14.38，降 25% 以上的时间 9.2% |
| 在线人数 | `charts_total_hours` | 从第一条记录加到截止日前一个月的玩家小时，信号 B 用 | 约 29.9 亿小时 |
| 答案 | `truth_value` | 查询没有答案，为空 | 空 |

### 5.6 装载（L）

`python -m warehouse --appid 413150`：从 SQLite 只读这一款，按外键顺序装进 MySQL，先维度、再中心、最后挂在下面的表。

```mermaid
flowchart LR
    D["维度<br/>dim_game、dim_game_tag"] --> X["删掉被覆盖的<br/>旧 query 样本"] --> C["中心<br/>fact_sales"] --> S["汇总<br/>3 张 _summary"] --> M["明细<br/>价格、在线、评测"]
```

先删旧样本：MySQL 里这款原来的 `query` 样本（比如 11-27 那个），按外键顺序删掉它的评测（`fact_review`）、3 张汇总、`fact_estimate`，最后删 `fact_sales` 里那一行。反馈挂在游戏上，不删。

| 表 | 来源 | 怎么写 | Stardew 这次 |
|---|---|---|---|
| `dim_game` | `cleaned_games` | 有就更新、没有就插入 | 1 行 |
| `dim_game_tag` | `cleaned_games.tags` 按 \| 拆开 | 删这一款再插 | 20 行 |
| `fact_sales` | `cleaned_samples` | 有就更新、没有就插入；`estimate` 不动，SQLite 里真值为空时不覆盖 MySQL 里已有的真值 | 3 行 |
| `fact_review_summary` | `cleaned_samples` | 有就更新、没有就插入 | 3 行 |
| `fact_language_summary` | `cleaned_samples` 的 14 列语言占比转成 14 行 | 同上 | 42 行 |
| `fact_price_summary` | `cleaned_samples` | 同上 | 3 行 |
| `fact_price_history` | `cleaned_prices` | 删这一款再插；同一时刻两段的留原价高的，最后一段标成当前段 | 121 行 |
| `fact_players_monthly` | `cleaned_charts_monthly` | 删这一款再插 | 131 行 |
| `fact_review` | `raw_reviews` | 删这一款再插，只装样本里那些截止日抽到的 | 1500 行 |

- **一张表一个事务**：写完才提交，出错就回滚，这张表保持上一次的样子。
- **每张表在 `etl_log` 记一行**：读了几行、写了几行、丢了几行、为什么丢。这次 9 张表共读 1824 行、写 1824 行、丢 0 行。
- **不重建视图、不统计行数**：视图是现查的，新样本写进来自然就带上了。

### 5.7 估算和写回

装完以后，网页再查一次 MySQL，这回找到了今天的样本：

1. **读数据**：从 MySQL 读这款的游戏名、标签、中心表、两张汇总、价格历史、月度在线，画历史页；模型要的 32 列从 SQLite 的 `cleaned_samples` 读（数仓里只装了分析和展示要的列）。
2. **套冻结模型**：信号 A（树模型按特征估出的 k）和信号 B（在线总小时 ÷ 人均时长 ÷ 评测数）按评测数所在的档加权融合成 k，估计销量 = 评测数 × k。Stardew：105.4 万条评测 × k 56.7 ≈ **5976 万份**，80% 区间 3554 万～1.02 亿份，置信"高"。
3. **写回数仓**：第一次打开时，在一个事务里把估计值写进 `fact_sales.estimate`，把区间、置信标签、两路信号写进 `fact_estimate`。

写进 `fact_sales` 以后，`v_market` 现查就带上了它，不用重新装载：FineBI 刷新就能看到这款；网页市场看板在后台重算一遍（约 1 分钟），算完再打开就能看到。

**结论**：点一次查询，就是一次只针对一款游戏的 ETL：采集只联网采这一款，清洗只重算这一款，装载只写这一款。整趟约 10 秒；最早三步都是整库重跑，要 4.5 分钟。

## 6. 反馈审核

网页上谁都能写反馈，写进 `fact_feedback` 时状态是"待核实"。数要有人核对过才能当真值用，所以审核交给管理员：右上角钥匙登录（只有一个管理员，密码在 `.env`），登录后首页往上推，水位升到顶，水下是审核表，一行一条反馈，可以采纳或驳回。

```mermaid
flowchart LR
    W[网页反馈] -- 待核实 --> FB[(fact_feedback)]
    A[管理员] -- 采纳 / 驳回 --> FB
    FB -- 采纳且带真值：同一事务 --> FS[(fact_sales<br/>truth_value)]
    FS --> V[v_market<br/>预测值换成真值]
    FB -- 提交后回流 --> R[(SQLite<br/>raw_truth_manual)]
    FB -- 提交后回流 --> CSV[手填真值表<br/>sales_truth_manual.csv]
    R & CSV -. 记一行 .-> L[(etl_log)]
```

采纳一条带真值的反馈分三步：

1. **MySQL 一个事务**：反馈改成"采纳"；`fact_sales` 里这款游戏在报告日期那天恰好有一行，就把真值写进去。报告日期等于 `query` 样本的截止日时，这一行就是 `query` 样本；不等于就不去改 `query` 样本，免得旧销量配上新的评测数。两处一起提交，出错一起回滚。
2. **回流**：写进 SQLite 的 `raw_truth_manual`（同一款同一天替换），同时同步到 `data/source/sales_truth_manual.csv`（先写临时文件再改名）。不同步 CSV 的话，下次按 CSV 重新导入手填表会把它冲掉。重跑清洗时，这个真值就作为校准样本进来。
3. **记日志**：回流成功、失败都在 `etl_log` 记一行。

只给偏高、偏低这种评价、没给数的反馈，采纳只改状态。

**验证**：用 Terraria 试过一遍。提交一条"偏低，实测 6000 万"，采纳后 `fact_sales` 这款 `query` 样本的真值变成 6000 万，`v_market` 里它从"预测值"变成"真值"（估算 7554 万），SQLite、CSV 各多一行，`etl_log` 记"反馈 #2 回流：105600 2026-11-28 60000000 份"。试完撤掉了。

**结论**：反馈从网页进 MySQL，审核后再流回 SQLite，下一轮清洗、装载又回到数仓，数据流上的回路闭合了。
