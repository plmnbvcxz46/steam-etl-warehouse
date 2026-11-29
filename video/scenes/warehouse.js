// 数仓（镜 10–15），script.md 那一片。
// 镜 10：SQLite 和 MySQL 两个库，装载连起来。
// 镜 11：样本表拆成以 fact_sales 为中心的 11 张表，每张标行数。
// 镜 12：装载 fact_price_history：一批行进暂存，整批写完才 COMMIT；etl_log 记读、写、丢。
// 镜 13：v_market：同一款游戏的几行只留最新一行，这一行有真值用真值，没有用估计值，贴上销量档。
// 镜 14：先把 FineBI 整页看板（06.FineBI可视化/Steam市场看板.pdf 转的图）从上往下扫一遍，再出销量分档。
// 镜 14、15：FineBI 看板截图，朱红框出要看的地方。
// 行数是 2026-11-28 数 steam_dw 得到的（etl_log 是整库装载那一次）。

let BW = null;
let SHOTS_IMG = null;  // FineBI 截图
let FULL_BOARD = null;  // FineBI 整页看板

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
  // 镜 10
  b.sqlite = word(10, "SQLite");
  b.load = word(10, "装入");
  b.mysql = word(10, "MySQL");
  b.use = word(10, "供市场分析");
  // 镜 11
  b.wide = word(11, "样本表拆成");
  b.center = word(11, "中心表");
  b.summary = word(11, "汇总表");
  b.dim = word(11, "维度表");
  b.detail = word(11, "明细表");
  b.web = word(11, "网页写入");
  // 镜 12
  b.batch = word(12, "一张表一个事务");
  b.commit = word(12, "才提交");
  b.read = word(12, "读了多少");
  b.write = word(12, "写了多少");
  b.drop = word(12, "丢了多少");
  // 镜 13
  b.view = word(13, "v_market");
  b.latest = word(13, "只留最新一行");
  b.truth = word(13, "有真值用真值");
  b.est = word(13, "没有真值用估计值");
  b.start = word(13, "起点");
  // 镜 14
  b.fine = word(14, "FineBI");
  b.tier = word(14, "按销量分档");
  b.small = word(14, "六成游戏");
  b.big = word(14, "百万以上");
  // 镜 15：六张图各挂在一句上
  b.boards = [word(15, "十到二十美元"), word(15, "多人"), word(15, "卖得好的游戏常在"), word(15, "九、十月"), word(15, "耐玩"), word(15, "不同类型")];
  BW = b;
  FULL_BOARD = new Image();
  FULL_BOARD.src = "img/finebi-board.png";
  IMAGES.push(FULL_BOARD);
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
  if (!visible(10, t)) return;
  const exit = exitOf(10, t);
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
  if (!visible(11, t)) return;
  const exit = exitOf(11, t);
  const { w, h } = DW.box;
  withExit(ctx, exit, () => {
    // 开头：一张宽表横在中间，念到“中心表”时收成中心那一格
    const wide = ramp(t, s0(11), s0(11) + 0.5);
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

// ---------- 镜 12：事务和 etl_log ----------

function drawLoad(ctx, t) {
  if (!visible(12, t)) return;
  const exit = exitOf(12, t);
  withExit(ctx, exit, () => {
    const a = s0(12) + 0.45;  // 等上一镜的 11 张表升出去再进
    // 左边一列行从 SQLite 流进右边的暂存框（虚线），整批落完才在 COMMIT 时变成实线
    const bx = 760;
    const by = 170;
    const bw = 620;
    const bh = 330;
    riseSegs(ctx, [mono("fact_price_history", 28)], bx, by - 22, ramp(t, a, a + 0.4));
    const solid = ramp(t, BW.commit, BW.commit + 0.25);
    ctx.save();
    ctx.globalAlpha = ramp(t, a, a + 0.3);
    ctx.strokeStyle = solid > 0 ? COLOR.acc : COLOR.dim;
    ctx.lineWidth = solid > 0 ? 3 : 2;
    if (solid <= 0) ctx.setLineDash([10, 8]);
    ctx.strokeRect(bx, by, bw, bh);
    ctx.restore();
    // 一行一行飞进来：从左边的 SQLite 小圆柱出发
    cylinder(ctx, 400, by + 80, 150, 170, ramp(t, a, a + 0.5));
    riseSegs(ctx, [disp("SQLite", 30)], 400, by + 320, ramp(t, a + 0.1, a + 0.5), 0, "center");
    const rows = 16;
    const fillEnd = BW.commit - 0.15;
    for (let i = 0; i < rows; i++) {
      const at = BW.batch + ((fillEnd - BW.batch) * i) / rows;
      const p = ease.outQuint(ramp(t, at, at + 0.35));
      if (p <= 0) continue;
      const tx = bx + 24;
      const ty = by + 22 + i * 18.5;
      const x = lerp(480, tx, p);
      ctx.save();
      ctx.globalAlpha = 0.35 + 0.45 * p + 0.2 * solid;
      ctx.fillStyle = solid > 0 ? COLOR.ink : COLOR.dim;
      ctx.fillRect(x, ty, bw - 48, 10);
      ctx.restore();
    }
    // COMMIT：框变朱红实线，字从框里弹出来
    const pop = spring(t - BW.commit, 2.4, 0.5);
    if (pop > 0) {
      ctx.save();
      ctx.translate(bx + bw + 40, by + bh / 2);
      ctx.scale(pop, pop);
      drawSegs(ctx, [mono("COMMIT", 40, COLOR.acc, 700)], 0, 14);
      ctx.restore();
    }

    // etl_log：表头三列，数字依次滚出来
    const ly = 650;
    const cols = [
      { name: "读", n: 1146131, at: BW.read },
      { name: "写", n: 1109092, at: BW.write },
      { name: "丢", n: 37039, at: BW.drop, acc: true },
    ];
    riseSegs(ctx, [mono("etl_log", 28)], 400, ly, ramp(t, BW.read - 0.4, BW.read));
    growLine(ctx, [[400, ly + 22], [1500, ly + 22]], ease.outQuint(ramp(t, BW.read - 0.3, BW.read + 0.3)), { color: COLOR.ink, width: 2 });
    cols.forEach((c, i) => {
      const x = 700 + i * 300;
      riseSegs(ctx, [cjk(c.name, 26, c.acc ? COLOR.acc : COLOR.dim)], x, ly, ramp(t, c.at - 0.1, c.at + 0.3));
      riseSegs(ctx, [num(rolled(c.n, ramp(t, c.at, c.at + 1.0)), 52, c.acc ? COLOR.acc : COLOR.ink)], x, ly + 90, ramp(t, c.at, c.at + 0.35));
    });
    riseSegs(ctx, [mono("fact_price_history", 22, COLOR.dim, 400)], 400, ly + 82, ramp(t, BW.read, BW.read + 0.4));
  });
}

// ---------- 镜 13：v_market ----------

// 三款真实游戏在 fact_sales 里的行（2026-11-28 查的）：留最新一行，有真值用真值，没有用估计值
const VM_ROWS = [
  { game: "Stardew Valley", rows: [["2018-07-01", "真值"], ["2022-05-15", "真值"]], pick: 1 },
  { game: "Team Fortress 2", rows: [["2018-07-01", "真值"], ["2026-11-28", "估计"]], pick: 1 },
  { game: "Half-Life 2", rows: [["2018-07-01", "真值"]], pick: 0 },
];

function drawMarket(ctx, t) {
  if (!visible(13, t)) return;
  const exit = exitOf(13, t);
  withExit(ctx, exit, () => {
    const x0 = 260;
    const y0 = 260;
    const rh = 58;
    riseSegs(ctx, [mono("fact_sales", 28)], x0, y0 - 40, ramp(t, s0(13) + 0.1, s0(13) + 0.5));
    riseSegs(ctx, [mono("v_market", 28, COLOR.acc)], 1180, y0 - 40, ramp(t, BW.view, BW.view + 0.4));
    growArrow(ctx, [[960, 400], [1120, 400]], ramp(t, BW.view, BW.view + 0.5), { color: COLOR.acc, width: 3 });
    let r = 0;
    let out = 0;
    VM_ROWS.forEach((g, gi) => {
      g.rows.forEach((row, ri) => {
        const y = y0 + r * rh;
        const at = s0(13) + 0.3 + r * 0.12;
        const kept = ri === g.pick;
        // 念到“只留最新一行”：旧的那行变淡、划掉
        const drop = kept ? 0 : ramp(t, BW.latest, BW.latest + 0.4);
        ctx.save();
        ctx.globalAlpha = 1 - 0.7 * drop;
        riseSegs(ctx, [cjk(g.game, 24)], x0, y + 30, ramp(t, at, at + 0.35));
        riseSegs(ctx, [num(row[0], 22, COLOR.dim, 500)], x0 + 300, y + 30, ramp(t, at + 0.05, at + 0.4));
        const isTruth = row[1] === "真值";
        riseSegs(ctx, [cjk(row[1], 22, isTruth ? COLOR.ink : COLOR.dim)], x0 + 480, y + 30, ramp(t, at + 0.1, at + 0.45));
        ctx.restore();
        if (drop > 0) growLine(ctx, [[x0 - 10, y + 22], [x0 + 560, y + 22]], ease.outQuint(drop), { color: COLOR.acc, width: 2 });
        r += 1;
        if (!kept) return;
        // 右边：一款一行，sales 列标明来源，再贴档位
        const oy = y0 + out * rh * 1.35 + 20;
        const p = ramp(t, BW.latest + 0.4 + out * 0.15, BW.latest + 0.8 + out * 0.15);
        riseSegs(ctx, [cjk(g.game, 24)], 1180, oy + 30, p);
        const src = ramp(t, isTruth ? BW.truth : BW.est, (isTruth ? BW.truth : BW.est) + 0.4);
        if (src > 0) {
          ctx.save();
          ctx.globalAlpha = ease.outQuint(src);
          ctx.fillStyle = isTruth ? COLOR.ink : COLOR.dim;
          ctx.fillRect(1460, oy + 10, 90, 26);
          ctx.restore();
          riseSegs(ctx, [cjk(isTruth ? "真值" : "估计", 18, COLOR.bgTop)], 1505, oy + 30, src, 0, "center");
        }
        out += 1;
      });
    });
    riseSegs(ctx, numUnit(rolled(STORY.rec.board.before, ramp(t, BW.start - 0.3, BW.start + 0.8)), "款", 56, COLOR.acc), 1180, 760, ramp(t, BW.start - 0.3, BW.start + 0.1));
    riseSegs(ctx, [cjk("一款一行", 24, COLOR.dim)], 1180, 806, ramp(t, BW.start - 0.2, BW.start + 0.2));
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

// 整页看板：左边一个窗口，看板从上往下滚过去；右边写 FineBI 和七组图。念到“按销量分档”前收走
const FULL = { x: 380, y: 150, w: 760, h: 790 };
function drawFullBoard(ctx, t) {
  if (!visible(14, t) || t > BW.tier) return;
  const img = FULL_BOARD;
  if (!img.complete || !img.naturalWidth) return;
  const enter = ease.outQuint(ramp(t, s0(14), s0(14) + 0.6));
  const leave = ease.inCubic(ramp(t, BW.tier - 0.6, BW.tier - 0.1));
  const h = (img.naturalHeight * FULL.w) / img.naturalWidth;
  const scroll = ease.inOutCubic(ramp(t, BW.fine + 0.6, BW.tier - 0.9)) * (h - FULL.h);
  ctx.save();
  ctx.globalAlpha = enter * (1 - leave);
  ctx.translate(0, (1 - enter) * 60 - leave * 60);
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(FULL.x - 16, FULL.y - 16, FULL.w + 32, FULL.h + 32);
  ctx.strokeStyle = COLOR.line;
  ctx.lineWidth = 2;
  ctx.strokeRect(FULL.x - 16, FULL.y - 16, FULL.w + 32, FULL.h + 32);
  ctx.beginPath();
  ctx.rect(FULL.x, FULL.y, FULL.w, FULL.h);
  ctx.clip();
  ctx.drawImage(img, FULL.x, FULL.y - scroll, FULL.w, h);
  ctx.restore();
  const x = 1340;
  const gone = leave;
  riseSegs(ctx, [disp("FineBI", 72, COLOR.acc)], x, 420, ramp(t, BW.fine, BW.fine + 0.4), gone);
  riseSegs(ctx, [cjk("Steam 市场看板", 30, COLOR.dim)], x, 490, ramp(t, BW.fine + 0.2, BW.fine + 0.6), gone);
  riseSegs(ctx, numUnit("7", "组图", 56), x, 620, ramp(t, BW.fine + 1.2, BW.fine + 1.6), gone);
}

function drawTier(ctx, t) {
  if (!visible(14, t) || t < BW.tier - 0.6) return;
  const exit = exitOf(14, t);
  const enter = ease.outQuint(ramp(t, BW.tier - 0.6, BW.tier));
  withExit(ctx, exit, () => {
    ctx.save();
    ctx.translate(0, (1 - enter) * 60);
    // 念到“百万以上”时，前一个焦点（1 万以下）的框退成灰
    const marks = BOARDS[0].marks.map((m) => ({ mark: m.key === "small" && t >= BW.big ? { ...m, dim: true } : m, p: ramp(t, BW[m.key], BW[m.key] + 0.5) }));
    drawBoard(ctx, 0, 720, 520, 1060, 760, enter, marks);
    ctx.restore();
    // 右栏：两组“占游戏｜占玩家”
    const x = 1340;
    riseSegs(ctx, [num("59%", 64)], x, 390, ramp(t, BW.small, BW.small + 0.4));
    riseSegs(ctx, [cjk("游戏", 22, COLOR.dim)], x + 160, 390, ramp(t, BW.small + 0.1, BW.small + 0.5));
    riseSegs(ctx, [num("0.9%", 40, COLOR.dim)], x, 446, ramp(t, BW.small + 0.6, BW.small + 1.0));
    riseSegs(ctx, [cjk("销量", 22, COLOR.dim)], x + 160, 446, ramp(t, BW.small + 0.7, BW.small + 1.1));
    riseSegs(ctx, [num("2.9%", 40, COLOR.dim)], x, 620, ramp(t, BW.big, BW.big + 0.4));
    riseSegs(ctx, [cjk("游戏", 22, COLOR.dim)], x + 160, 620, ramp(t, BW.big + 0.1, BW.big + 0.5));
    riseSegs(ctx, [num("69%", 64, COLOR.acc)], x, 700, ramp(t, BW.big + 0.6, BW.big + 1.0));
    riseSegs(ctx, [cjk("销量", 22, COLOR.acc)], x + 160, 700, ramp(t, BW.big + 0.7, BW.big + 1.1));
  });
}

// 镜 15：其余六张，一张接一张从右边推进来，停住时框出要看的地方，右下角一个词
function drawBoards(ctx, t) {
  if (!visible(15, t)) return;
  const exit = exitOf(15, t);
  withExit(ctx, exit, () => {
    for (let k = 0; k < 6; k++) {
      const i = k + 1;
      const at = BW.boards[k] - 0.45;
      const next = k < 5 ? BW.boards[k + 1] - 0.45 : Infinity;
      // 上一张先往左整张推出画面，下一张从右边整张推进来，两张不叠在一起
      const inP = ease.outQuint(ramp(t, at + 0.2, at + 0.75));
      const outP = ease.inCubic(ramp(t, next - 0.25, next + 0.2));
      if (inP <= 0 || outP >= 1) continue;
      const cx = 820 + (1 - inP) * 1200 - outP * 1300;
      const marks = BOARDS[i].marks.map((m, j) => ({ mark: m, p: ramp(t, at + 0.8 + j * 0.3, at + 1.3 + j * 0.3) }));
      drawBoard(ctx, i, cx, 500, 1180, 720, 1, marks);
      // 右边一个词，跟着这张图进出
      riseSegs(ctx, [disp(BOARDS[i].label, 52, COLOR.acc)], 1520, 520, ramp(t, at + 0.7, at + 1.1), ramp(t, next - 0.3, next));
    }
  });
}

function drawWarehouse(ctx, chart, t) {
  drawTwoDbs(ctx, t);
  drawSchema(ctx, t);
  drawLoad(ctx, t);
  drawMarket(ctx, t);
  drawFullBoard(ctx, t);
  drawTier(ctx, t);
  drawBoards(ctx, t);
}

PARTS.push({ first: 10, last: 15, prepare: prepareWarehouse, draw: drawWarehouse });
