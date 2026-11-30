// 录第五块（查询）的网页：无头浏览器打开本机的网站，按 script.md 镜 5-1、5-3 到 5-6 的时间表操作，
// 用 CDP 的 Page.startScreencast 收每一帧和它的时刻，最后补成 60 帧/秒的视频。
// 每一镜的画面动作挂在旁白的词上，和画布那几块一样。镜 5-2 是代码镜，录屏里没有它：
// 录制钟跳过镜 5-2，5-1 录完直接接 5-3，assemble.sh 拼的时候在这里切开、插进代码镜。
// 镜 5-6 前要等看板在后台重算（约 1 分钟），这段等待不进片子：镜 5-6 单独录一段，接在镜 5-5 后面。
//
// 用法（在仓库根目录，先 python -m web 起好网站，先备份数据：录的时候会真的写库）：
//   node video/tools/render.mjs video/build 5 --timeline video/build/rec/timeline.json
//   node video/tools/record.mjs video/build
// 得到 build/rec/query_raw.mp4，长度是镜 5-1 加 5-3 到 5-6 的录屏部分，1536×864。录屏的东西都在 build/rec/ 下：
// 截到的帧在 frames/，每镜实际长度和这次的结果在 rec_shots.json，鼠标在 cursor.json（时刻都按录制钟，不含镜 5-2）。

import { readFileSync, writeFileSync, mkdirSync, rmSync } from "node:fs";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { spawn, execSync } from "node:child_process";
import { createRequire } from "node:module";

import { chromium, launchOptions } from "./browser.mjs";
const buildDir = resolve(process.argv[2]);
const recDir = join(buildDir, "rec");
const HERE = dirname(fileURLToPath(import.meta.url));
const URL = process.env.WEB_URL ?? "http://127.0.0.1:5000/";  // 5000 被占用时另起端口，用 WEB_URL 指过去
const GAME = "Clair Obscur";  // 用英文名搜
const FPS = 60;

// 管理员密码只从 .env 读，不写进代码
const env = Object.fromEntries(readFileSync(".env", "utf8").split("\n").filter((l) => l.includes("=")).map((l) => {
  const i = l.indexOf("=");
  return [l.slice(0, i).trim(), l.slice(i + 1).trim().replace(/^["']|["']$/g, "")];
}));

const shots = JSON.parse(readFileSync(join(recDir, "timeline.json"), "utf8"));
const shot = (id) => shots.find((s) => s.id === id);
function word(n, keyword) {
  const s = shot(n);
  const i = s.voice.indexOf(keyword);
  if (i < 0) throw new Error(`镜 ${n} 的旁白里没有“${keyword}”`);
  return s.times[i];
}
const T0 = shot("5-1").start;  // 片子里镜 5-1 的起点，录的时候对应 clock 0
// 片子里的时刻换成录制钟：镜 5-2（代码镜）不录，它后面的时刻都往前挪它的长度
const CODE_SECS = shot("5-2").secs;
const R = (filmT) => filmT - T0 - (filmT >= shot("5-2").start ? CODE_SECS : 0);
const REC_IDS = ["5-1", "5-3", "5-4", "5-5", "5-6"];

// ---------- 浏览器 ----------

const browser = await chromium.launch(launchOptions());
const page = await browser.newPage({ viewport: { width: 1536, height: 864 }, deviceScaleFactor: 1, locale: "zh-CN" });
page.on("pageerror", (e) => console.error("页面出错：", e.message));
// 结果页的估算：镜 5-4 右栏照这次的实际结果写（销量 = k × 评测数，区间 = 销量 × lo、hi）
let RESULT = null;
page.on("response", async (r) => {
  if (!/\/api\/game\/\d+/.test(r.url()) || r.status() !== 200) return;
  const g = await r.json().catch(() => null);
  if (g && g.k) RESULT = { units: g.k * g.reviews, low: g.k * g.reviews * g.lo, high: g.k * g.reviews * g.hi, label: g.confidence };
});

// 无头浏览器不画鼠标。截屏只在页面重画时才来帧，间隔忽长忽短（实测 2–5 个输出帧才来一帧），
// 录进去的鼠标怎么动都是一顿一顿的。所以鼠标不在页面里画：这里只记下每次移动（何时、从哪到哪、多久）
// 和每次按下，录完由 cursor.py 按 60 帧/秒逐帧画上去，轨迹是算出来的，一定顺滑。
const CURSOR = [];  // {at, x0, y0, x1, y1, dur} 移动；{at, down: true/false} 按下、抬起
const recAt = () => now() - clock0 - offset;  // 录制钟上的此刻，和帧的 at 同一把尺

let mouse = { x: 1300, y: 760 };
// 鼠标移到 (x, y)：箭头在页面里缓动 dur 秒，到位后真鼠标跳过去
async function moveTo(x, y, dur = 0.6) {
  if (recording) CURSOR.push({ at: recAt(), x0: mouse.x, y0: mouse.y, x1: x, y1: y, dur });
  await page.waitForTimeout(dur * 1000);
  await page.mouse.move(x, y);
  mouse = { x, y };
}
async function press() {
  if (recording) CURSOR.push({ at: recAt(), down: true });
  await page.mouse.down();
  await page.waitForTimeout(90);
  if (recording) CURSOR.push({ at: recAt(), down: false });
  await page.mouse.up();
}
async function center(selector) {
  const box = await page.locator(selector).first().boundingBox();
  if (!box) throw new Error(`找不到 ${selector}`);
  return [box.x + box.width / 2, box.y + box.height / 2];
}
async function clickOn(selector, dur = 0.6) {
  const [x, y] = await center(selector);
  await moveTo(x, y, dur);
  await press();
}
async function typeSlow(text, delay = 130) {
  await page.keyboard.type(text, { delay });
}

// ---------- 录屏 ----------

const frameDir = join(recDir, "frames");
rmSync(frameDir, { recursive: true, force: true });
mkdirSync(frameDir, { recursive: true });
const frames = [];  // {file, at: 录制钟上的秒}
let clock0 = null;  // 录制钟的 0 点（performance 时刻，秒）
let recording = false;
let offset = 0;     // 第二段（镜 5-6）的帧往前挪多少秒，接在镜 5-5 后面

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
async function until(filmT, label) {
  const target = clock0 + offset + shift + R(filmT);
  const wait = target - now();
  if (wait > 0) await page.waitForTimeout(wait * 1000);
  // 动作比旁白慢：报出来，在 voice.py 的 PAUSES 里给旁白加停顿
  else if (label && wait < -0.2) console.warn(`${label}：网页比旁白慢 ${(-wait).toFixed(1)} 秒`);
}
async function startShot(n) {
  const late = now() - (clock0 + offset + shift + R(shot(n).start));
  if (late > 0) {
    shift += late + 0.3;
    console.log(`镜 ${n} 往后推 ${(late + 0.3).toFixed(2)} 秒`);
  }
  SHIFT[n] = shift;
  await until(shot(n).start);
}

await page.goto(URL);
await page.waitForTimeout(2500);
// 录之前市场看板有几款：采纳后要等它加一，镜 5-6 的右栏也按这两个数写
const boardGames = () => page.evaluate(() => fetch("/api/board").then((r) => r.json()).then((d) => d.games ?? null).catch(() => null));
const BOARD_BEFORE = await boardGames();
if (!BOARD_BEFORE) throw new Error("读不到市场看板的款数：/api/board");
console.log(`看板现在 ${BOARD_BEFORE} 款`);
await page.mouse.move(mouse.x, mouse.y);
await cdp.send("Page.startScreencast", { format: "jpeg", quality: 92, everyNthFrame: 1 });
await page.waitForTimeout(500);
clock0 = now();
recording = true;

// 镜 5-1：搜索（开头 2 秒是标题卡，网页不动）；候选出来后鼠标停在上面，点开留到镜 5-3
await startShot("5-1");
await until(shot("5-1").start + 2.3);
await clickOn("#q", 0.7);
await until(word("5-1", "Steam 商店"));
await typeSlow(GAME, 110);
await page.waitForSelector("#list li");
await page.waitForFunction(() => [...document.querySelectorAll("#list li")].some((l) => l.textContent.includes("1903340")), null, { timeout: 15000 });
const pick = page.locator("#list li", { hasText: "1903340" }).first();
{
  const b = await pick.boundingBox();
  await moveTo(b.x + 160, b.y + b.height / 2, 0.8);
}

// 镜 5-3：点开，后台现场走一遍 ETL，进结果页
await startShot("5-3");
await until(shot("5-3").start + 0.3);
await press();
await moveTo(1420, 780, 0.8);
const began = now();
await page.waitForFunction(() => !!document.querySelector(".res"), null, { timeout: 60000 });
const QUERY_SECS = Math.round(now() - began);
for (let i = 0; i < 20 && !RESULT; i++) await page.waitForTimeout(250);
if (!RESULT) throw new Error("没拿到结果页的估算（/api/game）");
// 等查询的这一段在录制钟上的起止（帧的 at 用同一把尺）
const waitFrom = began - clock0 - offset;
const waitTo = now() - clock0 - offset;
console.log(`现场查询用了 ${QUERY_SECS} 秒`);

// 镜 5-4：结果第 1 页停着看估算和区间
await startShot("5-4");
await until(word("5-4", "置信标签") + 1.0);

// 镜 5-5：翻到反馈页，填一条，再去审核页采纳
await startShot("5-5");
await until(shot("5-5").start + 0.1);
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
await until(word("5-5", "出处") + 0.4, "镜 5-5 提交反馈");
await clickOn("#homeBtn", 0.5);
await page.waitForTimeout(700);
await clickOn("#keyBtn", 0.6);
await typeSlow(env.ADMIN_PASSWORD, 20);
await page.keyboard.press("Enter");
await page.waitForTimeout(600);
await clickOn("#admBtn", 0.5);
await page.waitForSelector('#adTbl button[data-a="采纳"]');
// 审核页滑进来时按钮还在动：等它停稳再点；点完按钮没变成结果（没点中）就再点。
// 鼠标移过去 0.6 秒，按下正好落在念到“采纳”时，右栏的“待核实 → 采纳”同时亮
const adopt = page.locator('#adTbl button[data-a="采纳"]').first();
await page.waitForTimeout(600);
await until(word("5-5", "采纳") - 0.6, "镜 5-5 打开审核页");
await clickOn('#adTbl button[data-a="采纳"]', 0.6);
for (let i = 0; i < 3 && (await adopt.count()) > 0; i++) {
  await page.waitForTimeout(800);
  if ((await adopt.count()) === 0) break;
  console.warn("采纳没点中，再点一次");
  await clickOn('#adTbl button[data-a="采纳"]', 0.3);
}
if ((await adopt.count()) > 0) throw new Error("采纳点了 4 次都没生效");
await page.waitForTimeout(1500);  // 看清“采纳”变成结果
await startShot("5-6");

// 镜 5-6 之前：停录，等看板重算完（款数变了），再接着录
recording = false;
const pause0 = now();
await clickOn("#admBtn", 0.3);
await page.waitForTimeout(800);
console.log("等看板重算……");
let BOARD_AFTER = null;
for (let i = 0; i < 60 && !BOARD_AFTER; i++) {
  const n = await boardGames();
  if (n && n > BOARD_BEFORE) BOARD_AFTER = n;
  else await page.waitForTimeout(5000);
}
if (!BOARD_AFTER) throw new Error(`看板 5 分钟内没有重算（还是 ${BOARD_BEFORE} 款）`);
await page.reload();
await page.waitForTimeout(2500);
await page.mouse.move(mouse.x, mouse.y);
offset += now() - pause0;  // 停的这段整个挪掉，镜 5-6 接着镜 5-5
recording = true;
// 停录时鼠标去点过审核按钮，接着录时箭头直接放在鼠标现在的位置
CURSOR.push({ at: recAt(), x0: mouse.x, y0: mouse.y, x1: mouse.x, y1: mouse.y, dur: 0 });

// 镜 5-6：首页往下拉到市场看板，看右上角的款数；念到“定期”前回到回路图，录屏到那里为止
const LOOP_AT = word("5-6", "定期") - 1.6;
await until(shot("5-6").start + 0.3);
await clickOn("#mktBtn", 0.8);
await until(LOOP_AT + 0.5);
// 每镜实际多长：计划的长度加上下一镜比这一镜多推的
const lens = {};
REC_IDS.slice(0, -1).forEach((id, i) => { lens[id] = shot(id).secs + (SHIFT[REC_IDS[i + 1]] - SHIFT[id]); });
lens["5-6"] = shot("5-6").secs;

// 现场查询慢（联网快慢每次不同，录到过 5–34 秒）：等待的这一段快进，压到镜 5-3 计划的长度里，
// 结果页在镜 5-3 结束前 1 秒出来。右栏写实际秒数和“快进”，不瞒着
const room = R(shot("5-3").start + shot("5-3").secs - 1.0) + SHIFT["5-3"] - waitFrom;  // 计划里留给等待的秒数
const saved = Math.max(0, (waitTo - waitFrom) - room);
if (saved > 0) {
  const k = room / (waitTo - waitFrom);
  for (const f of frames) {
    if (f.at > waitTo) f.at -= saved;
    else if (f.at > waitFrom) f.at = waitFrom + (f.at - waitFrom) * k;
  }
  for (const c of CURSOR) {
    if (c.at > waitTo) c.at -= saved;
    else if (c.at > waitFrom) c.at = waitFrom + (c.at - waitFrom) * k;
  }
  lens["5-3"] -= saved;
  shift -= saved;
  console.log(`等待快进 ${(1 / k).toFixed(1)} 倍，省下 ${saved.toFixed(1)} 秒`);
}
// 录屏在镜 5-6 的哪一刻收走（从镜 5-3 开头算）：assemble.sh 叠录屏叠到这里，后面是回路图
const loopFrom = R(LOOP_AT) + shift - lens["5-1"];
writeFileSync(join(recDir, "rec_shots.json"), JSON.stringify({ lens, loop_from: loopFrom, board: { before: BOARD_BEFORE, after: BOARD_AFTER }, result: RESULT, query_secs: QUERY_SECS, fast: saved > 0 ? +(1 / (room / (waitTo - waitFrom))).toFixed(1) : 1 }));
console.log("每镜实际长度：", lens);
recording = false;
await cdp.send("Page.stopScreencast");
await browser.close();

// ---------- 帧补成 60 帧/秒 ----------
// 每个输出时刻取它之前最近的一帧（截屏只在画面变了才来帧）
const total = R(LOOP_AT + 0.5) + shift;
const list = [];
let j = 0;
for (let f = 0; f < Math.round(total * FPS); f++) {
  const t = f / FPS;
  while (j + 1 < frames.length && frames[j + 1].at <= t) j++;
  list.push(`file '${frames[j].file}'\nduration ${1 / FPS}`);
}
writeFileSync(join(frameDir, "list.txt"), list.join("\n") + "\n");
const bare = join(recDir, "query_bare.mp4");
await new Promise((r, rej) => spawn("ffmpeg", ["-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", join(frameDir, "list.txt"),
  "-vf", "scale=1536:864,fps=60", "-c:v", "libx264", "-preset", "medium", "-crf", "14", "-pix_fmt", "yuv420p", bare], { stdio: "inherit" })
  .on("close", (c) => (c === 0 ? r() : rej(new Error("ffmpeg " + c)))));
// 鼠标：起点在 (1300, 760)
writeFileSync(join(recDir, "cursor.json"), JSON.stringify({ start: { x: 1300, y: 760 }, events: CURSOR }));
const out = join(recDir, "query_raw.mp4");
await new Promise((r, rej) => spawn("python3", [join(HERE, "cursor.py"), bare, join(recDir, "cursor.json"), out], { stdio: "inherit" })
  .on("close", (c) => (c === 0 ? r() : rej(new Error("cursor.py " + c)))));
console.log(`录完：${frames.length} 帧，${total.toFixed(2)} 秒 → ${out}`);
