# AGENTS.md

给在本仓库工作的人和 AI 代理。

## 现状

本仓库从 steamsales-estimator 改造而来（原项目定稿是 tag `v1.0`），要在原有的销量估算基础上，加 MySQL 数仓、ETL、FineBI 看板和 Web 展示。

`docs/archive/` 下是原项目的文档，和现有代码的分层一样，只作参考：可以借鉴，不约束新方向。`docs/DEVELOPMENT.md` 是设计（原项目的预测和改造的分析合在一起，`docs/devlog.md`、`docs/PRESENTATION.md` 也一样），同样只作参考：开发中发现更好的做法就直接改，改完回来更新它；大的取舍先和人商量。

## 约定

- Python 3.11+，依赖写入 `requirements.txt`。
- 密钥只放 `.env`；`data/steam.db` 不入 git。
- 网络请求按站点限速；不爬 SteamDB。
- 提交信息 `类型: 描述`（feat / fix / docs / refactor / perf / style / chore / test）。不加任何 AI 署名，作者只用提交者本人的 git 身份。

## 分支与推送

- `main` 只放能跑通的稳定版本，改动在分支上做，完成后合并。
- 分支名：`类型/简述`，小写加连字符，类型同提交类型。
- 推送前先跑 `pytest`；不强推 `main`。
- 远程名用 `origin`，指向 GitHub 的 `plmnbvcxz46/steam-etl-warehouse`。

## 健壮性

- 数据过滤不静默丢行，每条规则都写日志。
- 网络采集拿到的响应先校验再用，缺字段或异常值写日志并跳过，不让整批任务崩掉。
- 网络请求要有超时、重试与退避；任务可中断重跑，结果不变。
- 写数据库用事务，一批写完再提交；写其他文件先写临时文件再改名。
- 不吞异常：捕获后要记录原因；关键假设用断言或测试守住。
