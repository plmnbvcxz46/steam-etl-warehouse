"""市场看板的 7 张图：从 MySQL 读视图，用 matplotlib 画成 SVG，放进 web/static/bi/。

口径和 FineBI 看板一致（讲稿第 4 节、DEVELOPMENT 第 4 节）。数仓装载或现场查询后重跑：
    python -m web.charts
"""

import logging
import os
from decimal import Decimal
import tempfile

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
import numpy as np  # noqa: E402
import pandas as pd  # noqa: E402
from matplotlib.colors import BoundaryNorm, ListedColormap  # noqa: E402
from matplotlib.ticker import FuncFormatter  # noqa: E402

from common.log import setup_logging  # noqa: E402
from common.paths import PROJECT_ROOT  # noqa: E402
from warehouse.load import connect_mysql  # noqa: E402

log = logging.getLogger(__name__)

OUT_DIR = PROJECT_ROOT / "web" / "static" / "bi"

# 和网页 style.css 同一套颜色
INK, INK2, INK3, HAIR = "#10202E", "#4E6072", "#98A8B8", "#CDD8E2"
BLUES = ["#B5D4F4", "#85B7EB", "#378ADD", "#185FA5", "#0C447C", "#042C53"]
BLUE, GREY = "#378ADD", "#B4B2A9"
# 每款销量中位数的同一把尺子：图 3、图 4 都按它分六段
MEDIAN_EDGES = [3000, 5500, 10000, 30000, 100000]

W, H = 5.6, 3.6  # 单张图的尺寸（英寸），网格里三张一排
FONT = 10

SALES_TIERS = ["1 万以下", "1–5 万", "5–10 万", "10–50 万", "50–100 万", "100 万以上"]
PRICE_TIERS = ["免费", "<$5", "$5–10", "$10–20", "$20–40", "$40–60", "$60+"]
FREQ_TIERS = ["一年不到 2 次", "2–4 次", "4–8 次", "8 次以上"]
CUT_TIERS = ["30% 以内", "31–50%", "51–75%", "75% 以上"]
PLAY_TIERS = ["不到 1 小时", "1–2 小时", "2–5 小时", "5–10 小时", "10–20 小时", "20–50 小时", "50 小时以上"]
LANGS = ["英语", "俄语", "简体中文", "繁体中文", "西班牙语", "巴西葡萄牙语", "德语", "法语", "波兰语", "土耳其语", "韩语", "日语"]
LANG_SHORT = ["英语", "俄语", "简中", "繁中", "西语", "巴葡", "德语", "法语", "波兰", "土耳其", "韩语", "日语"]
# 讲稿 4.7：至少 150 款的标签里，语言之间差别最明显的 18 个
LANG_TAGS = ["Anime", "FPS", "Horror", "Management", "Massively Multiplayer", "Platformer", "Puzzle", "RTS",
             "Racing", "Relaxing", "Roguelike", "Simulation", "Sports", "Strategy", "Survival", "Violent",
             "Visual Novel", "Zombies"]
PREF_EDGES = [0.5, 0.8, 1.25, 2]
PREF_COLORS = ["#D85A30", "#F0997B", "#F1EFE8", "#85B7EB", "#185FA5"]


def setup_style():
    plt.rcParams.update({
        "font.family": ["Noto Sans SC", "Microsoft YaHei", "sans-serif"],
        "font.size": FONT,
        "text.color": INK2,
        "axes.labelcolor": INK2,
        "axes.edgecolor": HAIR,
        "axes.linewidth": 0.8,
        "axes.spines.top": False,
        "axes.spines.right": False,
        "axes.facecolor": "none",
        "figure.facecolor": "none",
        "xtick.color": INK2,
        "ytick.color": INK2,
        "xtick.major.size": 0,
        "ytick.major.size": 0,
        "axes.grid": False,
        "grid.color": HAIR,
        "grid.linewidth": 0.6,
        "grid.linestyle": (0, (3, 3)),
        "svg.fonttype": "none",
        "figure.constrained_layout.use": True,  # 字留成文字，跟着页面清晰缩放
        "axes.unicode_minus": False,
    })


def wan(v, _=None):
    """销量写法和讲稿一致：1 万以下写整数，以上写 X 万、X 亿。"""
    if v >= 1e8:
        return f"{v / 1e8:.1f} 亿".replace(".0 ", " ")
    if v >= 1e4:
        return f"{v / 1e4:.1f} 万".replace(".0 ", " ")
    return f"{v:,.0f}"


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


def save(fig, name):
    """先写临时文件再改名，网页不会读到写了一半的图。"""
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    path = OUT_DIR / name
    fd, tmp = tempfile.mkstemp(dir=OUT_DIR, suffix=".svg")
    os.close(fd)
    fig.savefig(tmp, format="svg", transparent=True)
    plt.close(fig)
    os.replace(tmp, path)
    log.info("写出 %s", path.name)


def light_text(rgb_hex):
    r, g, b = (int(rgb_hex[i:i + 2], 16) for i in (1, 3, 5))
    return "white" if 0.299 * r + 0.587 * g + 0.114 * b < 150 else INK


def median_color(v):
    return BLUES[int(np.searchsorted(MEDIAN_EDGES, v, side="right"))]


def legend(fig, colors, labels, title=None):
    """图例统一放在图外正下方，一行排开。"""
    handles = [plt.Rectangle((0, 0), 1, 1, color=c) for c in colors]
    fig.legend(handles, labels, loc="outside lower center", ncol=len(labels), frameon=False,
               fontsize=FONT - 1, handlelength=0.9, handleheight=0.9, columnspacing=1.0, handletextpad=0.4,
               title=title, title_fontsize=FONT - 1)


def median_legend(fig):
    legend(fig, BLUES, ["<3000", "3000–5500", "5500–1 万", "1–3 万", "3–10 万", "10 万+"], "每款销量中位数")


# ---------- 01 销量分档 ----------

def chart_sales_tier(market):
    g = market.groupby("sales_tier_no").agg(games=("appid", "size"), sales=("sales", "sum"))
    share = {"游戏数": g["games"] / g["games"].sum(), "玩家数": g["sales"] / g["sales"].sum()}
    fig, ax = plt.subplots(figsize=(W, H))
    rows = ["玩家数", "游戏数"]
    for y, row in enumerate(rows):
        left = 0
        for i, v in enumerate(share[row]):
            ax.barh(y, v, left=left, height=0.5, color=BLUES[i], edgecolor="none")
            if v >= 0.06:
                ax.text(left + v / 2, y, f"{v:.0%}" if v >= 0.1 else f"{v:.1%}", ha="center", va="center",
                        color=light_text(BLUES[i]), fontsize=FONT - 1)
            left += v
    ax.set_yticks(range(len(rows)), rows)
    ax.set_xlim(0, 1)
    ax.xaxis.set_major_formatter(FuncFormatter(lambda v, _: f"{v:.0%}"))
    ax.spines["left"].set_visible(False)
    legend(fig, BLUES, SALES_TIERS, "销量档")
    save(fig, "01-sales-tier.svg")


# ---------- 02 价格档 ----------

def price_tier(p):
    if p == 0:
        return "免费"
    for edge, name in ((5, "<$5"), (10, "$5–10"), (20, "$10–20"), (40, "$20–40"), (59, "$40–60")):
        if p < edge:
            return name
    return "$60+"


def chart_price():
    df = fetch("""SELECT m.appid, m.sales, p.price_at_cutoff_usd AS price
                  FROM v_market m JOIN fact_price_summary p ON p.sample_id = m.sample_id
                  WHERE p.price_at_cutoff_usd IS NOT NULL""")
    df["tier"] = df["price"].map(price_tier)
    g = df.groupby("tier").agg(n=("appid", "size"), med=("sales", "median"), total=("sales", "sum"))
    g = g.reindex(PRICE_TIERS)
    fig, ax = plt.subplots(figsize=(W, H))
    ax.set_xscale("log")
    for name, r in g.iterrows():
        color = GREY if name == "免费" else BLUE
        size = r["n"] * 0.55
        ax.scatter(r["med"], r["total"], s=size, color=color, alpha=0.75, edgecolor="white", linewidth=0.8)
        below = name == "$20–40"  # 和免费挨得近，一个放上一个放下
        gap = np.sqrt(size) / 2 + 3  # 字放在泡的边外
        ax.annotate(name, (r["med"], r["total"]), xytext=(0, -gap if below else gap), textcoords="offset points",
                    ha="center", va="top" if below else "bottom", fontsize=FONT - 1, color=INK)
    ax.set_xlim(800, 6e5)
    ax.set_ylim(0, g["total"].max() * 1.25)
    ax.xaxis.set_major_formatter(FuncFormatter(wan))
    ax.yaxis.set_major_formatter(FuncFormatter(wan))
    ax.set_xlabel("每款销量中位数")
    ax.set_ylabel("整档玩家")
    ax.grid(axis="y")
    save(fig, "02-price.svg")


# ---------- 03 标签 ----------

def squarify(values, x, y, w, h):
    """按面积切矩形树图（Bruls 的 squarified 算法），values 从大到小。"""
    rects = []
    values = list(values)
    while values:
        short = min(w, h)
        row = [values[0]]
        i = 1

        def worst(r):
            s = sum(r)
            return max(max(short * short * v / (s * s), s * s / (short * short * v)) for v in r)

        while i < len(values) and worst(row + [values[i]]) <= worst(row):
            row.append(values[i])
            i += 1
        s = sum(row)
        if w >= h:
            rw = s / h
            cy = y
            for v in row:
                rects.append((x, cy, rw, v / rw))
                cy += v / rw
            x, w = x + rw, w - rw
        else:
            rh = s / w
            cx = x
            for v in row:
                rects.append((cx, y, v / rh, rh))
                cx += v / rh
            y, h = y + rh, h - rh
        values = values[i:]
    return rects


def chart_tag(market):
    tags = fetch("SELECT appid, tag_name FROM dim_game_tag WHERE tag_rank <= 5")
    df = tags.merge(market[["appid", "sales"]], on="appid")
    df["share"] = df["sales"] / df.groupby("appid")["appid"].transform("size")
    g = df.groupby("tag_name").agg(area=("share", "sum"), med=("sales", "median"), n=("appid", "size"))
    g = g[g["area"] > 0].sort_values("area", ascending=False)
    w, h = W * 100, (H - 0.45) * 100
    areas = g["area"] / g["area"].sum() * w * h
    fig, ax = plt.subplots(figsize=(W, H))
    for (name, r), (rx, ry, rw, rh) in zip(g.iterrows(), squarify(areas, 0, 0, w, h)):
        color = median_color(r["med"])
        ax.add_patch(plt.Rectangle((rx, ry), rw, rh, facecolor=color, edgecolor="#F5F7F9", linewidth=0.6))
        size = FONT - 2
        if rh > size * 2.6 and rw > len(name) * size * 0.95 + 10:  # 估一下字宽，放不下就不写
            ax.text(rx + 4, ry + rh - 4, name, ha="left", va="top", fontsize=size, color=light_text(color))
    ax.set_xlim(0, w)
    ax.set_ylim(0, h)
    ax.axis("off")
    median_legend(fig)
    save(fig, "03-tag.svg")


# ---------- 04 打折 ----------

def chart_discount():
    df = fetch("SELECT sales, freq_tier_no, cut_tier_no FROM v_discount WHERE game_age_years BETWEEN 2 AND 6")
    g = df.groupby(["freq_tier_no", "cut_tier_no"])["sales"].agg(["median", "size"])
    fig, ax = plt.subplots(figsize=(W, H))
    for i in range(4):
        for j in range(4):
            med, n = g.loc[(i + 1, j + 1)] if (i + 1, j + 1) in g.index else (np.nan, 0)
            color = median_color(med) if n >= 30 else "#E6E9EC"  # 不到 30 款，颜色不作数
            ax.add_patch(plt.Rectangle((j, i), 1, 1, facecolor=color, edgecolor="#F5F7F9", linewidth=2))
            if n:
                ax.text(j + 0.5, i + 0.5, wan(med), ha="center", va="center", fontsize=FONT,
                        color=light_text(color) if n >= 30 else INK3)
    ax.set_xlim(0, 4)
    ax.set_ylim(4, 0)
    ax.set_xticks(np.arange(4) + 0.5, CUT_TIERS)
    ax.set_yticks(np.arange(4) + 0.5, FREQ_TIERS)
    ax.xaxis.tick_top()
    ax.set_xlabel("平均降价")
    ax.xaxis.set_label_position("top")
    for s in ax.spines.values():
        s.set_visible(False)
    median_legend(fig)
    save(fig, "04-discount.svg")


# ---------- 05 上架月份 ----------

def chart_month():
    rel = fetch("""SELECT m.sales, MONTH(g.release_date) AS mon
                   FROM v_market m JOIN dim_game g ON g.appid = m.appid
                   WHERE g.release_date IS NOT NULL AND m.game_age_years BETWEEN 2 AND 6""")
    season = fetch("SELECT mon, AVG(vs_year_avg) AS vs FROM v_season GROUP BY mon ORDER BY mon")
    med = rel.groupby("mon")["sales"].median().reindex(range(1, 13))
    fig, (top, bot) = plt.subplots(2, 1, figsize=(W, H), sharex=True, gridspec_kw={"height_ratios": [3, 2], "hspace": 0.12})
    months = np.arange(1, 13)
    top.bar(months, med.values, width=0.55, color=BLUE)
    top.yaxis.set_major_formatter(FuncFormatter(wan))
    top.set_ylabel("每款销量中位数", fontsize=FONT - 1)
    top.grid(axis="y")
    bot.bar(months, season["vs"].values, width=0.55, color=BLUE)
    bot.axhline(0, color=HAIR, linewidth=0.8)
    bot.yaxis.set_major_formatter(FuncFormatter(lambda v, _: f"{v:+.0%}" if v else "0"))
    bot.set_ylim(-0.1, 0.1)
    bot.set_yticks([-0.05, 0, 0.05])
    bot.set_ylabel("在线比全年平均", fontsize=FONT - 1)
    bot.spines["bottom"].set_visible(False)
    bot.set_xticks(months, [f"{m} 月" for m in months], fontsize=FONT - 1)
    save(fig, "05-month.svg")


# ---------- 06 游玩时长 ----------

def chart_playtime():
    df = fetch("SELECT sales, playtime_tier_no FROM v_playtime")
    med = df.groupby("playtime_tier_no")["sales"].median().reindex(range(1, 8))
    fig, ax = plt.subplots(figsize=(W, H))
    x = np.arange(7)
    ax.plot(x, med.values, color=BLUE, linewidth=2, marker="o", markersize=5, markerfacecolor=BLUE,
            markeredgecolor="white", markeredgewidth=1)
    for xi, v in zip(x, med.values):
        ax.annotate(wan(v), (xi, v), xytext=(0, 8), textcoords="offset points", ha="center", fontsize=FONT - 1, color=INK)
    ax.set_yscale("log")
    ax.set_ylim(1000, 1e7)
    ax.yaxis.set_major_formatter(FuncFormatter(wan))
    ax.set_xticks(x, PLAY_TIERS, fontsize=FONT - 2)
    ax.set_ylabel("每款销量中位数")
    ax.grid(axis="y")
    save(fig, "06-playtime.svg")


# ---------- 07 语言 ----------

def chart_language():
    df = fetch("SELECT tag_name, lang_name, sales, lang_sales, market_share FROM v_language")
    df = df[df["tag_name"].isin(LANG_TAGS) & df["lang_name"].isin(LANGS)]
    g = df.groupby(["tag_name", "lang_name"]).agg(ls=("lang_sales", "sum"), s=("sales", "sum"), m=("market_share", "mean"))
    pref = (g["ls"] / g["s"] / g["m"]).unstack().reindex(index=LANG_TAGS, columns=LANGS)
    fig, ax = plt.subplots(figsize=(W * 3, H * 1.15))
    cmap = ListedColormap(PREF_COLORS)
    norm = BoundaryNorm([0] + PREF_EDGES + [99], cmap.N)
    ax.pcolormesh(pref.values.T, cmap=cmap, norm=norm, edgecolors="#F5F7F9", linewidth=1.5)
    for i, tag in enumerate(LANG_TAGS):
        for j in range(len(LANGS)):
            v = pref.iat[i, j]
            color = PREF_COLORS[int(np.searchsorted(PREF_EDGES, v, side="right"))]
            ax.text(i + 0.5, j + 0.5, f"{v:.1f}", ha="center", va="center", fontsize=FONT, color=light_text(color))
    ax.set_xticks(np.arange(len(LANG_TAGS)) + 0.5, [t.replace("Massively Multiplayer", "MMO") for t in LANG_TAGS])
    ax.set_yticks(np.arange(len(LANGS)) + 0.5, LANG_SHORT)
    ax.xaxis.tick_top()
    ax.invert_yaxis()
    for s in ax.spines.values():
        s.set_visible(False)
    labels = ["<0.5", "0.5–0.8", "0.8–1.25", "1.25–2", "≥2"]
    legend(fig, PREF_COLORS, labels, "偏好倍数")
    save(fig, "07-language.svg")


def main():
    setup_logging("web.log")
    setup_style()
    market = fetch("SELECT appid, sales, sales_tier_no FROM v_market")
    log.info("v_market %d 款", len(market))
    chart_sales_tier(market)
    chart_price()
    chart_tag(market)
    chart_discount()
    chart_month()
    chart_playtime()
    chart_language()


if __name__ == "__main__":
    main()
