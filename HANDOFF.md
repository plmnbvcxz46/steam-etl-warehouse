# 交接说明（云端会话的记忆）

云端容器没有记忆目录，回收后什么都不留，进度和用户偏好记在这里。接手的会话先读这个文件。课程交完（12-06）后删掉（`git rm HANDOFF.md`），内容不进别的文档。

## 进度（2026-11-28）

- 已做完：数仓（11 张表、约 362 万行、5 个视图）、FineBI 看板 7 张图、网页"水线"（搜索、现场查询、结果 5 页、市场看板、反馈审核回流）。`pytest` 126 个全过。
- 已做完：`docs/diagrams/` 两张图，给仓库外的 `07.数据流向架构图`，用户回电脑后复制过去。
  - `数据流向图.png`：Mermaid 源文件 `dataflow.mmd`，照第 02 组的样子分六个阶段（采集、清洗与样本、建模与检验、装载入仓、分析展示、网页应用），含 archive 里原项目的预测部分。
  - `架构图.png`：源文件 `architecture.html`（SVG），`node docs/diagrams/render.js architecture 架构图` 导出。六层（公共支撑、数据源、采集与清洗、建模、数据仓库、应用）加右栏技术栈、外部服务、核心特色。
- 正在做：讲解视频，要重新做（见下）。
- 没开始：`01.PPT`（答辩 PPT）、`02.大作业报告`，都在仓库外面。

## 云端环境怎么搭

数据不在 git 里，在 Release `data-2026-11-28`（`steam.db` 加冻结模型，157 MB 的 zip）。

```bash
# gh release download 走 GraphQL，云端被拦；用 REST 按资源编号下
gh api repos/plmnbvcxz46/steam-etl-warehouse/releases/tags/data-2026-11-28 --jq '.assets[] | "\(.id) \(.name)"'
gh api -H "Accept: application/octet-stream" repos/plmnbvcxz46/steam-etl-warehouse/releases/assets/<编号> > /tmp/steam-data.zip
unzip -o /tmp/steam-data.zip          # 在仓库根目录，落到 data/
pip install --ignore-installed blinker -r requirements.txt
apt-get install -y mysql-server fonts-noto-cjk
```

- 密钥：用户放在云端环境变量里（`ITAD_API_KEY`、`MYSQL_*`、`ADMIN_PASSWORD`）。代码只读 `.env` 文件，所以要从环境变量生成 `.env`，不入 git。
- MySQL：`mkdir -p /var/run/mysqld && chown mysql:mysql /var/run/mysqld`，后台跑 `mysqld_safe`，用 root 建库 `steam_dw` 和环境变量里的账号，再 `python -m warehouse`（约 1 分钟）。容器重启后 mysqld 会停，要重新拉起来，数据还在。
- 网页：`python -m web`，http://127.0.0.1:5000。
- Mermaid 导出：`npm install @mermaid-js/mermaid-cli`（设 `PUPPETEER_SKIP_DOWNLOAD=1`），puppeteer 配置里 `executablePath` 指向 `/opt/pw-browsers/chromium`，加 `--no-sandbox`；字体用 Noto Sans CJK SC。
- 有 ITAD 密钥，现场查询五路都通（11-28 试过 Team Fortress 2，约 20 秒）。

## 讲解视频

- 用户没有电脑，只能在手机上看。在云端渲染成视频发给用户。10 分钟以内，先写剧本，剧本给用户看过再做。
- **11-28 做过一版，用户看完说重新弄，剧本和代码都丢了，不要沿用**：五节（背景、爬取、模型、数仓、查询）、网页水线配色、37 镜、6 分半、无声带字幕，前四节画布动画，第五节网页录屏。用户没说哪里不满意，重做前先问清方向，别照那版的路子改。
- `slides/video/` 是原项目的讲解动画（28 镜，4 分 24 秒），可以参考它逐帧录制的做法。
- 那一版里查实的事，重做时用得上：
  - 模型重跑过，数和原视频不一样：树模型估对比例 46.0%（不是 46.2%）；有信号 B 的 3722 款，只用信号 A 52.6%、融合 63.6%（+11.0 个百分点）；近年 116 款误差 0.742 → 0.638 → 0.575，估对比例校准后和融合都是 37.1%；Vampire Survivors 估 1037 万份（617 万 ~ 1763 万）。
  - 取数：`python -m slides.video.export_data <输出 json>`，约 30 秒，不用 `.venv`。`v_market` 11801 款，6 个销量档加起来正好。
  - 渲染：`slides/video/render.mjs` 里 Playwright 的技能目录路径在云端不存在，用 `NODE_PATH=$(npm root -g)` 引入预装的 `playwright`；系统字体 Noto Sans CJK SC、Inter 都有。逐帧截图约每秒 19 帧。
  - 录网页：Playwright 加 CDP `Page.startScreencast`，视口 1536×864、`deviceScaleFactor` 1.25，出 1920×1080 约 56 帧/秒，带时刻；无头浏览器不画鼠标，要自己注入一个跟着走的箭头。
  - 现场查询：Stardew Valley 11-28 已经查过，当天再点不会现场采集。数仓里没有的游戏才会新增，比如光与影：33号远征队（1903340），首页打"光与影"就能搜到（Steam 中文名），现场查询约 12 秒，估 664 万。
  - 查询后看板在后台重算约 1 分钟，马上去看款数不会变。反馈表"来源说明"必填。
  - 演示会写数据：录前备份 `data/steam.db`、`mysqldump steam_dw`、`data/source/sales_truth_manual.csv`，录完还原（MySQL 导入约 40 秒）。11-28 录的那次已经还原。
  - 旁白：环境变量里没有 `DASHSCOPE_API_KEY`，要配音得请用户加。

## 用户的偏好

- **先讨论再动手**：新设计一次推一两个点，别弹选择题，文档先给大纲。已经定下的设计，同步时直接改。
- **别越做越多**：只做最小版本，不拿截止日期压用户。
- **不要力大砖飞**：有现成工具就用现成工具（比如流程图用 Mermaid），别一笔笔硬画。
- **参考第 02 组**：图、PPT、报告的样子和范围以第 02 组为准，只做他们有的部分。
- **大白话**：讲概念先讲用途和真实例子。用户不听课。
- **页面上的文字服务于设计**：页面上只放名词、数字、单位。不写句子、问句、口语、注脚和操作说明，这些留给讲稿。
- **网页的美术**：
  - 在现有版本上微调，不推倒重来。
  - 黄色只表示估算。
  - 零圆角，不用卡片、胶囊。
  - 要留白，别贴着水线。
  - 颜色往浓里调要克制。
- **销量是中心**：分析面向整个市场，找销量本身的规律。
- **改一处，各处同步**：改了设计，`DEVELOPMENT.md`、`PRESENTATION.md`、白板一起改。白板是 claude.ai 的 artifact `https://claude.ai/artifact/3aeh6t5FZZMqcQ3TVb4oXq`，用 ArtifactData 改，每次写都带 `if_version`。
- **文档里的结构图**用 Mermaid 直接画，不写"见白板"。
- **删掉的东西**直接删干净，不留"已删除""已作废"这类说明。
- **游戏名写全**：写 Team Fortress 2（appid 440），别写 TF2，用户会以为是 Titanfall 2。
- **query 样本**：v_market 里网页查出来的 query 样本（比如 Counter-Strike 2）是有意留着的，别提议删。
- **提交和分支**：
  - 提交信息格式是 `类型: 描述`，不加任何 AI 署名，`Co-Authored-By` 也不加。
  - 分支名 `类型/简述`，推送前跑 `pytest`。
  - 组里的规矩：整理文件只移动，不删除。

## 课程要求（摘要）

- 答辩 12-01（腾讯会议，用户还没最终确认），提交 12-06。报告每人一份，10 页以上。视频可选，10 分钟以内。
- 评分：核心业务表不少于 10 张，核心数据不少于 100 万条；还提到索引和 EXPLAIN、事务、主外键、binlog 恢复、主从复制。范围上只做参考项目（第 02 组）里有的部分。
