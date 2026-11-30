// 查询（镜 5-1、5-4、5-5、5-7；5-2、5-3、5-6 是代码镜，在 code.js）：网页录屏（record.mjs 录的 query_raw.mp4）贴在左边的框里，
// 合成时由 ffmpeg 叠上去；这里画纸面、框和右栏。右栏跟着旁白：搜索来源、结果和分页、反馈回流、市场款数。
// 结果页的数字是录网页时现场查询博德之门3（1086940）得到的（rec_shots.json 的 result）。

const REC = { x: 70, y: 96, w: 1440, h: 810 };  // 录屏贴在这里（1536×864 缩到 0.9375）
const QCOL = 1580;                               // 右栏
let BQ = null;

function prepareQuery() {
  const b = {};
  b.s1 = s0("5-1") + CARD_SECS;
  b.steam = word("5-1", "Steam 商店");
  b.name = word("5-1", "中英文");
  b.appid = word("5-1", "appid");
  b.est = word("5-4", "估计销量");
  b.range = word("5-4", "80% 区间");
  b.label = word("5-4", "置信标签");
  b.pages = ["历史页", "模型页", "销量页"].map((w) => word("5-4", w));
  b.fb = word("5-5", "提交反馈");
  b.adopt = word("5-5", "核实后采纳");
  b.back = word("5-5", "写回建模数据");
  b.calib = word("5-5", "重新校准");
  b.board = word("5-7", "进入市场看板");
  // 念到“从采集”时回到回路图：转场从这一刻起，回路依次画出（period 是“定期”那条弧亮起的时刻）
  b.period = word("5-7", "从采集") + 1.6;
  b.loop = word("5-7", "闭合的回路");
  // 片尾一行：念完、字幕收掉以后
  const last = shot("5-7");
  b.summary = last.times[last.times.length - 1] + 0.8;
  // 镜 5-7 回到镜 1-4 的回路图：四个节点、三条回路很快依次画出
  const r = b.period - 1.4;
  b.loopBeats = { road: r, etl: r + 0.5, update: r + 1.2, period: b.period, fb: b.period + 0.3, write: b.period + 0.6, calib: b.period + 0.9 };
  BQ = b;
}

// 右栏一行：小标题（灰）+ 内容
function qLine(ctx, t, at, y, segs, label, gap = 46) {
  if (label) riseSegs(ctx, [cjk(label, 20, COLOR.dim)], QCOL, y - gap, ramp(t, at - 0.1, at + 0.3));
  riseSegs(ctx, segs, QCOL, y, ramp(t, at, at + 0.4));
}

// 录屏的几镜：5-1、5-4、5-5、5-7（5-2、5-3、5-6 是代码镜，录屏在那里切开）
const REC_SHOTS = ["5-1", "5-4", "5-5", "5-7"];

function drawQuery(ctx, chart, t) {
  if (t < s0("5-1")) return;
  // 录屏的框：细线，录屏盖在框里；镜 5-7 回到回路图时收走
  const onRec = REC_SHOTS.some((id) => t >= s0(id) && t < s1(id)) && t < BQ.period - 1.6;
  const frame = ramp(t, BQ.s1 - 0.3, BQ.s1 + 0.3) * (onRec ? 1 : 0);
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

  // 镜 5-1：搜索接口
  if (visible("5-1", t)) {
    withExit(ctx, exitOf("5-1", t), () => {
      qLine(ctx, t, BQ.steam, 400, [disp("Steam 商店", 34)], "搜索");
      qLine(ctx, t, BQ.name, 470, [cjk("中文名 · 英文名", 24)]);
      qLine(ctx, t, BQ.appid, 530, [num("appid", 28)]);
    });
  }
  // 镜 5-4：结果，下面一行是念到的分页
  if (visible("5-4", t)) {
    withExit(ctx, exitOf("5-4", t), () => {
      // 录网页时这次查询的实际结果（record.mjs 记在 rec_shots.json 的 result 里），按万取整
      const res = STORY.rec.result ?? { units: 0, low: 0, high: 0, label: "" };  // 还没录网页时
      const wan = (v) => String(Math.round(v / 1e4));
      qLine(ctx, t, BQ.est, 380, numUnit(wan(res.units), "万份", 64, COLOR.acc), "估计销量", 72);
      qLine(ctx, t, BQ.range, 520, [num(`${wan(res.low)}–${wan(res.high)}`, 34), disp(" 万", 18)], "80% 区间");
      qLine(ctx, t, BQ.label, 660, [disp(res.label, 40)], "置信");
      ["历史", "模型", "销量"].forEach((nm, i) => {
        const at = BQ.pages[i];
        const on = t >= at && (i + 1 === BQ.pages.length || t < BQ.pages[i + 1]);
        riseSegs(ctx, [disp(nm, 30, on ? COLOR.acc : COLOR.ink)], QCOL + i * 96, 790, ramp(t, at, at + 0.4));
      });
    });
  }
  // 镜 5-5：反馈 → 真值 → 校准
  if (visible("5-5", t)) {
    withExit(ctx, exitOf("5-5", t), () => {
      qLine(ctx, t, BQ.fb, 340, [mono("fact_feedback", 26)], "反馈");
      riseSegs(ctx, [cjk("待核实", 26, COLOR.dim)], QCOL, 410, ramp(t, BQ.fb + 0.3, BQ.fb + 0.7));
      riseSegs(ctx, [cjk("→ 采纳", 26, COLOR.acc)], QCOL + 96, 410, ramp(t, BQ.adopt + 0.3, BQ.adopt + 0.7));
      growArrow(ctx, [[QCOL + 10, 450], [QCOL + 10, 540]], ramp(t, BQ.back - 0.2, BQ.back + 0.3), { color: COLOR.acc, width: 3 });
      riseSegs(ctx, [mono("raw_truth_manual", 24)], QCOL, 590, ramp(t, BQ.back, BQ.back + 0.4));
      growArrow(ctx, [[QCOL + 10, 620], [QCOL + 10, 710]], ramp(t, BQ.calib - 0.2, BQ.calib + 0.3), { color: COLOR.acc, width: 3 });
      riseSegs(ctx, [disp("校准", 34, COLOR.acc)], QCOL, 770, ramp(t, BQ.calib, BQ.calib + 0.4));
    });
  }
  // 镜 5-7：市场款数加一；念到“定期”回到镜 1-4 的回路图，念到“闭合的回路”整张图顶一下
  if (visible("5-7", t)) {
    const board = STORY.rec.board ?? { before: 0, after: 0 };  // 还没录网页时
    const toLoop = ramp(t, BQ.period - 1.6, BQ.period - 1.2);
    withExit(ctx, toLoop, () => {
      // 款数是录网页时看板的实际数（record.mjs 记在 rec_shots.json 的 board 里）
      qLine(ctx, t, BQ.board, 400, [num(String(board.before), 34, COLOR.dim)], "市场");
      riseSegs(ctx, numUnit(String(board.after), "款", 56, COLOR.acc), QCOL, 480, ramp(t, BQ.board + 0.6, BQ.board + 1.0));
    });
    if (toLoop > 0) {
      const k = kick(t, BQ.loop) * 0.03;
      ctx.save();
      ctx.translate(W / 2, H / 2);
      ctx.scale(1 + k, 1 + k);
      ctx.translate(-W / 2, -H / 2 - 40);
      drawLoop(ctx, t, BQ.loopBeats, 2);
      ctx.restore();
    }
    // 片尾：录屏框下面一行，数仓这边做了什么
    const sep = () => cjk("　｜　", 28, COLOR.line);
    const segs = [...numUnit("11", "张表", 40), sep(), ...numUnit("362 万", "行", 40), sep(), cjk("事务", 32), sep(), cjk("主外键", 32), sep(),
      disp("FineBI", 34), sep(), cjk("网页", 32)];
    riseSegs(ctx, segs, W / 2, 1010, ramp(t, BQ.summary, BQ.summary + 0.5), 0, "center");
  }
}

PARTS.push({ first: "5-1", last: "5-7", prepare: prepareQuery, draw: drawQuery });
