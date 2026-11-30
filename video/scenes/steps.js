// 步骤镜 4-7（价格档）、4-8（标签）：FineBI 里做这两张图的过程，做成录屏的样子，贴在和查询块一样的框里。
// 画面是 FineBI 里存下的整页快照（tools/finebi_snap.js 存，shot_html.mjs 截成 img/fb-*.jpg），画一个鼠标照着做：
// - 4-7 从头做一遍：新建数据、其他表添加列、新增赋值列、过滤，再新建组件拖字段出图。
//   FB_PRICE 是当时在 FineBI 里一步步操作记下的（每步之前存一张快照，记下鼠标点哪、拖到哪、打什么字），
//   点一下换下一张；拖字段时鼠标带着字段名过去；打字一个字一个字出来，中文先出拼音和候选再上屏。
// - 4-8 点做好的数据集右边的步骤栏，一步一张，最后点组件页签换成图。
// 坐标都是 FineBI 页面里的像素（1920×1080），画的时候按镜头换算。

const FB_BOX = { x: 70, y: 96, w: 1440, h: 810 };  // 和查询块的录屏框一样
const FB_COL = 1580;                                // 右栏
const FB_FULL = [0, 0, 1920, 1080];
const FB_CHART_VIEW = [470, 160, 1450, 815.6];      // 镜头：图表

// 4-7 的操作，照 FineBI 里实际操作的顺序（build/finebi/actions.json）。pic 是这一步之前的画面；
// kind：click 点一下；drag 从 (x, y) 拖到 (tx, ty)，带着 label；type 在输入框里打 text（w 是框宽）；
// ime 用中文输入法打 text（拼音 pinyin）。pic 为 null 的步骤沿用上一张
const FB_PRICE = [
  { pic: "price-00", kind: "click", x: 198, y: 71 },          // 新建数据
  { pic: "price-01", kind: "click", x: 749, y: 384 },         // 展开 Steam数仓
  { pic: "price-02", kind: "click", x: 761, y: 564 },         // 选 v_market
  { pic: "price-03", kind: "click", x: 1368, y: 819 },        // 确定
  { pic: "price-04", kind: "click", x: 559, y: 63 },          // 其他表添加列
  { pic: "price-05", kind: "click", x: 824, y: 330 },         // 添加字段
  { pic: "price-06", kind: "click", x: 881, y: 557 },         // fact_price_summary
  { pic: "price-07", kind: "click", x: 886, y: 461 },         // price_at_cutoff_usd
  { pic: "price-08", kind: "click", x: 838, y: 486 },         // 添加匹配依据
  { pic: "price-09", kind: "click", x: 813, y: 552 },         // 当前表的匹配字段
  { pic: "price-10", kind: "click", x: 840, y: 587 },         // sample_id
  { pic: "price-11", kind: "click", x: 1056, y: 552 },        // 另一张表的匹配字段
  { pic: "price-12", kind: "click", x: 1083, y: 587 },        // sample_id
  { pic: "price-13", kind: "click", x: 1193, y: 789 },        // 确定
  { pic: "price-14", kind: "click", x: 417, y: 63 },          // 新增赋值列
  { pic: "price-15", kind: "type", x: 914, y: 306, w: 250, text: "price_tier" },  // 列名
  { pic: "price-16", kind: "click", x: 903, y: 353 },         // 赋值依据
  { pic: "price-17", kind: "click", x: 915, y: 595 },         // price_at_cutoff_usd
  { pic: "price-18", kind: "click", x: 1175, y: 452 },        // 添加分组
  { pic: "price-19", kind: "type", x: 1094, y: 498, w: 100, text: "0.01" },        // 分组 1 的上限
  { pic: null, kind: "ime", x: 768, y: 498, w: 110, text: "免费", pinyin: "mianfei" },  // 分组 1 改名
  { pic: "price-20", kind: "click", x: 1193, y: 819 },        // 七档填好，确定
  { pic: "price-21", kind: "click", x: 861, y: 63 },          // 过滤
  { pic: "price-22", kind: "click", x: 298, y: 122 },         // 添加条件
  { pic: "price-23", kind: "click", x: 291, y: 164 },         // 选字段
  { pic: "price-24", kind: "click", x: 352, y: 504 },         // price_tier
  { pic: "price-25", kind: "click", x: 377, y: 164 },         // 属于
  { pic: "price-26", kind: "click", x: 385, y: 227 },         // 不属于
  { pic: "price-27", kind: "click", x: 549, y: 164 },         // 值
  { pic: "price-28", kind: "click", x: 580, y: 376 },         // 勾上 其它
  { pic: "price-29", kind: "click", x: 612, y: 562 },         // 确定
  { pic: "price-30", kind: "click", x: 1778, y: 1056 },       // 添加组件
  { pic: "price-31", kind: "click", x: 67, y: 176 },          // 展开 v_market1
  { pic: "price-32", kind: "click", x: 401, y: 252 },         // 散点图
  { pic: "price-33", kind: "drag", x: 100, y: 426, tx: 680, ty: 104, label: "sales" },        // → 横轴
  { pic: "price-34", kind: "drag", x: 100, y: 426, tx: 680, ty: 149, label: "sales" },        // → 纵轴
  { pic: "price-35", kind: "drag", x: 100, y: 230, tx: 379, ty: 396, label: "price_tier" },   // → 颜色
  { pic: "price-36", kind: "drag", x: 100, y: 482, tx: 379, ty: 442, label: "记录数" },        // → 大小
  { pic: "price-37", kind: "drag", x: 100, y: 230, tx: 379, ty: 533, label: "price_tier" },   // → 标签
  { pic: "price-38", kind: "click", x: 658, y: 104 },         // 横轴的下拉
  { pic: "price-39", kind: "click", x: 725, y: 134 },         // 汇总方式
  { pic: "price-40", kind: "click", x: 849, y: 199 },         // 中位数
  { pic: "price-41", kind: "click", x: 662, y: 1056 },        // 打开做好的价格档组件
];
const FB_PRICE_END = "price-chart";   // 最后一下之后的画面：做好的价格档组件
// 前 4 步（选 v_market）排在念到“连上”之前；从“连上”起按每种操作要的时间一步步往后排，
// 旁白在“再分档。”后面空着（voice.py 的 PAUSES），等最后一步打开做好的组件，再念“十到二十美元”
const FB_PRICE_LINK = "连上";
const FB_PRICE_RESULT = "十到二十美元";
const FB_PRICE_GAP = { click: 0.45, type: 1.2, ime: 1.3, drag: 1.5 };  // 和前一步隔多久
// 右栏：自助数据集几步和组件，做到第几步时亮
const FB_PRICE_STEPS = [[0, "选数据", "v_market"], [4, "其他表添加列", "截止日原价"], [14, "新增赋值列", "七个价格档"], [22, "过滤", "去掉没有原价的"], [31, "散点图", "中位数 × 总销量 × 游戏数"]];
const FB_PRICE_MARKS = [{ word: "十到二十美元", ring: [1473, 345, 46] }, { word: "六十美元以上", ring: [1765, 822, 34] }];
const FB_PRICE_NOTES = [["十到二十美元", "$10–20 总销量", "5.83 亿"], ["六十美元以上", "$60+ 中位数", "24.6 万"]];

// 4-8：点做好的“标签”数据集右边的步骤栏
const FB_STEP_Y = [148, 208, 260, 312, 364];
const FB_STEPS_VIEW = [1000, 80, 920, 517.5];
const FB_FILTER = [250, 142, 640, 46];
const FB_FILTER_VIEW = [200, 90, 1100, 618.75];
const FB_TAG = {
  pics: ["tag-1", "tag-2", "tag-3", "tag-4", "tag-5"], chart: "tag-chart",
  clicks: ["标签同样", "连表", "前五个标签", "销量在标签", "关系"], tab: "部分特征",
  news: [null, [1435, 351, 305, 655], FB_FILTER, [1604, 351, 136, 655], [1625, 351, 120, 655]],
  tabAt: [819, 1056],
  marks: [{ word: "多人", rect: [500, 248, 303, 277] }, { word: "开放世界", rect: [805, 415, 211, 137] }, { word: "独立游戏", rect: [805, 553, 211, 137] }],
  steps: [["选数据", "v_market"], ["左右合并", "dim_game_tag"], ["过滤", "tag_rank ≤ 5"], ["新增汇总列", "标签数"], ["新增列", "sales_share"]],
  notes: [["多人", "多人", "10.7 万"], ["开放世界", "开放世界", "12.7 万"], ["独立游戏", "独立游戏", "3088"]],
};

const FB_IMG = {};
let BF = null;  // 动作时刻

function fbImage(name) {
  if (!FB_IMG[name]) {
    const img = new Image();
    img.src = `img/fb-${name}.jpg`;
    IMAGES.push(img);
    FB_IMG[name] = img;
  }
  return FB_IMG[name];
}

function prepareSteps() {
  BF = {};
  // 4-7：每一步的时刻（这一步点下、松开或打完字的时刻）
  for (const a of FB_PRICE) if (a.pic) fbImage(a.pic);
  fbImage(FB_PRICE_END);
  const first = s0("4-7") + 0.9;
  const link = word("4-7", FB_PRICE_LINK);
  const at = [];
  for (let i = 0; i < 4; i++) at[i] = lerp(first, link - FB_PRICE_GAP.click, i / 3);
  at[4] = link;
  for (let i = 5; i < FB_PRICE.length; i++) at[i] = at[i - 1] + FB_PRICE_GAP[FB_PRICE[i].kind];
  const room = word("4-7", FB_PRICE_RESULT) - 1.2 - at[FB_PRICE.length - 1];
  if (room < 0) throw new Error(`镜 4-7 的操作还差 ${(-room).toFixed(1)} 秒做完：加长 voice.py 里 PAUSES 的停顿`);
  BF["4-7"] = { at, marks: FB_PRICE_MARKS.map((m) => word("4-7", m.word)), t0: s0("4-7") + 0.3 };

  // 4-8
  for (const n of [...FB_TAG.pics, FB_TAG.chart]) fbImage(n);
  const clicks = FB_TAG.clicks.map((w) => word("4-8", w));
  const tab = word("4-8", FB_TAG.tab);
  const cam = [{ at: -Infinity, view: FB_FULL }, { at: clicks[0] - 0.1, view: FB_STEPS_VIEW }];
  clicks.forEach((c, i) => {
    if (FB_TAG.news[i] !== FB_FILTER) return;
    cam.push({ at: c + 1.0, view: FB_FILTER_VIEW });
    if (i + 1 < clicks.length) cam.push({ at: clicks[i + 1] - 0.1, view: FB_STEPS_VIEW });
  });
  cam.push({ at: tab - 0.5, view: FB_FULL }, { at: tab + 1.2, view: FB_CHART_VIEW });
  BF["4-8"] = { clicks, tab, cam, marks: FB_TAG.marks.map((m) => word("4-8", m.word)), t0: s0("4-8") + 0.3 };
}

// ---------- 共用：框、换算、鼠标 ----------

function fbToScreen(view, x, y) {
  const s = FB_BOX.w / view[2];
  return [FB_BOX.x + (x - view[0]) * s, FB_BOX.y + (y - view[1]) * s, s];
}

// 镜头对准 (x, y)：宽 w 的一块，不出页面
function fbViewAt(x, y, w = 1180) {
  const h = (w * 9) / 16;
  return [Math.min(Math.max(x - w / 2, 0), 1920 - w), Math.min(Math.max(y - h / 2, 0), 1080 - h), w, h];
}

// 箭头鼠标：白底黑边，尖在 (x, y)
function drawArrow(ctx, x, y, s = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, 22);
  ctx.lineTo(5.5, 17);
  ctx.lineTo(9.5, 26);
  ctx.lineTo(13, 24.5);
  ctx.lineTo(9, 16);
  ctx.lineTo(16, 16);
  ctx.closePath();
  ctx.fillStyle = "#FFFFFF";
  ctx.strokeStyle = "#111111";
  ctx.lineWidth = 1.4;
  ctx.lineJoin = "round";
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

// 点下的那一刻：一圈淡淡的波纹
function drawClickRipple(ctx, t, c, sx, sy) {
  const r = ramp(t, c, c + 0.45);
  if (r <= 0 || r >= 1) return;
  ctx.save();
  ctx.globalAlpha *= 0.5 * (1 - r);
  ctx.strokeStyle = COLOR.acc;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(sx, sy, 6 + 22 * ease.outQuint(r), 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

// 录屏框：白底、裁边、画上快照
function fbFrame(ctx, enter, view, pic, fn) {
  const [ox, oy, s] = fbToScreen(view, 0, 0);
  ctx.save();
  ctx.globalAlpha *= enter;
  ctx.beginPath();
  ctx.rect(FB_BOX.x, FB_BOX.y, FB_BOX.w, FB_BOX.h);
  ctx.clip();
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(FB_BOX.x, FB_BOX.y, FB_BOX.w, FB_BOX.h);
  const img = FB_IMG[pic];
  if (img && img.complete && img.naturalWidth) ctx.drawImage(img, ox, oy, 1920 * s, 1080 * s);
  fn(s);
  ctx.restore();
  ctx.save();
  ctx.globalAlpha *= enter;
  ctx.strokeStyle = COLOR.ink;
  ctx.lineWidth = 2;
  ctx.strokeRect(FB_BOX.x - 1, FB_BOX.y - 1, FB_BOX.w + 2, FB_BOX.h + 2);
  ctx.restore();
}

// 图表上框出旁白说的那一块：矩形或圆圈
function fbMark(ctx, view, s, m, p) {
  if (p <= 0) return;
  if (m.rect) {
    const [x, y] = fbToScreen(view, m.rect[0], m.rect[1]);
    growBox(ctx, x, y, m.rect[2] * s, m.rect[3] * s, p, { color: COLOR.acc, width: 4 });
  }
  if (m.ring) {
    const pts = [];
    for (let k = 0; k <= 48; k++) {
      const a = -Math.PI / 2 + (k / 48) * Math.PI * 2;
      pts.push(fbToScreen(view, m.ring[0] + Math.cos(a) * m.ring[2], m.ring[1] + Math.sin(a) * m.ring[2]).slice(0, 2));
    }
    growLine(ctx, pts, ease.outQuint(p), { color: COLOR.acc, width: 4 });
  }
}

// 右栏：几步的名字，做到哪步哪步亮；下面结论的数
function fbColumn(ctx, t, id, steps, notes) {
  const b = BF[id];
  riseSegs(ctx, [cjk("FineBI", 22, COLOR.dim)], FB_COL, 210, ramp(t, b.t0, b.t0 + 0.4));
  steps.forEach(([at, name, sub], i) => {
    const y = 280 + i * 78;
    const next = i + 1 < steps.length ? steps[i + 1][0] : Infinity;
    const color = t >= at ? (t < next ? COLOR.acc : COLOR.ink) : COLOR.line;
    riseSegs(ctx, [num(`${i + 1}`, 22, color), disp("  " + name, 28, color)], FB_COL, y, ramp(t, b.t0 + 0.1 + i * 0.06, b.t0 + 0.5 + i * 0.06));
    riseSegs(ctx, [cjk(sub, 17, COLOR.dim)], FB_COL + 36, y + 30, ramp(t, at, at + 0.35));
  });
  notes.forEach(([w, label, value], i) => {
    const at = word(id, w);
    const y = 720 + i * 82;
    riseSegs(ctx, [cjk(label, 20, COLOR.dim)], FB_COL, y - 34, ramp(t, at, at + 0.4));
    riseSegs(ctx, [num(value, 40, i === 0 ? COLOR.acc : COLOR.ink)], FB_COL, y + 12, ramp(t, at + 0.1, at + 0.5));
  });
}

// ---------- 4-7：照记下的操作做一遍 ----------

// 第 i 步鼠标落在哪（拖动是松开的地方）
const fbEnd = (a) => (a.kind === "drag" ? [a.tx, a.ty] : [a.x, a.y]);

function fbPriceState(t) {
  const at = BF["4-7"].at;
  // i：下一步是第 i 步（还没做）
  let i = 0;
  while (i < FB_PRICE.length && t >= at[i]) i++;
  // 刚做完的一步还没“生效”：点下后 0.12 秒、打完字后 0.15 秒才换成下一张
  const prev = FB_PRICE[i - 1];
  if (prev && t < at[i - 1] + (prev.kind === "click" ? 0.12 : prev.kind === "drag" ? 0 : 0.15)) i--;
  if (i >= FB_PRICE.length) return { i, pic: FB_PRICE_END };
  // 第 i 步之前的画面：往前找有快照的那一步
  let pic = null;
  for (let k = i; k >= 0 && !pic; k--) pic = FB_PRICE[k].pic;
  return { i, pic };
}

// 鼠标在页面里的位置：每一步提前出发，到点时落定；拖动先到起点按下，再带着字段走到终点
function fbPriceCursor(t) {
  const at = BF["4-7"].at;
  let x = 1240;
  let y = 700;
  FB_PRICE.forEach((a, k) => {
    const prevT = k > 0 ? at[k - 1] : at[0] - 1.2;
    if (a.kind === "drag") {
      const p1 = ease.inOutCubic(ramp(t, Math.max(prevT + 0.15, at[k] - 1.5), at[k] - 0.85));
      x = lerp(x, a.x, p1);
      y = lerp(y, a.y, p1);
      const p2 = ease.inOutCubic(ramp(t, at[k] - 0.7, at[k] - 0.05));
      x = lerp(x, a.tx, p2);
      y = lerp(y, a.ty, p2);
    } else {
      const lead = a.kind === "type" || a.kind === "ime" ? 1.3 : 0.75;
      const p = ease.inOutCubic(ramp(t, Math.max(prevT + 0.15, at[k] - lead), at[k] - (a.kind === "click" ? 0.05 : lead - 0.6)));
      x = lerp(x, a.x, p);
      y = lerp(y, a.y, p);
    }
  });
  // 打开做好的组件后鼠标挪开，不挡着要框的地方
  const last = at[at.length - 1];
  const p = ease.inOutCubic(ramp(t, last + 0.5, last + 1.3));
  return [lerp(x, 1100, p), lerp(y, 990, p)];
}

// 镜头：跟着鼠标要去的地方走，拖动时把起点终点都框进来；最后推近图表
function fbPriceCam(t) {
  const at = BF["4-7"].at;
  const keys = FB_PRICE.map((a, k) => {
    if (a.kind === "drag") {
      const w = Math.max(1180, Math.abs(a.tx - a.x) + 520);
      return { at: at[k] - 0.85, view: fbViewAt((a.x + a.tx) / 2, (a.y + a.ty) / 2, w) };
    }
    return { at: at[k] - 0.1, view: fbViewAt(a.x, a.y) };
  });
  keys.unshift({ at: -Infinity, view: FB_FULL });
  keys.push({ at: at[at.length - 1] + 1.4, view: FB_CHART_VIEW });
  let view = FB_FULL;
  for (const k of keys) {
    const p = ease.inOutCubic(ramp(t, k.at - 0.65, k.at));
    view = view.map((v, i) => lerp(v, k.view[i], p));
  }
  return view;
}

// 打字：输入框里一个字一个字出来；中文先出拼音（带下划线）和候选框，再上屏
function fbTyping(ctx, view, s, a, start, t) {
  const [bx, by] = fbToScreen(view, a.x - a.w / 2, a.y - 13);
  const font = (px) => `500 ${px * s}px ${FONT.body}, sans-serif`;
  const box = () => {
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(bx, by, a.w * s, 26 * s);
    ctx.strokeStyle = "#2C60DB";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(bx, by, a.w * s, 26 * s);
  };
  if (a.kind === "type") {
    const n = Math.floor(ramp(t, start, start + 0.55) * a.text.length);
    box();
    ctx.fillStyle = "#091E40";
    ctx.font = font(12);
    ctx.fillText(a.text.slice(0, n), bx + 8 * s, by + 18 * s);
    return;
  }
  // ime：拼音打 0.6 秒，候选停 0.3 秒，上屏
  const typed = ramp(t, start, start + 0.6);
  const commit = t >= start + 0.95;
  box();
  ctx.font = font(12);
  if (commit) {
    ctx.fillStyle = "#091E40";
    ctx.fillText(a.text, bx + 8 * s, by + 18 * s);
    return;
  }
  const py = a.pinyin.slice(0, Math.max(1, Math.floor(typed * a.pinyin.length)));
  ctx.fillStyle = "#091E40";
  ctx.fillText(py, bx + 8 * s, by + 18 * s);
  const pw = ctx.measureText(py).width;
  ctx.fillRect(bx + 8 * s, by + 21 * s, pw, 1 * s);
  // 候选框：横排，第一个是要的词
  const cands = [a.text, "面费", "免", "面", "棉"];
  const cx = bx;
  const cy = by + 30 * s;
  ctx.font = font(13);
  const items = cands.map((c, k) => `${k + 1}.${c}`);
  const widths = items.map((it) => ctx.measureText(it).width + 14 * s);
  const total = widths.reduce((p, q) => p + q, 0) + 10 * s;
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(cx, cy, total, 30 * s);
  ctx.strokeStyle = "#C8CDD6";
  ctx.lineWidth = 1;
  ctx.strokeRect(cx, cy, total, 30 * s);
  let x = cx + 5 * s;
  items.forEach((it, k) => {
    if (k === 0) {
      ctx.fillStyle = "#2C60DB";
      ctx.fillRect(x, cy + 4 * s, widths[k] - 4 * s, 22 * s);
    }
    ctx.fillStyle = k === 0 ? "#FFFFFF" : "#091E40";
    ctx.fillText(it, x + 6 * s, cy + 20 * s);
    x += widths[k];
  });
}

function drawPriceShot(ctx, t) {
  const id = "4-7";
  if (!visible(id, t)) return;
  const b = BF[id];
  withExit(ctx, exitOf(id, t), () => {
    const enter = ease.outQuint(ramp(t, b.t0 - 0.2, b.t0 + 0.4));
    const view = fbPriceCam(t);
    const { i, pic } = fbPriceState(t);
    fbFrame(ctx, enter, view, pic, (s) => {
      // 正在打的字
      FB_PRICE.forEach((a, k) => {
        if (a.kind !== "type" && a.kind !== "ime") return;
        const start = b.at[k] - (a.kind === "ime" ? 0.95 : 0.6);
        if (t >= start && t < b.at[k] + 0.15) fbTyping(ctx, view, s, a, start, t);
      });
      // 做好的组件上框出要看的地方
      if (pic === FB_PRICE_END) FB_PRICE_MARKS.forEach((m, k) => fbMark(ctx, view, s, m, ramp(t, b.marks[k], b.marks[k] + 0.5)));
      // 拖动时鼠标带着的字段名
      const [cx, cy] = fbPriceCursor(t);
      const [sx, sy] = fbToScreen(view, cx, cy);
      FB_PRICE.forEach((a, k) => {
        if (a.kind !== "drag" || t < b.at[k] - 0.8 || t >= b.at[k]) return;
        ctx.save();
        ctx.font = `500 ${12 * s}px ${FONT.body}, sans-serif`;
        const w = ctx.measureText(a.label).width + 20 * s;
        ctx.globalAlpha *= 0.9;
        ctx.fillStyle = "#D7E3FA";
        ctx.fillRect(sx + 10 * s, sy + 8 * s, w, 22 * s);
        ctx.fillStyle = "#091E40";
        ctx.fillText(a.label, sx + 20 * s, sy + 24 * s);
        ctx.restore();
      });
      // 点下、松开的那一刻
      FB_PRICE.forEach((a, k) => {
        if (a.kind === "click") drawClickRipple(ctx, t, b.at[k], ...fbToScreen(view, a.x, a.y).slice(0, 2));
        if (a.kind === "drag") drawClickRipple(ctx, t, b.at[k] - 0.8, ...fbToScreen(view, a.x, a.y).slice(0, 2));
      });
      let press = 0;
      FB_PRICE.forEach((a, k) => { if (a.kind === "click") press = Math.max(press, kick(t, b.at[k])); });
      const dragging = FB_PRICE.some((a, k) => a.kind === "drag" && t >= b.at[k] - 0.8 && t < b.at[k]);
      drawArrow(ctx, sx, sy, 1.15 * (1 - 0.12 * press) * (dragging ? 0.92 : 1));
    });
    fbColumn(ctx, t, id, FB_PRICE_STEPS.map(([k, n, sub]) => [b.at[k] - 0.3, n, sub]), FB_PRICE_NOTES);
  });
}

// ---------- 4-8：点步骤栏 ----------

function fbTagCam(t) {
  let view = FB_FULL;
  for (const k of BF["4-8"].cam) {
    const p = ease.inOutCubic(ramp(t, k.at - 0.7, k.at));
    view = view.map((v, i) => lerp(v, k.view[i], p));
  }
  return view;
}

function fbTagCursor(t) {
  const b = BF["4-8"];
  const stops = [{ at: b.t0, x: 1240, y: 700 }];
  b.clicks.forEach((c, i) => stops.push({ at: c, x: 1832, y: FB_STEP_Y[i] + 2 }));
  stops.push({ at: b.tab, x: FB_TAG.tabAt[0], y: FB_TAG.tabAt[1] });
  stops.push({ at: b.tab + 1.2, x: 1100, y: 980 });
  let x = stops[0].x;
  let y = stops[0].y;
  for (let i = 1; i < stops.length; i++) {
    const p = ease.inOutCubic(ramp(t, stops[i].at - 0.7, stops[i].at - 0.05));
    x = lerp(x, stops[i].x, p);
    y = lerp(y, stops[i].y, p);
  }
  return [x, y];
}

function drawTagShot(ctx, t) {
  const id = "4-8";
  if (!visible(id, t)) return;
  const b = BF[id];
  withExit(ctx, exitOf(id, t), () => {
    const enter = ease.outQuint(ramp(t, b.t0 - 0.2, b.t0 + 0.4));
    const view = fbTagCam(t);
    let pic = FB_TAG.pics[0];
    b.clicks.forEach((c, i) => { if (t >= c + 0.15) pic = FB_TAG.pics[i]; });
    if (t >= b.tab + 0.25) pic = FB_TAG.chart;
    fbFrame(ctx, enter, view, pic, (s) => {
      // 新长出来的列：朱红框，换图后一笔画出，下一步时收掉
      b.clicks.forEach((c, i) => {
        const next = i + 1 < b.clicks.length ? b.clicks[i + 1] : b.tab;
        const r = FB_TAG.news[i];
        if (!r || t >= next + 0.15) return;
        const [x, y] = fbToScreen(view, r[0], r[1]);
        growBox(ctx, x, y, r[2] * s, r[3] * s, ramp(t, c + 0.3, c + 0.8), { color: COLOR.acc, width: 3 });
      });
      if (t >= b.tab + 0.25) FB_TAG.marks.forEach((m, i) => fbMark(ctx, view, s, m, ramp(t, b.marks[i], b.marks[i] + 0.5)));
      const [cx, cy] = fbTagCursor(t);
      const [sx, sy] = fbToScreen(view, cx, cy);
      let press = 0;
      for (const c of [...b.clicks, b.tab]) {
        press = Math.max(press, kick(t, c));
        drawClickRipple(ctx, t, c, sx, sy);
      }
      drawArrow(ctx, sx, sy, 1.15 * (1 - 0.12 * press));
    });
    fbColumn(ctx, t, id, FB_TAG.steps.map(([n, sub], i) => [b.clicks[i], n, sub]), FB_TAG.notes);
  });
}

function drawSteps(ctx, chart, t) {
  drawPriceShot(ctx, t);
  drawTagShot(ctx, t);
}

PARTS.push({ first: "4-7", last: "4-9", prepare: prepareSteps, draw: drawSteps });
