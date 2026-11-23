"""数仓装载：SQLite 的 cleaned_* / result_* 表 -> MySQL 星座模型。

只读 SQLite，只写 MySQL，不反向调用前面的模块。职责：建库建表（执行 sql/ 下的文件）、
拆成维度和事实写进 MySQL、价格 SCD2、增量水位线和检查点、ETL 日志、建视图和索引。
设计见 docs/DEVELOPMENT.md 的"数据仓库"一节。
"""
