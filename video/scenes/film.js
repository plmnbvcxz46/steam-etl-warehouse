// 整片的时间轴：给一个时刻 t（秒），画出这一帧。
// 录制脚本读分镜、按语速排好每镜的时长和每个字大约什么时候念到，通过 setup 传进来。
// 画面的动作都挂在“念到某个词”的时刻上，以后换成真配音，只要换掉时间表，画面自动对上。

const W = 1920;
const H = 1080;

let ctx = null;
let chartCanvas = null;  // 图表单独画在这一层，镜头推拉只动这一层
let chartCtx = null;
let background = null;
let STORY = null;  // {shots: [{n, start, secs, voice, times, subs}]}
let DATA = null;   // export_data.py 导出的真实数字

// 每一段的画法，各段文件把自己登记进来：{first, last, prepare(data), draw(ctx, chartCtx, t)}
const PARTS = [];

async function setup(story, data, fontBase) {
  STORY = story;
  DATA = data;
  // 没有字体文件时（云端）用系统装好的思源黑体和 Inter
  if (!fontBase) {
    FONT.body = FONT.display = "'Noto Sans CJK SC'";
    FONT.num = "Inter";
    FONT.code = "'JetBrains Mono', 'Noto Sans CJK SC', monospace";
    await document.fonts.load(`500 20px ${FONT.body}`, "字");
    await document.fonts.load(`700 20px ${FONT.body}`, "字");
    await document.fonts.load(`600 20px Inter`, "0");
  }
  for (const family of fontBase ? Object.keys(FONT_FILES) : []) {
    const [file, weight, featureSettings] = FONT_FILES[family];
    const f = new FontFace(family, `url(${fontBase}/${file})`, featureSettings ? { weight, featureSettings } : { weight });
    await f.load();
    document.fonts.add(f);
  }
  const canvas = document.getElementById("film");
  canvas.width = W;
  canvas.height = H;
  ctx = canvas.getContext("2d");
  chartCanvas = document.createElement("canvas");
  chartCanvas.width = W;
  chartCanvas.height = H;
  chartCtx = chartCanvas.getContext("2d");
  background = makeBackground();
  // 各段登记的异步准备（比如代码镜读源文件）都完成再排画面
  await Promise.all(LOADS);
  for (const part of PARTS) part.prepare(DATA);
  // 各段登记的图片（截图）都解码完再开始录，免得头几帧是空的
  await Promise.all(IMAGES.map((img) => img.decode()));
}

const IMAGES = [];
const LOADS = [];

// 底色：上浅下深的渐变，四角再压暗一点，画面有纵深，视线落在中间
function makeBackground() {
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d");
  const linear = g.createLinearGradient(0, 0, 0, H);
  linear.addColorStop(0, COLOR.bgTop);
  linear.addColorStop(1, COLOR.bgBottom);
  g.fillStyle = linear;
  g.fillRect(0, 0, W, H);
  const radial = g.createRadialGradient(W * 0.45, H * 0.45, H * 0.3, W * 0.5, H * 0.5, H * 1.05);
  radial.addColorStop(0, "rgba(0,0,0,0)");
  radial.addColorStop(1, COLOR.vignette);
  g.fillStyle = radial;
  g.fillRect(0, 0, W, H);
  return c;
}

// ---------- 时间表 ----------

// 镜号可以写成 script.md 里的“2-5”，也可以写页内的数字 n（第三板块是原片镜号，其余是 板块 × 100 + 序号）
function sid(n) {
  if (typeof n !== "string") return n;
  const s = STORY.shots.find((x) => x.id === n);
  if (!s) throw new Error(`没有镜 ${n}`);
  return s.n;
}
function shot(n) {
  n = sid(n);
  return STORY.shots.find((s) => s.n === n);
}

// 第 n 镜的旁白里，keyword 这个词大约什么时候开始念（which = "end" 时取念完的时刻）
function word(n, keyword, which = "start") {
  const s = shot(n);
  const index = s.voice.indexOf(keyword);
  if (index < 0) throw new Error(`镜 ${s.id} 的旁白里没有“${keyword}”`);
  return s.times[which === "end" ? index + keyword.length : index];
}

function currentShot(t) {
  let found = STORY.shots[0];
  for (const s of STORY.shots) if (t >= s.start) found = s;
  return found;
}

// ---------- 每一帧 ----------

// 叠在镜头上的代码面板（overlays.js 往里登记）：画在各段之上、章节标签之下
const OVERLAYS = [];

function renderFrame(t) {
  ctx.drawImage(background, 0, 0);
  chartCtx.clearRect(0, 0, W, H);

  const now = currentShot(t);
  for (const part of PARTS) {
    if (now.n < sid(part.first) || now.n > sid(part.last)) continue;
    part.draw(ctx, chartCtx, t);
  }
  for (const overlay of OVERLAYS) overlay(ctx, t);
  if (typeof drawTechTags === "function") drawTechTags(ctx, t);  // tech.js：右上角的技术栈小标签
  drawChapter(ctx, t);
  drawSubtitle(ctx, t);
}

// ---------- 章节：每块开头一张标题卡（序号加名字），之后左上角留一个小标签 ----------
// STORY.chapters = [{from: 首镜, name: "爬取", no: "二"}]，由录制脚本传进来。
// 带 opening（秒）和 title（两行字）的章节：标题卡之前先出 opening 秒片名
const CARD_SECS = 2.0;

function chapterAt(t) {
  let found = null;
  for (const c of STORY.chapters || []) if (t >= shot(c.from).start) found = c;
  return found;
}

function drawChapter(ctx, t) {
  const c = chapterAt(t);
  if (!c) return;
  const opening = c.opening ?? 0;
  const t0 = shot(c.from).start + opening;
  if (opening && t < t0) {
    const s = shot(c.from).start;
    const out = ramp(t, t0 - 0.45, t0);
    ctx.save();
    ctx.globalAlpha = 1 - ease.inCubic(out);
    ctx.drawImage(background, 0, 0);
    riseSegs(ctx, [disp(c.title[0], 64)], W / 2, H / 2 - 10, ramp(t, s + 0.1, s + 0.7), out, "center");
    const grow = ease.outExpo(ramp(t, s + 0.5, s + 1.1)) * (1 - ease.inCubic(out));
    ctx.fillStyle = COLOR.acc;
    ctx.fillRect(W / 2 - 80 * grow, H / 2 + 30, 160 * grow, 4);
    riseSegs(ctx, [cjk(c.title[1], 28, COLOR.dim, 500)], W / 2, H / 2 + 100, ramp(t, s + 0.4, s + 1.0), out, "center");
    ctx.restore();
    return;
  }
  // 标题卡：纸面盖住画面，序号和名字从遮罩里升起，再整块往上收走。card: false 的章节不出卡片，小标签一开始就在
  const card = c.card !== false;
  const out = ramp(t, t0 + CARD_SECS - 0.45, t0 + CARD_SECS);
  if (card && t < t0 + CARD_SECS) {
    ctx.save();
    ctx.globalAlpha = 1 - ease.inCubic(out);
    ctx.drawImage(background, 0, 0);
    const enter = ramp(t, t0 + 0.05, t0 + 0.6);
    riseSegs(ctx, [num(c.no, 30, COLOR.acc)], W / 2, H / 2 - 70, enter, out, "center");
    riseSegs(ctx, [disp(c.name, 96)], W / 2, H / 2 + 40, ramp(t, t0 + 0.15, t0 + 0.75), out, "center");
    // 名字下面一道朱红短线，从中间往两边长开
    const grow = ease.outExpo(ramp(t, t0 + 0.4, t0 + 1.0)) * (1 - ease.inCubic(out));
    ctx.fillStyle = COLOR.acc;
    ctx.fillRect(W / 2 - 60 * grow, H / 2 + 80, 120 * grow, 4);
    ctx.restore();
  }
  // 左上角的小标签：卡片收走后出来，整块都在
  const tag = card ? ramp(t, t0 + CARD_SECS - 0.2, t0 + CARD_SECS + 0.3) : 1;
  if (tag > 0) {
    ctx.save();
    ctx.fillStyle = COLOR.acc;
    ctx.globalAlpha = ease.outQuint(tag);
    ctx.fillRect(56, 44, 4, 26);
    ctx.restore();
    riseSegs(ctx, [num(c.no + "  ", 20, COLOR.acc), cjk(c.name, 22, COLOR.dim, 500)], 72, 66, tag);
  }
}

// 把图表层贴到画面上。图表右边缘渐隐，镜头推近时图表不会压住右边的说明文字
function composeChart(ctx, fadeFrom, fadeTo) {
  chartCtx.save();
  chartCtx.globalCompositeOperation = "destination-in";
  const g = chartCtx.createLinearGradient(fadeFrom, 0, fadeTo, 0);
  g.addColorStop(0, "rgba(0,0,0,1)");
  g.addColorStop(1, "rgba(0,0,0,0)");
  chartCtx.fillStyle = g;
  chartCtx.fillRect(0, 0, W, H);
  chartCtx.restore();
  ctx.drawImage(chartCanvas, 0, 0);
}

// ---------- 字幕：底部居中，一次一句，衬一块半透明的底 ----------

const SUB_SIZE = 36;
const SUB_Y = 1022;

function drawSubtitle(ctx, t) {
  for (const s of STORY.shots) {
    for (const sub of s.subs) {
      if (t < sub.start || t >= sub.end) continue;
      const segs = [cjk(sub.text, SUB_SIZE, COLOR.subInk, 500)];
      const width = measureSegs(ctx, segs);
      const enter = ramp(t, sub.start, sub.start + 0.22);
      const exit = ramp(t, sub.end - 0.12, sub.end);
      ctx.save();
      // 底板和字一起出来：底板跟着字的进度淡入，不会先冒出一块空底
      ctx.globalAlpha = Math.min(ease.outQuint(enter) * 1.5, 1) * (1 - exit);
      ctx.fillStyle = COLOR.subBg;
      roundRect(ctx, W / 2 - width / 2 - 26, SUB_Y - SUB_SIZE - 10, width + 52, SUB_SIZE + 30, 12);
      ctx.fill();
      riseSegs(ctx, segs, W / 2, SUB_Y, enter, 0, "center");
      ctx.restore();
    }
  }
}
