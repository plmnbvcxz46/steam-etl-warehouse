"""一款游戏只留一个 query 样本：再查时清掉旧的 query 数据（SQLite），装载时删掉被覆盖的样本（MySQL）。"""

import sqlite3

from etl.crawler import crawl_log
from model.query.__main__ import forget_old_query
from etl.warehouse.load import only, stale_queries


def make_conn():
    conn = sqlite3.connect(":memory:")
    crawl_log.ensure_table(conn)
    conn.execute("CREATE TABLE raw_query_targets (appid INTEGER, cutoff_date TEXT, queried_at TEXT)")
    conn.execute("CREATE TABLE raw_reviews (appid INTEGER, cutoff_date TEXT, review_id TEXT)")
    conn.execute("CREATE TABLE raw_review_counts (appid INTEGER, cutoff_date TEXT, query TEXT)")
    conn.execute("CREATE TABLE cleaned_samples (appid INTEGER, cutoff_date TEXT, split TEXT)")
    return conn


def test_forget_old_query_clears_query_dates_but_keeps_calib_date():
    conn = make_conn()
    # 413150 查过两次；2024-02-01 正好也是它校准样本的截止日，那天的评测是校准样本的
    conn.executemany(
        "INSERT INTO raw_query_targets VALUES (?, ?, '')", [(413150, "2026-11-27"), (413150, "2024-02-01")]
    )
    conn.execute("INSERT INTO cleaned_samples VALUES (413150, '2024-02-01', 'calib')")
    for d in ("2026-11-27", "2024-02-01", "2018-07-01"):
        conn.execute("INSERT INTO raw_reviews VALUES (413150, ?, 'r1')", (d,))
        conn.execute("INSERT INTO raw_review_counts VALUES (413150, ?, 'all')", (d,))
        crawl_log.record(conn, "reviews", f"413150|{d}|0", 200)
    conn.execute("INSERT INTO raw_reviews VALUES (730, '2026-11-27', 'r1')")  # 别的游戏不动

    assert forget_old_query(conn, 413150) == ["2026-11-27"]

    assert conn.execute("SELECT COUNT(*) FROM raw_query_targets").fetchone()[0] == 0
    left = {d for (d,) in conn.execute("SELECT cutoff_date FROM raw_reviews WHERE appid = 413150")}
    assert left == {"2024-02-01", "2018-07-01"}
    assert conn.execute("SELECT COUNT(*) FROM raw_reviews WHERE appid = 730").fetchone()[0] == 1
    assert crawl_log.done_keys(conn, "reviews") == {"413150|2024-02-01|0", "413150|2018-07-01|0"}


def test_forget_old_query_on_fresh_database_does_nothing():
    conn = sqlite3.connect(":memory:")
    assert forget_old_query(conn, 413150) == []


def test_stale_queries_single_appid_drops_all_of_them():
    # --appid：这一款的 query 样本全删了重插，同一天再查 estimate 也回到空
    assert stale_queries({"query:1:2026-11-28"}, {"query:1:2026-11-28"}, single_appid=True) == {"query:1:2026-11-28"}


def test_stale_queries_full_load_drops_only_those_gone_from_sqlite():
    mysql = {"query:1:2026-11-27", "query:2:2026-11-16"}
    assert stale_queries(mysql, {"query:1:2026-11-28", "query:2:2026-11-16"}, single_appid=False) == {
        "query:1:2026-11-27"
    }


def test_only_adds_appid_condition():
    assert only({"appid": None}, "SELECT 1 FROM t") == ("SELECT 1 FROM t", ())
    assert only({"appid": 7}, "SELECT 1 FROM t") == ("SELECT 1 FROM t WHERE appid = ?", (7,))
    assert only({"appid": 7}, "SELECT 1 FROM t WHERE split = 'query'", placeholder="%s") == (
        "SELECT 1 FROM t WHERE split = 'query' AND appid = %s",
        (7,),
    )
