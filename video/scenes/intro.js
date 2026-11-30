// 背景（镜 1-1 到 1-4）和爬取里不是代码镜的几镜（2-1、2-3、2-4、2-7），画面见 script.md。
// 镜 1-1：六个销量档的柱子，从各档占多少游戏换成占多少销量。
// 镜 1-2、1-3：柱子拆成一款一格，销量不公开；2018 真值填红、爬取后换成今天的估计，堆回柱子。
// 镜 1-4：四块连成一条线，再画出单款 ETL、定期、反馈三条回路。
// 镜 2-1 来源，2-3 三层表，2-4 断点续采，2-7 样本表一行。

let BI = null;      // 动作时刻
let CELLS = null;   // 镜 1-2、1-3 的格子

const GRID = { x: 240, y: 230, cols: 180, pitch: 8, size: 6 };
// 镜 1-1 的柱子
const BARS = { x0: 330, bw: 120, gap: 34, base: 760, scale: 560 };
const barX = (i) => BARS.x0 + i * (BARS.bw + BARS.gap);

function prepareIntro() {
  const rand = seededRandom(11);
  GRID.rows = Math.ceil(FACTS.games / GRID.cols);
  // 每格一款：随机定一个销量档（按各档占游戏的比例），随机挑 11716 格有 2018 真值
  const order = [...Array(FACTS.games).keys()].map((i) => [i, rand()]).sort((a, b) => a[1] - b[1]).map((x) => x[0]);
  const truth = new Set(order.slice(0, FACTS.train));
  const tierOf = [];
  let k = 0;
  let acc = FACTS.tiers[0].games;
  const tierOrder = [...Array(FACTS.games).keys()].map((i) => [i, rand()]).sort((a, b) => a[1] - b[1]).map((x) => x[0]);
  const total = FACTS.tiers.reduce((s, x) => s + x.games, 0);
  tierOrder.forEach((cell, j) => {
    while (k < 5 && j / FACTS.games >= acc / total) acc += FACTS.tiers[++k].games;
    tierOf[cell] = k;
  });
  // 镜 1-3 末尾堆回柱子：每档的格子在柱子里按小格子排，柱高按占游戏的比例
  const pitch = Math.sqrt((BARS.bw * BARS.scale * total) / FACTS.games);
  const perRow = Math.floor(BARS.bw / pitch);
  const filled = [0, 0, 0, 0, 0, 0];
  CELLS = [];
  for (let i = 0; i < FACTS.games; i++) {
    const c = i % GRID.cols;
    const r = Math.floor(i / GRID.cols);
    const tier = tierOf[i];
    const m = filled[tier]++;
    CELLS.push({
      x: GRID.x + c * GRID.pitch, y: GRID.y + r * GRID.pitch, col: c / GRID.cols, jitter: rand(), tier, truth: truth.has(i),
      bx: barX(tier) + (m % perRow) * pitch, by: BARS.base - (Math.floor(m / perRow) + 1) * pitch,
      // 镜 1-2 开头从柱子里飞出来：起点在这一档柱子（占销量的高度）里随机一处
      fx: barX(tier) + rand() * BARS.bw, fy: BARS.base - rand() * Math.max(6, FACTS.tiers[tier].sales * BARS.scale),
    });
  }
  GRID.stackPitch = pitch;

  const b = {};
  // 镜 1-1
  b.bars = s0("1-1") + (STORY.chapters[0].opening ?? 0) + CARD_SECS + 0.1;  // 片名、标题卡都收走以后
  b.one = word("1-1", "单款游戏");
  b.all = word("1-1", "整个市场的规律");
  // 镜 1-2
  b.split = s0("1-2") + 0.1;
  b.q = word("1-2", "不公开");
  // 镜 1-3
  b.truth = word("1-3", "真实玩家数");
  b.train = word("1-3", "训练依据");
  b.crawl = word("1-3", "爬取公开数据");
  b.today = word("1-3", "今天的销量");
  b.market = word("1-3", "分析整个市场");
  // 镜 1-4
  b.road = s0("1-4") + 0.3;
  b.etl = word("1-4", "单独执行");
  b.update = word("1-4", "随之更新");
  b.period = word("1-4", "定期重估");
  b.fb = word("1-4", "提交反馈");
  b.write = word("1-4", "写回建模数据");
  b.calib = word("1-4", "重新校准");
  // 镜 2-1
  b.kinds = word("2-1", "分两类");
  b.salesSrc = word("2-1", "销量数据有");
  b.salesBox = [word("2-1", "2018"), word("2-1", "Gamalytic"), word("2-1", "人工核实")];
  b.pubSrc = word("2-1", "公开数据");
  b.steamApi = word("2-1", "Steam 接口");
  b.third = word("2-1", "第三方");
  b.pubBox = [b.steamApi, b.steamApi + 0.3, word("2-1", "评测"), b.third, word("2-1", "在线人数")];
  // 镜 2-3
  b.raw = word("2-3", "raw 表");
  b.cleaned = word("2-3", "cleaned 表");
  b.sample = word("2-3", "样本表");
  b.sqlite = word("2-3", "SQLite");
  b.rebuild = word("2-3", "整表重建");
  // 镜 2-4
  b.fill = word("2-4", "全量载入");
  b.log = word("2-4", "采集日志");
  b.tx = word("2-4", "同一个事务");
  b.cut = word("2-4", "中断");
  b.skip = word("2-4", "跳过");
  b.resume = word("2-4", "从断点接着采");
  // 镜 2-7
  b.row = s0("2-7") + 0.3;
  b.answer = word("2-7", "答案和特征");
  b.sets = [word("2-7", "训练集"), word("2-7", "校准集"), word("2-7", "查询是")];
  b.cutoff = word("2-7", "截止日以前");
  BI = b;
}

// ---------- 镜 1-1：市场 ----------

// 第 i 档柱子此刻的高度：p 从 0（占游戏）到 1（占销量）
function barH(i, p) {
  const tier = FACTS.tiers[i];
  return lerp(tier.games, tier.sales, p) * BARS.scale;
}

function drawBars(ctx, t, grow, morph, alpha = 1) {
  const total = 6 * BARS.bw + 5 * BARS.gap;
  ctx.save();
  ctx.globalAlpha *= alpha;
  FACTS.tiers.forEach((tier, i) => {
    const p = ease.outQuint(ramp(grow, i * 0.08, i * 0.08 + 0.6));
    if (p <= 0) return;
    const h = barH(i, morph) * p;
    ctx.fillStyle = COLOR.ink;
    ctx.globalAlpha = alpha * 0.82;
    ctx.fillRect(barX(i), BARS.base - h, BARS.bw, h);
    ctx.globalAlpha = alpha;
    riseSegs(ctx, [cjk(tier.name, 20, COLOR.dim)], barX(i) + BARS.bw / 2, BARS.base + 38, p, 0, "center");
  });
  growLine(ctx, [[BARS.x0 - 20, BARS.base], [BARS.x0 + total + 20, BARS.base]], ease.outQuint(clamp01(grow * 2)), { color: COLOR.ink, width: 2 });
  ctx.restore();
}

function drawMarketGoal(ctx, t) {
  if (!visible("1-1", t)) return;
  const exit = ramp(t, s1("1-1") - 0.05, s1("1-1") + 0.5);
  const morph = ease.inOutCubic(ramp(t, BI.all, BI.all + 1.2));
  const grow = ramp(t, BI.bars + 0.2, BI.bars + 1.2);
  // 柱子留到镜 1-2 开头，由飞出来的格子接上
  drawBars(ctx, t, grow, morph, 1 - ease.inCubic(exit));
  withExit(ctx, exit, () => {
    const total = 6 * BARS.bw + 5 * BARS.gap;
    riseSegs(ctx, [disp("市场", 60)], BARS.x0 + total / 2, 200, ramp(t, BI.bars, BI.bars + 0.45), 0, "center");
    // 纵向的名字：游戏占比 → 销量占比
    const y = BARS.base - 600;
    riseSegs(ctx, [cjk("游戏占比", 24, COLOR.dim)], BARS.x0 - 30, y, ramp(t, BI.bars + 0.4, BI.bars + 0.8), ramp(t, BI.all, BI.all + 0.3));
    riseSegs(ctx, [cjk("销量占比", 24, COLOR.acc)], BARS.x0 - 30, y, ramp(t, BI.all + 0.3, BI.all + 0.7));
    // 单款游戏：朱红小方块落到最右一档上，右栏是它今天的估计销量；念到“整个市场”时收起
    const gone = ramp(t, BI.all - 0.3, BI.all);
    const drop = ease.outQuint(ramp(t, BI.one, BI.one + 0.6));
    if (drop > 0 && gone < 1) {
      const x = barX(5) + BARS.bw / 2;
      const top = BARS.base - barH(5, 0) - 26;
      ctx.save();
      ctx.globalAlpha *= 1 - ease.inCubic(gone);
      ctx.fillStyle = COLOR.acc;
      ctx.fillRect(x - 13, lerp(120, top, drop), 26, 26);
      ctx.restore();
      riseSegs(ctx, [cjk("Stardew Valley", 24, COLOR.acc)], x, top - 22, ramp(t, BI.one + 0.4, BI.one + 0.8), gone, "center");
    }
    riseSegs(ctx, [cjk("约", 30, COLOR.dim), ...numUnit(FACTS.stardew.replace(" 万", ""), "万份", 72, COLOR.acc)], 1440, 520, ramp(t, BI.one + 0.6, BI.one + 1.0), gone);
  });
}

// ---------- 镜 1-2、1-3：一款一格 ----------

function drawCells(ctx, t) {
  if (t < BI.split || t >= s1("1-3") + 0.4) return;
  const fly = ramp(t, BI.split, BI.split + 1.6);           // 从柱子飞到格子
  const hollow = ease.inOutCubic(ramp(t, BI.q - 0.1, BI.q + 0.5));  // 填色抽空
  const sweep = ramp(t, BI.crawl, BI.crawl + 2.2);          // 竖线扫过
  const fall = ramp(t, BI.market - 0.2, BI.market + 1.6);  // 落回柱子
  const merge = ramp(t, BI.market + 1.4, BI.market + 1.9);  // 落定后合成整根
  const exit = exitOf("1-3", t);
  if (exit >= 1) return;
  ctx.save();
  ctx.globalAlpha *= 1 - ease.inCubic(exit);
  for (const c of CELLS) {
    const pf = ease.outQuint(ramp(fly, c.col * 0.6 + c.jitter * 0.15, c.col * 0.6 + c.jitter * 0.15 + 0.25));
    const pd = ease.inOutCubic(ramp(fall, c.jitter * 0.5, c.jitter * 0.5 + 0.5));
    let x = lerp(c.fx, c.x, pf);
    let y = lerp(c.fy, c.y, pf);
    let size = GRID.size;
    if (pd > 0) {
      x = lerp(c.x, c.bx, pd);
      y = lerp(c.y, c.by, pd);
      size = lerp(GRID.size, GRID.stackPitch, pd);
    }
    // 这一格现在的样子：近黑填色 → 空心 → 2018 有真值的填红 → 扫过后换成今天的估计（近黑）
    const red = c.truth ? ease.outQuint(ramp(t, BI.truth + c.col * 1.2, BI.truth + c.col * 1.2 + 0.3)) : 0;
    const swept = ramp(sweep, c.col - 0.02, c.col + 0.02);
    if (hollow < 1 && red <= 0) {
      ctx.globalAlpha = 0.6 * (1 - hollow) * (1 - ease.inCubic(exit));
      ctx.fillStyle = COLOR.ink;
      ctx.fillRect(x, y, size, size);
    }
    if (hollow > 0 && swept < 1 && pd <= 0) {
      ctx.globalAlpha = hollow * (1 - swept) * (1 - red) * (1 - ease.inCubic(exit));
      ctx.strokeStyle = COLOR.dim;
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 0.5, y + 0.5, size - 1, size - 1);
    }
    if (red > 0 && swept < 1) {
      ctx.globalAlpha = red * (1 - swept) * (1 - ease.inCubic(exit));
      ctx.fillStyle = COLOR.acc;
      ctx.fillRect(x, y, size, size);
    }
    if (swept > 0 && merge < 1) {
      ctx.globalAlpha = swept * 0.8 * (1 - merge) * (1 - ease.inCubic(exit));
      ctx.fillStyle = COLOR.ink;
      ctx.fillRect(x, y, size, size);
    }
  }
  ctx.restore();
  // 扫过的竖线
  if (sweep > 0 && sweep < 1) {
    const x = GRID.x + sweep * GRID.cols * GRID.pitch;
    ctx.fillStyle = COLOR.acc;
    ctx.fillRect(x - 1.5, GRID.y - 20, 3, GRID.rows * GRID.pitch + 40);
  }
  // 落定后：合成整根柱子（占游戏），上方标“市场”
  if (merge > 0) {
    withExit(ctx, exit, () => {
      ctx.save();
      ctx.globalAlpha *= ease.outQuint(merge) * 0.82;
      ctx.fillStyle = COLOR.ink;
      FACTS.tiers.forEach((tier, i) => {
        const h = tier.games * BARS.scale;
        ctx.fillRect(barX(i), BARS.base - h, BARS.bw, h);
      });
      ctx.restore();
      drawBars(ctx, t, 1, 0, 0);
      const total = 6 * BARS.bw + 5 * BARS.gap;
      FACTS.tiers.forEach((tier, i) => riseSegs(ctx, [cjk(tier.name, 20, COLOR.dim)], barX(i) + BARS.bw / 2, BARS.base + 38, merge, 0, "center"));
      growLine(ctx, [[BARS.x0 - 20, BARS.base], [BARS.x0 + total + 20, BARS.base]], ease.outQuint(merge), { color: COLOR.ink, width: 2 });
      riseSegs(ctx, [disp("市场", 60)], BARS.x0 + total / 2, 200, merge, 0, "center");
    });
  }
}

function drawCellText(ctx, t) {
  if (t < BI.split || t >= s1("1-3") + 0.4) return;
  const right = GRID.x + GRID.cols * GRID.pitch;
  const below = GRID.y + GRID.rows * GRID.pitch + 56;
  const fall = ramp(t, BI.market - 0.3, BI.market);
  // 镜 1-2：款数滚上去；中间升起“销量”“不公开”
  riseSegs(ctx, numUnit(rolled(FACTS.games, ramp(t, BI.split, BI.split + 1.6)), "款", 40, COLOR.dim), right, below, ramp(t, BI.split, BI.split + 0.3), ramp(t, BI.truth - 0.4, BI.truth), "right");
  const qOut = ramp(t, s1("1-2") - 0.1, s1("1-2") + 0.3);
  riseSegs(ctx, [disp("销量", 96)], W / 2, H / 2 + 10, ramp(t, BI.q, BI.q + 0.6), qOut, "center");
  riseSegs(ctx, [cjk("不公开", 40, COLOR.dim)], W / 2, H / 2 + 90, ramp(t, BI.q + 0.3, BI.q + 0.9), qOut, "center");
  // 镜 1-3：左上“2018 真值”，右下“11716 款”；括线标“训练”；扫过后换成“今天｜估计值”
  const swap = ramp(t, BI.today, BI.today + 0.3);
  riseSegs(ctx, [num("2018", 30, COLOR.acc), cjk("  真值", 26, COLOR.acc)], GRID.x, GRID.y - 70, ramp(t, BI.truth, BI.truth + 0.4), Math.max(swap, fall));
  riseSegs(ctx, [cjk("今天", 26, COLOR.ink), cjk("｜估计值", 26, COLOR.dim)], GRID.x, GRID.y - 70, ramp(t, BI.today + 0.25, BI.today + 0.6), fall);
  riseSegs(ctx, numUnit(rolled(FACTS.train, ramp(t, BI.truth, BI.truth + 1.4)), "款", 40, COLOR.acc), right, below, ramp(t, BI.truth, BI.truth + 0.3), Math.max(ramp(t, BI.crawl, BI.crawl + 0.3), fall), "right");
  const br = ease.outQuint(ramp(t, BI.train, BI.train + 0.6)) * (1 - ease.inCubic(ramp(t, BI.crawl - 0.2, BI.crawl + 0.2)));
  if (br > 0) {
    const y = GRID.y - 22;
    growLine(ctx, [[GRID.x, y + 10], [GRID.x, y], [right, y], [right, y + 10]], br, { color: COLOR.acc, width: 2 });
    riseSegs(ctx, [disp("训练", 30, COLOR.acc)], (GRID.x + right) / 2 + 200, y - 16, br, 0, "center");
  }
}

// ---------- 镜 1-4：四块和三条回路 ----------

const NODES = [
  { no: "02", name: "爬取", x: 330 },
  { no: "03", name: "建模预测", x: 750 },
  { no: "04", name: "数仓", x: 1170 },
  { no: "05", name: "查询", x: 1590 },
];
const NODE_Y = 420;
const FB = { y: 660, check: 1380, data: 750 };  // 反馈线的高度，核实框、建模数据框的中心 x

// 一段弧线上的点：从 (x0, y) 到 (x1, y)，往上（h 为负）或往下鼓
function arcPts(x0, x1, y, h, n = 48) {
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    pts.push([lerp(x0, x1, u), y + Math.sin(Math.PI * u) * h]);
  }
  return pts;
}
// 折线上走到 p（0 到 1）的那一点
function pointOn(points, p) {
  const acc = polyLengths(points);
  const d = acc[acc.length - 1] * clamp01(p);
  let i = 1;
  while (i < acc.length - 1 && acc[i] < d) i++;
  const f = (d - acc[i - 1]) / (acc[i] - acc[i - 1] || 1);
  return [lerp(points[i - 1][0], points[i][0], f), lerp(points[i - 1][1], points[i][1], f)];
}

// 小市场图：画在数仓下面，n 是第几根柱子顶一下
function miniMarket(ctx, cx, top, p, bump) {
  const bw = 26;
  const gap = 8;
  const x0 = cx - (6 * bw + 5 * gap) / 2;
  const base = top + 110;
  ctx.save();
  ctx.fillStyle = COLOR.ink;
  ctx.globalAlpha *= 0.82 * p;
  FACTS.tiers.forEach((tier, i) => {
    const h = tier.games * 160 * (i === 5 ? 1 + 0.6 * bump : 1) + (i === 5 ? 6 * bump : 0);
    ctx.fillStyle = i === 5 && bump > 0.05 ? COLOR.acc : COLOR.ink;
    ctx.fillRect(x0 + i * (bw + gap), base - h, bw, h);
  });
  ctx.restore();
  growLine(ctx, [[x0 - 8, base], [x0 + 6 * bw + 5 * gap + 8, base]], p, { color: COLOR.ink, width: 2 });
  riseSegs(ctx, [cjk("市场", 20, COLOR.dim)], cx, base + 30, p, 0, "center");
}

function drawRoadmap(ctx, t) {
  if (!visible("1-4", t)) return;
  const exit = exitOf("1-4", t);
  withExit(ctx, exit, () => drawLoop(ctx, t, BI, 1));
}

// 回路图：镜 1-4 画出来，镜 5-6 再用一次（lit：念到“闭合的回路”时全亮）
function drawLoop(ctx, t, b, lit) {
  NODES.forEach((nd, i) => {
    const at = b.road + i * 0.35;
    const p = ramp(t, at, at + 0.45);
    riseSegs(ctx, [num(nd.no, 26, COLOR.acc)], nd.x, NODE_Y - 70, p, 0, "center");
    riseSegs(ctx, [disp(nd.name, 50)], nd.x, NODE_Y, p, 0, "center");
    if (i > 0) growArrow(ctx, [[NODES[i - 1].x + 120, NODE_Y - 16], [nd.x - 120, NODE_Y - 16]], ramp(t, at - 0.2, at + 0.3), { color: COLOR.dim, width: 2 });
  });
  // 小市场图：从画面中间缩下来，落到数仓下面
  const mp = ease.outQuint(ramp(t, b.road + 0.8, b.road + 1.4));
  const bump = kick(t, b.update) * 1;
  miniMarket(ctx, NODES[2].x, NODE_Y + 50, mp, bump);

  // ① 单款 ETL：查询上方一条弧线回到爬取，朱红点走一圈
  const up = arcPts(NODES[3].x, NODES[0].x, NODE_Y - 110, -150);
  const arcP = ramp(t, b.etl - 0.1, b.etl + 0.9);
  growArrow(ctx, up, arcP, { color: COLOR.acc, width: 3 });
  riseSegs(ctx, [disp("单款 ETL", 30, COLOR.acc)], (NODES[0].x + NODES[3].x) / 2, NODE_Y - 280, ramp(t, b.etl + 0.3, b.etl + 0.7), 0, "center");
  const dotA = ramp(t, b.etl - 0.1, b.etl + 0.9);
  const dotB = ramp(t, b.etl + 0.9, b.update);
  if (dotA > 0 && dotB < 1) {
    let x;
    let y;
    if (dotA < 1) [x, y] = pointOn(up, dotA);
    else [x, y] = [lerp(NODES[0].x, NODES[2].x, ease.inOutCubic(dotB)), NODE_Y - 16];
    ctx.fillStyle = COLOR.acc;
    ctx.beginPath();
    ctx.arc(x, y, 11, 0, Math.PI * 2);
    ctx.fill();
  }
  // ② 定期：数仓下方一条灰弧绕回爬取
  const down = [[NODES[2].x - 140, NODE_Y + 90], ...arcPts(NODES[2].x - 140, NODES[0].x, NODE_Y + 90, 330).slice(1), [NODES[0].x, NODE_Y + 40]];
  const periodColor = lit > 1 ? COLOR.acc : COLOR.dim;
  growArrow(ctx, down, ramp(t, b.period - 0.1, b.period + 1.0), { color: periodColor, width: lit > 1 ? 3 : 2.5 });
  riseSegs(ctx, [disp("定期", 28, periodColor)], (NODES[0].x + NODES[2].x) / 2 - 60, NODE_Y + 400, ramp(t, b.period + 0.4, b.period + 0.8), 0, "center");
  // ③ 反馈：查询下面伸出朱红线，经过核实框，落到建模数据框
  const fbLine = [[NODES[3].x, NODE_Y + 40], [NODES[3].x, FB.y], [FB.data + 120, FB.y]];
  growArrow(ctx, fbLine, ramp(t, b.fb, b.write + 0.3), { color: COLOR.acc, width: 3 });
  riseSegs(ctx, [disp("反馈", 28, COLOR.acc)], NODES[3].x + 20, NODE_Y + 130, ramp(t, b.fb + 0.1, b.fb + 0.5));
  const chk = ramp(t, b.fb + 0.5, b.fb + 1.0);
  if (chk > 0) {
    ctx.save();
    ctx.globalAlpha *= chk;
    ctx.fillStyle = COLOR.bgTop;
    ctx.fillRect(FB.check - 60, FB.y - 30, 120, 60);
    ctx.restore();
    growBox(ctx, FB.check - 60, FB.y - 30, 120, 60, chk, { color: COLOR.ink });
    riseSegs(ctx, [cjk("核实", 26)], FB.check, FB.y + 9, chk, 0, "center");
  }
  // 建模数据框：一行行叠上去
  const dp = ramp(t, b.write - 0.2, b.write + 0.3);
  growBox(ctx, FB.data - 120, FB.y - 40, 240, 80, dp, { color: COLOR.ink });
  riseSegs(ctx, [cjk("建模数据", 26)], FB.data, FB.y + 76 + 0, dp, 0, "center");
  for (let i = 0; i < 4; i++) {
    const p = ease.outQuint(ramp(t, b.write + 0.3 + i * 0.25, b.write + 0.6 + i * 0.25));
    if (p <= 0) continue;
    ctx.fillStyle = i === 3 ? COLOR.acc : COLOR.ink;
    ctx.globalAlpha = 0.7 * p;
    ctx.fillRect(FB.data - 100, FB.y + 24 - i * 16, 200 * p, 10);
    ctx.globalAlpha = 1;
  }
  // 校准：从建模数据进到建模预测，建模预测变朱红
  growArrow(ctx, [[FB.data, FB.y - 40], [FB.data, NODE_Y + 30]], ramp(t, b.calib, b.calib + 0.5), { color: COLOR.acc, width: 3 });
  riseSegs(ctx, [disp("校准", 28, COLOR.acc)], FB.data + 20, NODE_Y + 140, ramp(t, b.calib + 0.3, b.calib + 0.7));
  const red = ramp(t, b.calib + 0.4, b.calib + 0.8);
  if (red > 0) riseSegs(ctx, [disp(NODES[1].name, 50, COLOR.acc)], NODES[1].x, NODE_Y, 1, 0, "center");
}

// ---------- 镜 2-1：来源 ----------

const SRC_W = 186;
const SRC_H = 210;
const SRC_GAP = 16;
const SRC_Y = 430;
const SALES_SRC = [
  { name: ["2018", "泄露数据"], n: FACTS.ars, acc: true },
  { name: ["Gamalytic", "公开销量"], n: FACTS.gamalytic, acc: true },
  { name: ["人工核实", "反馈采纳"], n: null, acc: true },
];
const PUB_SRC = [
  { name: ["Steam", "商店"], n: FACTS.store },
  { name: ["评测", "计数"], n: FACTS.counts },
  { name: ["评测", "抽样"], n: FACTS.windows },
  { name: ["ITAD", "价格历史"], n: FACTS.itad },
  { name: ["SteamCharts", "在线人数"], n: FACTS.charts },
];
const srcX = (i) => 120 + i * (SRC_W + SRC_GAP) + (i >= 3 ? 90 : 0);

function srcBox(ctx, t, s, x, at) {
  const color = s.acc ? COLOR.acc : COLOR.ink;
  growBox(ctx, x, SRC_Y, SRC_W, SRC_H, ramp(t, at - 0.1, at + 0.45), { color, width: s.acc ? 3 : 2 });
  riseSegs(ctx, [cjk(s.name[0], 24)], x + 18, SRC_Y + 52, ramp(t, at, at + 0.4));
  riseSegs(ctx, [cjk(s.name[1], 24)], x + 18, SRC_Y + 88, ramp(t, at + 0.05, at + 0.45));
  if (s.n != null) riseSegs(ctx, numUnit(rolled(s.n, ramp(t, at + 0.1, at + 1.1)), "款", 40, color), x + 18, SRC_Y + 170, ramp(t, at + 0.1, at + 0.5));
}

function drawSources(ctx, t) {
  if (!visible("2-1", t)) return;
  withExit(ctx, exitOf("2-1", t), () => {
    const leftC = (srcX(0) + srcX(2) + SRC_W) / 2;
    const rightC = (srcX(3) + srcX(7) + SRC_W) / 2;
    riseSegs(ctx, [disp("销量数据", 44, COLOR.acc)], leftC, 260, ramp(t, BI.kinds, BI.kinds + 0.4), 0, "center");
    riseSegs(ctx, [disp("公开数据", 44)], rightC, 260, ramp(t, BI.kinds, BI.kinds + 0.4), 0, "center");
    SALES_SRC.forEach((s, i) => srcBox(ctx, t, s, srcX(i), Math.max(BI.salesSrc + i * 0.25, BI.salesBox[i])));
    PUB_SRC.forEach((s, i) => srcBox(ctx, t, s, srcX(3 + i), Math.max(BI.pubSrc + i * 0.25, BI.pubBox[i])));
    // 括线：前三个是 Steam 接口，后两个是第三方
    const bracket = (x0, x1, at, label) => {
      const p = ease.outQuint(ramp(t, at, at + 0.5));
      if (p <= 0) return;
      const y = SRC_Y - 40;
      growLine(ctx, [[x0, y + 14], [x0, y], [x1, y], [x1, y + 14]], p, { color: COLOR.dim, width: 2 });
      riseSegs(ctx, [cjk(label, 24, COLOR.dim)], (x0 + x1) / 2, y - 16, p, 0, "center");
    };
    bracket(srcX(3), srcX(5) + SRC_W, BI.steamApi, "Steam 接口");
    bracket(srcX(6), srcX(7) + SRC_W, BI.third, "第三方");
  });
}

// ---------- 镜 2-3：三层表 ----------

const LAYERS = [
  { name: "raw", n: "14", unit: "张表", sub: "原样", key: "raw" },
  { name: "cleaned", n: "5", unit: "张表", sub: "清洗", key: "cleaned" },
  { name: "样本表", n: String(FACTS.samples), unit: "行", sub: "", key: "sample" },
];
const LAYER = { x: 420, w: 1080, h: 120, y0: 230, gap: 80 };

function drawLayers(ctx, t) {
  if (!visible("2-3", t)) return;
  withExit(ctx, exitOf("2-3", t), () => {
    LAYERS.forEach((l, i) => {
      const at = BI[l.key];
      const y = LAYER.y0 + i * (LAYER.h + LAYER.gap);
      const drop = ease.outQuint(ramp(t, at - 0.1, at + 0.5));
      if (drop <= 0) return;
      const yy = y - (1 - drop) * 80;
      const flash = kick(t, BI.rebuild + 0.4 + i * 0.4) * (i > 0 ? 1 : 0);
      ctx.save();
      ctx.globalAlpha *= drop;
      ctx.fillStyle = flash > 0.05 ? COLOR.accFill : COLOR.bgTop;
      ctx.fillRect(LAYER.x, yy, LAYER.w, LAYER.h);
      ctx.restore();
      growBox(ctx, LAYER.x, yy, LAYER.w, LAYER.h, drop, { color: i === 2 ? COLOR.acc : COLOR.ink, width: 2 });
      riseSegs(ctx, [i === 2 ? disp(l.name, 34) : mono(l.name, 34, COLOR.ink, 600)], LAYER.x + 30, yy + 72, ramp(t, at, at + 0.4));
      if (l.sub) riseSegs(ctx, [cjk(l.sub, 24, COLOR.dim)], LAYER.x + 230, yy + 72, ramp(t, at + 0.15, at + 0.55));
      riseSegs(ctx, numUnit(i === 2 ? rolled(FACTS.samples, ramp(t, at + 0.2, at + 1.2)) : l.n, l.unit, 40, i === 2 ? COLOR.acc : COLOR.ink), LAYER.x + LAYER.w - 30, yy + 74, ramp(t, at + 0.1, at + 0.5), 0, "right");
      // 样本表：展开成一款一行
      if (i === 2) {
        const open = ease.outQuint(ramp(t, at + 0.3, at + 1.0));
        for (let c = 0; c < 12; c++) {
          ctx.fillStyle = c === 0 ? COLOR.acc : COLOR.ink;
          ctx.globalAlpha = 0.25 * open;
          ctx.fillRect(LAYER.x + 420 + c * 38, yy + 30, 30 * open, 60);
        }
        ctx.globalAlpha = 1;
      }
      // 整表重建：上一层到下一层的箭头
      if (i > 0) {
        const p = ramp(t, BI.rebuild + (i - 1) * 0.4, BI.rebuild + 0.4 + (i - 1) * 0.4);
        growArrow(ctx, [[W / 2, yy - LAYER.gap + 8], [W / 2, yy - 8]], p, { color: COLOR.acc, width: 3 });
      }
    });
    // 外面一个框：SQLite
    const p = ramp(t, BI.sqlite - 0.1, BI.sqlite + 0.6);
    const top = LAYER.y0 - 50;
    const h = 3 * LAYER.h + 2 * LAYER.gap + 100;
    growBox(ctx, LAYER.x - 50, top, LAYER.w + 100, h, p, { color: COLOR.dim, width: 2 });
    riseSegs(ctx, [disp("SQLite", 34, COLOR.dim)], LAYER.x - 70, top + 40, ramp(t, BI.sqlite, BI.sqlite + 0.4), 0, "right");
  });
}

// ---------- 镜 2-4：raw 全量写入、采集日志、断点续采 ----------

const RUN = { x: 300, w: 1240, n: 24, y: 330, rawY: 520, logY: 680, cut: 13 };
const RUN_GREY = { 6: "DLC", 15: "原声带" };

function drawResume(ctx, t) {
  if (!visible("2-4", t)) return;
  withExit(ctx, exitOf("2-4", t), () => {
    const pitch = RUN.w / RUN.n;
    const cell = pitch - 10;
    // 第一遍：从开头采到断点被切断；重跑：断点前的格子直接亮起跳过，从断点接着走
    const run1 = (i) => BI.fill + 0.2 + i * ((BI.cut - BI.fill - 0.4) / RUN.cut);
    const run2 = (i) => BI.resume + (i - RUN.cut) * 0.12;
    riseSegs(ctx, [cjk("请求", 26, COLOR.dim)], RUN.x - 30, RUN.y + cell / 2 + 9, ramp(t, BI.fill - 0.3, BI.fill), 0, "right");
    riseSegs(ctx, [mono("raw", 28, COLOR.ink, 600)], RUN.x - 30, RUN.rawY + 20, ramp(t, BI.fill, BI.fill + 0.3), 0, "right");
    riseSegs(ctx, [cjk("采集日志", 26)], RUN.x - 30, RUN.logY + 20, ramp(t, BI.log, BI.log + 0.3), 0, "right");
    for (let i = 0; i < RUN.n; i++) {
      const x = RUN.x + i * pitch;
      const grey = RUN_GREY[i];
      const done = i < RUN.cut ? run1(i) : run2(i);
      const p = ease.outQuint(ramp(t, done, done + 0.3));
      // 请求格
      growBox(ctx, x, RUN.y, cell, cell, ramp(t, BI.fill - 0.3 + i * 0.02, BI.fill + 0.1 + i * 0.02), { color: COLOR.line, width: 2 });
      if (p > 0) {
        ctx.fillStyle = grey ? COLOR.dim : COLOR.ink;
        ctx.globalAlpha = p * (grey ? 0.5 : 0.8);
        ctx.fillRect(x, RUN.y, cell, cell);
        // 写进 raw，同时在日志里记一行（日志从“采集日志”起才画）
        ctx.fillRect(x, RUN.rawY, cell, 26 * p);
        ctx.globalAlpha = 1;
        if (t >= BI.log) {
          ctx.fillStyle = COLOR.dim;
          ctx.globalAlpha = 0.7 * ease.outQuint(ramp(t, Math.max(done, BI.log), Math.max(done, BI.log) + 0.3));
          ctx.fillRect(x, RUN.logY, cell, 26);
          ctx.globalAlpha = 1;
        }
        if (grey) riseSegs(ctx, [cjk(grey, 18, COLOR.dim)], x + cell / 2, RUN.y - 14, p, 0, "center");
      }
      // 重跑时断点前的格子再闪一下：已有结局，跳过
      const flash = i < RUN.cut ? kick(t, BI.skip + i * 0.04) : 0;
      if (flash > 0.02) {
        ctx.save();
        ctx.globalAlpha = flash;
        ctx.strokeStyle = COLOR.acc;
        ctx.lineWidth = 3;
        ctx.strokeRect(x - 2, RUN.y - 2, cell + 4, cell + 4);
        ctx.restore();
      }
    }
    // 事务：当前这一格的两笔外面框一个框
    const tx = ramp(t, BI.tx, BI.tx + 0.4) * (1 - ramp(t, BI.cut - 0.3, BI.cut));
    if (tx > 0) {
      const i = Math.min(RUN.cut - 1, Math.max(0, Math.floor((BI.tx - BI.fill - 0.2) / ((BI.cut - BI.fill - 0.4) / RUN.cut))));
      const x = RUN.x + i * pitch - 8;
      growBox(ctx, x, RUN.rawY - 14, cell + 16, RUN.logY - RUN.rawY + 54, tx, { color: COLOR.acc, width: 3 });
      riseSegs(ctx, [disp("事务", 28, COLOR.acc)], x + cell / 2 + 8, RUN.logY + 90, tx, 0, "center");
    }
    // 中断：断点处朱红一刀
    const cut = ramp(t, BI.cut, BI.cut + 0.25);
    if (cut > 0) {
      const x = RUN.x + RUN.cut * pitch - 5;
      growLine(ctx, [[x + 14, RUN.y - 40], [x - 14, RUN.logY + 50]], ease.outQuint(cut), { color: COLOR.acc, width: 5 });
      riseSegs(ctx, [disp("中断", 28, COLOR.acc)], x, RUN.y - 54, cut, 0, "center");
    }
    riseSegs(ctx, numUnit(rolled(FACTS.requests, ramp(t, BI.resume + 0.8, BI.resume + 2.0)), "次", 48, COLOR.acc), RUN.x + RUN.w, RUN.logY + 150, ramp(t, BI.resume + 0.8, BI.resume + 1.2), 0, "right");
  });
}

// ---------- 镜 2-7：样本表一行 ----------

const ROW = { x: 360, y: 300, cell: 100, h: 72, n: 10 };

function drawSampleRow(ctx, t) {
  if (!visible("2-7", t)) return;
  withExit(ctx, exitOf("2-7", t), () => {
    const a = BI.row;
    riseSegs(ctx, [cjk("一款游戏 × 一个截止日", 26, COLOR.dim)], ROW.x, ROW.y - 30, ramp(t, a, a + 0.4));
    for (let i = 0; i < ROW.n; i++) {
      const p = ramp(t, a + 0.1 + i * 0.06, a + 0.5 + i * 0.06);
      const x = ROW.x + i * (ROW.cell + 8);
      const ans = i === 0;
      if (ans && t >= BI.answer) {
        ctx.fillStyle = COLOR.accFill;
        ctx.fillRect(x, ROW.y, ROW.cell, ROW.h);
      }
      growBox(ctx, x, ROW.y, ROW.cell, ROW.h, p, { color: ans && t >= BI.answer ? COLOR.acc : COLOR.ink, width: ans ? 3 : 2 });
    }
    riseSegs(ctx, [disp("答案", 28, COLOR.acc)], ROW.x + ROW.cell / 2, ROW.y + ROW.h + 44, ramp(t, BI.answer, BI.answer + 0.4), 0, "center");
    const fx0 = ROW.x + ROW.cell + 8;
    const fx1 = ROW.x + ROW.n * (ROW.cell + 8) - 8;
    const fp = ease.outQuint(ramp(t, BI.answer + 0.3, BI.answer + 0.8));
    if (fp > 0) growLine(ctx, [[fx0, ROW.y + ROW.h + 14], [fx0, ROW.y + ROW.h + 24], [fx1, ROW.y + ROW.h + 24], [fx1, ROW.y + ROW.h + 14]], fp, { color: COLOR.dim, width: 2 });
    riseSegs(ctx, [disp("特征", 28)], (fx0 + fx1) / 2, ROW.y + ROW.h + 64, ramp(t, BI.answer + 0.4, BI.answer + 0.8), 0, "center");
    // 三组截止日
    const sets = [["训练", "2018-07-01"], ["校准", "公布日"], ["查询", "查询日"]];
    sets.forEach(([name, date], i) => {
      const at = BI.sets[i];
      const x = ROW.x + i * 380;
      riseSegs(ctx, [disp(name, 34, i === 0 ? COLOR.ink : COLOR.ink)], x, 540, ramp(t, at, at + 0.4));
      riseSegs(ctx, [date.startsWith("2") ? num(date, 30, COLOR.dim, 500) : cjk(date, 28, COLOR.dim)], x + 90, 540, ramp(t, at + 0.1, at + 0.5));
    });
    // 截止日：一条时间轴，竖线右边的评测、价格压灰
    const ax0 = ROW.x;
    const ax1 = fx1;
    const ay = 760;
    const cx = lerp(ax0, ax1, 0.62);
    const cp = ramp(t, BI.cutoff - 0.3, BI.cutoff + 0.3);
    growLine(ctx, [[ax0, ay], [ax1, ay]], ease.outQuint(cp), { color: COLOR.ink, width: 2 });
    const grey = ease.inOutCubic(ramp(t, BI.cutoff + 0.4, BI.cutoff + 1.0));
    const rand = seededRandom(5);
    for (let i = 0; i < 46; i++) {
      const x = lerp(ax0 + 10, ax1 - 10, i / 45);
      const h = 14 + rand() * 34;
      const p = ramp(cp, i / 46, i / 46 + 0.1);
      if (p <= 0) continue;
      ctx.fillStyle = x > cx ? COLOR.dim : COLOR.ink;
      ctx.globalAlpha = (x > cx ? lerp(0.7, 0.2, grey) : 0.7) * p;
      ctx.fillRect(x - 4, ay - h - 6, 8, h);
    }
    ctx.globalAlpha = 1;
    growLine(ctx, [[cx, ay + 30], [cx, ay - 90]], ease.outQuint(ramp(t, BI.cutoff, BI.cutoff + 0.4)), { color: COLOR.acc, width: 3 });
    riseSegs(ctx, [disp("截止日", 28, COLOR.acc)], cx, ay + 70, ramp(t, BI.cutoff + 0.1, BI.cutoff + 0.5), 0, "center");
  });
}

function drawIntro(ctx, chart, t) {
  drawMarketGoal(ctx, t);
  drawCells(ctx, t);
  drawCellText(ctx, t);
  drawRoadmap(ctx, t);
  drawSources(ctx, t);
  drawLayers(ctx, t);
  drawResume(ctx, t);
  drawSampleRow(ctx, t);
}

PARTS.push({ first: "1-1", last: "2-10", prepare: prepareIntro, draw: drawIntro });
