import csv
import sqlite3

from etl.crawler.sources.manual_truth import EXPECTED_HEADER, read_rows
from web.review import truth_row, write_csv, write_sqlite


def test_truth_row_takes_link_from_note_and_keeps_whole_note_as_quote():
    row = truth_row(7, 367520, "Hollow Knight", "2026-11-20", 15000000, "Team Cherry 推特 https://x.com/a/1 说卖了 1500 万")
    assert row["source_url"] == "https://x.com/a/1"
    assert row["quote"] == "Team Cherry 推特 https://x.com/a/1 说卖了 1500 万"
    assert row["note"] == "网页反馈 #7 采纳"
    assert row["report_date"] == "2026-11-20" and row["units_sold"] == 15000000


def test_truth_row_without_link_points_back_to_feedback():
    row = truth_row(9, 620, "Portal 2", "2026-11-28", 1200000, "采访原话")
    assert row["source_url"] == "feedback:9"


def test_write_sqlite_replaces_same_game_same_day(tmp_path):
    db = tmp_path / "steam.db"
    write_sqlite(db, truth_row(1, 620, "Portal 2", "2026-11-28", 100, "a"))
    write_sqlite(db, truth_row(2, 620, "Portal 2", "2026-11-28", 200, "b"))
    conn = sqlite3.connect(db)
    rows = conn.execute("SELECT appid, report_date, units_sold, quote FROM raw_truth_manual").fetchall()
    conn.close()
    assert rows == [(620, "2026-11-28", 200, "b")]


def test_write_csv_appends_and_replaces_and_stays_importable(tmp_path):
    path = tmp_path / "sales_truth_manual.csv"
    with open(path, "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=EXPECTED_HEADER)
        w.writeheader()
        w.writerow({"appid": "440", "title": "Team Fortress 2", "report_date": "2020-01-01", "units_sold": "5",
                    "source_url": "https://a", "quote": "q", "note": ""})
    write_csv(path, truth_row(1, 620, "Portal 2", "2026-11-28", 100, "https://b 原话"))
    write_csv(path, truth_row(2, 620, "Portal 2", "2026-11-28", 300, "https://c 原话"))
    rows = read_rows(path)  # 导入脚本照样能读，不会因为同一天两行撞主键
    assert [(r["appid"], r["units_sold"], r["source_url"]) for r in rows] == [(440, 5, "https://a"), (620, 300, "https://c")]
    assert not list(tmp_path.glob("*.tmp"))
