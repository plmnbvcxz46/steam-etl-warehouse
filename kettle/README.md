# kettle

Kettle 的转换（`.ktr`）和作业（`.kjb`）：读 SQLite 生成日期、游戏、标签维度，读 `data/source/` 下的 CSV 装真值表，写进 MySQL，并写 ETL 日志。

运行需要在 Kettle 的 `lib` 目录放 SQLite 和 MySQL 的 JDBC 驱动。设计见 `docs/DEVELOPMENT.md` 的"装载"一节。
