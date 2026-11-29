// 背景、爬取、数仓、查询那一片的音效（film2.html）：时刻取自各块的动作时刻 BI、BW、BQ，规则同 sounds.js 开头。
// 换声音只改 sounds.js；这里只定什么时刻放哪个声音。

function soundCues() {
  const cues = [];
  const add = (t, sound, dur) => cues.push({ t, sound, dur });
  const roll = (t, dur) => { add(t, "counter", dur); add(t + dur, "pop"); };

  // 换段：每块的标题卡；代码镜插在中间，从代码镜回来的那几镜也算整屏换掉
  for (const n of [1, 4, 10, 16, 7, 12, 13]) add(s0(n) + 0.3, "transition");
  add(s0(1) + (STORY.chapters[0].opening ?? 0) + 0.3, "transition");  // 片名换成第一张标题卡

  // ---- 01 背景（镜 1–3）----
  add(BI.bars, "pop");                       // 三根柱子出来
  add(BI.dims[0], "pop");                    // 价格、类型、上架时间依次标上：只在头尾响
  add(BI.dims[2], "pop");
  roll(BI.grid, 1.6);                        // 游戏款数滚上去
  add(BI.q, "thud");                         // “官方不公开”
  add(BI.crawl, "pop");                      // 流程五个节点依次出来：头尾
  add(BI.query, "pop");
  add(BI.back, "whoosh");                    // 朱红回路画回去

  // ---- 02 爬取（镜 4–9）----
  roll(BI.truth + 0.3, 1.0);                 // 真值款数
  add(BI.src[0], "pop");                     // 五路数据源依次出来：头尾
  add(BI.src[4], "pop");
  roll(BI.train + 0.3, 0.9);                 // 训练集款数
  roll(BI.calib - 0.1, 0.9);                 // 校准集款数
  add(BI.rate, "pop");                       // 限速
  add(BI.backoff, "whoosh");                 // 重试的弧线拉长
  add(BI.lanes, "pop");                      // 四路并行
  add(BI.all, "thud");                       // 全部游戏约 1 小时
  roll(BI.log, 1.4);                         // 请求次数
  add(BI.cut, "thud");                       // 中断：朱红一刀
  add(BI.rerun, "whoosh");                   // 重跑
  add(BI.skip, "pop");                       // 跳过已完成的
  add(BI.raw, "pop");                        // raw → cleaned → 样本表
  add(BI.cleaned, "pop");
  add(BI.sample, "pop");
  roll(BI.sample + 0.3, 1.2);                // 样本行数
  add(BI.rule[0], "pop");                    // 三条清洗规则：头尾
  add(BI.rule[2], "pop");
  add(BI.hand, "whoosh");                    // 交给模型

  // ---- 04 数仓（镜 10–15）----
  add(BW.sqlite, "pop");
  add(BW.load, "whoosh");                    // 装入的箭头
  add(BW.mysql, "pop");
  add(BW.wide, "pop");                       // 一圈表依次出来：中心表落定一声，头尾各一声
  add(BW.center, "thud");
  add(BW.web, "pop");
  add(BW.batch, "whoosh");                   // 一批行流进 MySQL
  add(BW.commit, "thud");                    // 整批落定才提交
  add(BW.read, "pop");                       // 读、写、丢三个数：头尾
  add(BW.drop, "pop");
  add(BW.view, "whoosh");                    // 几行收进 v_market
  add(BW.truth, "pop");
  add(BW.est, "pop");
  roll(BW.start - 0.3, 1.1);                 // 市场款数
  add(BW.fine, "pop");                       // FineBI 整页看板
  add(BW.tier - 0.6, "whoosh");              // 换成销量分档图
  add(BW.small, "pop");
  add(BW.big, "thud");                       // 百万以上
  for (const t of BW.boards) add(t, "whoosh");  // 六张 FineBI 图每张滑进来一声，间隔四五秒

  // ---- 05 查询（镜 16–20）：网页录屏里每次按下鼠标一声，右栏纸面照常 ----
  // 连着点的一串（相邻不到 1 秒，比如填表时依次点几个输入框）只在头尾响
  const clicks = STORY.rec.clicks ?? [];
  clicks.forEach((at, i) => {
    const head = i === 0 || at - clicks[i - 1] > 1.0;
    const tail = i === clicks.length - 1 || clicks[i + 1] - at > 1.0;
    if (head || tail) add(s0(16) + at, "click");
  });
  for (const t of BQ.steps) add(t, "tick");  // 现场 ETL 五步依次亮起
  add(BQ.est, "thud");                       // 估算销量
  add(BQ.range, "pop");
  add(BQ.label, "pop");
  add(BQ.adopt, "thud");                     // 待核实 → 采纳
  add(BQ.back, "whoosh");                    // 写回 SQLite 的箭头
  add(BQ.board, "pop");
  add(BQ.loop, "thud");                      // 回路闭合
  add(BQ.summary, "pop");                    // 片尾一行
  return cues;
}
