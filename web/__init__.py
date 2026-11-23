"""Flask 网站：单款估算页、分析页、浏览页。

分析页和浏览页只读 MySQL；估算页调 query 现场估算，再对这一款做一次增量装载。
设计见 docs/DEVELOPMENT.md 的"展示"一节。
"""
