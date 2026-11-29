"""清洗只重算一款（--appid）：这一款的行和全量重建一样，别的游戏的行不动。"""

import sqlite3

from etl.crawler.sources import itad
from etl.pipeline import prices
from etl.pipeline.samples.build import build_samples
from etl.pipeline.scope import appid_condition
from tests.etl.test_cleaned_samples import add_ars, add_game, add_reviews, make_conn


def all_rows(conn, table):
    return conn.execute(f"SELECT * FROM {table} ORDER BY 1, 2").fetchall()


def test_appid_condition():
    assert appid_condition(None) == ("", ())
    assert appid_condition(7) == (" WHERE appid = ?", (7,))
    assert appid_condition(7, "t.appid", "AND") == (" AND t.appid = ?", (7,))


def test_single_appid_samples_match_full_rebuild_and_leave_others_alone():
    conn = make_conn()
    for appid in (1, 2):
        add_ars(conn, appid, 5000)
        add_game(conn, appid)
        add_reviews(conn, appid, 40)
    conn.commit()
    build_samples(conn)

    # 1 重采过：评测数变了。只重算 1
    conn.execute("UPDATE cleaned_review_counts SET total_reviews = 90 WHERE appid = 1")
    conn.commit()
    build_samples(conn, appid=1)
    single = all_rows(conn, "cleaned_samples")

    build_samples(conn)
    assert single == all_rows(conn, "cleaned_samples")
    assert [row[5] for row in conn.execute("SELECT * FROM cleaned_samples ORDER BY appid")] == [90, 40]


def add_price(conn, appid, changed_at, regular, price, cut):
    conn.execute(
        itad.INSERT_HISTORY_SQL,
        {"appid": appid, "country": "US", "changed_at": changed_at, "currency": "USD", "price": price,
         "regular": regular, "cut": cut, "fetched_at": "2026-11-28 00:00:00"},
    )


def test_single_appid_prices_match_full_rebuild():
    conn = sqlite3.connect(":memory:")
    conn.execute(itad.CREATE_HISTORY_SQL)
    add_price(conn, 1, "2020-01-01 00:00:00", 9.99, 9.99, 0)
    add_price(conn, 1, "2020-06-01 00:00:00", 9.99, 4.99, 50)
    add_price(conn, 2, "2021-01-01 00:00:00", 19.99, 19.99, 0)
    conn.commit()
    prices.build_cleaned_prices(conn)

    # 1 重采：多了一段降价。只重算 1
    add_price(conn, 1, "2021-06-01 00:00:00", 9.99, 2.49, 75)
    conn.commit()
    prices.build_cleaned_prices(conn, appid=1)
    single = all_rows(conn, "cleaned_prices")

    prices.build_cleaned_prices(conn)
    assert single == all_rows(conn, "cleaned_prices")
    assert len(single) == 4
