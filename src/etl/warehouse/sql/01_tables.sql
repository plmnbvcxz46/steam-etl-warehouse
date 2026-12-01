-- 建表：11 张业务表和 etl_log。设计见 docs/DEVELOPMENT.md 第 10 节。
-- 用 IF NOT EXISTS：重跑时已有的表不动，网页写进来的预测和反馈不会丢。
-- 顺序按外键：先维度，再中心表，最后挂在它们下面的表。

-- 维度 ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS dim_game (
    appid        INT UNSIGNED NOT NULL,
    name         VARCHAR(255) NOT NULL,
    release_date DATE         NOT NULL,
    PRIMARY KEY (appid)
);

CREATE TABLE IF NOT EXISTS dim_game_tag (
    appid    INT UNSIGNED     NOT NULL,
    tag_name VARCHAR(64)      NOT NULL,
    tag_rank TINYINT UNSIGNED NOT NULL,  -- 按权重排第几，从 1 开始
    PRIMARY KEY (appid, tag_name),
    FOREIGN KEY (appid) REFERENCES dim_game (appid)
);

-- 中心表：一个样本一行（一款游戏在一个截止日）-------------------

CREATE TABLE IF NOT EXISTS fact_sales (
    sample_id      VARCHAR(40)                     NOT NULL,
    appid          INT UNSIGNED                    NOT NULL,
    cutoff_date    DATE                            NOT NULL,
    split          ENUM ('train', 'calib', 'query') NOT NULL,
    truth_value    BIGINT UNSIGNED,  -- query 行先为空，反馈核实采纳后写进来
    estimate       BIGINT UNSIGNED,  -- 预测销量：query 行由网页写入，train、calib 行装载时用真值占位
    total_reviews  INT UNSIGNED                    NOT NULL,
    game_age_years DOUBLE                          NOT NULL,
    PRIMARY KEY (sample_id),
    UNIQUE KEY uk_game_cutoff (appid, cutoff_date),
    FOREIGN KEY (appid) REFERENCES dim_game (appid)
);

-- 汇总：一行对应中心表的一行 --------------------------------------

CREATE TABLE IF NOT EXISTS fact_review_summary (
    sample_id            VARCHAR(40) NOT NULL,
    positive_rate        DOUBLE      NOT NULL,
    steam_purchase_ratio DOUBLE      NOT NULL,
    PRIMARY KEY (sample_id),
    FOREIGN KEY (sample_id) REFERENCES fact_sales (sample_id)
);

CREATE TABLE IF NOT EXISTS fact_language_summary (
    sample_id VARCHAR(40) NOT NULL,
    lang_code VARCHAR(16) NOT NULL,
    lang_name VARCHAR(16) NOT NULL,
    share     DOUBLE      NOT NULL,  -- 这种语言的评测占比
    PRIMARY KEY (sample_id, lang_code),
    FOREIGN KEY (sample_id) REFERENCES fact_sales (sample_id)
);

CREATE TABLE IF NOT EXISTS fact_price_summary (
    sample_id           VARCHAR(40) NOT NULL,
    price_at_cutoff_usd DECIMAL(8, 2),  -- 截止日原价，免费为 0
    avg_price_usd       DOUBLE,
    frac_time_cut25     DOUBLE,
    frac_time_cut50     DOUBLE,
    frac_time_cut75     DOUBLE,
    PRIMARY KEY (sample_id),
    FOREIGN KEY (sample_id) REFERENCES fact_sales (sample_id)
);

-- 明细 ------------------------------------------------------------

-- 拉链表：一段价格一行，每款最后一段 is_current = 1
CREATE TABLE IF NOT EXISTS fact_price_history (
    appid      INT UNSIGNED     NOT NULL,
    started_at DATETIME         NOT NULL,
    ended_at   DATETIME         NOT NULL,
    regular    DECIMAL(8, 2)    NOT NULL,  -- 原价
    price      DECIMAL(8, 2)    NOT NULL,  -- 实付价
    cut        TINYINT UNSIGNED NOT NULL,  -- 折扣百分比
    is_current TINYINT(1)       NOT NULL,
    PRIMARY KEY (appid, started_at),
    FOREIGN KEY (appid) REFERENCES dim_game (appid)
);

CREATE TABLE IF NOT EXISTS fact_players_monthly (
    appid        INT UNSIGNED     NOT NULL,
    month        CHAR(7)          NOT NULL,  -- 和源表一样存成 "2018-07"
    avg_players  DOUBLE           NOT NULL,  -- 当月平均同时在线人数
    days         TINYINT UNSIGNED NOT NULL,
    player_hours DOUBLE           NOT NULL,
    PRIMARY KEY (appid, month),
    FOREIGN KEY (appid) REFERENCES dim_game (appid)
);

-- 抽到的评测，只装样本里那些游戏在那个截止日抽到的，所以外键连到中心表的唯一约束
CREATE TABLE IF NOT EXISTS fact_review (
    appid                  INT UNSIGNED     NOT NULL,
    cutoff_date            DATE             NOT NULL,
    review_id              VARCHAR(20)      NOT NULL,
    window_no              TINYINT UNSIGNED NOT NULL,  -- 截止日前五段时间里的第几段
    created_at             DATETIME         NOT NULL,
    playtime_at_review_min INT UNSIGNED,
    playtime_forever_min   INT UNSIGNED,
    PRIMARY KEY (appid, cutoff_date, review_id),
    FOREIGN KEY (appid, cutoff_date) REFERENCES fact_sales (appid, cutoff_date)
);

-- 预测和反馈：网页写入 --------------------------------------------

CREATE TABLE IF NOT EXISTS fact_estimate (
    sample_id        VARCHAR(40)     NOT NULL,
    model_version    VARCHAR(32)     NOT NULL,
    estimated_at     DATETIME        NOT NULL,
    interval_low     BIGINT UNSIGNED NOT NULL,  -- 80% 区间
    interval_high    BIGINT UNSIGNED NOT NULL,
    confidence_label VARCHAR(32)     NOT NULL,
    signal_a         BIGINT UNSIGNED,
    signal_b         BIGINT UNSIGNED,
    PRIMARY KEY (sample_id),
    FOREIGN KEY (sample_id) REFERENCES fact_sales (sample_id)
);

CREATE TABLE IF NOT EXISTS fact_feedback (
    feedback_id    INT UNSIGNED                       NOT NULL AUTO_INCREMENT,
    appid          INT UNSIGNED                       NOT NULL,  -- 挂在游戏上：覆盖 query 样本不动反馈
    submitted_at   DATETIME                           NOT NULL,
    report_date    DATE                               NOT NULL,  -- 截至哪天：真值的公布日期，没给就是展示的样本截止日
    estimate_shown BIGINT UNSIGNED,                              -- 当时展示的估算值，评价相对它
    verdict        ENUM ('偏高', '偏低', '差不多')      NOT NULL,
    claimed_value  BIGINT UNSIGNED,                              -- 用户给的真值，可空
    source_note    VARCHAR(500),
    status         ENUM ('待核实', '采纳', '驳回')      NOT NULL DEFAULT '待核实',
    PRIMARY KEY (feedback_id),
    FOREIGN KEY (appid) REFERENCES dim_game (appid)
);

-- 运维 ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS etl_log (
    log_id       INT UNSIGNED          NOT NULL AUTO_INCREMENT,
    table_name   VARCHAR(64)           NOT NULL,
    started_at   DATETIME              NOT NULL,
    finished_at  DATETIME              NOT NULL,
    status       ENUM ('成功', '失败') NOT NULL,
    rows_read    INT UNSIGNED          NOT NULL,
    rows_written INT UNSIGNED          NOT NULL,
    rows_dropped INT UNSIGNED          NOT NULL,
    message      VARCHAR(1000),  -- 丢行的原因或失败信息
    PRIMARY KEY (log_id)
);
