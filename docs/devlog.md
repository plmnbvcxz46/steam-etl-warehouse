# devlog

按日期记录改造阶段（数仓、Web、FineBI 联动）的决策、改动与踩坑。原项目估算部分的记录见 `docs/archive/devlog.md`。

## 2026-11-26（Web 并行分支与反馈快照回流设计 · Antigravity）

- 从 `feat/warehouse` 切出 `feat/web` 分支，与另一边的 FineBI 看板工作并行推进：FineBI 侧主要产出看板文件及必要时微调视图/讲稿，Web 侧主要开发 `web/` 模块，文件互不重叠；开发测试阶段注意不要让测试 `query` 行污染 FineBI 共用库里的 `v_market`。
- `fact_feedback` 新增 `report_date DATE` 列（可空，位于 `claimed_value` 之后），已在 `sql/01_tables.sql`、`docs/DEVELOPMENT.md` 和本地 MySQL `steam_dw` 同步更新。
  - 原因：Steam 官方公布的销量大多是某个历史日期的快照，用户查的是今天的预测，但手头的官方真值可能是几个月前的数字；若直接把旧销量覆盖到今天的预测行，会出现“旧销量配新评测数”的时间错位，污染看板和后续模型校准。
- 确定反馈采纳时的分流与回流规则：
  - 未填 `claimed_value`（仅定性评价）：只把 `fact_feedback.status` 改为 `采纳`，不动真值也不回流。
  - 填了 `claimed_value`（前端要求同时填 `source_note`，以满足手填表导入校验）：
    - **MySQL 侧（同一事务）**：改 `fact_feedback.status = '采纳'`；若 `report_date` 为空或等于当前样本的 `cutoff_date`，同时更新该样本的 `fact_sales.truth_value`；若 `report_date` 与 `cutoff_date` 不同，不覆盖当前样本的 `truth_value`，仅当 `fact_sales` 恰好已有 `(appid, report_date)` 对应行时更新那一行。
    - **SQLite 回流**：按 `COALESCE(report_date, cutoff_date)` 写入 `raw_truth_manual`（`INSERT OR REPLACE`），并同步原子追加到 `data/source/sales_truth_manual.csv`（因为 `crawler/sources/manual_truth.py` 每次运行都会用 CSV 整表替换 `raw_truth_manual`，只写 SQLite 下次重跑爬虫会被清空）。
- 回流与网页增量入库的运维日志直接复用现有 `etl_log` 表，不另建新表，保持“11 张业务表 + 1 张 `etl_log`”的数仓结构；后端常规运行日志走 `common.log.setup_logging("web.log")`。
