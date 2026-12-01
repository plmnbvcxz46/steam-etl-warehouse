"""网页：python -m web，浏览器打开 http://127.0.0.1:5000

一个页面（templates/index.html）加几个接口，数据都从 MySQL 数仓读，设计见 docs/DEVELOPMENT.md 第 12 节：
- GET  /api/market          全市场销量分布（v_market），首页和市场页用
- GET  /api/search?q=       按名字或 appid 找游戏：先找数仓（dim_game），再补 Steam 商店搜索的结果（中英文名都行）
- GET  /api/game/<appid>    一款游戏最新的 query 样本：数仓里的商店、价格、在线、评测数据，加冻结模型的估算
- POST /api/query/<appid>   没有 query 样本的游戏：后台跑单款查询（采集、清洗）再重新装载数仓
- GET  /api/query/<appid>   上面那个任务走到哪一步
- POST /api/feedback        实测反馈，写进 fact_feedback，状态"待核实"
- GET  /api/recent          最近查过的几款（query 样本），首页上半区列出来
- GET/POST /api/admin       管理员登录状态 / 登录（密码在 .env 的 ADMIN_PASSWORD），DELETE 退出
- GET  /api/admin/feedback  反馈列表，待核实的在前（要登录）
- POST /api/admin/feedback/<id>  采纳或驳回一条（要登录），采纳带真值的写回 fact_sales 并回流 SQLite

网页只估今天：只看 query 样本，train、calib 样本的真值都是历史快照，不上网页。
估算在 query 样本第一次被打开时算一次，写进 fact_sales.estimate 和 fact_estimate。
市场（v_market）只用预测值，还没重新预测的游戏预测值先用真值占位；网页开着时每分钟挑日期最旧的一款在后台重新查询，换成今天的预测。
"""

import hmac
import logging
import math
import os
import sqlite3
import subprocess
import sys
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from contextlib import contextmanager
from datetime import UTC, date, datetime

import joblib
import numpy as np
import pandas as pd
import requests
from dotenv import dotenv_values
from flask import Flask, jsonify, render_template, request, session

from common.clock import now_utc_str
from common.log import setup_logging
from common.paths import DB_PATH, ENV_PATH, FROZEN_MODEL_PATH, PROJECT_ROOT
from etl.crawler.sources.manual_truth import SOURCE_CSV
from etl.pipeline.review_counts import LANGUAGES
from model.query.__main__ import confidence_label, estimate_parts
from etl.warehouse.load import connect_mysql
from web import board, review

logger = logging.getLogger(__name__)

app = Flask(__name__)
app.json.ensure_ascii = False
ENV = dotenv_values(ENV_PATH)
# 登录状态记在签名过的 cookie 里；.env 没给密钥就每次启动随机一个，重启后要重新登录
app.secret_key = ENV.get("FLASK_SECRET_KEY") or os.urandom(24)

FROZEN = joblib.load(FROZEN_MODEL_PATH)
MODEL_VERSION = "frozen-" + datetime.fromtimestamp(FROZEN_MODEL_PATH.stat().st_mtime).strftime("%Y%m%d")

# 市场分布的分箱：log10(销量) 从 1 到 8，每 0.025 一格，和页面上的纵轴一致
BIN_LO, BIN_HI, BIN_STEP = 1.0, 8.0, 0.025
N_BINS = round((BIN_HI - BIN_LO) / BIN_STEP)

VERDICTS = {"偏高", "差不多", "偏低"}


def mysql_rows(sql, params=()):
    my = connect_mysql()
    try:
        with my.cursor() as cur:
            cur.execute(sql, params)
            return cur.fetchall()
    finally:
        my.close()


@app.get("/")
def index():
    return render_template("index.html")


# ---------------------------------------------------------------- 市场


@app.get("/api/market")
def market():
    sales = [float(r[0]) for r in mysql_rows("SELECT sales FROM v_market")]
    bins = [0] * N_BINS
    for v in sales:
        i = math.floor((math.log10(max(v, 10)) - BIN_LO) / BIN_STEP)
        bins[min(max(i, 0), N_BINS - 1)] += 1
    return jsonify(bins=bins, median=float(np.median(sales)) if sales else 0, total=len(sales))


@app.get("/api/board")
def market_board():
    """首页下拉的市场看板 7 张图的数据（web/board.py），每次现场查询后在后台重算。"""
    return jsonify(board.current())


# ---------------------------------------------------------------- 搜索


STEAM_SEARCH = "https://store.steampowered.com/api/storesearch/"
SEARCH_LIMIT = 10
_steam_hits = {}  # 搜索词 -> Steam 的结果；同一个词边打边搜会重复问，记下来


def _steam_names(q, lang):
    """问一次 Steam 商店的搜索接口，名字按 lang 给（schinese 时没有官方中文名的照样给英文名）。返回 [(appid, 名字)]。"""
    resp = requests.get(STEAM_SEARCH, params={"term": q, "l": lang, "cc": "CN"}, timeout=4)
    resp.raise_for_status()
    items = resp.json().get("items", [])
    hits = [(int(i["id"]), i["name"]) for i in items if i.get("type") == "app" and i.get("id") and i.get("name")]
    if len(hits) < len(items):
        logger.info("Steam 搜索 %s（%s）：%d 条不是游戏或缺字段，跳过", q, lang, len(items) - len(hits))
    return hits


def steam_search(q):
    """Steam 商店的搜索接口，中文名、英文名都能搜。英文、中文各问一次（同时发），按 appid 合并，
    返回 [(appid, 英文名, 中文名)]，顺序按英文那次；没有官方中文名的，中文名就是英文名。

    边打字边搜，等不起重试：超时 4 秒、不重试，失败只记日志，返回空表，候选里只剩数仓里的。
    """
    if q in _steam_hits:
        return _steam_hits[q]
    try:
        with ThreadPoolExecutor(max_workers=2) as pool:
            en, zh = pool.map(lambda lang: _steam_names(q, lang), ("english", "schinese"))
    except (requests.RequestException, ValueError) as e:
        logger.warning("Steam 搜索失败（%s）：%s", q, e)
        return []
    zh = dict(zh)
    hits = [(a, n, zh.get(a, n)) for a, n in en]
    if len(_steam_hits) > 500:
        _steam_hits.clear()
    _steam_hits[q] = hits
    return hits


@app.get("/api/search")
def search():
    """先列数仓里有的（点开不用现场采集），带 steam=1 时再补 Steam 搜到、数仓里还没有的。
    数仓里只有英文名；带 steam=1 时 Steam 也搜到的那几款顺带配上中文名（z，和英文名一样就不给）。

    问 Steam 要 1~3 秒，所以网页先不带 steam 搜一次、马上出候选，再带上 steam=1 补全。
    """
    q = request.args.get("q", "").strip()
    if not q:
        return jsonify([])
    appid = int(q) if q.isdigit() else -1
    rows = mysql_rows(
        "SELECT g.appid, g.name FROM dim_game g"
        " LEFT JOIN (SELECT appid, MAX(total_reviews) AS r FROM fact_sales GROUP BY appid) s ON s.appid = g.appid"
        " WHERE g.appid = %s OR g.name LIKE %s"
        " ORDER BY g.appid = %s DESC, g.name = %s DESC, s.r IS NULL, s.r DESC LIMIT %s",
        (appid, f"%{q}%", appid, q, SEARCH_LIMIT),
    )
    hits = [(a, n, n) for a, n in rows]
    # 输的是 appid 就不用问 Steam，回车直接按 appid 查
    if request.args.get("steam") and appid < 0:
        steam = steam_search(q)
        zh = {a: z for a, _, z in steam}
        hits = [(a, n, zh.get(a, z)) for a, n, z in hits]
        seen = {a for a, _, _ in hits}
        hits += [h for h in steam if h[0] not in seen]
    return jsonify([{"id": a, "n": n, **({"z": z} if z != n else {})} for a, n, z in hits[:SEARCH_LIMIT]])


# ---------------------------------------------------------------- 单款游戏


def read_sample(sample_id):
    """样本表里这一行（模型输入），从 SQLite 读：数仓里只装了展示和分析要用的列。"""
    conn = sqlite3.connect(DB_PATH)
    try:
        return pd.read_sql_query("SELECT * FROM cleaned_samples WHERE sample_id = ?", conn, params=(sample_id,))
    finally:
        conn.close()


def save_estimate(sample_id, reviews, parts, label):
    """query 样本的估算写进数仓：fact_sales.estimate 和 fact_estimate，一个事务。"""
    my = connect_mysql()
    try:
        with my.cursor() as cur:
            cur.execute(
                "UPDATE fact_sales SET estimate = %s WHERE sample_id = %s AND split = 'query'",
                (round(parts["units"]), sample_id),
            )
            cur.execute(
                "INSERT INTO fact_estimate (sample_id, model_version, estimated_at, interval_low, interval_high,"
                " confidence_label, signal_a, signal_b) VALUES (%s, %s, %s, %s, %s, %s, %s, %s)"
                " AS new ON DUPLICATE KEY UPDATE model_version = new.model_version, estimated_at = new.estimated_at,"
                " interval_low = new.interval_low, interval_high = new.interval_high,"
                " confidence_label = new.confidence_label, signal_a = new.signal_a, signal_b = new.signal_b",
                (
                    sample_id,
                    MODEL_VERSION,
                    now_utc_str(),
                    round(parts["low"]),
                    round(parts["high"]),
                    label,
                    round(reviews * math.exp(parts["signal_a"])),
                    None if parts["signal_b"] is None else round(reviews * math.exp(parts["signal_b"])),
                ),
            )
        my.commit()
        logger.info("写入估算 %s：%d 份", sample_id, round(parts["units"]))
        # 查询那一步跑完时估算还没写，那时重算的看板不含这一款（query 样本没有真值，有了估算才进 v_market），这里再算一次
        board.refresh_in_background()
    except Exception:
        my.rollback()
        logger.exception("写入估算失败，已回滚：%s", sample_id)
        raise
    finally:
        my.close()


def month_series(rows):
    """[(月份, 人数)] 补成连续的月份，缺的月份记 None。返回 (起始月, 人数列表)。"""
    if not rows:
        return None, []
    by_month = dict(rows)
    y, m = map(int, rows[0][0].split("-"))
    end = rows[-1][0]
    out = []
    while True:
        key = f"{y:04d}-{m:02d}"
        out.append(by_month.get(key))
        if key == end:
            break
        y, m = (y + 1, 1) if m == 12 else (y, m + 1)
    return rows[0][0], out


@app.get("/api/game/<int:appid>")
def game(appid):
    head = mysql_rows(
        "SELECT g.name, g.release_date, s.sample_id, s.cutoff_date, s.estimate,"
        " s.total_reviews, r.positive_rate, r.steam_purchase_ratio, p.price_at_cutoff_usd"
        " FROM dim_game g"
        " JOIN fact_sales s ON s.appid = g.appid"
        " LEFT JOIN fact_review_summary r ON r.sample_id = s.sample_id"
        " LEFT JOIN fact_price_summary p ON p.sample_id = s.sample_id"
        " WHERE g.appid = %s AND s.split = 'query' ORDER BY s.cutoff_date DESC LIMIT 1",
        (appid,),
    )
    if not head:
        return jsonify(error="not_in_warehouse"), 404
    (name, release, sample_id, cutoff, est, reviews, pos_rate, purchase, price) = head[0]
    # 只估今天：样本不是今天（UTC，和 query 取截止日一样）采的，就当没有，前端会走现场查询覆盖它
    if cutoff != datetime.now(UTC).date():
        return jsonify(error="not_today"), 404

    sample = read_sample(sample_id)
    if sample.empty:
        return jsonify(error="no_sample"), 404
    parts = estimate_parts(sample, FROZEN)
    label = confidence_label(reviews, parts["divergence"])
    if est is None:
        save_estimate(sample_id, reviews, parts, label)

    tags = [t for (t,) in mysql_rows("SELECT tag_name FROM dim_game_tag WHERE appid = %s ORDER BY tag_rank LIMIT 5", (appid,))]
    prices = [
        [a.strftime("%Y-%m-%d"), min(e, datetime.combine(cutoff, datetime.min.time())).strftime("%Y-%m-%d"), float(p)]
        for a, e, p in mysql_rows(
            "SELECT started_at, ended_at, price FROM fact_price_history WHERE appid = %s AND started_at < %s ORDER BY started_at",
            (appid, cutoff),
        )
    ]
    players_start, players = month_series(
        mysql_rows(
            "SELECT month, avg_players FROM fact_players_monthly WHERE appid = %s AND month <= %s ORDER BY month",
            (appid, cutoff.strftime("%Y-%m")),
        )
    )
    shares = sample[[f"share_{code}" for code in LANGUAGES]].iloc[0]
    has_b = parts["signal_b"] is not None

    return jsonify(
        id=appid,
        n=name,
        sample=sample_id,
        cutoff=cutoff.isoformat(),
        rel=release.isoformat(),
        positiveRate=None if pos_rate is None else pos_rate * 100,
        steamPurchase=None if purchase is None else purchase * 100,
        playtimeHrs=none_if_nan(sample["playtime_median_hrs"].iloc[0]),
        langs=int((shares > 0).sum()),
        reviews=reviews,
        fullPrice=None if price is None else float(price),
        tags=tags,
        ka=math.exp(parts["signal_a"]),
        kb=math.exp(parts["signal_b"]) if has_b else None,
        wa=parts["a_share"],
        wb=1 - parts["a_share"] if has_b else 0,
        k=parts["units"] / reviews,
        lo=parts["low_ratio"],
        hi=parts["high_ratio"],
        confidence=label,
        prices=prices,
        playersStart=players_start,
        players=players,
    )


def none_if_nan(v):
    return None if v is None or (isinstance(v, float) and math.isnan(v)) or pd.isna(v) else float(v)


# ---------------------------------------------------------------- 数仓里没有的游戏：现场查询


JOBS = {}  # appid -> {"step": 0..3, "state": "running" / "done" / "error", "error": 原因}
JOBS_LOCK = threading.Lock()
STEPS = [
    [sys.executable, "-m", "model.query"],  # 清掉这款旧的 query 数据、采这一款、重跑清洗；最后打印估算
    [sys.executable, "-m", "etl.warehouse", "--appid"],  # 只装这一款
]


ETL_LOCK_PATH = DB_PATH.parent / "live_query.lock"


@contextmanager
def etl_lock():
    """现场查询要写 SQLite 再装数仓，同一时刻只能跑一个。网页和 MCP 是两个进程，用文件锁排队。"""
    with open(ETL_LOCK_PATH, "a+b") as f:
        if os.name == "nt":
            import msvcrt

            f.seek(0)
            while True:
                try:
                    msvcrt.locking(f.fileno(), msvcrt.LK_NBLCK, 1)
                    break
                except OSError:
                    time.sleep(0.5)
        else:
            import fcntl

            fcntl.flock(f, fcntl.LOCK_EX)
        try:
            yield
        finally:
            f.seek(0)
            if os.name == "nt":
                msvcrt.locking(f.fileno(), msvcrt.LK_UNLCK, 1)
            else:
                fcntl.flock(f, fcntl.LOCK_UN)


def run_job(appid):
    job = JOBS[appid]
    try:
        with etl_lock():
            _run_steps(appid, job)
    except Exception as error:
        logger.exception("现场查询 %s 出错", appid)
        job.update(state="error", error=f"{type(error).__name__}: {error}")


def _run_steps(appid, job):
    for i, cmd in enumerate(STEPS):
        job["step"] = i
        args = [*cmd, str(appid)]
        result = subprocess.run(
            args, cwd=PROJECT_ROOT, capture_output=True, text=True, encoding="utf-8", errors="replace",
            env={**os.environ, "PYTHONIOENCODING": "utf-8"},
        )
        if result.returncode != 0:
            # query 不是游戏时用 sys.exit 给原因，打在 stderr 最后一行
            reason = (result.stderr.strip().splitlines() or ["失败"])[-1]
            logger.error("现场查询 %s 第 %d 步失败：%s", appid, i, result.stderr[-2000:])
            job.update(state="error", error=reason)
            return
    job.update(step=len(STEPS), state="done")
    board.refresh_in_background()  # 这款进了 v_market，看板跟着重算


@app.post("/api/query/<int:appid>")
def start_query(appid):
    with JOBS_LOCK:
        job = JOBS.get(appid)
        if job is None or job["state"] == "error":
            JOBS[appid] = {"step": 0, "state": "running", "error": None}
            threading.Thread(target=run_job, args=(appid,), daemon=True).start()
    return jsonify(JOBS[appid])


@app.get("/api/query/<int:appid>")
def query_status(appid):
    job = JOBS.get(appid)
    return (jsonify(job), 200) if job else (jsonify(error="no_job"), 404)


# ---------------------------------------------------------------- 定期更新

# 市场里每款游戏的销量都是预测。没来得及重新预测的先用真值占位，日期是真值的截止日，
# 相当于一份落后的预测。网页开着时每隔一段时间挑日期最旧的一款，跑一遍现场查询，换成今天的预测。
REFRESH_SECONDS = 60  # 一次现场查询约 10 秒，间隔留宽，不给数据源添压力
_refresh_failed = set()  # 查询失败的（下架、不是游戏），这次启动里不再挑


def stalest_appid():
    rows = mysql_rows(
        "SELECT appid FROM v_market WHERE cutoff_date < %s ORDER BY cutoff_date, appid LIMIT %s",
        (datetime.now(UTC).date(), len(_refresh_failed) + 1),
    )
    return next((a for (a,) in rows if a not in _refresh_failed), None)


def write_today_estimate(appid):
    """今天的 query 样本还没写估算就算一次写进去，和打开详情页时一样。"""
    rows = mysql_rows(
        "SELECT sample_id, total_reviews FROM fact_sales"
        " WHERE appid = %s AND split = 'query' AND cutoff_date = %s AND estimate IS NULL",
        (appid, datetime.now(UTC).date()),
    )
    if not rows:
        return
    sample_id, reviews = rows[0]
    sample = read_sample(sample_id)
    if sample.empty:
        return
    parts = estimate_parts(sample, FROZEN)
    save_estimate(sample_id, reviews, parts, confidence_label(reviews, parts["divergence"]))


def refresh_loop():
    """一次只更新一款；有人正在现场查询就等下一轮，不和它抢采集和清洗。"""
    while True:
        time.sleep(REFRESH_SECONDS)
        try:
            with JOBS_LOCK:
                if any(j["state"] == "running" for j in JOBS.values()):
                    continue
                appid = stalest_appid()
                if appid is None:
                    continue
                JOBS[appid] = {"step": 0, "state": "running", "error": None}
            logger.info("定期更新 %s", appid)
            run_job(appid)
            if JOBS[appid]["state"] == "done":
                write_today_estimate(appid)
            else:
                _refresh_failed.add(appid)
        except Exception:
            logger.exception("定期更新出错")


# ---------------------------------------------------------------- 反馈


@app.post("/api/feedback")
def feedback():
    body = request.get_json(silent=True) or {}
    sample_id = body.get("sample")
    verdict = body.get("verdict")
    claimed = body.get("claimed")
    report_date = body.get("reportDate") or None
    note = (body.get("note") or "").strip()[:500] or None

    if verdict not in VERDICTS:
        return jsonify(error="缺评价"), 400
    if claimed is not None:
        if not isinstance(claimed, (int, float)) or claimed <= 0:
            return jsonify(error="销量格式"), 400
        if not note:
            return jsonify(error="缺来源"), 400
        claimed = round(claimed)
    if report_date:
        try:
            if date.fromisoformat(report_date) > datetime.now(UTC).date():
                return jsonify(error="日期"), 400
        except ValueError:
            return jsonify(error="日期"), 400
    # 反馈是快照：挂在游戏上，带着截至哪天和当时展示的估算值，样本被覆盖后照样看得懂
    shown = mysql_rows("SELECT appid, cutoff_date, estimate FROM fact_sales WHERE sample_id = %s", (sample_id,))
    if not shown:
        return jsonify(error="样本"), 400
    appid, cutoff, estimate_shown = shown[0]

    my = connect_mysql()
    try:
        with my.cursor() as cur:
            cur.execute(
                "INSERT INTO fact_feedback (appid, submitted_at, report_date, estimate_shown, verdict,"
                " claimed_value, source_note) VALUES (%s, %s, %s, %s, %s, %s, %s)",
                (appid, now_utc_str(), report_date or cutoff, estimate_shown, verdict, claimed, note),
            )
            feedback_id = cur.lastrowid
        my.commit()
    except Exception:
        my.rollback()
        logger.exception("写入反馈失败，已回滚：%s", sample_id)
        raise
    finally:
        my.close()
    logger.info("反馈 %d：%s %s %s", feedback_id, sample_id, verdict, claimed)
    return jsonify(id=feedback_id, status="待核实")


# ---------------------------------------------------------------- 首页：最近查过


@app.get("/api/recent")
def recent():
    rows = mysql_rows(
        "SELECT s.appid, g.name, s.cutoff_date FROM fact_sales s JOIN dim_game g ON g.appid = s.appid"
        " LEFT JOIN fact_estimate e ON e.sample_id = s.sample_id"
        " WHERE s.split = 'query' ORDER BY s.cutoff_date DESC, e.estimated_at DESC LIMIT 5"
    )
    return jsonify([{"id": a, "n": n, "d": str(d)} for a, n, d in rows])


# ---------------------------------------------------------------- 管理员：审核反馈


def is_admin():
    return session.get("admin") is True


@app.get("/api/admin")
def admin_state():
    return jsonify(admin=is_admin())


@app.post("/api/admin")
def admin_login():
    password = ENV.get("ADMIN_PASSWORD")
    if not password:
        return jsonify(error="未设置"), 503
    given = str((request.get_json(silent=True) or {}).get("password", ""))
    if not hmac.compare_digest(given.encode(), password.encode()):
        logger.warning("管理员登录失败")
        return jsonify(error="密码"), 403
    session["admin"] = True
    return jsonify(admin=True)


@app.delete("/api/admin")
def admin_logout():
    session.pop("admin", None)
    return jsonify(admin=False)


@app.get("/api/admin/feedback")
def admin_feedback():
    if not is_admin():
        return jsonify(error="未登录"), 401
    my = connect_mysql()
    try:
        rows = review.list_feedback(my)
    finally:
        my.close()
    keys = ["id", "appid", "n", "at", "date", "shown", "verdict", "claimed", "note", "status"]
    return jsonify([dict(zip(keys, [str(v) if k in ("at", "date") else v for k, v in zip(keys, r)])) for r in rows])


@app.post("/api/admin/feedback/<int:feedback_id>")
def admin_review(feedback_id):
    if not is_admin():
        return jsonify(error="未登录"), 401
    action = (request.get_json(silent=True) or {}).get("action")
    if action not in (review.ADOPTED, review.REJECTED):
        return jsonify(error="操作"), 400
    my = connect_mysql()
    try:
        if action == review.ADOPTED:
            result = review.adopt(my, feedback_id, DB_PATH, SOURCE_CSV)
        else:
            result = review.reject(my, feedback_id)
    except review.ReviewError as e:
        return jsonify(error=str(e)), 409
    finally:
        my.close()
    return jsonify(result)


def main():
    setup_logging("web.log")
    board.refresh_in_background()
    threading.Thread(target=refresh_loop, daemon=True).start()
    port = int(os.environ.get("WEB_PORT") or ENV.get("WEB_PORT") or 5000)  # 5000 被占用时在 .env 或环境变量里改
    app.run(host="127.0.0.1", port=port, debug=False, threaded=True)
