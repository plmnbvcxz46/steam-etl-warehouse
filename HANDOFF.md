# 交接说明（云端会话的记忆）

云端容器没有记忆目录，回收后什么都不留，进度和用户偏好记在这里。接手的会话先读这个文件。课程交完（12-06）后删掉（`git rm HANDOFF.md`），内容不进别的文档。

## 进度（2026-11-28）

- 已做完：数仓（11 张表、约 362 万行、5 个视图）、FineBI 看板 7 张图、网页"水线"（搜索、现场查询、结果 5 页、市场看板、反馈审核回流）。`pytest` 126 个全过。
- 已做完：`docs/diagrams/` 两张图，给仓库外的 `07.数据流向架构图`，用户回电脑后复制过去。
  - `数据流向图.png`：Mermaid 源文件 `dataflow.mmd`，照第 02 组的样子分六个阶段（采集、清洗与样本、建模与检验、装载入仓、分析展示、网页应用），含 archive 里原项目的预测部分。
  - `架构图.png`：源文件 `architecture.html`（SVG），`node docs/diagrams/render.js architecture 架构图` 导出。六层（公共支撑、数据源、采集与清洗、建模、数据仓库、应用）加右栏技术栈、外部服务、核心特色。
- 正在做：讲解视频（见下）。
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

- 用户没有电脑，只能在手机上看。在云端用无头浏览器录屏，渲染成视频发给用户。10 分钟以内，先写剧本，剧本给用户看过再录。
- 已经给用户看过大纲（约 7 分钟，1536×864）：开场首页 → 搜索"星露谷" → 现场查询（水位上涨）→ 结果 5 页 → 往下拉市场看板 → 提交反馈、登录、往上推进审核、采纳 → 回看板看数变了。
- 等用户定的两件事：
  - 旁白：用阿里云百炼 CosyVoice（要用户把百炼的 key 放进环境变量，复用 `slides/video/voice.py`），还是先做无声字幕版。
  - 演示游戏：建议 Stardew Valley（413150）。网页只认今天（UTC）采的样本，同一天第二次查不会再涨水位；重录要换游戏或等第二天。
- `slides/video/` 是原项目的讲解动画（28 镜，4 分 24 秒），不是这次的网页演示，录屏可以参考它的 `render.mjs` 逐帧录制的做法。
- 数仓建好后 `fact_feedback` 是空的，演示审核要先在网页反馈页提交一条。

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
