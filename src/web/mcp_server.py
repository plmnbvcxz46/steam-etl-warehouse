"""MCP 服务：python -m web.mcp_server，以 stdio 方式运行，给 AI 助手调用。

和网页用同一套代码：搜索、估算读 MySQL 数仓，数仓里没有今天的数据才现场跑一遍单款 ETL
（和网页共用一把文件锁排队）；审核调 web.review，和网页审核页一样在一个事务里提交。
本机进程不做登录：能运行它的人就有审核权限。

工具：
- search(q)                 按名字或 appid 找游戏
- estimate(appid)           单款：今天的估计值、80% 区间、置信标签
- estimate_batch(appids)    批量：先一次查数仓，缺今天数据的依次现场查询
- list_feedback(limit)      反馈列表，待核实的在前
- review_feedback(id, action)  采纳或驳回一条反馈
"""

import logging
from datetime import UTC, datetime

from mcp.server.mcpserver import MCPServer

from common.log import setup_logging
from etl.crawler.sources.manual_truth import SOURCE_CSV
from web import app as web
from web import review

logger = logging.getLogger(__name__)
mcp = MCPServer("steam-sales")


def _today():
    return datetime.now(UTC).date()


def _today_samples(appids):
    """这些游戏今天的 query 样本：{appid: (name, sample_id, total_reviews, 已写的估计值)}。"""
    if not appids:
        return {}
    marks = ",".join(["%s"] * len(appids))
    rows = web.mysql_rows(
        "SELECT g.appid, g.name, s.sample_id, s.total_reviews, s.estimate FROM dim_game g"
        " JOIN fact_sales s ON s.appid = g.appid"
        f" WHERE g.appid IN ({marks}) AND s.split = 'query' AND s.cutoff_date = %s",
        (*appids, _today()),
    )
    return {a: (n, sid, r, e) for a, n, sid, r, e in rows}


def _estimate_from(appid, name, sample_id, reviews, saved):
    sample = web.read_sample(sample_id)
    if sample.empty:
        return {"appid": appid, "error": "样本表里没有这一行"}
    parts = web.estimate_parts(sample, web.FROZEN)
    label = web.confidence_label(reviews, parts["divergence"])
    if saved is None:  # 第一次估这个样本才写数仓，和网页打开详情页时一样
        web.save_estimate(sample_id, reviews, parts, label)
    return {
        "appid": appid,
        "name": name,
        "cutoff_date": _today().isoformat(),
        "estimate": round(parts["units"]),
        "interval_80": [round(parts["low"]), round(parts["high"])],
        "confidence": label,
        "total_reviews": reviews,
    }


def _live_query(appid):
    """现场跑一遍单款 ETL（采集、清洗、装载），和网页的现场查询一样，共用文件锁。返回失败原因或 None。"""
    job = {"step": 0, "state": "running", "error": None}
    with web.etl_lock():
        web._run_steps(appid, job)
    return job["error"] if job["state"] == "error" else None


def _estimate_many(appids):
    appids = list(dict.fromkeys(int(a) for a in appids))
    have = _today_samples(appids)
    out = []
    for appid in appids:
        if appid not in have:
            error = _live_query(appid)
            if error:
                out.append({"appid": appid, "error": error})
                continue
            have.update(_today_samples([appid]))
            if appid not in have:
                out.append({"appid": appid, "error": "查询跑完了，数仓里还是没有今天的数据"})
                continue
        out.append(_estimate_from(appid, *have[appid]))
    return out


@mcp.tool()
def search(q: str) -> list[dict]:
    """按游戏名（中英文都行）或 appid 找游戏，先列数仓里有的，再补 Steam 商店搜到的。返回 [{appid, name}]。"""
    q = q.strip()
    if not q:
        return []
    appid = int(q) if q.isdigit() else -1
    rows = web.mysql_rows(
        "SELECT appid, name FROM dim_game WHERE appid = %s OR name LIKE %s ORDER BY appid = %s DESC LIMIT %s",
        (appid, f"%{q}%", appid, web.SEARCH_LIMIT),
    )
    seen = {a for a, _ in rows}
    hits = list(rows)
    if appid < 0 and len(hits) < web.SEARCH_LIMIT:
        hits += [(a, n) for a, n, *_ in web.steam_search(q) if a not in seen]
    return [{"appid": a, "name": n} for a, n in hits[: web.SEARCH_LIMIT]]


@mcp.tool()
def estimate(appid: int) -> dict:
    """一款游戏今天的估计销量（份）、80% 区间和置信标签。数仓里没有今天的数据时现场采集，约 10 秒到 1 分钟。"""
    return _estimate_many([appid])[0]


@mcp.tool()
def estimate_batch(appids: list[int]) -> list[dict]:
    """多款游戏的估计销量。数仓里已有今天数据的马上返回，其余依次现场采集，每款约 10 秒到 1 分钟。"""
    return _estimate_many(appids)


@mcp.tool()
def list_feedback(limit: int = 50) -> list[dict]:
    """用户提交的销量反馈，待核实的在前。claimed 是用户给的真实销量，shown 是当时网页上的估计值。"""
    my = web.connect_mysql()
    try:
        rows = review.list_feedback(my, limit)
    finally:
        my.close()
    keys = ["id", "appid", "name", "submitted_at", "report_date", "shown", "verdict", "claimed", "note", "status"]
    return [{k: (str(v) if k in ("submitted_at", "report_date") else v) for k, v in zip(keys, r)} for r in rows]


@mcp.tool()
def review_feedback(feedback_id: int, action: str) -> dict:
    """审核一条待核实的反馈。action 是“采纳”或“驳回”。采纳时真实销量写回 fact_sales，并回流到建模数据。"""
    if action not in (review.ADOPTED, review.REJECTED):
        return {"error": f"action 只能是“{review.ADOPTED}”或“{review.REJECTED}”"}
    my = web.connect_mysql()
    try:
        if action == review.ADOPTED:
            return review.adopt(my, feedback_id, web.DB_PATH, SOURCE_CSV)
        return review.reject(my, feedback_id)
    except review.ReviewError as e:
        return {"error": str(e)}
    finally:
        my.close()


def main():
    setup_logging("mcp.log")
    mcp.run()


if __name__ == "__main__":
    main()
