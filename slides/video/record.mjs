// 录第五块（查询）的网页：无头浏览器打开本机的网站，按 script.md 镜 16–20 的时间表操作，
// 用 CDP 的 Page.startScreencast 收每一帧和它的时刻，最后补成 60 帧/秒的视频。
// 每一镜的画面动作挂在旁白的词上，和画布那几块一样；镜 20 前要等看板在后台重算（约 1 分钟），
// 这段等待不进片子：镜 20 单独录一段，接在镜 19 后面。
//
// 用法（在仓库根目录，先 python -m web 起好网站，先备份数据：录的时候会真的写库）：
//   node slides/video/render.mjs slides/video/build 16-20 --script --timeline slides/video/build/timeline2.json
//   node slides/video/record.mjs slides/video/build
// 得到 build/query_raw.mp4，长度正好是镜 16–20，1536×864。

import { readFileSync, writeFileSync, mkdirSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";
import { spawn, execSync } from "node:child_process";
import { createRequire } from "node:module";

const { chromium } = createRequire(join(execSync("npm root -g").toString().trim(), "_"))("playwright");
const buildDir = resolve(process.argv[2]);
const URL = "http://127.0.0.1:5000/";
const GAME = "光与影";
const FPS = 60;

// 管理员密码只从 .env 读，不写进代码
const env = Object.fromEntries(readFileSync(".env", "utf8").split("\n").filter((l) => l.includes("=")).map((l) => {
  const i = l.indexOf("=");
  return [l.slice(0, i).trim(), l.slice(i + 1).trim().replace(/^["']|["']$/g, "")];
}));

const shots = JSON.parse(readFileSync(join(buildDir, "timeline2.json"), "utf8"));
const shot = (n) => shots.find((s) => s.n === n);
function word(n, keyword) {
  const s = shot(n);
  const i = s.voice.indexOf(keyword);
  if (i < 0) throw new Error(`镜 ${n} 的旁白里没有“${keyword}”`);
  return s.times[i];
}
const T0 = shot(16).start;  // 片子里镜 16 的起点，录的时候对应 clock 0

// ---------- 浏览器 ----------

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1536, height: 864 }, deviceScaleFactor: 1, locale: "zh-CN" });
page.on("pageerror", (e) => console.error("页面出错：", e.message));

// 无头浏览器不画鼠标：注入一个箭头，跟着 mousemove 走；按下时缩一下
await page.addInitScript(() => {
  addEventListener("DOMContentLoaded", () => {
    const c = document.createElement("div");
    c.id = "__cursor";
    c.innerHTML = '<svg width="26" height="30" viewBox="0 0 26 30"><path d="M2 2 L2 24 L8 18.5 L12.5 28 L16.5 26.2 L12 17 L20 17 Z" fill="#10202E" stroke="#fff" stroke-width="2" stroke-linejoin="round"/></svg>';
    Object.assign(c.style, { position: "fixed", left: "-50px", top: "-50px", zIndex: 2147483647, pointerEvents: "none", transition: "transform .08s" });
    document.body.appendChild(c);
    addEventListener("mousemove", (e) => { c.style.left = e.clientX - 2 + "px"; c.style.top = e.clientY - 2 + "px"; }, true);
    addEventListener("mousedown", () => { c.style.transform = "scale(.85)"; }, true);
    addEventListener("mouseup", () => { c.style.transform = ""; }, true);
  });
});

let mouse = { x: 1300, y: 760 };
// 鼠标平滑移到 (x, y)：缓动，dur 秒
async function moveTo(x, y, dur = 0.6) {
  const steps = Math.max(8, Math.round(dur * 60));
  const from = { ...mouse };
  for (let i = 1; i <= steps; i++) {
    const p = i / steps;
    const e = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
    await page.mouse.move(from.x + (x - from.x) * e, from.y + (y - from.y) * e);
    await page.waitForTimeout(1000 / 60);
  }
  mouse = { x, y };
}
async function center(selector) {
  const box = await page.locator(selector).first().boundingBox();
  if (!box) throw new Error(`找不到 ${selector}`);
  return [box.x + box.width / 2, box.y + box.height / 2];
}
async function clickOn(selector, dur = 0.6) {
  const [x, y] = await center(selector);
  await moveTo(x, y, dur);
  await page.mouse.down();
  await page.waitForTimeout(90);
  await page.mouse.up();
}
async function typeSlow(text, delay = 130) {
  await page.keyboard.type(text, { delay });
}

// ---------- 录屏 ----------

const frameDir = join(buildDir, "rec");
rmSync(frameDir, { recursive: true, force: true });
mkdirSync(frameDir, { recursive: true });
const frames = [];  // {file, at: 录制钟上的秒}
let clock0 = null;  // 录制钟的 0 点（performance 时刻，秒）
let recording = false;
let offset = 0;     // 第二段（镜 20）的帧往前挪多少秒，接在镜 19 后面

const cdp = await page.context().newCDPSession(page);
cdp.on("Page.screencastFrame", async ({ data, metadata, sessionId }) => {
  cdp.send("Page.screencastFrameAck", { sessionId }).catch(() => {});
  if (!recording || clock0 === null) return;
  const at = metadata.timestamp - clock0 - offset;
  const file = join(frameDir, `f${String(frames.length).padStart(6, "0")}.jpg`);
  writeFileSync(file, Buffer.from(data, "base64"));
  frames.push({ file, at });
});
const now = () => Date.now() / 1000;
// 等到片子里的时刻 filmT（全片秒）。现场查询和填表的快慢不由人定：
// 一镜里的动作做完时已经过了下一镜的起点，就把后面整体往后推（shift），这一镜相应变长。
// 推了多少记进 rec_shots.json，render.mjs 按它加长这几镜，字幕和右栏跟着对上
let shift = 0;
const SHIFT = {};
async function until(filmT) {
  const target = clock0 + offset + shift + (filmT - T0);
  const wait = target - now();
  if (wait > 0) await page.waitForTimeout(wait * 1000);
}
async function startShot(n) {
  const late = now() - (clock0 + offset + shift + (shot(n).start - T0));
  if (late > 0) {
    shift += late + 0.3;
    console.log(`镜 ${n} 往后推 ${(late + 0.3).toFixed(2)} 秒`);
  }
  SHIFT[n] = shift;
  await until(shot(n).start);
}

await page.goto(URL);
await page.waitForTimeout(2500);
await page.mouse.move(mouse.x, mouse.y);
await cdp.send("Page.startScreencast", { format: "jpeg", quality: 92, everyNthFrame: 1 });
await page.waitForTimeout(500);
clock0 = now();
recording = true;

// 镜 16：搜索（开头 2 秒是标题卡，网页不动）
await startShot(16);
await until(shot(16).start + 2.6);
await clickOn("#q", 0.7);
await until(word(16, "中文名"));
await typeSlow(GAME, 220);
await until(word(16, "候选"));
await page.waitForSelector("#list li");
await until(word(16, "再补上") + 0.3);
await page.waitForFunction(() => [...document.querySelectorAll("#list li")].some((l) => l.textContent.includes("1903340")), null, { timeout: 15000 });
const pick = page.locator("#list li", { hasText: "1903340" }).first();
{
  const b = await pick.boundingBox();
  await moveTo(b.x + 160, b.y + b.height / 2, 0.8);
}

// 镜 17：点开，后台现场走一遍 ETL，水位一路涨，进结果页
await startShot(17);
await until(shot(17).start + 0.4);
await page.mouse.down();
await page.waitForTimeout(90);
await page.mouse.up();
await moveTo(1420, 780, 0.8);
const began = now();
await page.waitForFunction(() => !!document.querySelector(".res"), null, { timeout: 60000 });
const QUERY_SECS = Math.round(now() - began);
console.log(`现场查询用了 ${QUERY_SECS} 秒`);

// 镜 18：结果第 1 页停着看估算和区间
await startShot(18);
await until(shot(18).start + 0.2);
await until(word(18, "置信标签") + 1.0);

// 镜 19：翻到反馈页，填一条，再去审核页采纳
await startShot(19);
await until(shot(19).start + 0.1);
await clickOn("#tab4", 0.6);
// 点了没翻过去（入场动画没走完时会这样）：再点一次
for (let i = 0; i < 3 && !(await page.evaluate(() => document.querySelector("#pg4") && !document.querySelector("#pg4").inert)); i++) {
  console.warn("反馈页没翻过去，再点一次");
  await page.waitForTimeout(400);
  await clickOn("#tab4", 0.2);
}
await page.waitForTimeout(900);
await clickOn('.vbtn[data-v="偏高"]', 0.6);
await clickOn("#fv", 0.4);
await typeSlow("1000000", 45);
await clickOn("#fd", 0.4);
await page.locator("#fd").fill("2025-04-27");
await clickOn("#fs", 0.4);
await typeSlow("官方：发售三天售出 100 万份", 25);
await clickOn("#fbtn", 0.4);
await page.waitForTimeout(700);
await until(word(19, "管理员"));
await clickOn("#homeBtn", 0.5);
await page.waitForTimeout(700);
await clickOn("#keyBtn", 0.6);
await typeSlow(env.ADMIN_PASSWORD, 20);
await page.keyboard.press("Enter");
await page.waitForTimeout(600);
await clickOn("#admBtn", 0.5);
await page.waitForSelector('#adTbl button[data-a="采纳"]');
await until(word(19, "反馈状态"));
await clickOn('#adTbl button[data-a="采纳"]', 0.6);
await page.waitForTimeout(1500);  // 看清“采纳”变成结果
await startShot(20);

// 镜 20 之前：停录，等看板重算完（款数变了），再接着录
recording = false;
const pause0 = now();
await clickOn("#admBtn", 0.3);
await page.waitForTimeout(800);
console.log("等看板重算……");
for (let i = 0; i < 60; i++) {
  const n = await page.evaluate(() => fetch("/api/board").then((r) => r.json()).then((d) => d.games ?? null).catch(() => null));
  if (n && n > 11801) break;
  await page.waitForTimeout(5000);
}
await page.reload();
await page.waitForTimeout(2500);
await page.mouse.move(mouse.x, mouse.y);
offset += now() - pause0;  // 停的这段整个挪掉，镜 20 接着镜 19
recording = true;

// 镜 20：首页往下拉到市场看板，看右上角的款数
await until(shot(20).start + 0.3);
await clickOn("#mktBtn", 0.8);
await until(shot(20).start + shot(20).secs);
// 每镜实际多长：计划的长度加上下一镜比这一镜多推的
const lens = {};
for (const n of [16, 17, 18, 19]) lens[n] = shot(n).secs + (SHIFT[n + 1] - SHIFT[n]);
lens[20] = shot(20).secs;
writeFileSync(join(buildDir, "rec_shots.json"), JSON.stringify({ lens, query_secs: QUERY_SECS }));
console.log("每镜实际长度：", lens);
recording = false;
await cdp.send("Page.stopScreencast");
await browser.close();

// ---------- 帧补成 60 帧/秒 ----------
// 每个输出时刻取它之前最近的一帧（截屏只在画面变了才来帧）
const total = shot(20).start + shot(20).secs - T0 + shift;
const list = [];
let j = 0;
for (let f = 0; f < Math.round(total * FPS); f++) {
  const t = f / FPS;
  while (j + 1 < frames.length && frames[j + 1].at <= t) j++;
  list.push(`file '${frames[j].file}'\nduration ${1 / FPS}`);
}
writeFileSync(join(frameDir, "list.txt"), list.join("\n") + "\n");
const out = join(buildDir, "query_raw.mp4");
await new Promise((r, rej) => spawn("ffmpeg", ["-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", join(frameDir, "list.txt"),
  "-vf", "scale=1536:864,fps=60", "-c:v", "libx264", "-preset", "medium", "-crf", "17", "-pix_fmt", "yuv420p", out], { stdio: "inherit" })
  .on("close", (c) => (c === 0 ? r() : rej(new Error("ffmpeg " + c)))));
console.log(`录完：${frames.length} 帧，${total.toFixed(2)} 秒 → ${out}`);
