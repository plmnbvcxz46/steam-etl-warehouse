"""清洗的总入口：python -m etl.pipeline [--appid 编号]

按顺序重建全部 cleaned 表，最后建样本表。不联网，只读 raw 表，随时可以重跑。
各脚本自己的入口照常能用（如 python -m etl.pipeline.games），改了某一张表的规则时单独重建它。

--appid 只重算这一款（网页现场查询用）：各 cleaned 表只删这一款的行再写，跳过销量真值（和单款无关）。
各款游戏的清洗互不依赖，结果和全量重建后这一款的行一样。

顺序：样本表要读前面所有的表，所以排在最后；前面几张互相不依赖。
"""

import argparse

from common.log import setup_logging
from etl.pipeline import charts, games, prices, review_counts, sales_truth
from etl.pipeline.samples import build

parser = argparse.ArgumentParser(description="清洗：raw 表 -> cleaned 表")
parser.add_argument("--appid", type=int, help="只重算这一款（网页现场查询用）")
appid = parser.parse_args().appid

# 日志只在这里配置一次：后面各脚本再配置不会生效，所有日志都写进同一个文件
setup_logging("pipeline.log")

games.main(appid)
prices.main(appid)
review_counts.main(appid)
charts.main(appid)
if appid is None:
    sales_truth.main()
build.main(appid)
