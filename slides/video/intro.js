// 背景（镜 1–3）和爬取（镜 4–9），script.md 那一片。
// 镜 1：一万多款游戏铺成一片格子，“销量 = ?”压在上面。
// 镜 2：分成两支：预测单款、分析市场（六个销量档的柱子）。
// 镜 3：四部分连成一条线，查询再回流到数仓。
// 镜 4–9：数据来源、训练和校准、限速重试、断点续跑、三层表、清洗日志。

let BI = null;      // 动作时刻
let CELLS = null;   // 镜 1 的格子

const GRID = { x: 240, y: 250, cols: 180, pitch: 8, size: 6 };

function prepareIntro() {
  const rand = seededRandom(11);
  CELLS = [];
  for (let i = 0; i < FACTS.games; i++) {
    const c = i % GRID.cols;
    const r = Math.floor(i / GRID.cols);
    CELLS.push({ x: GRID.x + c * GRID.pitch, y: GRID.y + r * GRID.pitch, order: c / GRID.cols * 0.8 + rand() * 0.2 });
  }
  GRID.rows = Math.ceil(FACTS.games / GRID.cols);
  const b = {};
  // 镜 1
  b.grid = s0(1) + CARD_SECS + 0.1;
  b.q = word(1, "官方不公开");
  // 镜 2
  b.single = word(2, "单款游戏");
  b.market = word(2, "整个市场");
  b.dims = word(2, "价格");
  // 镜 3
  b.crawl = word(3, "爬取");
  b.model = word(3, "建模");
  b.dw = word(3, "数据仓库");
  b.query = word(3, "网页查询");
  b.back = word(3, "回流");
  // 镜 4
  b.truth = word(4, "真值");
  b.feature = word(4, "特征");
  b.src = [word(4, "Steam 商店"), word(4, "评测"), word(4, "评测") + 0.3, word(4, "历史价格"), word(4, "在线人数")];
  // 镜 5
  b.train = word(5, "2018");
  b.recent = word(5, "近年");
  b.calib = word(5, "校准");
  // 镜 6
  b.rate = word(6, "限速");
  b.timeout = word(6, "超时");
  b.backoff = word(6, "逐次拉长");
  b.lanes = word(6, "四路并行");
  b.all = word(6, "全部游戏");
  // 镜 7
  b.log = word(7, "采集日志");
  b.cut = word(7, "中断");
  b.rerun = word(7, "重跑");
  b.skip = word(7, "直接跳过");
  // 镜 8
  b.raw = word(8, "raw 表");
  b.cleaned = word(8, "cleaned 表");
  b.sample = word(8, "样本表");
  b.row = word(8, "一行是");
  // 镜 9
  b.rule = [word(9, "非游戏"), word(9, "合并重复"), word(9, "修正")];
  b.hand = word(9, "交给模型");
  BI = b;
}

// ---------- 镜 1、2：格子和“销量 = ?” ----------

function drawGrid(ctx, t) {
  if (t >= s1(2) + 0.4) return;
  // 镜 1：格子从左往右扫出来；念到“官方不公开”压淡，给公式让位；镜 2 念到“单款”时整片收掉
  const sweep = ramp(t, BI.grid, BI.grid + 1.6);
  const dimP = ease.inOutCubic(ramp(t, BI.q - 0.2, BI.q + 0.4));
  const gone = ease.inCubic(ramp(t, BI.single - 0.3, BI.single + 0.3));
  if (sweep <= 0 || gone >= 1) return;
  ctx.save();
  ctx.fillStyle = COLOR.ink;
  for (const c of CELLS) {
    const p = ramp(sweep, c.order * 0.8, c.order * 0.8 + 0.2);
    if (p <= 0) continue;
    ctx.globalAlpha = (0.55 - 0.4 * dimP) * p * (1 - gone);
    ctx.fillRect(c.x, c.y, GRID.size, GRID.size);
  }
  ctx.restore();
  const y = GRID.y + GRID.rows * GRID.pitch + 56;
  const right = GRID.x + GRID.cols * GRID.pitch;
  riseSegs(ctx, numUnit(rolled(FACTS.games, ramp(t, BI.grid, BI.grid + 1.6)), "款", 40, COLOR.dim), right, y, ramp(t, BI.grid, BI.grid + 0.3), gone, "right");
}

// “销量 = ?”：镜 1 压在格子中间，镜 2 缩小移到上面，成为两支的根
function drawQuestion(ctx, t) {
  if (t < BI.q || t >= s1(2) + 0.4) return;
  const move = ease.inOutCubic(ramp(t, BI.single - 0.5, BI.single + 0.2));
  const x = W / 2;
  const y = lerp(H / 2 + 30, 250, move);
  const size = lerp(120, 64, move);
  const exit = exitOf(2, t);
  withExit(ctx, exit, () => {
    const pop = spring(t - BI.q - 0.25, 2.2, 0.45);
    const segs = [disp("销量 = ", size)];
    const w = measureSegs(ctx, segs);
    setFont(ctx, FONT.display, size, 700);
    const qw = ctx.measureText("?").width;
    riseSegs(ctx, segs, x - (w + qw) / 2, y, ramp(t, BI.q, BI.q + 0.45));
    // 问号朱红，弹一下落定
    if (pop > 0) {
      ctx.save();
      ctx.translate(x + (w - qw) / 2 + qw / 2, y - size * 0.35);
      ctx.scale(pop, pop);
      drawSegs(ctx, [disp("?", size, COLOR.acc)], -qw / 2, size * 0.35);
      ctx.restore();
    }
  });
}

// 镜 2：两支
function drawBranches(ctx, t) {
  if (!visible(2, t)) return;
  const exit = exitOf(2, t);
  withExit(ctx, exit, () => {
    const root = [W / 2, 290];
    const L = [520, 430];
    const R = [1400, 430];
    // 从根往两边长出两条折线
    growLine(ctx, [root, [root[0], 340], [L[0], 340], L], ease.outQuint(ramp(t, BI.single, BI.single + 0.6)), { color: COLOR.dim, width: 2 });
    growLine(ctx, [root, [root[0], 340], [R[0], 340], R], ease.outQuint(ramp(t, BI.market, BI.market + 0.6)), { color: COLOR.dim, width: 2 });

    // 左支：一款游戏，一个格子，问号变成一个估计数
    const a = BI.single + 0.35;
    const box = ease.outQuint(ramp(t, a, a + 0.5));
    if (box > 0) {
      const s = 150 * spring(t - a, 2.0, 0.55);
      ctx.save();
      ctx.fillStyle = COLOR.acc;
      ctx.globalAlpha = 0.9;
      ctx.fillRect(L[0] - s / 2, 560 - s / 2, s, s);
      ctx.restore();
      riseSegs(ctx, [disp("?", 72, COLOR.bgTop)], L[0], 585, ramp(t, a + 0.25, a + 0.6), 0, "center");
    }
    riseSegs(ctx, [disp("预测", 52)], L[0], 760, ramp(t, a + 0.2, a + 0.6), 0, "center");
    riseSegs(ctx, [cjk("单款", 28, COLOR.dim)], L[0], 812, ramp(t, a + 0.3, a + 0.7), 0, "center");

    // 右支：整个市场，六个销量档各占多少游戏
    const m = BI.market + 0.35;
    const x0 = 1130;
    const bw = 70;
    const gap = 22;
    const base = 680;
    FACTS.tiers.forEach((tier, i) => {
      const at = m + i * 0.08;
      const p = ease.outQuint(ramp(t, at, at + 0.55));
      if (p <= 0) return;
      const h = tier.games * 400 * p;
      ctx.save();
      ctx.fillStyle = i === 5 ? COLOR.acc : COLOR.ink;
      ctx.globalAlpha = i === 5 ? 0.9 : 0.78;
      ctx.fillRect(x0 + i * (bw + gap), base - h, bw, h);
      ctx.restore();
    });
    growLine(ctx, [[x0 - 16, base], [x0 + 6 * (bw + gap) - gap + 16, base]], ease.outQuint(ramp(t, m, m + 0.5)), { color: COLOR.ink, width: 2 });
    riseSegs(ctx, [disp("分析", 52)], R[0], 760, ramp(t, m + 0.2, m + 0.6), 0, "center");
    riseSegs(ctx, [cjk("市场", 28, COLOR.dim)], R[0], 812, ramp(t, m + 0.3, m + 0.7), 0, "center");
    // 念到“价格、类型、上架时间”时，市场下面列出三个维度
    ["价格", "类型", "上架时间"].forEach((d, i) => {
      const at = BI.dims + i * 0.35;
      riseSegs(ctx, [cjk(d, 24, COLOR.ink)], R[0] - 150 + i * 150, 880, ramp(t, at, at + 0.4), 0, "center");
    });
    const sep = ramp(t, BI.dims, BI.dims + 0.6);
    if (sep > 0) {
      ctx.save();
      ctx.fillStyle = COLOR.line;
      ctx.fillRect(R[0] - 75 - 1, 858, 2, 28 * sep);
      ctx.fillRect(R[0] + 75 - 1, 858, 2, 28 * sep);
      ctx.restore();
    }
  });
}

// ---------- 镜 3：四部分和回路 ----------

const NODES = [
  { no: "02", name: "爬取", sub: "6 个来源", x: 330, key: "crawl" },
  { no: "03", name: "建模预测", sub: "树模型", x: 750, key: "model" },
  { no: "04", name: "数仓", sub: "MySQL", x: 1170, key: "dw" },
  { no: "05", name: "查询", sub: "网页", x: 1590, key: "query" },
];
const NODE_Y = 520;

function drawRoadmap(ctx, t) {
  if (!visible(3, t)) return;
  const exit = exitOf(3, t);
  withExit(ctx, exit, () => {
    NODES.forEach((nd, i) => {
      const at = BI[nd.key];
      const p = ramp(t, at - 0.1, at + 0.45);
      riseSegs(ctx, [num(nd.no, 26, COLOR.acc)], nd.x, NODE_Y - 70, p, 0, "center");
      riseSegs(ctx, [disp(nd.name, 54)], nd.x, NODE_Y, p, 0, "center");
      riseSegs(ctx, [cjk(nd.sub, 26, COLOR.dim)], nd.x, NODE_Y + 56, ramp(t, at + 0.15, at + 0.6), 0, "center");
      // 当前念到的那一步，名字下面一道朱红线
      const next = i + 1 < NODES.length ? BI[NODES[i + 1].key] : BI.back;
      const on = ramp(t, at, at + 0.3) * (1 - ramp(t, next - 0.1, next + 0.2));
      if (on > 0) {
        ctx.save();
        ctx.fillStyle = COLOR.acc;
        ctx.globalAlpha = on;
        ctx.fillRect(nd.x - 50, NODE_Y + 18, 100, 4);
        ctx.restore();
      }
      if (i > 0) {
        const prev = NODES[i - 1];
        growArrow(ctx, [[prev.x + 130, NODE_Y - 18], [nd.x - 130, NODE_Y - 18]], ramp(t, at - 0.35, at + 0.1), { color: COLOR.dim, width: 2 });
      }
    });
    // 回路：查询 → 数仓，从下面绕回来，朱红
    const q = NODES[3];
    const d = NODES[2];
    const arc = [];
    for (let i = 0; i <= 40; i++) {
      const u = i / 40;
      arc.push([lerp(q.x, d.x, u), NODE_Y + 110 + Math.sin(Math.PI * u) * 110]);
    }
    growArrow(ctx, arc, ramp(t, BI.back - 0.1, BI.back + 0.8), { color: COLOR.acc, width: 3 });
  });
}

// ---------- 镜 4、5：数据来源、训练和校准 ----------

const SOURCES = [
  { name: "Steam 商店", n: FACTS.store },
  { name: "评测计数", n: FACTS.counts },
  { name: "评测抽样", n: FACTS.windows },
  { name: "ITAD 价格", n: FACTS.itad },
  { name: "SteamCharts", n: FACTS.charts },
];
const SRC_W = 290;
const SRC_H = 150;
const SRC_GAP = 34;

function drawSources(ctx, t) {
  if (t < s0(4) || t >= s1(5) + 0.4) return;
  // 镜 5 一开始，来源整组缩小上移，给时间轴让位
  const shrink = ease.inOutCubic(ramp(t, s0(5), s0(5) + 0.6));
  const exit = exitOf(5, t);
  withExit(ctx, exit, () => {
    ctx.save();
    ctx.translate(W / 2, 140);
    const sc = lerp(1, 0.6, shrink);
    ctx.scale(sc, sc);
    ctx.translate(-W / 2, -140 + lerp(0, -120, shrink));

    // 真值：一个框，朱红
    const tx = W / 2 - SRC_W / 2;
    const ty = 260;
    const tp = ramp(t, BI.truth, BI.truth + 0.6);
    riseSegs(ctx, [disp("真值", 30, COLOR.acc)], tx - 40, ty + 62, ramp(t, BI.truth - 0.1, BI.truth + 0.3), 0, "right");
    growBox(ctx, tx, ty, SRC_W, SRC_H, tp, { color: COLOR.acc, width: 3 });
    riseSegs(ctx, [cjk("Ars 2018 玩家数", 26)], tx + 24, ty + 52, ramp(t, BI.truth + 0.2, BI.truth + 0.6));
    riseSegs(ctx, numUnit(rolled(FACTS.ars, ramp(t, BI.truth + 0.3, BI.truth + 1.3)), "款", 48, COLOR.acc), tx + 24, ty + 120, ramp(t, BI.truth + 0.3, BI.truth + 0.7));

    // 特征：五个框一排
    const total = SOURCES.length * SRC_W + (SOURCES.length - 1) * SRC_GAP;
    const fx = W / 2 - total / 2;
    const fy = 590;
    riseSegs(ctx, [disp("特征", 30)], fx - 40, fy + 62, ramp(t, BI.feature - 0.1, BI.feature + 0.3), 0, "right");
    SOURCES.forEach((s, i) => {
      const at = BI.src[i];
      const x = fx + i * (SRC_W + SRC_GAP);
      growBox(ctx, x, fy, SRC_W, SRC_H, ramp(t, at - 0.1, at + 0.5));
      riseSegs(ctx, [cjk(s.name, 26)], x + 24, fy + 52, ramp(t, at, at + 0.4));
      riseSegs(ctx, numUnit(rolled(s.n, ramp(t, at + 0.1, at + 1.1)), "款", 48), x + 24, fy + 120, ramp(t, at + 0.1, at + 0.5));
    });
    // 真值连到特征那一排：一根竖线分成五支，样本表里答案和依据配成一行
    const join = ease.outQuint(ramp(t, BI.feature, BI.feature + 0.7));
    if (join > 0) {
      growLine(ctx, [[W / 2, ty + SRC_H], [W / 2, 500]], join, { color: COLOR.line, width: 2 });
      growLine(ctx, [[fx + SRC_W / 2, 500], [fx + total - SRC_W / 2, 500]], join, { color: COLOR.line, width: 2 });
      SOURCES.forEach((s, i) => {
        const x = fx + i * (SRC_W + SRC_GAP) + SRC_W / 2;
        growLine(ctx, [[x, 500], [x, fy]], ramp(join, 0.5, 1), { color: COLOR.line, width: 2 });
      });
    }
    ctx.restore();
  });
}

// 镜 5：时间轴，2018 训练、近年校准
function drawTimeline(ctx, t) {
  if (!visible(5, t)) return;
  const exit = exitOf(5, t);
  const year = (y) => lerp(260, 1660, (y - 2012) / (2026 - 2012));
  const axisY = 800;
  withExit(ctx, exit, () => {
    const a = s0(5) + 0.3;
    growLine(ctx, [[year(2012), axisY], [year(2026), axisY]], ease.outQuint(ramp(t, a, a + 0.8)), { color: COLOR.ink, width: 2 });
    for (let y = 2012; y <= 2026; y += 2) {
      const p = ramp(t, a + (y - 2012) * 0.03, a + 0.3 + (y - 2012) * 0.03);
      riseSegs(ctx, [num(String(y), 22, COLOR.dim, 500)], year(y), axisY + 40, p, 0, "center");
      ctx.save();
      ctx.globalAlpha = p;
      ctx.fillStyle = COLOR.dim;
      ctx.fillRect(year(y) - 1, axisY, 2, 10);
      ctx.restore();
    }
    // 2018-07：一根竖线、一块说明
    const tr = ramp(t, BI.train, BI.train + 0.5);
    const x18 = year(2018.5);
    growLine(ctx, [[x18, axisY], [x18, axisY - 150]], ease.outQuint(tr), { color: COLOR.ink, width: 3 });
    riseSegs(ctx, [disp("训练", 34)], x18 - 20, axisY - 118, ramp(t, BI.train + 0.2, BI.train + 0.6), 0, "right");
    riseSegs(ctx, numUnit(rolled(FACTS.train, ramp(t, BI.train + 0.3, BI.train + 1.2)), "款", 40), x18 - 20, axisY - 62, ramp(t, BI.train + 0.3, BI.train + 0.7), 0, "right");
    // 近年：2019 以后一段朱红的带子，标校准
    const rc = ease.outQuint(ramp(t, BI.recent, BI.recent + 0.9));
    if (rc > 0) {
      ctx.save();
      ctx.fillStyle = COLOR.accFill;
      ctx.fillRect(year(2019), axisY - 150, (year(2025.8) - year(2019)) * rc, 150);
      ctx.fillStyle = COLOR.acc;
      ctx.fillRect(year(2019), axisY - 3, (year(2025.8) - year(2019)) * rc, 6);
      ctx.restore();
    }
    riseSegs(ctx, [disp("校准", 34, COLOR.acc)], year(2019) + 22, axisY - 118, ramp(t, BI.calib - 0.2, BI.calib + 0.2));
    riseSegs(ctx, numUnit(rolled(FACTS.calib, ramp(t, BI.calib - 0.1, BI.calib + 0.8)), "款", 40, COLOR.acc), year(2019) + 22, axisY - 62, ramp(t, BI.calib - 0.1, BI.calib + 0.3));
  });
}

// ---------- 镜 6：限速、超时、退避 ----------

const LANES = { x0: 180, x1: 1280, y0: 330, gap: 110, n: 4 };
const TICK_W = 26;  // 一格是一次请求，四格一秒

function drawRate(ctx, t) {
  if (!visible(6, t)) return;
  const exit = exitOf(6, t);
  const a = BI.rate - 0.2;
  // 时间轴的一秒有多宽
  const sec = 4 * 46;
  withExit(ctx, exit, () => {
    // 开头只有一条轨，念到“四路并行”时另外三条落下来
    const lanesOn = ramp(t, BI.lanes - 0.2, BI.lanes + 0.6);
    for (let l = 0; l < LANES.n; l++) {
      const y = LANES.y0 + l * LANES.gap;
      const on = l === 0 ? 1 : ease.outQuint(ramp(lanesOn, (l - 1) * 0.2, (l - 1) * 0.2 + 0.6));
      if (on <= 0) continue;
      growLine(ctx, [[LANES.x0, y + 34], [LANES.x1, y + 34]], l === 0 ? ease.outQuint(ramp(t, a, a + 0.7)) : on, { color: COLOR.line, width: 2 });
      // 每一格：等间隔落下，就是限速
      const start = l === 0 ? a + 0.4 : BI.lanes + 0.1 * l;
      for (let k = 0; k * 46 + TICK_W < LANES.x1 - LANES.x0; k++) {
        const at = start + k * 0.07;
        const p = ramp(t, at, at + 0.2);
        if (p <= 0) continue;
        // 第一条轨：第 6 格超时（朱红），之后隔 2、4、8 格重试，前两次又失败，第三次成功；中间的格子空着
        let color = COLOR.ink;
        let alpha = 0.8;
        const x = LANES.x0 + k * 46;
        if (l === 0 && k > 5) {
          const failT = BI.timeout;
          const retryAt = { 7: BI.backoff, 11: BI.backoff + 0.45, 19: BI.backoff + 0.9 };
          if (k in retryAt) {
            if (t < retryAt[k] + 0.35) continue;
            if (k !== 19) color = COLOR.acc;
          } else if (t >= failT) alpha *= 1 - 0.85 * ramp(t, failT, failT + 0.2);
          else if (t < failT && k > 5) { /* 超时之前照常排着 */ }
        }
        if (l === 0 && k === 5 && t >= BI.timeout) color = COLOR.acc;
        ctx.save();
        ctx.globalAlpha = alpha * ease.outQuint(p) * on;
        ctx.fillStyle = color;
        ctx.fillRect(x, y + 34 - 30 * ease.outQuint(p), TICK_W, 30 * ease.outQuint(p));
        ctx.restore();
      }
    }
    // 退避：从失败那一格画三道弧，间隔 2、4、8 格，越拉越长
    const cellX = (k) => LANES.x0 + k * 46 + TICK_W / 2;
    const y0 = LANES.y0 - 6;
    [[5, 7], [7, 11], [11, 19]].forEach(([a0, b0], i) => {
      const at = BI.backoff + i * 0.45 - 0.1;
      const arc = [];
      for (let j = 0; j <= 24; j++) {
        const u = j / 24;
        arc.push([lerp(cellX(a0), cellX(b0), u), y0 - Math.sin(Math.PI * u) * (22 + (b0 - a0) * 9)]);
      }
      growArrow(ctx, arc, ramp(t, at, at + 0.45), { color: COLOR.acc, width: 2, head: 10 });
    });
    riseSegs(ctx, [cjk("退避", 24, COLOR.acc)], cellX(15), y0 - 120, ramp(t, BI.backoff + 0.9, BI.backoff + 1.3), 0, "center");
    const fx = cellX(5);
    riseSegs(ctx, [cjk("超时", 22, COLOR.acc)], fx, LANES.y0 + 72, ramp(t, BI.timeout, BI.timeout + 0.3), 0, "center");

    // 右栏：每秒 4 次，× 4 路，约 1 小时
    const cx = 1420;
    riseSegs(ctx, numUnit("4", "次/秒", 72), cx, 420, ramp(t, BI.rate, BI.rate + 0.4));
    riseSegs(ctx, numUnit("× 4", "路", 72), cx, 540, ramp(t, BI.lanes, BI.lanes + 0.4));
    ctx.save();
    ctx.fillStyle = COLOR.line;
    ctx.fillRect(cx, 590, 380 * ease.outQuint(ramp(t, BI.all - 0.2, BI.all + 0.3)), 2);
    ctx.restore();
    riseSegs(ctx, numUnit("约 1", "小时", 72, COLOR.acc), cx, 700, ramp(t, BI.all, BI.all + 0.4));
    riseSegs(ctx, [num(String(FACTS.ars), 26, COLOR.dim, 500), cjk(" 款", 22, COLOR.dim)], cx, 750, ramp(t, BI.all + 0.15, BI.all + 0.5));
  });
}

// ---------- 镜 7：断点续跑 ----------

const RUN = { x: 300, y: 340, cols: 30, rows: 10, pitch: 30, size: 24, cut: 163 };

function drawResume(ctx, t) {
  if (!visible(7, t)) return;
  const exit = exitOf(7, t);
  const total = RUN.cols * RUN.rows;
  const a = s0(7) + 0.2;
  withExit(ctx, exit, () => {
    // 第一次跑：一格一格填，念到“中断”停在 cut
    const firstRate = (BI.cut - a) / RUN.cut;
    const rerun = BI.rerun + 0.3;
    for (let i = 0; i < total; i++) {
      const c = i % RUN.cols;
      const r = Math.floor(i / RUN.cols);
      const x = RUN.x + c * RUN.pitch;
      const y = RUN.y + r * RUN.pitch;
      // 空格子的底
      ctx.save();
      ctx.globalAlpha = ramp(t, a - 0.2, a + 0.2);
      ctx.strokeStyle = COLOR.line;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x + 0.5, y + 0.5, RUN.size - 1, RUN.size - 1);
      ctx.restore();
      let fill = 0;
      let color = COLOR.ink;
      let alpha = 0.82;
      if (i < RUN.cut) {
        fill = ramp(t, a + i * firstRate, a + i * firstRate + 0.15);
        // 重跑时已经有结果的格子一扫而过：闪一下，变淡，表示跳过
        const sweep = rerun + i * 0.004;
        const flash = ramp(t, sweep, sweep + 0.12) * (1 - ramp(t, sweep + 0.12, sweep + 0.5));
        alpha = lerp(0.82, 0.32, ramp(t, sweep + 0.12, sweep + 0.5)) + flash * 0.18;
      } else {
        const start = rerun + RUN.cut * 0.004 + 0.1;
        const k = i - RUN.cut;
        fill = ramp(t, start + k * 0.018, start + k * 0.018 + 0.15);
      }
      if (fill <= 0) continue;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = color;
      const s = RUN.size * ease.outQuint(fill);
      ctx.fillRect(x + (RUN.size - s) / 2, y + (RUN.size - s) / 2, s, s);
      ctx.restore();
    }
    // 中断：断点处一道朱红竖线
    const cc = RUN.cut % RUN.cols;
    const cr = Math.floor(RUN.cut / RUN.cols);
    const cx = RUN.x + cc * RUN.pitch - 3;
    const cy = RUN.y + cr * RUN.pitch;
    const cut = ramp(t, BI.cut, BI.cut + 0.25);
    growLine(ctx, [[cx, cy - 10], [cx, cy + RUN.size + 10]], ease.outQuint(cut), { color: COLOR.acc, width: 4, cap: "square" });
    // 标签写在格子上面，竖线一直连上去
    growLine(ctx, [[cx, RUN.y - 14], [cx, cy - 10]], ease.outQuint(cut), { color: COLOR.acc, width: 2 });
    riseSegs(ctx, [cjk("中断", 26, COLOR.acc)], cx, RUN.y - 26, cut, 0, "center");
    // 下面是采集日志的表名，右栏是请求总数
    const by = RUN.y + RUN.rows * RUN.pitch + 60;
    riseSegs(ctx, [mono("raw_crawl_log", 30)], RUN.x, by, ramp(t, BI.log - 0.1, BI.log + 0.3));
    riseSegs(ctx, [cjk("已有结果", 22, COLOR.dim)], RUN.x + 300, by, ramp(t, BI.skip, BI.skip + 0.3));
    ctx.save();
    ctx.globalAlpha = 0.32 * ramp(t, BI.skip, BI.skip + 0.3);
    ctx.fillStyle = COLOR.ink;
    ctx.fillRect(RUN.x + 268, by - 20, 20, 20);
    ctx.restore();
    const rx = 1340;
    riseSegs(ctx, numUnit(rolled(FACTS.requests, ramp(t, BI.log, BI.log + 1.4)), "次", 72), rx, 510, ramp(t, BI.log, BI.log + 0.4));
    riseSegs(ctx, [cjk("请求", 26, COLOR.dim)], rx, 560, ramp(t, BI.log + 0.1, BI.log + 0.5));
  });
}

// ---------- 镜 8：raw → cleaned → 样本表 ----------

const RAW_TABLES = ["raw_ars_players_2018", "raw_store_items", "raw_review_counts", "raw_reviews", "raw_price_history", "raw_charts_monthly"];
const CLEAN_TABLES = ["cleaned_games", "cleaned_review_counts", "cleaned_prices", "cleaned_charts_monthly"];
const SAMPLE_COLS = ["真值", "年龄", "价格", "购买占比", "语言", "标签", "时长", "好评率", "评测数"];

function drawLayers(ctx, t) {
  if (!visible(8, t)) return;
  const exit = exitOf(8, t);
  withExit(ctx, exit, () => {
    const colX = [130, 560];
    const top = 270;
    const rowH = 64;
    riseSegs(ctx, [disp("raw", 34)], colX[0], top - 40, ramp(t, BI.raw - 0.2, BI.raw + 0.2));
    RAW_TABLES.forEach((name, i) => {
      const at = BI.raw + i * 0.1;
      riseSegs(ctx, [mono(name, 22)], colX[0], top + 30 + i * rowH, ramp(t, at, at + 0.35));
    });
    riseSegs(ctx, [disp("cleaned", 34)], colX[1], top - 40, ramp(t, BI.cleaned - 0.2, BI.cleaned + 0.2));
    CLEAN_TABLES.forEach((name, i) => {
      const at = BI.cleaned + i * 0.1;
      riseSegs(ctx, [mono(name, 22)], colX[1], top + 62 + i * rowH, ramp(t, at, at + 0.35));
    });
    growArrow(ctx, [[440, top + 180], [530, top + 180]], ramp(t, BI.cleaned - 0.3, BI.cleaned + 0.1), { color: COLOR.dim });
    growArrow(ctx, [[860, top + 180], [950, top + 180]], ramp(t, BI.sample - 0.3, BI.sample + 0.1), { color: COLOR.dim });

    // 样本表：表头九列，真值朱红；行从上往下落
    const tx = 990;
    const cw = 92;
    const tw = cw * SAMPLE_COLS.length;
    const ty = 250;
    const rh = 34;
    const rows = 12;
    riseSegs(ctx, [mono("cleaned_samples", 30)], tx, ty - 30, ramp(t, BI.sample - 0.1, BI.sample + 0.3));
    const head = ramp(t, BI.sample, BI.sample + 0.5);
    SAMPLE_COLS.forEach((c, i) => {
      riseSegs(ctx, [cjk(c, 20, i === 0 ? COLOR.acc : COLOR.dim, 500)], tx + i * cw + cw / 2, ty + 30, ramp(head, i * 0.05, i * 0.05 + 0.5), 0, "center");
    });
    growLine(ctx, [[tx, ty + 46], [tx + tw, ty + 46]], ease.outQuint(head), { color: COLOR.ink, width: 2 });
    const rand = seededRandom(5);
    for (let r = 0; r < rows; r++) {
      const at = BI.sample + 0.3 + r * 0.06;
      const p = ease.outQuint(ramp(t, at, at + 0.4));
      if (p <= 0) continue;
      const y = ty + 60 + r * rh;
      for (let c = 0; c < SAMPLE_COLS.length; c++) {
        const w = (0.3 + rand() * 0.55) * (cw - 20);
        ctx.save();
        ctx.globalAlpha = p * (c === 0 ? 0.85 : 0.3);
        ctx.fillStyle = c === 0 ? COLOR.acc : COLOR.ink;
        ctx.fillRect(tx + c * cw + 10, y + 8, w, 12);
        ctx.restore();
      }
    }
    // 念到“一行是”：第 4 行框出来
    const hl = ramp(t, BI.row, BI.row + 0.5);
    growBox(ctx, tx - 6, ty + 60 + 3 * rh, tw + 12, rh - 2, hl, { color: COLOR.acc, width: 3 });
    riseSegs(ctx, [cjk("一行 = 一款游戏 × 一个截止日", 26, COLOR.acc)], tx + tw, ty + 60 + rows * rh + 90, ramp(t, BI.row + 0.3, BI.row + 0.7), 0, "right");
    riseSegs(ctx, numUnit(rolled(FACTS.samples, ramp(t, BI.sample + 0.3, BI.sample + 1.5)), "行", 56), tx, ty + 60 + rows * rh + 90, ramp(t, BI.sample + 0.3, BI.sample + 0.7));
  });
}

// ---------- 镜 9：清洗日志 ----------

const RULES = [
  { name: "非游戏", n: FACTS.nonGame, unit: "款", log: "pipeline.games" },
  { name: "重复编号", n: FACTS.dupIds, unit: "个", log: "crawler.sources.ars" },
  { name: "原价记错", n: FACTS.badPrice, unit: "个样本", log: "pipeline.samples" },
];

function drawRules(ctx, t) {
  if (!visible(9, t)) return;
  // 念到“交给模型”：整组往右滑出去，像递给下一块
  const hand = ease.inCubic(ramp(t, BI.hand + 0.3, BI.hand + 1.1));
  ctx.save();
  ctx.globalAlpha = 1 - hand;
  ctx.translate(hand * 300, 0);
  const x = 420;
  const y0 = 340;
  const gap = 150;
  growLine(ctx, [[x - 40, y0 - 70], [x - 40, y0 + gap * 2 + 40]], ease.outQuint(ramp(t, s0(9) + 0.2, s0(9) + 0.9)), { color: COLOR.line, width: 2 });
  RULES.forEach((r, i) => {
    const at = BI.rule[i];
    const y = y0 + i * gap;
    riseSegs(ctx, [disp(r.name, 46)], x, y, ramp(t, at - 0.1, at + 0.3));
    riseSegs(ctx, [num(rolled(r.n, ramp(t, at + 0.1, at + 0.8)), 64, COLOR.acc), disp(" " + r.unit, 28, COLOR.acc)], x + 600, y, ramp(t, at + 0.1, at + 0.45), 0, "right");
    riseSegs(ctx, [mono("[" + r.log + "]", 20, COLOR.dim, 400)], x, y + 40, ramp(t, at + 0.25, at + 0.6));
  });
  // 右边：样本表交给模型
  growArrow(ctx, [[1150, 500], [1350, 500]], ramp(t, BI.hand - 0.2, BI.hand + 0.3), { color: COLOR.acc, width: 3 });
  riseSegs(ctx, [num("03", 26, COLOR.acc)], 1400, 470, ramp(t, BI.hand, BI.hand + 0.4));
  riseSegs(ctx, [disp("建模预测", 46)], 1400, 520, ramp(t, BI.hand + 0.05, BI.hand + 0.45));
  ctx.restore();
}

function drawIntro(ctx, chart, t) {
  drawGrid(ctx, t);
  drawQuestion(ctx, t);
  drawBranches(ctx, t);
  drawRoadmap(ctx, t);
  drawSources(ctx, t);
  drawTimeline(ctx, t);
  drawRate(ctx, t);
  drawResume(ctx, t);
  drawLayers(ctx, t);
  drawRules(ctx, t);
}

PARTS.push({ first: 1, last: 9, prepare: prepareIntro, draw: drawIntro });
