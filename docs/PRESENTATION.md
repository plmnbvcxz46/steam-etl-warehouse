# 讲解思路

做答辩 PPT、视频和讲稿时用的底稿。预测部分（原项目）的讲解稿见 [archive/PRESENTATION.md](archive/PRESENTATION.md)，设计细节见 [DEVELOPMENT.md](DEVELOPMENT.md)。

结构图用 Mermaid 直接写在文中，GitHub 和 PyCharm 的 Markdown 预览都能显示（PyCharm 要在 Markdown 设置里打开 Mermaid）；做 PPT 时导出成图片。FineBI 的数据图先用文字描述，看板做好后插截图。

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
    W[网页] -- 查一款游戏：先查 --> M
    W -- MySQL 里没有 --> Q[单款查询<br/>现场采、清洗、套冻结模型]
    Q <-->|采进、清洗| S
    Q -- 预测结果 --> M
    W -- 写反馈 --> M
    M -- 校验通过：写回真值 --> S
```

**图上能读出什么**

1. 装载：从 SQLite 取出事实表，装进 MySQL。
2. 分析：FineBI 读 MySQL 画图。
3. 预测：网页上查一款游戏，先查 MySQL；没有，就走原项目的单款查询（现场把这一款采进 SQLite、清洗、套冻结模型），预测结果写进 MySQL。
4. 反馈：网页上写反馈，存进 MySQL。校验通过后，MySQL 里更新这次预测的真值，并把这条预测标记为真值，再写回 SQLite。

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
        PL["fact_play_summary<br/>在线总小时、时长中位数"]
        W --> S & R & LG & P & PL
    end
    subgraph B["维度和明细"]
        CG["cleaned_games"] --> G["dim_game<br/>游戏名、上架日"] & T["dim_game_tag<br/>一款游戏 × 一个标签"]
        CP["cleaned_prices"] --> PH["fact_price_history<br/>一段价格（拉链表）"]
        CC["cleaned_charts_monthly"] --> PM["fact_players_monthly<br/>一款游戏 × 一个月"]
        CR["raw_reviews"] --> RV["fact_review<br/>抽到的一条评测"]
    end
    subgraph C["预测和反馈，网页写入"]
        WEB["网页"] --> E["fact_estimate<br/>一次预测：区间、置信标签"] & FB["fact_feedback<br/>一条反馈：偏高偏低、用户给的真值"]
    end
    A ~~~ B ~~~ C
    classDef src fill:#eeeeee,stroke:#999999,color:#555555
    classDef sales fill:#d8f0d8,stroke:#3a7a3a
    class W,CG,CP,CC,CR,WEB src
    class S sales
```

灰色是来源，其余是 MySQL 里的表，字段见 [DEVELOPMENT.md](DEVELOPMENT.md) 第 3 节。

**图上能读出什么**

- 中心表 `fact_sales` 一行是一款游戏某天的销量，真值和预测值都在这里。
- 4 张汇总表（评测、语言、价格、游玩）以 `_summary` 结尾，用 `sample_id` 连回中心表。
- 2 张维度表（游戏、标签）和 3 张明细表（价格历史、月度在线、抽到的评测）用 `appid` 连到游戏。
- 预测和反馈由网页写入：每预测一次，多一个 `query` 样本。
- 一共 12 张表、约 370 万行；ETL 日志表另算。

## 3. MySQL

讲数仓在 MySQL 里怎么落：建表、装载、给 FineBI 用的视图。建表和装载还没做。

视图现在每张图先配一个，一共 8 个，以后再整合。SQL 还没在 MySQL 里跑过，下面各节的行数是在 SQLite 上按同样的规则算的。

| 视图 | 给哪张图 | 一行是 | 查哪些表 |
|---|---|---|---|
| `v_market` | 图 1，也是其他视图的起点 | 一款游戏 | `fact_sales` |
| `v_price` | 图 2 | 一款游戏 | `v_market`、`fact_price_summary` |
| `v_tag` | 图 3 | 一款游戏的一个标签 | `v_market`、`dim_game_tag` |
| `v_discount` | 图 4 | 一款打过折的付费游戏 | `v_market`、`fact_price_history`、`fact_sales`、`fact_price_summary` |
| `v_release` | 图 5 上半张 | 一款游戏 | `v_market`、`dim_game`、`fact_sales` |
| `v_season` | 图 5 下半张 | 一年里的一个月 | `fact_players_monthly`、`dim_game` |
| `v_playtime` | 图 6 | 一款游戏 | `v_market`、`fact_review` |
| `v_language` | 图 7 | 一款游戏的一种语言的一个标签 | `v_market`、`fact_language_summary`、`dim_game_tag` |

12 张表里用到 8 张。没用的 4 张：`fact_estimate`、`fact_feedback` 是网页写入的预测和反馈，不属于市场分析；`fact_play_summary` 是建模的原料，图 6 改从评测明细现算；`fact_review_summary` 里的好评率、Steam 内购买占比规律不干净，没画。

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
| `sample_id`、`appid`、`split`、`cutoff_date` | 从 `fact_sales` 原样带过来 |
| `sales` | 销量：有真值用真值，没有用预测值 |
| `sales_source` | 这一行是真值还是预测值 |
| `sales_tier` | 档位名，如"1 万以下" |
| `sales_tier_no` | 档位序号 1–6，FineBI 默认按文字排序，靠它排对 |

```sql
CREATE VIEW v_market AS
SELECT sample_id, appid, split, cutoff_date, sales,
       IF(truth_value IS NOT NULL, '真值', '预测值') AS sales_source,
       CASE WHEN sales < 10000   THEN '1 万以下'
            WHEN sales < 50000   THEN '1–5 万'
            WHEN sales < 100000  THEN '5–10 万'
            WHEN sales < 500000  THEN '10–50 万'
            WHEN sales < 1000000 THEN '50–100 万'
            ELSE '100 万以上' END AS sales_tier,
       CASE WHEN sales < 10000   THEN 1
            WHEN sales < 50000   THEN 2
            WHEN sales < 100000  THEN 3
            WHEN sales < 500000  THEN 4
            WHEN sales < 1000000 THEN 5
            ELSE 6 END AS sales_tier_no
FROM (
    SELECT s.*, COALESCE(truth_value, estimate) AS sales,
           ROW_NUMBER() OVER (PARTITION BY appid
                              ORDER BY cutoff_date DESC) AS rn
    FROM fact_sales s
    WHERE truth_value IS NOT NULL OR estimate IS NOT NULL
) t
WHERE rn = 1;
```

现在 11801 行，全是真值：网页还没把预测值写进来。

### 3.2 视图 v_price

给图 2 用。在 `v_market` 上连 `fact_price_summary`，取截止日原价，再贴上价格档。

还是一款游戏一行，不在视图里按档算好：中位数、玩家总数、款数都交给 FineBI 分组汇总。MySQL 没有求中位数的函数，在视图里算要绕一大圈；一款一行也方便以后按档再筛，比如只看真值。

| 列 | 是什么 |
|---|---|
| `sample_id`、`appid`、`sales`、`sales_source` | 从 `v_market` 带过来 |
| `price` | 截止日原价，免费为 0 |
| `price_tier` | 价格档名，如"$10–20" |
| `price_tier_no` | 价格档序号 1–7，排序用，也用它把免费单独染色 |

```sql
CREATE VIEW v_price AS
SELECT m.sample_id, m.appid, m.sales, m.sales_source,
       p.price_at_cutoff_usd AS price,
       CASE WHEN p.price_at_cutoff_usd = 0  THEN '免费'
            WHEN p.price_at_cutoff_usd < 5  THEN '<$5'
            WHEN p.price_at_cutoff_usd < 10 THEN '$5–10'
            WHEN p.price_at_cutoff_usd < 20 THEN '$10–20'
            WHEN p.price_at_cutoff_usd < 40 THEN '$20–40'
            WHEN p.price_at_cutoff_usd < 59 THEN '$40–60'
            ELSE '$60+' END AS price_tier,
       CASE WHEN p.price_at_cutoff_usd = 0  THEN 1
            WHEN p.price_at_cutoff_usd < 5  THEN 2
            WHEN p.price_at_cutoff_usd < 10 THEN 3
            WHEN p.price_at_cutoff_usd < 20 THEN 4
            WHEN p.price_at_cutoff_usd < 40 THEN 5
            WHEN p.price_at_cutoff_usd < 59 THEN 6
            ELSE 7 END AS price_tier_no
FROM v_market m
JOIN fact_price_summary p ON p.sample_id = m.sample_id
WHERE p.price_at_cutoff_usd IS NOT NULL;
```

现在 11739 行。查不到截止日原价的 62 款不进来。

### 3.3 视图 v_tag

给图 3 用。在 `v_market` 上连 `dim_game_tag`，一款游戏取按权重排在前 5 的标签，一个标签一行。

一款游戏会算进好几个标签。矩形树图的格子要拼成整个市场，所以多一列 `sales_share`：把这款游戏的玩家平分给它的几个标签，大多是 5 个，有 2390 款不到 5 个。按标签把 `sales_share` 加起来，所有标签合计就是整个市场。中位数仍然用完整的 `sales` 算。

| 列 | 是什么 |
|---|---|
| `sample_id`、`appid`、`sales`、`sales_source` | 从 `v_market` 带过来 |
| `tag_name` | 标签名 |
| `tag_rank` | 这个标签在这款游戏里按权重排第几，1–5 |
| `sales_share` | `sales` ÷ 这款游戏取到的标签数 |

```sql
CREATE VIEW v_tag AS
SELECT m.sample_id, m.appid, m.sales, m.sales_source,
       t.tag_name, t.tag_rank,
       m.sales / COUNT(*) OVER (PARTITION BY m.appid) AS sales_share
FROM v_market m
JOIN dim_game_tag t ON t.appid = m.appid
WHERE t.tag_rank <= 5;
```

`COUNT(*) OVER` 在 `WHERE` 之后算，数的就是这款游戏留下来的标签数。现在 54669 行、399 个标签；有 2 款游戏没有标签，不进来。

### 3.4 视图 v_discount

给图 4 用。一款付费游戏一行，从价格历史 `fact_price_history` 里算出截止日前它是怎么打折的：

- **一年打几次折**：价格历史是一段一段的，用 `LAG` 看上一段，从不打折变成打折算一次，再除以截止日前有价格记录的年数，不足半年按半年算。
- **打折时平均降价多少**：只看打折的那几段，按每段的天数加权平均。跨过截止日的那一段只算到截止日。

再连 `fact_sales` 带上上架年数，连 `fact_price_summary` 只留截止日原价大于 0 的付费游戏。从没打过折的游戏没有平均降价，不进来。"只看上架 2–6 年"放在 FineBI 里过滤，不写死在视图里。

| 列 | 是什么 |
|---|---|
| `sample_id`、`appid`、`sales`、`sales_source` | 从 `v_market` 带过来 |
| `game_age_years` | 截止日时上架几年，FineBI 用它过滤 |
| `discounts_per_year` | 一年打几次折 |
| `avg_cut` | 打折时平均降价多少，单位 % |
| `freq_tier`、`freq_tier_no` | 次数档：一年不到 2 次、2–4 次、4–8 次、8 次以上 |
| `cut_tier`、`cut_tier_no` | 降价档：30% 以内、31–50%、51–75%、75% 以上 |

```sql
CREATE VIEW v_discount AS
WITH seg AS (
    SELECT m.sample_id, m.cutoff_date, h.started_at, h.cut,
           TIMESTAMPDIFF(SECOND, h.started_at,
               LEAST(COALESCE(h.ended_at, m.cutoff_date), m.cutoff_date)) / 86400 AS days,
           LAG(h.cut, 1, 0) OVER (PARTITION BY m.sample_id
                                  ORDER BY h.started_at) AS prev_cut
    FROM v_market m
    JOIN fact_price_history h
      ON h.appid = m.appid AND h.started_at < m.cutoff_date
),
per_game AS (
    SELECT sample_id,
           SUM(cut > 0 AND prev_cut = 0)
             / GREATEST(DATEDIFF(MAX(cutoff_date), MIN(started_at)) / 365, 0.5)
             AS discounts_per_year,
           SUM(IF(cut > 0, cut * days, 0)) / NULLIF(SUM(IF(cut > 0, days, 0)), 0)
             AS avg_cut
    FROM seg
    GROUP BY sample_id
)
SELECT m.sample_id, m.appid, m.sales, m.sales_source, s.game_age_years,
       d.discounts_per_year, d.avg_cut,
       CASE WHEN d.discounts_per_year < 2 THEN '一年不到 2 次'
            WHEN d.discounts_per_year < 4 THEN '2–4 次'
            WHEN d.discounts_per_year < 8 THEN '4–8 次'
            ELSE '8 次以上' END AS freq_tier,
       CASE WHEN d.discounts_per_year < 2 THEN 1
            WHEN d.discounts_per_year < 4 THEN 2
            WHEN d.discounts_per_year < 8 THEN 3
            ELSE 4 END AS freq_tier_no,
       CASE WHEN d.avg_cut <= 30 THEN '30% 以内'
            WHEN d.avg_cut <= 50 THEN '31–50%'
            WHEN d.avg_cut <= 75 THEN '51–75%'
            ELSE '75% 以上' END AS cut_tier,
       CASE WHEN d.avg_cut <= 30 THEN 1
            WHEN d.avg_cut <= 50 THEN 2
            WHEN d.avg_cut <= 75 THEN 3
            ELSE 4 END AS cut_tier_no
FROM v_market m
JOIN per_game d           ON d.sample_id = m.sample_id
JOIN fact_sales s         ON s.sample_id = m.sample_id
JOIN fact_price_summary p ON p.sample_id = m.sample_id
WHERE p.price_at_cutoff_usd > 0 AND d.avg_cut IS NOT NULL;
```

`LAG` 的默认值给 0，所以上架第一段就在打折，也就是首发折扣，算一次。现在约 1.07 万行，上架 2–6 年的 4012 款。

### 3.5 视图 v_release

给图 5 上半张用。在 `v_market` 上连 `dim_game` 取上架日，只留月份；再连 `fact_sales` 带上上架年数。免费游戏也在里面，"只看上架 2–6 年"放在 FineBI 里过滤。

| 列 | 是什么 |
|---|---|
| `sample_id`、`appid`、`sales`、`sales_source` | 从 `v_market` 带过来 |
| `release_month` | 上架月份 1–12，本身就是数字，FineBI 直接按它排序 |
| `game_age_years` | 截止日时上架几年，FineBI 用它过滤 |

```sql
CREATE VIEW v_release AS
SELECT m.sample_id, m.appid, m.sales, m.sales_source,
       MONTH(g.release_date) AS release_month,
       s.game_age_years
FROM v_market m
JOIN dim_game g   ON g.appid = m.appid
JOIN fact_sales s ON s.sample_id = m.sample_id
WHERE g.release_date IS NOT NULL;
```

现在 11801 行，每款游戏都有上架日；上架 2–6 年的 4283 款。

### 3.6 视图 v_season

给图 5 下半张用。从 `fact_players_monthly` 算玩家一年里哪几个月在线多、哪几个月少，一行是某一年的某个月：

- **只算老游戏**：只取当年 1 月 1 日时已经上架满 2 年的游戏。新游戏刚上架那几个月人最多，算进来会把它上架的月份抬高。
- **和当年比**：同一年里，把这些游戏每个月的平均在线人数加起来，再除以当年 12 个月的平均。Steam 一年比一年人多，和当年比才能把各年放在一起。
- **只留整年**：12 个月都有数据的年份才留下，现在是 2013–2025 年。各年取平均交给 FineBI。

| 列 | 是什么 |
|---|---|
| `yr`、`mon` | 年、月 |
| `players` | 这个月这些游戏的平均在线人数加起来 |
| `vs_year_avg` | 比当年月平均多多少，0.06 就是多 6%，负数是少 |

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
SELECT yr, mon, players,
       players / AVG(players) OVER (PARTITION BY yr) - 1 AS vs_year_avg
FROM monthly
WHERE yr IN (SELECT yr FROM monthly GROUP BY yr HAVING COUNT(*) = 12);
```

`month` 和源表一样存成"2018-07"这样的文字。`MAKEDATE(年, 1)` 是那一年的 1 月 1 日，上架日早于两年前的 1 月 1 日，就是当年年初已经满 2 年。现在 156 行，13 年 × 12 个月。

### 3.7 视图 v_playtime

给图 6 用。一款游戏一行，从评测明细 `fact_review` 现算：这款游戏的评测者写评测时已经玩了几小时，取中位数。

`fact_play_summary` 里本来就有一列时长中位数，但那是建模用的加权中位数：评测按截止日前的五段时间抽，每段最多 100 条，各段一共有多少条不一样，所以按段加权。每段的评测总数没装进数仓，视图里算不出同样的数。视图就在明细上算普通中位数，和加权的相关系数 0.98，92% 的游戏相差不到 20%，按档画出来几乎一样。

MySQL 没有求中位数的函数，用窗口函数算：

1. `v_market` 用 `appid` 和 `cutoff_date` 连 `fact_review`，取这款游戏在这个截止日抽到的、有时长的评测。
2. 每款游戏按时长从小到大编号，`ROW_NUMBER`；同时数出一共几条，`COUNT(*) OVER`。
3. 只留编号在正中间的那一条；条数是偶数时留中间两条，取平均。

| 列 | 是什么 |
|---|---|
| `sample_id`、`appid`、`sales`、`sales_source` | 从 `v_market` 带过来 |
| `review_n` | 有时长的评测条数，FineBI 用它过滤 |
| `playtime_hrs` | 写评测时游玩小时的中位数 |
| `playtime_tier` | 时长档名，如"2–5 小时" |
| `playtime_tier_no` | 时长档序号 1–7，排序用 |

```sql
CREATE VIEW v_playtime AS
WITH r AS (
    SELECT m.sample_id, m.appid, m.sales, m.sales_source,
           f.playtime_at_review_min / 60 AS hrs,
           ROW_NUMBER() OVER (PARTITION BY m.sample_id
                              ORDER BY f.playtime_at_review_min) AS rn,
           COUNT(*) OVER (PARTITION BY m.sample_id) AS review_n
    FROM v_market m
    JOIN fact_review f
      ON f.appid = m.appid AND f.cutoff_date = m.cutoff_date
    WHERE f.playtime_at_review_min IS NOT NULL
),
per_game AS (
    SELECT sample_id, appid, sales, sales_source, review_n,
           AVG(hrs) AS playtime_hrs
    FROM r
    WHERE rn IN (FLOOR((review_n + 1) / 2), CEIL((review_n + 1) / 2))
    GROUP BY sample_id, appid, sales, sales_source, review_n
)
SELECT sample_id, appid, sales, sales_source, review_n, playtime_hrs,
       CASE WHEN playtime_hrs < 1  THEN '不到 1 小时'
            WHEN playtime_hrs < 2  THEN '1–2 小时'
            WHEN playtime_hrs < 5  THEN '2–5 小时'
            WHEN playtime_hrs < 10 THEN '5–10 小时'
            WHEN playtime_hrs < 20 THEN '10–20 小时'
            WHEN playtime_hrs < 50 THEN '20–50 小时'
            ELSE '50 小时以上' END AS playtime_tier,
       CASE WHEN playtime_hrs < 1  THEN 1
            WHEN playtime_hrs < 2  THEN 2
            WHEN playtime_hrs < 5  THEN 3
            WHEN playtime_hrs < 10 THEN 4
            WHEN playtime_hrs < 20 THEN 5
            WHEN playtime_hrs < 50 THEN 6
            ELSE 7 END AS playtime_tier_no
FROM per_game;
```

条数是奇数时，`(review_n + 1) / 2` 正好是整数，向下、向上取整都是它，留一条；是偶数时，比如 4 条，得 2.5，留第 2、3 条。现在 11800 行：市场里有 1 款一条带时长的评测都没有。评测至少 20 条的 8262 款。这个视图每次要扫一遍 `fact_review`，FineBI 刷新嫌慢的话，改用抽取模式，先把数据拉进 FineBI 自己的缓存。

### 3.8 视图 v_language

给图 7 用。一行是一款游戏 × 一种语言 × 一个标签：在 `v_market` 上连 `fact_language_summary`，一款游戏 14 种语言 14 行；再连 `dim_game_tag`，只取前 5 个标签。

图上要的是"偏好倍数"：这类游戏的玩家里这门语言占多少，除以这门语言在全市场占多少。分子交给 FineBI 按标签、语言分组算；分母是全市场的数，不能在连了标签以后算，否则标签多的游戏会被多算几遍，所以在视图里先单独算好，放进 `market_share` 一列。

| 列 | 是什么 |
|---|---|
| `sample_id`、`appid`、`sales`、`sales_source` | 从 `v_market` 带过来 |
| `lang_code`、`lang_name` | 语言代码和中文名，如 `schinese`、"简体中文" |
| `share` | 这款游戏的评测里，这种语言占多少 |
| `lang_sales` | `sales × share`，这款游戏大约有多少这种语言的玩家 |
| `market_share` | 这种语言在全市场占多少，按玩家加权 |
| `tag_name`、`tag_rank` | 标签和它排第几，1–5 |

```sql
CREATE VIEW v_language AS
WITH lang AS (
    SELECT m.sample_id, m.appid, m.sales, m.sales_source,
           l.lang_code, l.lang_name, l.share,
           m.sales * l.share AS lang_sales
    FROM v_market m
    JOIN fact_language_summary l ON l.sample_id = m.sample_id
),
lang_market AS (
    SELECT lang_code, SUM(lang_sales) / SUM(sales) AS market_share
    FROM lang
    GROUP BY lang_code
)
SELECT g.sample_id, g.appid, g.sales, g.sales_source,
       g.lang_code, g.lang_name, g.share, g.lang_sales, k.market_share,
       t.tag_name, t.tag_rank
FROM lang g
JOIN lang_market k  ON k.lang_code = g.lang_code
JOIN dim_game_tag t ON t.appid = g.appid
WHERE t.tag_rank <= 5;
```

FineBI 里的偏好倍数是 `SUM(lang_sales) / SUM(sales) / AVG(market_share)`。现在约 76.5 万行：`v_tag` 的 54669 行，每行再乘 14 种语言。

## 4. FineBI

FineBI 读 MySQL 里的视图，画销量和各个维度的关系、分布。一共 7 张图：4.1 讲市场全貌，其余每张回答开发者要做的一个决定。

| 图 | 问的是 | 图形 |
|---|---|---|
| 4.1 销量分档 | 市场长什么样 | 百分比堆积条形图 |
| 4.2 价格档 | 定什么价 | 气泡图 |
| 4.3 标签 | 做什么类型 | 矩形树图 |
| 4.4 打折 | 上架后怎么打折 | 热力图 |
| 4.5 上架月份 | 几月上架 | 上下两张柱状图 |
| 4.6 游玩时长 | 做多耐玩 | 柱状图 |
| 4.7 语言 | 先做哪种语言 | 热力图 |

**口径**：所有游戏合在一起当作整个市场，不区分截止日。市场里既有真值，也有网页预测出来的预测值；预测值经反馈核实后换成真值。这些数来自不同日期，单看某一款会有偏差；但项目在运行：新游戏写进样本、网页反馈采纳的真值，都会让市场越来越大、真值越来越多，看板会逐渐被校准。

### 4.1 销量分档

```mermaid
%%{init: {"xyChart": {"width": 700, "height": 280}, "themeVariables": {"xyChart": {"plotColorPalette": "#042C53, #0C447C, #185FA5, #378ADD, #85B7EB, #B5D4F4"}}}}%%
xychart-beta horizontal
    title "六个销量档各占多少游戏、多少玩家"
    x-axis ["游戏数", "玩家数"]
    y-axis "占比（%）" 0 --> 100
    bar [100, 100]
    bar [97.1, 31.3]
    bar [95.0, 21.4]
    bar [85.0, 7.1]
    bar [78.6, 4.1]
    bar [58.8, 0.9]
```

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

图：FineBI 截图，到时候插入。

气泡图，读视图 `v_price`（3.2）。一个泡是一个价格档：横轴是每款销量的中位数，代表一款游戏的竞争力，用对数刻度；纵轴是这一档所有游戏的玩家加起来，代表市场；泡的大小是游戏数，鼠标移上去显示款数。免费单独用橙色，其余是蓝色。

| 档 | 游戏数 | 每款销量中位数 | 玩家总数 |
|---|---|---|---|
| 免费 | 656 | 4.6 万 | 3.06 亿 |
| <$5 | 4550 | 2196 | 1.41 亿 |
| $5–10 | 3364 | 4455 | 2.89 亿 |
| $10–20 | 2402 | 1.2 万 | 6.48 亿 |
| $20–40 | 628 | 4.1 万 | 3.20 亿 |
| $40–60 | 71 | 10.2 万 | 0.17 亿 |
| $60+ | 68 | 24.6 万 | 0.67 亿 |

按截止日原价分档。Steam 的标价都以 .99 结尾，3A 的标准价是 59.99，所以 $40–60 和 $60+ 的线划在 59。现在的截止日都在 2018 年，那时 3A 还是 59.99；以后 69.99 的新游戏进来，也落在 $60+。

**图上能读出什么**

- 付费档从 <$5 到 $10–20，泡往右上走：单款越来越能卖，整档的市场也越来越大。$10–20 的市场最大，6.48 亿玩家。
- 过了 $20，泡往右下走：单款还在变强，$60+ 的中位数到了 24.6 万，但游戏少，市场不到 1 亿。
- <$5 的泡最大：4550 款挤在一起，单款最弱。
- 免费的真值是玩家数，不是销量。领一份不花钱，门槛低，所以不能拿它和付费档直接比，只说明不收钱能拉到多少人。

**结论**：要大市场，看 $10–20；单款最能卖的是 $60+。但贵的卖得多，是因为 3A 本来就是大厂大作，体量大才定得起这个价，不是涨价能多卖。

$40–60 和 $60+ 各只有七十款左右，中位数会受个别游戏影响。TF2 实际是免费游戏，但 ITAD 把它 2018 年的价格记成 19.99，现在算在 $10–20 里。

### 4.3 标签

图：FineBI 截图，到时候插入。

矩形树图，读视图 `v_tag`（3.3）。一个格子是一个标签，每款游戏取前 5 个标签。格子的面积是玩家数，一款游戏的玩家平分给它的几个标签，所有格子拼起来就是整个市场；颜色是每款销量的中位数，越深单款越能卖；鼠标移上去显示款数。399 个标签全部画出，FineBI 里可以加"前 N 个"过滤只看大标签，但截掉的部分不会并成"其他"，格子就拼不满市场了。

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

图：FineBI 截图，到时候插入。

热力图，读视图 `v_discount`（3.4）。只看上架 2–6 年的付费游戏，在 FineBI 里过滤：太新的还没来得及打折。行是一年打几次折，列是打折时平均降价多少，格子的颜色是每款销量的中位数，越深越能卖；鼠标移上去显示款数。

| 一年打几次 \ 平均降价 | 30% 以内 | 31–50% | 51–75% | 75% 以上 | 整行 |
|---|---|---|---|---|---|
| 不到 2 次 | 1768 | 3481 | 3379 | 3.1 万 | 3144 |
| 2–4 次 | 5551 | 9048 | 1.3 万 | 1.2 万 | 1.1 万 |
| 4–8 次 | 9041 | 1.7 万 | 3.2 万 | 2.6 万 | 2.5 万 |
| 8 次以上 | 4.0 万 | 2.4 万 | 3.7 万 | 8.5 万 | 4.0 万 |
| 整列 | 5886 | 1.2 万 | 2.6 万 | 3.9 万 | |

格子里是每款销量的中位数，一共 4012 款。款数最多的是"4–8 次、降 51–75%"，1378 款；最少的"不到 2 次、降 75% 以上"只有 6 款。

**图上能读出什么**

- 几乎都打折：上架 2–6 年的付费游戏 4057 款，只有 45 款从没打过折。所以问题不是打不打，是怎么打。
- 打得勤影响最大：一年不到 2 次的中位数 3144，8 次以上 4 万，差 13 倍。一年 4–8 次差不多就是每次 Steam 季节大促都参加。
- 打得深影响第二：平均降价 30% 以内的中位数 5886，降 51–75% 的 2.6 万。但在最常见的一年 4–8 次里，降 75% 以上的 2.6 万反而不如降 51–75% 的 3.2 万。
- 最主流的打法是一年 4–8 次、降 51–75%，占三分之一。

**结论**：卖得好的游戏，靠的是跟着大促勤打折、降到半价左右，不是一味往深里砍。

这不全是打折带来销量：卖得好的游戏，发行商也更有动力参加每一次活动；一年打不到 2 次的，很多是开发者已经不怎么经营了。首发一周内打折的中位数 1.29 万，不打的 1.09 万，差别不大，所以没画。款数很少的格子不可靠，要看悬停里的款数。

### 4.5 上架月份

图：FineBI 截图，到时候插入。

上下两张柱状图，共用月份横轴，各用各的纵轴。

- 上面读视图 `v_release`（3.5）：按上架月份分组，柱高是每款销量的中位数。只看上架 2–6 年的游戏，在 FineBI 里过滤；鼠标移上去显示款数和玩家合计。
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

图：FineBI 截图，到时候插入。

柱状图，读视图 `v_playtime`（3.7）。横轴是评测者写评测时已经玩了几小时，取这款游戏的中位数，分七档；柱高是每款销量的中位数，从几千到上百万，纵轴用对数刻度；鼠标移上去显示款数和玩家合计。只看评测至少 20 条的游戏，在 FineBI 里过滤：评测太少，时长的中位数靠不住。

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

图：FineBI 截图，到时候插入。

热力图，读视图 `v_language`（3.8）。行是标签，列是语言，格子里是偏好倍数：这类游戏的玩家里这门语言占多少，除以这门语言在全市场占多少。1 是和平常一样；大于 1 偏蓝，这门语言的玩家偏爱这类游戏；小于 1 偏橙，不太玩。鼠标移上去显示款数和占比。

在 FineBI 里过滤三样：
- 只留至少 150 款游戏的标签，按 `appid` 去重计数，共 65 个；截图里放差别最明显的 18 个。
- 去掉 Sexual Content、Nudity 两个成人内容标签。
- 语言放 11 种，去掉"其他"和太少的繁中、拉美西语。

各语言在全市场的占比，按玩家加权：

| 英语 | 俄语 | 简中 | 西语 | 巴葡 | 德语 | 法语 | 波兰 | 土耳其 | 韩语 | 日语 |
|---|---|---|---|---|---|---|---|---|---|---|
| 51.2% | 12.4% | 7.8% | 4.4% | 4.2% | 3.9% | 3.2% | 2.4% | 2.2% | 1.7% | 0.6% |

图上这 18 类里，各语言最偏爱和最不玩的：

| 语言 | 最偏爱 | 最不玩 |
|---|---|---|
| 英语 | 都在 1 附近，它本身就是半个市场 | |
| 俄语 | 暴力 1.6、FPS 1.2、恐怖 1.2 | 休闲放松 0.5 |
| 简中 | 视觉小说 2.8、动漫 2.4、休闲放松 1.9、生存 1.7 | 赛车 0.5、MMO 0.5 |
| 西语 | 僵尸 1.5、平台跳跃 1.3 | 视觉小说 0.5 |
| 巴葡 | MMO 1.6、赛车 1.5、休闲放松 1.5 | 视觉小说 0.4 |
| 德语 | 经营 1.7、即时战略 1.6、模拟 1.5、策略 1.3 | 视觉小说 0.4 |
| 法语 | 赛车 1.5、体育 1.4、即时战略 1.3 | 视觉小说 0.4 |
| 波兰 | FPS 1.3、MMO 1.3 | 视觉小说 0.3 |
| 土耳其 | 赛车 1.5、体育 1.4 | 视觉小说 0.1 |
| 韩语 | 休闲放松 2.1、肉鸽 2.0 | 体育 0.4、赛车 0.4 |
| 日语 | 动漫 2.5、解谜 1.8、视觉小说 1.7 | 即时战略 0.6、MMO 0.6 |

**图上能读出什么**

- 每种语言口味很鲜明：中文玩家偏爱视觉小说和二次元，俄语偏爱暴力射击，德语偏爱经营和策略，法语、土耳其、巴葡偏爱赛车和体育，韩语偏爱休闲和肉鸽。
- 视觉小说两极分化最厉害：中文 2.8 倍、日语 1.7 倍，欧洲各语言都只有平常的一半不到。
- 英语哪一类都在 1 附近：它占了半个市场，本身就是平均。

**结论**：做什么类型的游戏，就优先做对应语言的本地化。做经营、策略先做德语，做视觉小说、二次元先做中文，做赛车、体育先做法语和土耳其语。

评测用什么语言，不等于玩家买的是哪个版本；没做某种语言的游戏，本来就少有那门语言的玩家，因果分不清。按玩家加权，大作影响大：生存类的中文占比主要来自几款大作。日语只占 0.6%、韩语 1.7%，这两列现在会抖，样本多了会稳。
