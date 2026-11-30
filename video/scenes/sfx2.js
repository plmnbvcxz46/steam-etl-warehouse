// 第一、二、四、五板块的音效（film2.html）：时刻取自各块的动作时刻 BI、BW、BQ、BC，规则同 sounds.js 开头。
// 换声音只改 sounds.js；这里只定什么时刻放哪个声音。

function soundCues() {
  const cues = [];
  const add = (t, sound, dur) => cues.push({ t, sound, dur });
  const roll = (t, dur) => { add(t, "counter", dur); add(t + dur, "pop"); };

  // 换段：每块的标题卡、片名换成第一张标题卡；整屏换成代码、从代码回来的镜
  for (const id of ["1-1", "2-1", "4-1", "5-1"]) add(s0(id) + 0.3, "transition");
  add(s0("1-1") + (STORY.chapters[0].opening ?? 0) + 0.3, "transition");
  const codeIds = Object.keys(CODE_SHOTS);
  for (const s of STORY.shots) {
    const prev = STORY.shots[STORY.shots.indexOf(s) - 1];
    if (!prev || ["2-1", "4-1", "5-1"].includes(s.id)) continue;
    if (codeIds.includes(s.id) !== codeIds.includes(prev.id)) add(s.start + 0.3, "transition");
  }
  // 代码镜：念到哪行亮哪行，一次一声轻滴答
  // 翻页：代码窗换一页，纸面刷过一声；和翻页同时亮的那组行不再另响
  for (const id of codeIds) {
    const turns = BP[id].slice(1);
    for (const at of turns) add(at, "whoosh");
    for (const m of BC[id]) if (!turns.includes(m.at)) add(m.at, "tick");
  }

  // ---- 01 背景 ----
  add(BI.bars + 0.2, "pop");                 // 六根柱子长出来：头尾
  add(BI.bars + 0.6, "pop");
  add(BI.one, "thud");                       // Stardew Valley 落到最右一档
  add(BI.all, "whoosh");                     // 柱子换成占销量
  add(BI.split, "whoosh");                   // 拆成一款一格
  roll(BI.split, 1.6);
  add(BI.q, "thud");                         // 销量不公开
  add(BI.truth, "pop");                      // 2018 真值填红
  roll(BI.truth, 1.4);
  add(BI.crawl, "whoosh");                   // 竖线扫过
  add(BI.today, "pop");                      // 换成今天的估计值
  add(BI.market, "whoosh");                  // 落回柱子
  add(BI.road, "pop");                       // 四个节点：头尾
  add(BI.road + 1.05, "pop");
  add(BI.etl, "whoosh");                     // 单款 ETL 的弧线
  add(BI.update, "pop");                     // 朱红点走到数仓
  add(BI.period, "whoosh");                  // 定期
  add(BI.fb, "whoosh");                      // 反馈
  add(BI.write, "pop");
  add(BI.calib, "thud");                     // 校准

  // ---- 02 爬取 ----
  add(BI.kinds, "pop");
  add(BI.salesBox[0], "pop");                // 来源框：每组头尾
  add(BI.salesBox[2], "pop");
  add(BI.pubBox[0], "pop");
  add(BI.pubBox[4], "pop");
  add(BI.raw, "pop");                        // 三层表落下
  add(BI.cleaned, "pop");
  add(BI.sample, "pop");
  roll(BI.sample + 0.2, 1.0);
  add(BI.train, "whoosh");                   // 样本表通到建模预测、数仓
  add(BI.dw, "whoosh");
  add(BI.fill + 0.2, "pop");                 // 请求一格格写进 raw
  add(BI.log, "pop");                        // 爬取日志
  add(BI.cut, "thud");                       // 中断
  add(BI.skip, "whoosh");                    // 重跑跳过
  roll(BI.resume + 0.8, 1.2);
  add(BI.cols[0], "pop");                    // 样本表的列：头尾
  add(BI.cols[7], "pop");
  for (const t of BI.sets) add(t, "pop");    // 训练、校准、查询三行
  // 代码镜右边的结果
  add(word("2-2", "依次用") + 0.3, "pop");
  add(word("2-2", "间隔优化") + 0.5, "thud");
  roll(word("2-5", "不冲突"), 1.0);
  add(word("2-6", "通过事务"), "thud");
  roll(word("2-8", "表连接") + 0.6, 1.0);
  add(word("2-9", "前后一致的原价"), "thud");
  add(word("2-10", "评测总数"), "pop");
  add(word("2-10", "权重过半") + 0.4, "thud");

  // ---- 04 数仓 ----
  add(BW.sqlite, "pop");
  add(BW.load, "whoosh");                    // 装入的箭头
  add(BW.mysql, "pop");
  add(BW.wide, "pop");                       // 一圈表依次出来：中心表落定一声，头尾各一声
  add(BW.center, "thud");
  add(BW.web, "pop");
  add(word("4-4", "不会无故丢失数据"), "thud");        // COMMIT
  roll(word("4-4", "三百六十余万"), 1.2);
  add(word("4-5", "销量取这一行"), "pop");
  add(word("4-5", "网页查询"), "pop");
  add(BW.fine, "whoosh");                    // 销量分档截图推进来
  add(BW.big, "thud");                       // 69%
  // 步骤镜：鼠标每点一下一声，换成图表一声，框出要看的地方
  // 4-7：照记下的操作每按一下鼠标一声（拖动是按下的时刻），相隔不到 0.6 秒的只响第一下
  let lastClick = -Infinity;
  FB_PRICE.forEach((a, k) => {
    const t = a.kind === "drag" ? BF["4-7"].at[k] - 0.8 : a.kind === "click" ? BF["4-7"].at[k] : null;
    if (t === null || t - lastClick < 0.6) return;
    add(t, "click");
    lastClick = t;
  });
  add(BF["4-7"].marks[0], "thud");
  for (const c of [...BF["4-8"].clicks, BF["4-8"].tab]) add(c, "click");
  add(BF["4-8"].tab + 0.25, "whoosh");
  add(BF["4-8"].marks[0], "thud");
  for (const id of ["4-9", "4-10", "4-11", "4-12"]) {
    const b = CODE_SHOTS[id].board;
    add(word(id, b.lit), "whoosh");          // 截图亮起
    if (b.marks.length) add(word(id, b.marks[0].word), "thud");  // 框出要看的地方
  }

  // ---- 05 查询：网页录屏里每次按下鼠标一声（cursor.json，录制钟上的时刻），右栏纸面照常 ----
  // 连着点的一串（相邻不到 1 秒，比如填表时依次点几个输入框）只在头尾响
  const clicks = STORY.rec.clicks ?? [];
  clicks.forEach((at, i) => {
    const head = i === 0 || at - clicks[i - 1] > 1.0;
    const tail = i === clicks.length - 1 || clicks[i + 1] - at > 1.0;
    // 录制钟不含代码镜（5-2、5-3、5-6）：5-1 之后的时刻接到 5-4 上，5-5 之后的接到 5-7 上
    const first = shot("5-1").secs;
    const mid = first + shot("5-4").secs + shot("5-5").secs;
    if (head || tail) add(at < first ? s0("5-1") + at : at < mid ? s0("5-4") + at - first : s0("5-7") + at - mid, "click");
  });
  add(BQ.est, "thud");                       // 估算销量
  add(BQ.range, "pop");
  add(BQ.label, "pop");
  for (const t of BQ.pages) add(t, "tick");  // 分页名依次亮起
  add(BQ.adopt, "thud");                     // 待核实 → 采纳
  add(BQ.back, "whoosh");                    // 写回建模数据
  add(BQ.calib, "pop");
  add(BQ.board, "pop");
  add(BQ.period - 1.4, "transition");        // 回到回路图
  add(BQ.loop, "thud");                      // 回路闭合
  add(BQ.summary, "pop");                    // 片尾一行
  return cues;
}
