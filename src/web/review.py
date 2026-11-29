"""管理员审核反馈：采纳或驳回 fact_feedback 里"待核实"的一条，规则见 docs/DEVELOPMENT.md 10.4 节。

采纳一条带真值的反馈分三步：
1. MySQL 一个事务：反馈改成"采纳"；fact_sales 里恰好有 (appid, report_date) 这一行就写进它的 truth_value。
   这款 query 样本的截止日等于 report_date 时，这一行就是 query 样本；不等于（历史快照、样本已被覆盖）
   就只更新已有的那一行，没有就不动，免得旧销量配上新的评测数。
2. 真值回流：写进 SQLite 的 raw_truth_manual，并同步到 data/source/sales_truth_manual.csv，
   免得下次 python -m etl.crawler.sources.manual_truth 按 CSV 整表替换时丢掉。
3. 回流成功、失败都在 etl_log 记一行。

只给定性评价（偏高、偏低、差不多）的反馈，采纳只改状态，不改真值、不回流。
"""

import csv
import logging
import os
import re
import sqlite3
import tempfile

from common.clock import now_utc_str
from etl.crawler.sources.manual_truth import CREATE_TABLE_SQL, EXPECTED_HEADER

logger = logging.getLogger(__name__)

URL_RE = re.compile(r"https?://\S+")
PENDING, ADOPTED, REJECTED = "待核实", "采纳", "驳回"


class ReviewError(Exception):
    """这条反馈不能这样处理（不存在、已经处理过）。"""


def truth_row(feedback_id, appid, title, report_date, units, source_note):
    """反馈转成手填真值表的一行。

    网页上"来源说明"只有一格，填的是链接或原话：里面有链接就当出处链接，整格当原话；
    没有链接，出处记成这条反馈的编号，答辩被问时能从 fact_feedback 查回去。
    """
    note = (source_note or "").strip()
    m = URL_RE.search(note)
    return {
        "appid": int(appid),
        "title": title,
        "report_date": str(report_date),
        "units_sold": int(units),
        "source_url": m.group(0) if m else f"feedback:{feedback_id}",
        "quote": note,
        "note": f"网页反馈 #{feedback_id} 采纳",
    }


def write_sqlite(db_path, row):
    """写进 raw_truth_manual；同一款同一天已有就替换。"""
    conn = sqlite3.connect(db_path)
    try:
        with conn:
            conn.execute(CREATE_TABLE_SQL)
            conn.execute(
                "INSERT OR REPLACE INTO raw_truth_manual"
                " (appid, report_date, title, units_sold, source_url, quote, note, fetched_at)"
                " VALUES (:appid, :report_date, :title, :units_sold, :source_url, :quote, :note, :fetched_at)",
                {**row, "fetched_at": now_utc_str()},
            )
    finally:
        conn.close()


def write_csv(csv_path, row):
    """同步到手填真值表：同一款同一天已有就替换那一行，没有就加在最后。

    先写临时文件再改名，写到一半出错不会留下半张表。
    """
    rows = []
    if csv_path.exists():
        with open(csv_path, newline="", encoding="utf-8") as f:
            reader = csv.DictReader(f)
            if reader.fieldnames != EXPECTED_HEADER:
                raise ValueError(f"{csv_path.name} 表头不符合预期: {reader.fieldnames}")
            rows = [r for r in reader if (r["appid"], r["report_date"]) != (str(row["appid"]), row["report_date"])]
    rows.append({k: row[k] for k in EXPECTED_HEADER})
    fd, tmp = tempfile.mkstemp(dir=csv_path.parent, suffix=".tmp")
    try:
        with os.fdopen(fd, "w", newline="", encoding="utf-8") as f:
            writer = csv.DictWriter(f, fieldnames=EXPECTED_HEADER)
            writer.writeheader()
            writer.writerows(rows)
        os.replace(tmp, csv_path)
    except Exception:
        os.unlink(tmp)
        raise


def list_feedback(my, limit=50):
    """待核实的排前面，同一状态里新的在前。"""
    with my.cursor() as cur:
        cur.execute(
            "SELECT f.feedback_id, f.appid, g.name, f.submitted_at, f.report_date, f.estimate_shown, f.verdict,"
            " f.claimed_value, f.source_note, f.status"
            " FROM fact_feedback f JOIN dim_game g ON g.appid = f.appid"
            " ORDER BY f.status = %s DESC, f.submitted_at DESC, f.feedback_id DESC LIMIT %s",
            (PENDING, limit),
        )
        return cur.fetchall()


def _lock_pending(cur, feedback_id):
    cur.execute(
        "SELECT f.appid, g.name, f.report_date, f.claimed_value, f.source_note, f.status"
        " FROM fact_feedback f JOIN dim_game g ON g.appid = f.appid WHERE f.feedback_id = %s FOR UPDATE",
        (feedback_id,),
    )
    found = cur.fetchone()
    if found is None:
        raise ReviewError("没有这条反馈")
    if found[5] != PENDING:
        raise ReviewError(f"已经{found[5]}过")
    return found


def reject(my, feedback_id):
    try:
        with my.cursor() as cur:
            _lock_pending(cur, feedback_id)
            cur.execute("UPDATE fact_feedback SET status = %s WHERE feedback_id = %s", (REJECTED, feedback_id))
        my.commit()
    except Exception:
        my.rollback()
        raise
    logger.info("反馈 %d：驳回", feedback_id)
    return {"status": REJECTED}


def adopt(my, feedback_id, db_path, csv_path):
    """采纳一条反馈。返回 {status, truth（写进了 fact_sales 几行）, backflow（是否回流成功，没有真值时为 None）}。"""
    started_at = now_utc_str()
    try:
        with my.cursor() as cur:
            appid, title, report_date, claimed, source_note, _ = _lock_pending(cur, feedback_id)
            truth = 0
            if claimed is not None:
                # (appid, cutoff_date) 上有唯一约束，最多一行；query 样本截止日等于 report_date 时就是它
                cur.execute(
                    "UPDATE fact_sales SET truth_value = %s WHERE appid = %s AND cutoff_date = %s",
                    (claimed, appid, report_date),
                )
                truth = cur.rowcount
            cur.execute("UPDATE fact_feedback SET status = %s WHERE feedback_id = %s", (ADOPTED, feedback_id))
        my.commit()
    except Exception:
        my.rollback()
        raise
    logger.info("反馈 %d：采纳，fact_sales 写入真值 %d 行", feedback_id, truth)
    if claimed is None:
        return {"status": ADOPTED, "truth": 0, "backflow": None}

    # 回流：MySQL 已经提交，回流失败不撤销采纳，失败原因记进 etl_log，改好后可以手动补进 CSV
    row = truth_row(feedback_id, appid, title, report_date, claimed, source_note)
    try:
        write_sqlite(db_path, row)
        write_csv(csv_path, row)
        ok, message = True, f"反馈 #{feedback_id} 回流：{appid} {report_date} {claimed} 份"
    except Exception as e:
        logger.exception("反馈 %d 回流失败", feedback_id)
        ok, message = False, f"反馈 #{feedback_id} 回流失败：{type(e).__name__}: {e}"[:1000]
    try:
        with my.cursor() as cur:
            cur.execute(
                "INSERT INTO etl_log (table_name, started_at, finished_at, status, rows_read, rows_written,"
                " rows_dropped, message) VALUES (%s, %s, %s, %s, 1, %s, 0, %s)",
                ("raw_truth_manual", started_at, now_utc_str(), "成功" if ok else "失败", 1 if ok else 0, message),
            )
        my.commit()
    except Exception:
        my.rollback()
        logger.exception("反馈 %d 的回流日志没写进 etl_log", feedback_id)
    return {"status": ADOPTED, "truth": truth, "backflow": ok}
