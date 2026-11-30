// 数仓里不是代码镜的几镜，画面见 script.md。代码镜（4-3、4-4、4-5、4-9 到 4-12）在 code.js。
// 镜 4-1：SQLite 和 MySQL 两个库，装载连起来。
// 镜 4-2：样本表拆成以 fact_sales 为中心的 11 张表，每张标行数。
// 镜 4-6：FineBI 销量分档截图，朱红框出要看的地方。
// 镜 4-7、4-8（步骤镜）在 steps.js。
// 行数是 2026-11-28 数 steam_dw 得到的。

let BW = null;
let SHOTS_IMG = null;  // FineBI 截图

const DW = {
  tables: [
    // 中心
    { name: "fact_sales", rows: "11836", x: 960, y: 520, key: "center" },
    // 汇总：上面一排
    { name: "fact_review_summary", rows: "11836", x: 560, y: 240, key: "summary" },
    { name: "fact_language_summary", rows: "16.6 万", x: 960, y: 210, key: "summary" },
    { name: "fact_price_summary", rows: "11836", x: 1360, y: 240, key: "summary" },
    // 维度：左边
    { name: "dim_game", rows: "12407", x: 380, y: 470, key: "dim" },
    { name: "dim_game_tag", rows: "14.2 万", x: 380, y: 640, key: "dim" },
    // 明细：右边
    { name: "fact_price_history", rows: "111 万", x: 1540, y: 420, key: "detail" },
    { name: "fact_players_monthly", rows: "43 万", x: 1540, y: 560, key: "detail" },
    { name: "fact_review", rows: "173 万", x: 1540, y: 700, key: "detail" },
    // 网页写入：下面
    { name: "fact_estimate", rows: "网页", x: 800, y: 800, key: "web" },
    { name: "fact_feedback", rows: "网页", x: 1120, y: 800, key: "web" },
  ],
  box: { w: 300, h: 84 },
};

// 截图和要框出来的地方；circle 是圆圈，其余是矩形。
// 坐标按截图缩到 MARK_W 宽时的像素量：截图换成 2 倍图、3 倍图，框跟着按宽度缩放，不用重量
const MARK_W = 1600;
const BOARDS = [
  { file: "finebi-1-sales-tier.png", marks: [{ x: 28, y: 655, w: 906, h: 128, key: "small" }, { x: 508, y: 160, w: 1066, h: 166, key: "big" }, { x: 1520, y: 655, w: 54, h: 128, key: "big" }] },
  { file: "finebi-2-price.png", label: "$10–20", marks: [{ cx: 1130, cy: 210, r: 58 }] },
  { file: "finebi-3-tag.png", label: "多人｜开放世界", marks: [{ x: 29, y: 90, w: 398, h: 369 }, { x: 424, y: 90, w: 253, h: 203 }] },
  { file: "finebi-4-discount.png", label: "降 51–75%", marks: [{ x: 978, y: 290, w: 293, h: 200 }] },
  { file: "finebi-5-month.png", label: "9、10 月", marks: [{ x: 1118, y: 100, w: 196, h: 500 }, { x: 764, y: 335, w: 72, h: 265, dim: true }] },
  { file: "finebi-6-playtime.png", label: "50 小时以上", marks: [{ cx: 1475, cy: 112, r: 62 }] },
  { file: "finebi-7-language.png", label: "本地化", marks: [{ x: 384, y: 1058, w: 120, h: 58 }, { x: 864, y: 296, w: 116, h: 58 }] },
];

function prepareWarehouse() {
  const b = {};
  // 镜 4-1
  b.sqlite = word("4-1", "SQLite");
  b.load = word("4-1", "装入");
  b.mysql = word("4-1", "MySQL");
  b.use = word("4-1", "供市场分析");
  // 镜 4-2
  b.wide = word("4-2", "样本表拆成");
  b.center = word("4-2", "中心表");
  b.summary = word("4-2", "汇总表");
  b.dim = word("4-2", "维度表");
  b.detail = word("4-2", "明细表");
  b.web = word("4-2", "网页写入");
  // 镜 4-6
  b.fine = word("4-6", "FineBI");
  b.few = word("4-6", "2.9%");
  b.big = word("4-6", "69%");
  b.mean = word("4-6", "近 28 倍");
  BW = b;
  SHOTS_IMG = BOARDS.map((bd) => {
    const img = new Image();
    img.src = `img/${bd.file}`;
    IMAGES.push(img);
    return img;
  });
}

// ---------- 镜 10：两个库 ----------

// 一个数据库圆柱：中心 x、顶面 y、宽、高，progress 从下往上长出来
function cylinder(ctx, x, y, w, h, progress, color = COLOR.ink) {
  if (progress <= 0) return;
  const p = ease.outQuint(progress);
  const ry = w * 0.16;
  const top = y + h * (1 - p);
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  ctx.fillStyle = COLOR.bgTop;
  ctx.beginPath();
  ctx.moveTo(x - w / 2, top);
  ctx.lineTo(x - w / 2, y + h);
  ctx.ellipse(x, y + h, w / 2, ry, 0, Math.PI, 0, true);
  ctx.lineTo(x + w / 2, top);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(x, top, w / 2, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // 中间两道腰线
  for (const f of [0.38, 0.7]) {
    const yy = top + (y + h - top) * f;
    ctx.beginPath();
    ctx.ellipse(x, yy, w / 2, ry, 0, 0, Math.PI);
    ctx.stroke();
  }
  ctx.restore();
}

function drawTwoDbs(ctx, t) {
  if (!visible("4-1", t)) return;
  const exit = exitOf("4-1", t);
  withExit(ctx, exit, () => {
    const L = 520;
    const R = 1400;
    const y = 330;
    cylinder(ctx, L, y, 260, 300, ramp(t, BW.sqlite - 0.2, BW.sqlite + 0.5));
    riseSegs(ctx, [disp("SQLite", 48)], L, y + 400, ramp(t, BW.sqlite, BW.sqlite + 0.4), 0, "center");
    riseSegs(ctx, [mono("steam.db", 26, COLOR.dim)], L, y + 446, ramp(t, BW.sqlite + 0.1, BW.sqlite + 0.5), 0, "center");
    ["采集", "清洗", "建模"].forEach((w, i) => {
      const at = BW.sqlite + 0.4 + i * 0.25;
      riseSegs(ctx, [cjk(w, 26, COLOR.ink)], L - 110 + i * 110, y + 510, ramp(t, at, at + 0.35), 0, "center");
    });
    growArrow(ctx, [[L + 180, y + 150], [R - 180, y + 150]], ramp(t, BW.load - 0.2, BW.load + 0.5), { color: COLOR.acc, width: 4, head: 18 });
    riseSegs(ctx, [disp("装载", 34, COLOR.acc)], (L + R) / 2, y + 120, ramp(t, BW.load, BW.load + 0.4), 0, "center");
    cylinder(ctx, R, y, 260, 300, ramp(t, BW.mysql - 0.2, BW.mysql + 0.5), COLOR.ink);
    riseSegs(ctx, [disp("MySQL", 48)], R, y + 400, ramp(t, BW.mysql, BW.mysql + 0.4), 0, "center");
    riseSegs(ctx, [mono("steam_dw", 26, COLOR.dim)], R, y + 446, ramp(t, BW.mysql + 0.1, BW.mysql + 0.5), 0, "center");
    ["分析", "网页"].forEach((w, i) => {
      const at = BW.use + i * 0.3;
      riseSegs(ctx, [cjk(w, 26, COLOR.ink)], R - 55 + i * 110, y + 510, ramp(t, at, at + 0.35), 0, "center");
    });
  });
}

// ---------- 镜 11：11 张表 ----------

function drawSchema(ctx, t) {
  if (!visible("4-2", t)) return;
  const exit = exitOf("4-2", t);
  const { w, h } = DW.box;
  withExit(ctx, exit, () => {
    // 开头：一张宽表横在中间，念到“中心表”时收成中心那一格
    const wide = ramp(t, s0("4-2"), s0("4-2") + 0.5);
    const shrink = ease.inOutCubic(ramp(t, BW.center - 0.4, BW.center + 0.2));
    if (shrink < 1) {
      const ww = lerp(1200, w, shrink);
      const x = 960 - ww / 2;
      growBox(ctx, x, 520 - h / 2, ww, h, wide, { width: 2 });
      ctx.save();
      ctx.globalAlpha = 1 - shrink;
      riseSegs(ctx, [mono("cleaned_samples", 30)], 960, 530, wide, 0, "center");
      ctx.restore();
    }
    const center = DW.tables[0];
    for (const tb of DW.tables) {
      const at = BW[tb.key] + (tb.key === "center" ? 0 : 0.12 * DW.tables.filter((o) => o.key === tb.key).indexOf(tb));
      const p = ramp(t, at, at + 0.5);
      if (p <= 0) continue;
      // 连线先长，框再出来
      if (tb !== center) {
        growLine(ctx, [[center.x, center.y], [tb.x, tb.y]], ease.outQuint(ramp(t, at - 0.15, at + 0.3)), { color: COLOR.line, width: 2 });
      }
    }
    for (const tb of DW.tables) {
      const at = BW[tb.key] + (tb.key === "center" ? 0 : 0.12 * DW.tables.filter((o) => o.key === tb.key).indexOf(tb));
      const p = ramp(t, at, at + 0.5);
      if (p <= 0) continue;
      const isC = tb === center;
      const x = tb.x - w / 2;
      const y = tb.y - h / 2;
      // 底色盖住连线
      ctx.save();
      ctx.globalAlpha = ease.outQuint(p);
      ctx.fillStyle = isC ? COLOR.acc : COLOR.bgTop;
      ctx.fillRect(x, y, w, h);
      ctx.restore();
      growBox(ctx, x, y, w, h, p, { color: isC ? COLOR.acc : COLOR.ink, width: 2 });
      const ink = isC ? COLOR.bgTop : COLOR.ink;
      riseSegs(ctx, [mono(tb.name, 22, ink, 600)], tb.x, y + 36, ramp(p, 0.2, 0.8), 0, "center");
      riseSegs(ctx, [num(tb.rows, 24, isC ? COLOR.bgTop : COLOR.dim, 500), cjk(tb.rows === "网页" ? "" : " 行", 18, isC ? COLOR.bgTop : COLOR.dim)], tb.x, y + 68, ramp(p, 0.35, 1), 0, "center");
    }
    // 右下角：总数
    const tot = ramp(t, BW.web + 0.6, BW.web + 1.0);
    riseSegs(ctx, numUnit("11", "张表", 44), 1440, 900, tot);
    riseSegs(ctx, numUnit("362 万", "行", 44, COLOR.acc), 1640, 900, ramp(t, BW.web + 0.75, BW.web + 1.15));
  });
}

// ---------- 镜 14、15：FineBI ----------

// 一张截图放在纸面上：白底、细边，宽 fitW、高不超过 fitH，中心在 (cx, cy)
function boardRect(img, cx, cy, fitW, fitH) {
  const s = Math.min(fitW / img.naturalWidth, fitH / img.naturalHeight);
  const w = img.naturalWidth * s;
  const h = img.naturalHeight * s;
  return { x: cx - w / 2, y: cy - h / 2, w, h, s };
}

function drawBoard(ctx, i, cx, cy, fitW, fitH, alpha, marks) {
  const img = SHOTS_IMG[i];
  if (!img.complete || !img.naturalWidth) return null;
  const r = boardRect(img, cx, cy, fitW, fitH);
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(r.x - 16, r.y - 16, r.w + 32, r.h + 32);
  ctx.strokeStyle = COLOR.line;
  ctx.lineWidth = 2;
  ctx.strokeRect(r.x - 16, r.y - 16, r.w + 32, r.h + 32);
  ctx.drawImage(img, r.x, r.y, r.w, r.h);
  // 朱红框：marks 是 [{mark, p}]；ms 把标注坐标换算到画面上
  const ms = (r.s * img.naturalWidth) / MARK_W;
  for (const { mark, p } of marks) {
    if (p <= 0) continue;
    const color = mark.dim ? COLOR.dim : COLOR.acc;
    if (mark.r) {
      const pts = [];
      for (let k = 0; k <= 48; k++) {
        const a = -Math.PI / 2 + (k / 48) * Math.PI * 2;
        pts.push([r.x + (mark.cx + Math.cos(a) * mark.r) * ms, r.y + (mark.cy + Math.sin(a) * mark.r) * ms]);
      }
      growLine(ctx, pts, ease.outQuint(p), { color, width: 4 });
    } else {
      growBox(ctx, r.x + mark.x * ms, r.y + mark.y * ms, mark.w * ms, mark.h * ms, p, { color, width: 4 });
    }
  }
  ctx.restore();
  return r;
}

// 镜 4-6：销量分档截图推进来，念到“69%”框出最右一段；右栏四个数
function drawTier(ctx, t) {
  if (!visible("4-6", t)) return;
  const enter = ease.outQuint(ramp(t, s0("4-6") + 0.3, s0("4-6") + 0.9));
  withExit(ctx, exitOf("4-6", t), () => {
    riseSegs(ctx, [disp("FineBI", 40, COLOR.acc)], 120, 150, ramp(t, BW.fine, BW.fine + 0.4));
    ctx.save();
    ctx.translate((1 - enter) * 200, 0);
    drawBoard(ctx, 0, 700, 560, 1180, 740, enter, [{ mark: BOARDS[0].marks[1], p: ramp(t, BW.big, BW.big + 0.5) }]);
    ctx.restore();
    const x = 1400;
    riseSegs(ctx, [cjk("100 万以上", 24, COLOR.dim)], x, 320, ramp(t, BW.few, BW.few + 0.4));
    riseSegs(ctx, [num("2.9%", 56)], x, 390, ramp(t, BW.few + 0.1, BW.few + 0.5));
    riseSegs(ctx, [cjk("销量", 24, COLOR.acc)], x, 480, ramp(t, BW.big, BW.big + 0.4));
    riseSegs(ctx, [num("69%", 72, COLOR.acc)], x, 560, ramp(t, BW.big + 0.1, BW.big + 0.5));
    riseSegs(ctx, [cjk("平均数 ", 24, COLOR.dim), num("15.2 万", 40)], x, 700, ramp(t, BW.mean, BW.mean + 0.4));
    riseSegs(ctx, [cjk("中位数 ", 24, COLOR.dim), num("5471", 40)], x, 770, ramp(t, BW.mean + 0.3, BW.mean + 0.7));
  });
}

function drawWarehouse(ctx, chart, t) {
  drawTwoDbs(ctx, t);
  drawSchema(ctx, t);
  drawTier(ctx, t);
}

PARTS.push({ first: "4-1", last: "4-7", prepare: prepareWarehouse, draw: drawWarehouse });
