-- 给 FineBI 的 8 个视图，每张图配一个。设计和逐个讲解见 docs/PRESENTATION.md 第 3 节，SQL 和那里一致。
-- 用 CREATE OR REPLACE：重跑时直接替换。v_market 是其他视图的起点，排在最前。

CREATE OR REPLACE VIEW v_market AS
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

CREATE OR REPLACE VIEW v_price AS
WITH tiered AS (
    SELECT m.appid, m.sales, p.price_at_cutoff_usd AS price,
           CASE WHEN p.price_at_cutoff_usd = 0  THEN 1
                WHEN p.price_at_cutoff_usd < 5  THEN 2
                WHEN p.price_at_cutoff_usd < 10 THEN 3
                WHEN p.price_at_cutoff_usd < 20 THEN 4
                WHEN p.price_at_cutoff_usd < 40 THEN 5
                WHEN p.price_at_cutoff_usd < 59 THEN 6
                ELSE 7 END AS price_tier_no
    FROM v_market m
    JOIN fact_price_summary p ON p.sample_id = m.sample_id
    WHERE p.price_at_cutoff_usd IS NOT NULL
)
SELECT appid, sales, price,
       ELT(price_tier_no, '免费', '<$5', '$5–10', '$10–20',
           '$20–40', '$40–60', '$60+') AS price_tier,
       price_tier_no
FROM tiered;

CREATE OR REPLACE VIEW v_tag AS
SELECT m.appid, m.sales, t.tag_name,
       m.sales / COUNT(*) OVER (PARTITION BY m.appid) AS sales_share
FROM v_market m
JOIN dim_game_tag t ON t.appid = m.appid
WHERE t.tag_rank <= 5;

CREATE OR REPLACE VIEW v_discount AS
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

CREATE OR REPLACE VIEW v_release AS
SELECT m.appid, m.sales,
       MONTH(g.release_date) AS release_month,
       m.game_age_years
FROM v_market m
JOIN dim_game g ON g.appid = m.appid
WHERE g.release_date IS NOT NULL;

CREATE OR REPLACE VIEW v_season AS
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

CREATE OR REPLACE VIEW v_playtime AS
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
FROM tiered;

CREATE OR REPLACE VIEW v_language AS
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
