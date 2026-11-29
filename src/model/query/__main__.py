"""单款查询：python -m model.query <appid> [--workers 路数]

估一款游戏到今天为止卖了多少份，给出估计值、80% 预测区间和置信标签。四步：
1. 记下要查谁：一款游戏只留一个 query 样本，先清掉这款旧的 query 数据，再在 raw_query_targets 记一行（这款, 今天）；
2. 现场采这一款：调总采集用的同一批函数，名单只有这一款、截止日是今天，几路数据源同时采；
3. 重跑清洗，只重算这一款（pipeline --appid）：样本表里多出这一款的 query 行，特征和训练、校准走同一段代码；
4. 读这一行和冻结的模型（model.analysis.calibration 存的），套公式。

要先跑过 python -m model.analysis.calibration，冻结文件才存在。
商店信息、价格历史、在线人数按游戏存，查询时都重采，整款覆盖旧的；
评测数和评测抽样按截止日存，旧的 query 日期那份在第 1 步清掉，同一天再查也重采。
"""

import argparse
import logging
import sqlite3
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime

import joblib
import numpy as np
import pandas as pd

from model.analysis.calibration import INTERVAL_LEVEL, MIN_AGE_YEARS
from model.analysis.fusion import REVIEW_BIN_STARTS
from model.analysis.model_inputs import build_inputs
from common.clock import now_utc_str
from common.log import setup_logging
from common.paths import DB_PATH, FROZEN_MODEL_PATH
from etl.crawler import crawl_log
from etl.crawler.appids import CREATE_QUERY_TABLE_SQL
from etl.crawler.sources import itad, review_counts, reviews, steamcharts, store_items
from etl.crawler.sources.itad import crawl_itad_ids, crawl_price_history, load_api_key
from etl.crawler.sources.review_counts import crawl_review_counts
from etl.crawler.sources.reviews import crawl_reviews
from etl.crawler.sources.steamcharts import crawl_steamcharts
from etl.crawler.sources.store_items import crawl_store_items, crawl_tag_names
from etl.pipeline.samples.build import SPLIT_QUERY, make_sample_id

logger = logging.getLogger(__name__)

# 置信标签的两个阈值（DEVELOPMENT 5.4）：两路分歧 D 的上限（e^0.5 ≈ 1.65 倍）、评测数
DIVERGENCE_LIMIT = 0.5
LABEL_MIN_REVIEWS = 500


def estimate(sample, frozen):
    """用冻结的模型估一款游戏，返回 (估计销量, 区间下限, 区间上限, 两路的分歧 D)。

    D = |A − B|（都是 ln k），没有 B 时为 None。

    sample 是样本表里这一款的一行（pandas 表，只有一行）。公式和 model.analysis.calibration 一样，
    只是系数都从冻结文件里取，不再拟合。
    """
    parts = estimate_parts(sample, frozen)
    return parts["units"], parts["low"], parts["high"], parts["divergence"]


def estimate_parts(sample, frozen):
    """和 estimate 一样，另外带上两路信号和 A 的权重，网页的拆解页要用。

    返回 dict：units、low、high、divergence，signal_a、signal_b（ln k，没有 B 时 signal_b 为 None），
    a_share（A 的权重，没有 B 时为 1），low_ratio、high_ratio（区间的上下倍数）。
    """
    reviews = sample["total_reviews"].iloc[0]

    # 信号 A：树的估计，再按冻结的 γ0、β、c 校准。年龄不足 30 天按 30 天算，和校准时一样
    ln_tree = frozen["tree"].predict(build_inputs(sample, frozen["tag_list"]))[0]
    ln_age = np.log(max(sample["game_age_years"].iloc[0], MIN_AGE_YEARS))
    gamma0, beta, c = frozen["a_calibration"]
    signal_a = gamma0 + beta * ln_tree + c * ln_age

    # 信号 B：总小时 ÷ 人均小时 ÷ 评测数，再加冻结的平移量。没有总小时或人均时长就没有 B
    hours = sample["charts_total_hours"].iloc[0]
    playtime = sample["playtime_median_hrs"].iloc[0]
    has_b = pd.notna(hours) and pd.notna(playtime)

    if has_b:
        a, b = frozen["b_line"]
        signal_b = np.log(hours) - (a + b * np.log(playtime)) - np.log(reviews) + frozen["b_shift"]
        # 融合：按评测数所在的档取 A 的占比
        a_share = frozen["a_share_by_bin"][np.digitize(reviews, REVIEW_BIN_STARTS[1:])]
        ln_k = a_share * signal_a + (1 - a_share) * signal_b
        divergence = abs(signal_a - signal_b)
    else:
        signal_b = None
        a_share = 1.0
        ln_k = signal_a
        divergence = None

    # 销量 = 评测数 × k；区间 = 估计 × 上下倍数，有 B、没 B 各用各的
    units = reviews * np.exp(ln_k)
    low, high = frozen["interval_ratios"][has_b]
    return {
        "units": units,
        "low": units * low,
        "high": units * high,
        "divergence": divergence,
        "signal_a": signal_a,
        "signal_b": signal_b,
        "a_share": float(a_share),
        "low_ratio": float(low),
        "high_ratio": float(high),
    }


def confidence_label(reviews, divergence):
    """置信标签，规则见 DEVELOPMENT 5.4，在看到留一法结果之前定的，之后没调：

    有 B：两路相差超过约 1.65 倍（D > 0.5）为“低”；否则评测至少 500 条为“高”，不到为“中”。
    没有 B：评测至少 500 条为“中”，不到为“低（外推）”。
    留一法下“高”的 41 款 ±30% 命中 66%，差两倍以上的只有 1 款。
    """
    if divergence is not None:
        if divergence > DIVERGENCE_LIMIT:
            return "低（两路估计分歧大）"
        if reviews >= LABEL_MIN_REVIEWS:
            return "高"
        return "中"
    if reviews >= LABEL_MIN_REVIEWS:
        return "中（没有在线人数数据）"
    return "低（外推：没有在线人数数据，评测也少）"


# 按截止日存的采集结果：评测数和评测抽样。查询的旧日期在这几张表里的行要清掉
BY_CUTOFF_TABLES = ["raw_review_counts", "raw_review_windows", "raw_reviews"]
BY_CUTOFF_SOURCES = [review_counts.SOURCE, reviews.SOURCE]


def forget_old_query(conn, appid):
    """清掉这款游戏以前查询留下的数据，让这次查询覆盖它。不提交，调用者统一提交。

    清 raw_query_targets 里这款的全部行，和这些日期下按截止日存的评测数、评测抽样及采集记录
    （request_key 都是 "appid|截止日|…"）。某个日期正好也是这款 train / calib 样本的截止日时，
    那天的评测是它们的，不清。返回清掉了哪些日期。
    """
    tables = {name for (name,) in conn.execute("SELECT name FROM sqlite_master WHERE type = 'table'")}
    if "raw_query_targets" not in tables:
        return []
    dates = [d for (d,) in conn.execute("SELECT cutoff_date FROM raw_query_targets WHERE appid = ?", (appid,))]
    keep = set()
    if "cleaned_samples" in tables:
        keep = {
            d
            for (d,) in conn.execute(
                "SELECT cutoff_date FROM cleaned_samples WHERE appid = ? AND split != ?", (appid, SPLIT_QUERY)
            )
        }
    cleared = sorted(d for d in dates if d not in keep)
    for d in cleared:
        for table in BY_CUTOFF_TABLES:
            if table in tables:
                conn.execute(f"DELETE FROM {table} WHERE appid = ? AND cutoff_date = ?", (appid, d))
        if "raw_crawl_log" in tables:
            for source in BY_CUTOFF_SOURCES:
                conn.execute(
                    "DELETE FROM raw_crawl_log WHERE source = ? AND request_key LIKE ?", (source, f"{appid}|{d}|%")
                )
    conn.execute("DELETE FROM raw_query_targets WHERE appid = ?", (appid,))
    return cleared


# 等别的线程写完的最长秒数。各路的写入都是很短的事务，正常等不到这么久
SQLITE_BUSY_TIMEOUT = 60


def crawl_in_parallel(appid, today, api_key, workers):
    """几路数据源同时采这一款。每路一个线程、各开一个 SQLite 连接（连接不能跨线程用）。

    只有两处有先后，放在同一路里按顺序跑：评测抽样要用商店信息里的上架时刻，
    价格历史要先换到 ITAD 编号。限速按网站算、所有线程一起排队（crawler/http.py），并行不会超速。
    某一路出错就把异常抛出来，查询失败、不估算。
    """

    def run(*steps):
        def lane():
            conn = sqlite3.connect(DB_PATH, timeout=SQLITE_BUSY_TIMEOUT)
            try:
                for step in steps:
                    step(conn)
            finally:
                conn.close()

        return lane

    lanes = {
        "商店信息、评测抽样": run(
            lambda conn: crawl_store_items(conn, [appid]),
            lambda conn: crawl_reviews(conn, [appid], today, workers),
        ),
        "标签名单": run(crawl_tag_names),
        "ITAD 编号、价格历史": run(
            lambda conn: crawl_itad_ids(conn, [appid], api_key),
            lambda conn: crawl_price_history(conn, [appid], api_key),
        ),
        "月度在线": run(lambda conn: crawl_steamcharts(conn, [appid], workers)),
        "评测数": run(lambda conn: crawl_review_counts(conn, [appid], today, workers)),
    }
    with ThreadPoolExecutor(max_workers=len(lanes)) as pool:
        futures = {name: pool.submit(lane) for name, lane in lanes.items()}
        for name, future in futures.items():
            try:
                future.result()
            except Exception:
                logger.exception("采集 %s 出错", name)
                raise


def main():
    parser = argparse.ArgumentParser(description="估一款游戏到今天为止的销量")
    parser.add_argument("appid", type=int, help="Steam 上的游戏编号")
    parser.add_argument("--workers", type=int, default=4, help="评测和在线人数同时发请求的线程数，默认 4")
    args = parser.parse_args()
    appid = args.appid

    setup_logging("query.log")
    api_key = load_api_key()
    # 冻结文件先读：没有就在联网之前报错
    frozen = joblib.load(FROZEN_MODEL_PATH)
    # 截止日取今天（UTC），和其他时间戳一样用 UTC
    today = datetime.now(UTC).strftime("%Y-%m-%d")

    conn = sqlite3.connect(DB_PATH)
    try:
        # 1. 记下要查谁：先清掉这款旧的 query 数据（同一天查过的也清），只留这一次
        with conn:
            conn.execute(CREATE_QUERY_TABLE_SQL)
            forget_old_query(conn, appid)
            conn.execute("INSERT INTO raw_query_targets VALUES (?, ?, ?)", (appid, today, now_utc_str()))
            # 商店信息、价格史、月度在线按 appid 存，全量采集采过就会跳过；
            # 单款查询要估今天，所以忘掉旧结局重采，新数据整款覆盖旧的（历史样本按截止日截取，不受影响）
            crawl_log.ensure_table(conn)
            for source in (store_items.SOURCE, itad.SOURCE_HISTORY, steamcharts.SOURCE):
                crawl_log.forget(conn, source, appid)

    finally:
        conn.close()

    # 2. 采这一款：几路数据源同时采，见 crawl_in_parallel
    crawl_in_parallel(appid, today, api_key, args.workers)

    # 3. 重跑清洗，只重算这一款：用另一个进程跑总入口，和手动敲 python -m etl.pipeline --appid 完全一样
    subprocess.run([sys.executable, "-m", "etl.pipeline", "--appid", str(appid)], check=True)

    # 4. 读这一款的样本行
    conn = sqlite3.connect(DB_PATH)
    try:
        sample = pd.read_sql_query(
            "SELECT * FROM cleaned_samples WHERE sample_id = ?",
            conn,
            params=(make_sample_id(SPLIT_QUERY, appid, today),),
        )
        title_row = conn.execute("SELECT name FROM raw_store_items WHERE appid = ?", (appid,)).fetchone()
    finally:
        conn.close()

    if sample.empty:
        sys.exit(f"appid={appid} 没进样本表：不是游戏（DLC、原声带等）、还没上架，或者一条评测都没有")

    units, low, high, divergence = estimate(sample, frozen)
    reviews = sample["total_reviews"].iloc[0]
    title = title_row[0] if title_row else "（未知名称）"
    label = confidence_label(reviews, divergence)

    print(f"{title}（{appid}）  截止 {today}，评测 {reviews} 条")
    print(f"估计销量：约 {units:,.0f} 份")
    print(f"{INTERVAL_LEVEL:.0%} 区间：{low:,.0f} ～ {high:,.0f} 份")
    print(f"置信标签：{label}")


# 讲解视频的取数要导入 estimate，导入时不能跑采集
if __name__ == "__main__":
    main()
