// 查询（镜 16–20），script.md 那一片：网页录屏（record.mjs 录的 query_raw.mp4）贴在左边的框里，
// 合成时由 ffmpeg 叠上去；这里画纸面、框和右栏。右栏跟着旁白：搜索来源、ETL 五步、结果、反馈回流、市场款数。
// 结果页的数字是 2026-11-28 现场查询光与影：33号远征队（1903340）得到的。

const REC = { x: 70, y: 96, w: 1440, h: 810 };  // 录屏贴在这里（1536×864 缩到 0.9375）
const QCOL = 1580;                               // 右栏
let BQ = null;

function prepareQuery() {
  const b = {};
  b.s16 = s0(16) + CARD_SECS;
  b.cand = word(16, "候选");
  b.steam = word(16, "Steam 商店");
  b.steps = [word(17, "数仓里没有"), word(17, "五路同时联网采集"), word(17, "只清洗"), word(17, "只装载"), word(17, "冻结模型估算")];
  b.est = word(18, "估计销量");
  b.range = word(18, "80% 区间");
  b.label = word(18, "置信标签");
  b.fb = word(19, "提交反馈");
  b.adopt = word(19, "管理员采纳");
  b.back = word(19, "写回 SQLite");
  b.next = word(19, "下一轮");
  b.board = word(20, "市场看板");
  b.loop = word(20, "闭合的回路");
  // 片尾一行：念完、字幕收掉以后
  b.summary = shot(20).times[shot(20).times.length - 1] + 0.8;
  BQ = b;
}

// 右栏一行：小标题（灰）+ 内容
function qLine(ctx, t, at, y, segs, label, gap = 46) {
  if (label) riseSegs(ctx, [cjk(label, 20, COLOR.dim)], QCOL, y - gap, ramp(t, at - 0.1, at + 0.3));
  riseSegs(ctx, segs, QCOL, y, ramp(t, at, at + 0.4));
}

function drawQuery(ctx, chart, t) {
  if (t < s0(16)) return;
  // 录屏的框：细线，录屏盖在框里
  const frame = ramp(t, BQ.s16 - 0.3, BQ.s16 + 0.3);
  if (frame > 0) {
    ctx.save();
    ctx.globalAlpha = frame;
    ctx.fillStyle = "#10202E";
    ctx.fillRect(REC.x, REC.y, REC.w, REC.h);
    ctx.strokeStyle = COLOR.ink;
    ctx.lineWidth = 2;
    ctx.strokeRect(REC.x - 1, REC.y - 1, REC.w + 2, REC.h + 2);
    ctx.restore();
  }

  // 镜 16：候选从哪来
  if (visible(16, t)) {
    withExit(ctx, exitOf(16, t), () => {
      qLine(ctx, t, BQ.cand, 400, [disp("数仓", 40)], "候选");
      qLine(ctx, t, BQ.steam, 470, [disp("+ Steam 商店", 30)]);
    });
  }
  // 镜 17：ETL 五步，念到哪步哪步亮，前面的变灰
  if (visible(17, t)) {
    withExit(ctx, exitOf(17, t), () => {
      const names = ["查数仓", "采集", "清洗", "装载", "估算"];
      const tags = ["MySQL", "5 路联网", "只这一款", "只这一款", "冻结模型"];
      names.forEach((nm, i) => {
        const at = BQ.steps[i];
        const y = 300 + i * 96;
        const on = i + 1 < names.length ? 1 - ramp(t, BQ.steps[i + 1], BQ.steps[i + 1] + 0.3) : 1;
        const color = t >= at ? (on > 0.5 ? COLOR.acc : COLOR.ink) : COLOR.line;
        riseSegs(ctx, [num(`${i + 1}`, 24, color), disp("  " + nm, 34, color)], QCOL, y, ramp(t, s0(17) + 0.1 + i * 0.06, s0(17) + 0.5 + i * 0.06));
        riseSegs(ctx, [cjk(tags[i], 18, COLOR.dim)], QCOL + 44, y + 32, ramp(t, at, at + 0.35));
      });
      // 现场查询实际用了几秒；等待被快进过的话写上倍数
      const rec = STORY.rec || {};
      if (rec.query_secs) {
        const at = BQ.steps[1];
        riseSegs(ctx, [cjk("现场 ", 20, COLOR.dim), num(String(rec.query_secs), 30), cjk(" 秒", 20, COLOR.dim)], QCOL, 820, ramp(t, at, at + 0.4));
        if (rec.fast > 1) riseSegs(ctx, [cjk("快进 ×" + rec.fast, 20, COLOR.acc)], QCOL, 856, ramp(t, at + 0.1, at + 0.5));
      }
    });
  }
  // 镜 18：结果
  if (visible(18, t)) {
    withExit(ctx, exitOf(18, t), () => {
      // 录网页时这次查询的实际结果（record.mjs 记在 rec_shots.json 的 result 里），按万取整
      const res = STORY.rec.result;
      const wan = (v) => String(Math.round(v / 1e4));
      qLine(ctx, t, BQ.est, 380, numUnit(wan(res.units), "万份", 64, COLOR.acc), "估计销量", 72);
      qLine(ctx, t, BQ.range, 520, [num(`${wan(res.low)}–${wan(res.high)}`, 34), disp(" 万", 18)], "80% 区间");
      qLine(ctx, t, BQ.label, 660, [disp(res.label, 40)], "置信");
    });
  }
  // 镜 19：反馈回流
  if (visible(19, t)) {
    withExit(ctx, exitOf(19, t), () => {
      qLine(ctx, t, BQ.fb, 340, [mono("fact_feedback", 26)], "反馈");
      riseSegs(ctx, [cjk("待核实", 26, COLOR.dim)], QCOL, 410, ramp(t, BQ.fb + 0.3, BQ.fb + 0.7));
      riseSegs(ctx, [cjk("→ 采纳", 26, COLOR.acc)], QCOL + 96, 410, ramp(t, BQ.adopt + 0.3, BQ.adopt + 0.7));
      growArrow(ctx, [[QCOL + 10, 450], [QCOL + 10, 540]], ramp(t, BQ.back - 0.2, BQ.back + 0.3), { color: COLOR.acc, width: 3 });
      riseSegs(ctx, [mono("steam.db", 26)], QCOL, 590, ramp(t, BQ.back, BQ.back + 0.4));
      riseSegs(ctx, [cjk("下一轮装载 → 数仓", 20, COLOR.dim)], QCOL, 640, ramp(t, BQ.next, BQ.next + 0.4));
    });
  }
  // 镜 20：市场款数加一，最后整块收住
  if (visible(20, t)) {
    withExit(ctx, 0, () => {
      // 款数是录网页时看板的实际数（record.mjs 记在 rec_shots.json 的 board 里）
      const board = STORY.rec.board;
      qLine(ctx, t, BQ.board, 400, [num(String(board.before), 34, COLOR.dim)], "市场");
      riseSegs(ctx, numUnit(String(board.after), "款", 56, COLOR.acc), QCOL, 480, ramp(t, BQ.board + 0.6, BQ.board + 1.0));
      // 回路：念到“闭合的回路”时画一个整圈
      const p = ramp(t, BQ.loop - 0.2, BQ.loop + 1.0);
      if (p > 0) {
        const pts = [];
        for (let k = 0; k <= 60; k++) {
          const a = -Math.PI / 2 + (k / 60) * Math.PI * 2;
          pts.push([QCOL + 120 + Math.cos(a) * 70, 660 + Math.sin(a) * 70]);
        }
        growArrow(ctx, pts, p, { color: COLOR.acc, width: 3 });
      }
    });
    // 片尾：录屏框下面一行，数仓这边做了什么
    const sep = () => cjk("　｜　", 28, COLOR.line);
    const segs = [...numUnit("11", "张表", 40), sep(), ...numUnit("362 万", "行", 40), sep(), cjk("事务", 32), sep(), cjk("主外键", 32), sep(),
      disp("FineBI", 34), sep(), cjk("网页", 32)];
    riseSegs(ctx, segs, W / 2, 1010, ramp(t, BQ.summary, BQ.summary + 0.5), 0, "center");
  }
}

PARTS.push({ first: 16, last: 20, prepare: prepareQuery, draw: drawQuery });
