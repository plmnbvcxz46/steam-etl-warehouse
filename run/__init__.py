"""一键运行：python -m run，按阶段跑 crawl -> pipeline -> analysis -> load -> viz。

默认跳过采集；--from <阶段> 从某一阶段开始。只按顺序调用各模块的入口，不放业务逻辑。
设计见 docs/DEVELOPMENT.md 的"一键运行"一节。
"""
