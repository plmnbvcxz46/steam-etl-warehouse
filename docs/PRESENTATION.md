# 讲解思路

做答辩 PPT、视频和讲稿时用的底稿。原项目的讲解稿见 [archive/PRESENTATION.md](archive/PRESENTATION.md)，设计细节见 [DEVELOPMENT.md](DEVELOPMENT.md)。

图用 Mermaid 直接写在文中，GitHub 和 PyCharm 的 Markdown 预览都能显示（PyCharm 要在 Markdown 设置里打开 Mermaid）；做 PPT 时导出成图片。

## 1. 出发点：数仓

原项目 steam-estimator 只有建模这一块，针对的是单款游戏：估它卖了多少。为了做成一个完整的项目，我们照参考项目的做法扩充出数仓。这一块更贴近业务，看的是全体游戏的整体规律。

或者说，不仅仅是看全体游戏的规律，更多的是找到特征是如何影响到k的。

整体规律看什么？原项目已经算过 8 组特征对 k 的重要性，从大到小是年龄、Steam 内购买、价格、语言、标签、游玩时长、评测数、好评率。数仓就围绕"这些特征怎么影响 k 和销量"来组织。原项目 `viz/` 里的图也跟着重新分配：讲整体规律的放进 FineBI，归数仓这一路；讲预测模型的放进网站，归预测这一路；两边都用得上的，两边都放。所以数据在样本（宽表）这里分成两路，见第 2 节。

```mermaid
flowchart TB
    A["Steam 不公开销量<br/>公开的只有评测数、在线人数、价格"]
    B["已知一部分真值<br/>1.1 万款 2018 年玩家数 + 117 款公开销量"]
    C["找规律：销量 = 评测数 × k<br/>k 随年龄、价格、语言、标签变"]
    D["推广到没有真值的游戏<br/>估出销量和区间"]
    E["发行商拿来做决定<br/>签约、定价打折、做不做中文、选类型"]
    V["估得准吗<br/>用已知真值回测"]
    A --> B
    B -->|带着答案找过程| C
    C -->|推广| D
    D --> E
    B --> V
    V -->|先验证| D
    classDef sales fill:#d8f0d8,stroke:#3a7a3a
    class B sales
```

**图上能读出什么**

- Steam 公开的只有评测数、在线人数、价格，销量不公开。
- 手头已知一部分真值：1.1 万款游戏 2018 年的玩家数，117 款游戏公开的销量。
- 用这些真值找规律：销量 = 评测数 × k，k 随游戏年龄、价格、语言、标签而变。
- 把规律推广到没有真值的游戏，估出销量和区间。
- 发行商拿结果做决定：签不签、怎么定价打折、做不做中文、选什么类型。

**结论**：项目做两件事，用已知真值找规律，再把规律推广到单款游戏。

**引出的下一个问题**：这两件事怎么落到系统里？

## 2. ETL

### 2.1 起点

起点是原项目。它的数据按 raw → pipeline → result 三段流动，表名前缀和三段对应：

- `raw_*`：爬虫采来的原始表。
- `cleaned_*`：pipeline 清洗后的表。pipeline 的最终成果是宽表 `cleaned_samples`，一行一个样本（一款游戏在一个截止日），训练要的真值和特征都在这一行里。
- `result_cv_*`：模型交叉验证的估计值和成绩。

### 2.2 分叉

模型只读宽表。为了做数仓，我们在宽表这里分出第二路：把宽表拆开装进 MySQL，再补上拼宽表时丢掉的细节。

```mermaid
flowchart LR
    S["采集<br/>Steam、SteamCharts、ITAD 等"] --> C["清洗<br/>SQLite 清洗表"]
    C --> W["拼宽表<br/>cleaned_samples"]
    subgraph micro["微观：单款"]
        M["原项目模型<br/>信号 A、B，融合，校准"] --> F["Flask 网站<br/>估一款到今天卖了多少"]
    end
    subgraph macro["宏观：整体趋势"]
        L["ETL 装载"] --> D[("MySQL 数仓<br/>10 张表")] --> B["FineBI 看板<br/>各因素怎么影响 k 和销量"]
    end
    W --> M
    W --> L
    C -->|明细| L
    classDef new fill:#bcd6ff,stroke:#1f5fbf,stroke-width:2px
    class L,D,B,F new
```

**图上能读出什么**

- 采集、清洗、拼宽表是两路共用的，宽表之后分成两个方向。
- 宏观看全体游戏：各因素怎么影响 k 和销量。数据装进 MySQL 数仓，用 FineBI 看板展示，对应“找规律”。
- 微观看一款游戏：到今天卖了多少、区间多宽。用原项目的模型估算，在 Flask 网站上展示，对应“推广”。
- 分叉点在宽表之后：训练用的真值和游玩时长只在宽表里，清洗表里没有。数仓这一路再从清洗表补上明细，就是图里标“明细”的那条线。
- 模型的估计值留在微观这一路，不进数仓：宏观趋势用真值算 k 就够了。

**结论**：一份数据，两个方向。数仓管全体的规律，模型管单款的估算。

**引出的下一个问题**：数仓里放哪些表？

### 2.3 数仓

这一节讲分叉后数仓这一路怎么处理。照经典的事实表、维度表来分：宽表拆成 1 张销量样本表和 4 张汇总表；补上的价格历史、月度在线、评测抽样做成 3 张明细事实表；另建游戏、标签两张维度表。

下图是 10 张表从哪来：灰色是 SQLite 里的来源，其余是 MySQL 里的表。每张表的字段见 [DEVELOPMENT.md](DEVELOPMENT.md) 3.2 节。

```mermaid
flowchart TB
    subgraph A["宽表拆开：中心 + 4 张汇总，用 sample_id 相连"]
        W["cleaned_samples<br/>宽表 32 列，1.2 万行"]
        R["fact_sample_review<br/>好评率、Steam 内购买占比"]
        LG["fact_sample_language<br/>一个样本 × 一种语言"]
        S["fact_sample_sales（中心）<br/>真值、评测数、年龄"]
        P["fact_sample_price<br/>截止日价格、平均价、打折时间"]
        PL["fact_sample_play<br/>在线总小时、时长中位数"]
        W --> R & LG & S & P & PL
    end
    subgraph B["维度和明细，用 appid 连到 dim_game"]
        CG["cleaned_games"] --> G["dim_game<br/>游戏名、上架日"] & T["dim_game_tag<br/>一款游戏 × 一个标签"]
        CP["cleaned_prices"] --> PH["fact_price_history<br/>一段价格（拉链表）"]
        CC["cleaned_charts_monthly"] --> PM["fact_players_monthly<br/>一款游戏 × 一个月"]
        CR["raw_reviews"] --> RV["fact_review<br/>抽到的一条评测"]
    end
    A ~~~ B
    classDef src fill:#eeeeee,stroke:#999999,color:#555555
    classDef sales fill:#d8f0d8,stroke:#3a7a3a
    class W,CG,CP,CC,CR src
    class S sales
```

**图上能读出什么**

- 先分清两种表。事实表存数，如真值、评测数、价格；维度表存“按什么看”，如游戏名、标签。FineBI 里事实拖到数值上，维度拖到坐标轴和筛选框上。
- 宽表一行是“一款游戏在一个截止日”，列几乎都是这一行的数，本身就能当事实表。例：Garry's Mod 在 2021-09-20 这一行，真值 2000 万，评测 67 万，价格 9.99。
- 宽表按原项目的五个特征模块拆开：中心表 `fact_sample_sales` 留下算 k 必需的真值、评测数，加上影响最大的游戏年龄；评测构成、语言、价格、游玩各成一张汇总表，用 `sample_id` 连回中心。这五张都以 `fact_sample_` 开头，一行一个样本。
- 标签和语言都要“一个一行”，FineBI 才能按单个标签、单种语言分组。它们只有名字，没有别的属性，所以名字直接放进 `dim_game_tag`、`fact_sample_language`，不另设维度表。
- 宽表丢掉的细节装成明细事实：每一段价格、每个月的在线人数、抽到的每条评测。它们按截止日汇总起来，就是汇总表里的数。例：Garry's Mod 截止日前 111 段价格，汇总成平均价 9.27 美元、折扣不低于五折的时间占 11%；抽到的 500 条评测，汇总成游玩时长中位数 68 小时。
- 结果一共 10 张表、约 370 万行：中心 1 张，汇总 4 张，维度 2 张，明细 3 张。另有一张 ETL 日志表记录每次装载的情况，不算业务表。
- 这不是标准的星型（一张事实表、周围一圈维度），而是星座模型：几张事实表共用游戏维度。中心那一簇是一张宽事实表做了垂直分表，游戏到标签是一处雪花。

**结论**：销量样本在中心，汇总表挂在样本上，维度和明细挂在游戏上，每张表都连得到销量。

**引出的下一个问题**：这些表在 MySQL 里具体怎么建、怎么装？

## 3. MySQL

这一节写数仓在 MySQL 里具体怎么落：建表（主键、唯一约束）、装载（ETL 日志）、给 FineBI 用的视图。视图要从第 4 节的图倒推，所以讲的时候放在可视化前面，设计时排在可视化后面，等图定了再写。

## 4. 可视化

原项目 `viz/` 有 11 个画图脚本、14 张图，按第 1 节的分法重新分配：讲整体规律的进 FineBI，讲预测模型的进网站，两边都用得上的两边都放。

FineBI 只连数仓，而模型的估计值和成绩（`result_cv_*`）不进数仓，所以先按每张图读什么数据分一下：

| 读的数据 | 图 | 能放哪 |
| --- | --- | --- |
| 只读样本的真值和特征 | `reviews_vs_players`（评测数和玩家数）、`k_by_reviews`（按评测数分档看 k）、`signal_b_fit`（时长中位数和人均游玩小时） | FineBI、网站都行 |
| 真值加模型估计 | `calibration_age`（按年龄看 k，两条真值线、两条估计线） | 真值线 FineBI 能画，估计线只能放网站 |
| 只读模型成绩 | `feature_importance`、`method_comparison`、`signal_b_comparison`、`fusion_comparison`、`fusion_by_reviews`、`calibration_comparison`、`tree_params` | 网站 |

**还没定**：FineBI 上具体画哪些图，每张回答哪个业务问题。
