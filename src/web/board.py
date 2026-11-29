"""市场看板 7 张图的数据：从 MySQL 的视图现算，网页用 ECharts 画。

口径和 FineBI 看板一致（讲稿第 18 节、DEVELOPMENT 第 11 节）。算一趟约 1 分钟（主要是 v_playtime 要扫
170 万条评测），所以不在每次打开页面时算：网页启动时算一次，之后每次现场查询装进 MySQL 后在后台重算，
接口只返回最近一次的结果。
"""

import logging
import threading
from datetime import datetime
from decimal import Decimal

import pandas as pd

from etl.warehouse.load import connect_mysql

log = logging.getLogger(__name__)

PRICE_TIERS = ["免费", "<$5", "$5–10", "$10–20", "$20–40", "$40–60", "$60+"]
LANGS = ["英语", "俄语", "简体中文", "繁体中文", "西班牙语", "巴西葡萄牙语", "德语", "法语", "波兰语", "土耳其语", "韩语", "日语"]
# 讲稿 18.7：至少 150 款的标签里，语言之间差别最明显的 18 个
LANG_TAGS = ["Anime", "FPS", "Horror", "Management", "Massively Multiplayer", "Platformer", "Puzzle", "RTS",
             "Racing", "Relaxing", "Roguelike", "Simulation", "Sports", "Strategy", "Survival", "Violent",
             "Visual Novel", "Zombies"]
MIN_CELL_GAMES = 30  # 图 4 不到 30 款的格子，中位数不作数


def fetch(sql):
    my = connect_mysql()
    try:
        with my.cursor() as cur:
            cur.execute(sql)
            cols = [d[0] for d in cur.description]
            df = pd.DataFrame(list(cur.fetchall()), columns=cols)
    finally:
        my.close()
    # MySQL 的 DECIMAL 读出来是 Decimal，转成浮点才能算中位数
    for col in df.columns:
        if df[col].map(lambda v: isinstance(v, Decimal)).any():
            df[col] = df[col].astype(float)
    return df


def records(df):
    return [{k: (None if pd.isna(v) else v.item() if hasattr(v, "item") else v) for k, v in row.items()}
            for row in df.to_dict("records")]


def price_tier(p):
    if p == 0:
        return "免费"
    for edge, name in ((5, "<$5"), (10, "$5–10"), (20, "$10–20"), (40, "$20–40"), (59, "$40–60")):
        if p < edge:
            return name
    return "$60+"  # $60+ 的线划在 59，让 59.99 的 3A 落进去


def sales_tier(market):
    g = market.groupby(["sales_tier_no", "sales_tier"], as_index=False).agg(games=("appid", "size"), sales=("sales", "sum"))
    return records(g.sort_values("sales_tier_no")[["sales_tier", "games", "sales"]].rename(columns={"sales_tier": "tier"}))


def price():
    df = fetch("""SELECT m.appid, m.sales, p.price_at_cutoff_usd AS price
                  FROM v_market m JOIN fact_price_summary p ON p.sample_id = m.sample_id
                  WHERE p.price_at_cutoff_usd IS NOT NULL""")
    df["tier"] = df["price"].map(price_tier)
    g = df.groupby("tier").agg(games=("appid", "size"), median=("sales", "median"), total=("sales", "sum"))
    return records(g.reindex(PRICE_TIERS).reset_index())


def tag(market):
    # 一款游戏的玩家平分给它的前 5 个标签，所有格子加起来就是整个市场
    tags = fetch("SELECT appid, tag_name FROM dim_game_tag WHERE tag_rank <= 5")
    df = tags.merge(market[["appid", "sales"]], on="appid")
    df["share"] = df["sales"] / df.groupby("appid")["appid"].transform("size")
    g = df.groupby("tag_name").agg(area=("share", "sum"), median=("sales", "median"), games=("appid", "size"))
    g = g[g["area"] > 0].sort_values("area", ascending=False)
    return records(g.reset_index().rename(columns={"tag_name": "tag"}))


def discount():
    df = fetch("""SELECT sales, freq_tier, freq_tier_no, cut_tier, cut_tier_no
                  FROM v_discount WHERE game_age_years BETWEEN 2 AND 6""")
    g = df.groupby(["freq_tier_no", "freq_tier", "cut_tier_no", "cut_tier"], as_index=False)["sales"].agg(
        median="median", games="size")
    g["counts"] = g["games"] >= MIN_CELL_GAMES
    return records(g.sort_values(["freq_tier_no", "cut_tier_no"]).drop(columns=["freq_tier_no", "cut_tier_no"])
                   .rename(columns={"freq_tier": "freq", "cut_tier": "cut"}))


def month():
    rel = fetch("""SELECT m.sales, MONTH(g.release_date) AS mon
                   FROM v_market m JOIN dim_game g ON g.appid = m.appid
                   WHERE g.release_date IS NOT NULL AND m.game_age_years BETWEEN 2 AND 6""")
    season = fetch("SELECT mon, AVG(vs_year_avg) AS vs FROM v_season GROUP BY mon")
    g = rel.groupby("mon").agg(median=("sales", "median"), games=("sales", "size"), total=("sales", "sum"))
    g = g.join(season.set_index("mon")).reindex(range(1, 13))
    return records(g.reset_index())


def playtime():
    df = fetch("SELECT sales, playtime_tier, playtime_tier_no FROM v_playtime")
    g = df.groupby(["playtime_tier_no", "playtime_tier"], as_index=False)["sales"].agg(
        median="median", games="size", total="sum")
    return records(g.sort_values("playtime_tier_no").drop(columns="playtime_tier_no").rename(columns={"playtime_tier": "tier"}))


def language():
    df = fetch("SELECT appid, tag_name, lang_name, sales, lang_sales, market_share FROM v_language")
    df = df[df["tag_name"].isin(LANG_TAGS) & df["lang_name"].isin(LANGS)]
    g = df.groupby(["tag_name", "lang_name"]).agg(ls=("lang_sales", "sum"), s=("sales", "sum"),
                                                  market=("market_share", "mean"), games=("appid", "nunique"))
    g["share"] = g["ls"] / g["s"]  # 这类游戏的玩家里，这门语言占多少
    g["pref"] = g["share"] / g["market"]  # 偏好倍数：除以这门语言在全市场占多少
    g = g.reset_index().rename(columns={"tag_name": "tag", "lang_name": "lang"})
    return {"tags": LANG_TAGS, "langs": LANGS, "cells": records(g[["tag", "lang", "pref", "share", "market", "games"]])}


def compute():
    started = datetime.now()
    market = fetch("SELECT appid, sales, sales_tier, sales_tier_no FROM v_market")
    data = {
        "games": len(market),
        "sales_tier": sales_tier(market),
        "price": price(),
        "tag": tag(market),
        "discount": discount(),
        "month": month(),
        "playtime": playtime(),
        "language": language(),
        "computed_at": datetime.now().strftime("%m-%d %H:%M"),
    }
    log.info("看板数据算好：%d 款，用时 %.0f 秒", len(market), (datetime.now() - started).total_seconds())
    return data


_cache = {"data": None}
_lock = threading.Lock()  # 同一时间只算一趟
_pending = threading.Event()  # 算的时候又来了新的请求，算完再补一趟


def refresh():
    """重算一趟，换掉缓存。正在算时再调用，只记一笔，算完补一趟，不会排一长队。"""
    if not _lock.acquire(blocking=False):
        _pending.set()
        return
    try:
        while True:
            _pending.clear()
            try:
                _cache["data"] = compute()
            except Exception:
                log.exception("看板数据计算失败，保留上一次的结果")
            if not _pending.is_set():
                break
    finally:
        _lock.release()


def refresh_in_background():
    threading.Thread(target=refresh, daemon=True).start()


def current():
    """最近一次算好的结果；还没算过（刚启动）就等这一趟算完。"""
    if _cache["data"] is None:
        with _lock:
            pass
        if _cache["data"] is None:
            refresh()
    return _cache["data"]
