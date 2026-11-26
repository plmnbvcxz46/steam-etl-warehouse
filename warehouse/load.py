"""数仓装载：SQLite（data/steam.db）-> MySQL（steam_dw）。设计见 docs/DEVELOPMENT.md 第 5 节。

先建表（sql/01_tables.sql），再按外键顺序逐张装载，最后建视图（sql/02_views.sql）。
- 一张表一个事务：写完才提交，出错回滚，这张表保持上一次的样子。每张表在 etl_log 记一行。
- 重跑不冲掉网页写的数据：dim_game、fact_sales 和 3 张汇总表有就更新、没有就插入，不删行；
  dim_game_tag 和 3 张明细表没有别的表指向它们，整张删掉重装。
- 对不上外键的行不装，原因和行数记进 etl_log 和日志，不静默丢。
"""

import logging
import sqlite3
from collections import Counter

import pymysql
from dotenv import dotenv_values

from common.clock import now_utc_str
from common.paths import DB_PATH, ENV_PATH, SQL_DIR
from pipeline.review_counts import LANGUAGES

logger = logging.getLogger(__name__)

BATCH_SIZE = 5000  # 多少行拼成一条 INSERT：太小来回次数多，太大一条语句太长

# 宽表的 share_* 列转成行；other 是 13 种语言以外的合计
LANG_CODES = [*LANGUAGES, "other"]
LANG_NAMES = {
    "brazilian": "巴西葡萄牙语",
    "english": "英语",
    "french": "法语",
    "german": "德语",
    "japanese": "日语",
    "koreana": "韩语",
    "latam": "拉美西班牙语",
    "polish": "波兰语",
    "russian": "俄语",
    "schinese": "简体中文",
    "spanish": "西班牙语",
    "tchinese": "繁体中文",
    "turkish": "土耳其语",
    "other": "其他",
}
assert set(LANG_NAMES) == set(LANG_CODES), "每种语言都要有中文名"

NOT_IN_DIM_GAME = "游戏不在 dim_game 里"


# ---------------------------------------------------------------- 连接和执行


def connect_mysql():
    """按 .env 里的 MYSQL_* 连数仓。缺了就直接报错，并说清楚怎么填。"""
    env = dotenv_values(ENV_PATH)
    missing = [key for key in ("MYSQL_USER", "MYSQL_PASSWORD", "MYSQL_DATABASE") if not env.get(key)]
    if missing:
        raise RuntimeError(f"缺少 {'、'.join(missing)}：照 .env.example 在 {ENV_PATH} 里填好 MySQL 的连接信息")
    return pymysql.connect(
        host=env.get("MYSQL_HOST") or "127.0.0.1",
        port=int(env.get("MYSQL_PORT") or 3306),
        user=env["MYSQL_USER"],
        password=env["MYSQL_PASSWORD"],
        database=env["MYSQL_DATABASE"],
        charset="utf8mb4",
        autocommit=False,
    )


def run_sql_file(my, filename):
    """执行 sql/ 下的一个文件：去掉 -- 注释，按分号拆成一条条执行。文件里的字符串不含分号和 --。"""
    text = (SQL_DIR / filename).read_text(encoding="utf-8")
    text = "\n".join(line.split("--", 1)[0] for line in text.splitlines())
    statements = [s.strip() for s in text.split(";") if s.strip()]
    with my.cursor() as cur:
        for statement in statements:
            cur.execute(statement)
    my.commit()
    logger.info("执行 %s：%d 条语句", filename, len(statements))


def insert_rows(cur, table, columns, rows, on_duplicate=None):
    """把 rows 每 BATCH_SIZE 行拼成一条多行 INSERT，rows 可以是边读边给的迭代器。返回写了多少行。

    on_duplicate 给了就是"有就更新"，用 MySQL 8 的写法：VALUES (...) AS new ON DUPLICATE KEY UPDATE 列 = new.列。
    """
    head = f"INSERT INTO {table} ({', '.join(columns)}) VALUES "
    one_row = "(" + ", ".join(["%s"] * len(columns)) + ")"
    tail = f" AS new ON DUPLICATE KEY UPDATE {on_duplicate}" if on_duplicate else ""

    def flush(batch):
        cur.execute(head + ", ".join([one_row] * len(batch)) + tail, [value for row in batch for value in row])

    written, batch = 0, []
    for row in rows:
        batch.append(row)
        if len(batch) == BATCH_SIZE:
            flush(batch)
            written += len(batch)
            batch = []
    if batch:
        flush(batch)
        written += len(batch)
    return written


def update_all(columns, keys):
    """"有就更新"时，除主键外的列都换成新值。"""
    return ", ".join(f"{c} = new.{c}" for c in columns if c not in keys)


def keep_known(rows, known, dropped, key=lambda row: row[0], reason=NOT_IN_DIM_GAME):
    """只放过 key 在 known 里的行；其余是外键对不上的，按 reason 记进 dropped。"""
    for row in rows:
        if key(row) in known:
            yield row
        else:
            dropped[reason] += 1


# ---------------------------------------------------------------- 转换（纯函数，测试覆盖）


def split_tags(appid, tags):
    """把 "FPS|Action|..." 拆成 [(appid, 标签, 排第几)]，排第几从 1 开始、连续编号。

    去掉首尾空格（有 183 款的标签带空格，如 "Dystopian "）；去掉空格后和前面重名的不要。
    返回 (行, 丢掉几个)。
    """
    rows, seen, dropped = [], set(), 0
    for raw in tags.split("|") if tags else []:
        name = raw.strip()
        if not name or name in seen:
            dropped += 1
            continue
        seen.add(name)
        rows.append((appid, name, len(rows) + 1))
    return rows, dropped


def language_rows(sample_id, shares):
    """一个样本的 14 列语言占比转成 14 行：(sample_id, 语言代码, 中文名, 占比)，顺序同 LANG_CODES。"""
    return [(sample_id, code, LANG_NAMES[code], share) for code, share in zip(LANG_CODES, shares, strict=True)]


def dedupe_prices(rows):
    """价格段去重，并标出当前段。rows 要按 (appid, started_at, regular 降序, price 降序) 排好。

    同一款同一开始时刻有两段的（ITAD 的数据问题，如 appid 550 同一段既记成 0 元又记成降 80%），
    排在前面的原价高，留它；每款最后一段 is_current 记 1。
    返回 (行, 丢掉几段)，行是 (appid, started_at, ended_at, regular, price, cut, is_current)。
    """
    kept, dropped = [], 0
    for row in rows:
        if kept and tuple(kept[-1][:2]) == tuple(row[:2]):
            dropped += 1
            continue
        kept.append(tuple(row))
    out = []
    for i, row in enumerate(kept):
        is_last = i == len(kept) - 1 or kept[i + 1][0] != row[0]
        out.append((*row, 1 if is_last else 0))
    return out, dropped


# ---------------------------------------------------------------- 各表的装载
# 每个函数在给定的游标上写一张表，返回 (读了几行, 写了几行, 丢行原因 -> 行数)。
# ctx 里放前面装好的表的键：appids（dim_game）、samples（fact_sales 的 (appid, 截止日)）。

SALES_COLUMNS = ["sample_id", "appid", "cutoff_date", "split", "truth_value", "total_reviews", "game_age_years"]
REVIEW_SUMMARY_COLUMNS = ["sample_id", "positive_rate", "steam_purchase_ratio"]
PRICE_SUMMARY_COLUMNS = [
    "sample_id",
    "price_at_cutoff_usd",
    "avg_price_usd",
    "frac_time_cut25",
    "frac_time_cut50",
    "frac_time_cut75",
]
PRICE_HISTORY_COLUMNS = ["appid", "started_at", "ended_at", "regular", "price", "cut", "is_current"]
PLAYERS_COLUMNS = ["appid", "month", "avg_players", "days", "player_hours"]
REVIEW_COLUMNS = [
    "appid",
    "cutoff_date",
    "review_id",
    "window_no",
    "created_at",
    "playtime_at_review_min",
    "playtime_forever_min",
]


def load_dim_game(src, cur, ctx):
    rows = src.execute("SELECT appid, name, release_date FROM cleaned_games").fetchall()
    columns = ["appid", "name", "release_date"]
    written = insert_rows(cur, "dim_game", columns, rows, update_all(columns, {"appid"}))
    return len(rows), written, Counter()


def load_dim_game_tag(src, cur, ctx):
    cur.execute("DELETE FROM dim_game_tag")
    dropped = Counter()
    tag_rows, read = [], 0
    for appid, tags in src.execute("SELECT appid, tags FROM cleaned_games"):
        rows, duplicates = split_tags(appid, tags)
        read += len(rows) + duplicates
        dropped["去掉首尾空格后和前面的标签重名"] += duplicates
        tag_rows.extend(rows)
    written = insert_rows(cur, "dim_game_tag", ["appid", "tag_name", "tag_rank"], keep_known(tag_rows, ctx["appids"], dropped))
    return read, written, dropped


def load_fact_sales(src, cur, ctx):
    rows = src.execute(f"SELECT {', '.join(SALES_COLUMNS)} FROM cleaned_samples").fetchall()
    dropped = Counter()
    # estimate 是网页写的，不在列里，所以不会被动；SQLite 里真值为空时保留 MySQL 里已有的真值
    on_duplicate = update_all(SALES_COLUMNS, {"sample_id", "truth_value"})
    on_duplicate += ", truth_value = COALESCE(new.truth_value, fact_sales.truth_value)"
    known = keep_known(rows, ctx["appids"], dropped, key=lambda row: row[1])
    written = insert_rows(cur, "fact_sales", SALES_COLUMNS, known, on_duplicate)
    return len(rows), written, dropped


def load_summary(table, columns, select_sql, to_rows=None):
    """汇总表一行挂在一个样本下，样本没装进 fact_sales 的不装。"""

    def load(src, cur, ctx):
        rows = src.execute(select_sql).fetchall()
        if to_rows:
            rows = [out for row in rows for out in to_rows(row)]
        dropped = Counter()
        known = keep_known(rows, ctx["sample_ids"], dropped, reason="样本不在 fact_sales 里")
        written = insert_rows(cur, table, columns, known, update_all(columns, {"sample_id", "lang_code"}))
        return len(rows), written, dropped

    return load


load_review_summary = load_summary(
    "fact_review_summary",
    REVIEW_SUMMARY_COLUMNS,
    f"SELECT {', '.join(REVIEW_SUMMARY_COLUMNS)} FROM cleaned_samples",
)
load_language_summary = load_summary(
    "fact_language_summary",
    ["sample_id", "lang_code", "lang_name", "share"],
    f"SELECT sample_id, {', '.join('share_' + code for code in LANG_CODES)} FROM cleaned_samples",
    to_rows=lambda row: language_rows(row[0], row[1:]),
)
load_price_summary = load_summary(
    "fact_price_summary",
    PRICE_SUMMARY_COLUMNS,
    f"SELECT {', '.join(PRICE_SUMMARY_COLUMNS)} FROM cleaned_samples",
)


def load_price_history(src, cur, ctx):
    cur.execute("DELETE FROM fact_price_history")
    rows = src.execute(
        "SELECT appid, started_at, ended_at, regular, price, cut FROM cleaned_prices"
        " ORDER BY appid, started_at, regular DESC, price DESC"
    ).fetchall()
    dropped = Counter()
    known = list(keep_known(rows, ctx["appids"], dropped))
    deduped, duplicates = dedupe_prices(known)
    dropped["同一时刻记了两段价格，留原价高的一段"] += duplicates
    written = insert_rows(cur, "fact_price_history", PRICE_HISTORY_COLUMNS, deduped)
    return len(rows), written, dropped


def load_players_monthly(src, cur, ctx):
    cur.execute("DELETE FROM fact_players_monthly")
    rows = src.execute(f"SELECT {', '.join(PLAYERS_COLUMNS)} FROM cleaned_charts_monthly").fetchall()
    dropped = Counter()
    written = insert_rows(cur, "fact_players_monthly", PLAYERS_COLUMNS, keep_known(rows, ctx["appids"], dropped))
    return len(rows), written, dropped


def load_review(src, cur, ctx):
    """173 万行，边读边写，不整张读进内存。只装样本里那些游戏在那个截止日抽到的评测。"""
    cur.execute("DELETE FROM fact_review")
    read = src.execute("SELECT COUNT(*) FROM raw_reviews").fetchone()[0]
    rows = src.execute(
        "SELECT appid, cutoff_date, review_id, window, created_at, playtime_at_review_min, playtime_forever_min"
        " FROM raw_reviews"
    )
    in_samples = (row for row in rows if (row[0], row[1]) in ctx["samples"])
    written = insert_rows(cur, "fact_review", REVIEW_COLUMNS, in_samples)
    return read, written, Counter({"不属于任何样本（游戏和截止日对不上）": read - written})


# 顺序按外键：先维度，再中心表，最后挂在它们下面的表
TABLES = [
    ("dim_game", load_dim_game),
    ("dim_game_tag", load_dim_game_tag),
    ("fact_sales", load_fact_sales),
    ("fact_review_summary", load_review_summary),
    ("fact_language_summary", load_language_summary),
    ("fact_price_summary", load_price_summary),
    ("fact_price_history", load_price_history),
    ("fact_players_monthly", load_players_monthly),
    ("fact_review", load_review),
]

BUSINESS_TABLES = [name for name, _ in TABLES] + ["fact_estimate", "fact_feedback"]
VIEWS = ["v_market", "v_price", "v_tag", "v_discount", "v_release", "v_season", "v_playtime", "v_language"]


# ---------------------------------------------------------------- 总流程


def write_log(my, table, started_at, status, read, written, dropped, message):
    with my.cursor() as cur:
        cur.execute(
            "INSERT INTO etl_log (table_name, started_at, finished_at, status, rows_read, rows_written,"
            " rows_dropped, message) VALUES (%s, %s, %s, %s, %s, %s, %s, %s)",
            (table, started_at, now_utc_str(), status, read, written, dropped, message),
        )
    my.commit()


def load_table(src, my, table, loader, ctx):
    """装一张表：一个事务，成功提交、失败回滚，两种结果都记进 etl_log。"""
    started_at = now_utc_str()
    try:
        with my.cursor() as cur:
            read, written, dropped = loader(src, cur, ctx)
        dropped = +dropped  # 去掉计数为 0 的原因
        assert read == written + sum(dropped.values()), f"{table}：读 {read} ≠ 写 {written} + 丢 {sum(dropped.values())}"
        my.commit()
    except Exception as error:
        my.rollback()
        logger.exception("%s 装载失败，已回滚", table)
        write_log(my, table, started_at, "失败", 0, 0, 0, f"{type(error).__name__}: {error}"[:1000])
        raise
    message = "；".join(f"{reason} {n} 行" for reason, n in dropped.items()) or None
    write_log(my, table, started_at, "成功", read, written, sum(dropped.values()), message)
    logger.info("%s：读 %d 行，写 %d 行，丢 %d 行%s", table, read, written, sum(dropped.values()),
                f"（{message}）" if message else "")


def fetch_column_set(my, sql):
    with my.cursor() as cur:
        cur.execute(sql)
        return {row[0] if len(row) == 1 else tuple(row) for row in cur.fetchall()}


def report_counts(my):
    """打印各表、各视图的行数，和文档里的数对照。"""
    total = 0
    with my.cursor() as cur:
        for name in BUSINESS_TABLES + VIEWS:
            cur.execute(f"SELECT COUNT(*) FROM {name}")
            n = cur.fetchone()[0]
            if name in BUSINESS_TABLES:
                total += n
            logger.info("%-22s %10d 行", name, n)
    logger.info("11 张表合计 %d 行", total)


def main():
    src = sqlite3.connect(DB_PATH)
    my = connect_mysql()
    try:
        run_sql_file(my, "01_tables.sql")
        ctx = {}
        for table, loader in TABLES:
            load_table(src, my, table, loader, ctx)
            if table == "dim_game":
                ctx["appids"] = fetch_column_set(my, "SELECT appid FROM dim_game")
            if table == "fact_sales":
                ctx["sample_ids"] = fetch_column_set(my, "SELECT sample_id FROM fact_sales")
                # 日期转成和 SQLite 一样的 "2018-07-01"，评测才对得上
                pairs = fetch_column_set(my, "SELECT appid, cutoff_date FROM fact_sales")
                ctx["samples"] = {(appid, cutoff.isoformat()) for appid, cutoff in pairs}
        run_sql_file(my, "02_views.sql")
        report_counts(my)
    finally:
        my.close()
        src.close()
