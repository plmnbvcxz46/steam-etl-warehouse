// 逐帧录制讲解视频：无头浏览器打开 film.html，每一帧调一次 renderFrame(t)，
// 在页面里直接从画布编码成 H.264（--enc webcodecs，默认），或截图交给 ffmpeg 编码（--enc x264 等）。
// 每镜单独一个文件，多个浏览器同时录不同的镜；录过的镜条件没变就复用，最后拼起来。
//
// 镜号是 script.md 的“板块-序号”。选镜写法和 voice.py 一样：逗号分隔的板块（“2”）或镜（“4-5”），
// 一次只能选同一页的镜：第三板块（建模预测）在 film.html，其余四块在 film2.html。
//
// 用法（在仓库根目录）：
//   node video/tools/render.mjs <构建目录> <选镜>                 录视频，比如 1,2 或 4-5,4-6
//   node video/tools/render.mjs <构建目录> <选镜> --at 3.2,10-12/8   只截这些时刻的图（秒，从这一页开头算；a-b/n 是 a 到 b 均匀取 n 张）
//   node video/tools/render.mjs <构建目录> <选镜> --beats            打印每个动作的时刻
//   node video/tools/render.mjs <构建目录> <选镜> --audio            不重录画面，用 shots/ 里已有的镜重新配声音（配音 + sfx 里的音效）
//   加 --keep-sfx 留下单独的音效轨 out/<选镜>_sfx.wav，核对音效时刻用
//   加 --jobs 8 同时开几个浏览器（默认 8）；--enc webcodecs|x264|qsv|nvenc 怎么编码（默认 webcodecs）
//   加 --force 3-5,4-2 重录这几镜（--force all 全部重录）：改了画面代码时用，复用判断看不出代码改了
//   以上都可以加 --eval "<代码>"，打开页面后先执行，出样品切换画法用
// 构建目录里要先有 data.json（export_data.py 导出）、fonts/（NotoSansSC.ttf、Inter.ttf、JetBrainsMono.ttf），
// 录数仓那几镜还要 img/ 下的 FineBI 截图（见 script.md 制作要点）。
// 有配音（voice.py 合成，在 voice/）时按配音排时间、成片带声音，
// 每镜旁边还存一份同样长的配音轨 2-05.voice.wav 和音效轨 2-05.sfx.wav，assemble.py 拼整片的声音用；
// 没有配音就按估算的语速排、成片无声。
// 每镜录在 shots/（2-05.mp4）；这几镜拼起来的分段成片（name.mp4、.srt、.txt）写在 out/；
// 第五块网页录屏的长度和点击时刻从 rec/ 读（record.mjs 写的）。

import { readFileSync, writeFileSync, mkdirSync, existsSync, unlinkSync, readdirSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { spawn, execFileSync } from "node:child_process";
import { chromium, launchOptions } from "./browser.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));  // video/tools
const VIDEO = join(HERE, "..");  // video/：剧本 script.md
const SCENES = join(VIDEO, "scenes");  // 画面代码
const AUDIO = join(VIDEO, "audio");  // 音效和音乐
const FPS = 60;

function option(name, fallback) {
  const i = process.argv.indexOf(name);
  return i > 0 ? process.argv[i + 1] : fallback;
}
// --jobs N：开 N 个浏览器同时录不同的镜。瓶颈是 CPU 上的画图，本机 20 线程实测 8 路最快
const JOBS = Math.max(1, Number(option("--jobs", 8)));
// --enc x264|qsv|nvenc：qsv 用 Intel 核显编码，nvenc 用 NVIDIA 显卡（要驱动 610 以上）。
// 编码不是瓶颈（x264 压 1080p 每秒 200 多帧），慢在浏览器截图，提速靠 --jobs
const ENCODER = {
  x264: ["-c:v", "libx264", "-preset", "medium", "-crf", "17", "-tune", "animation", "-pix_fmt", "yuv420p"],
  qsv: ["-c:v", "h264_qsv", "-preset", "medium", "-global_quality", "20", "-pix_fmt", "nv12"],
  nvenc: ["-c:v", "h264_nvenc", "-preset", "p5", "-tune", "hq", "-rc", "vbr", "-cq", "19", "-b:v", "0", "-pix_fmt", "yuv420p"],
  webcodecs: [],
}[option("--enc", "webcodecs")];
if (!ENCODER) throw new Error("--enc 只能是 x264、qsv、nvenc 或 webcodecs");
// webcodecs：在页面里用 Chrome 的硬件编码器直接编，见 renderShotWebCodecs
const WEBCODECS = option("--enc", "webcodecs") === "webcodecs";
const WEBCODECS_BITRATE = 24e6;  // 1080p60 的平面动画，24 Mbps 看不出压缩痕迹
// 用软件编码：实测 Chrome 的硬件编码没走 NVIDIA 编码器，帧从显卡搬回来反而更慢
// （单路镜 2：软件 40 帧/秒、硬件 30；8 路镜 1–12：软件 173、硬件 154）
const WEBCODECS_HW = "prefer-software";

// ---------- 语速和每镜的时长 ----------
// 构建目录里有 voice/（voice.py 合成的配音）就用配音里每个字的真实时刻；
// 没有就按语速估每个字什么时候念到，先排画面用。
const RATE = 4.2;  // 估算用：每秒念几个“字”，约每分钟 250 字

// 每镜在旁白前后留的时间（秒），给画面动作让出空间。没写的用默认值
// 片头：镜 1-4 标题卡之前先出 3 秒片名（film.js 的 drawChapter）；每块第一镜开头 2 秒是标题卡
const OPENING = 3.0;
const LEAD = {
  "1-4": 2.6 + OPENING, "2-1": 2.3, "2-2": 3.3, "4-1": 2.4, "4-3": 3.4, "5-1": 2.8, "6-1": 3.3, "5-2": 0.7, "5-3": 0.7, "5-5": 0.6, "5-6": 0.7,
  "3-1": 0.8, "3-2": 1.1, "3-4": 0.7, "3-5": 0.8, "3-6": 0.5, "3-7": 0.6, "3-10": 1.0, "3-13": 0.9, "3-14": 0.9,
  "3-16": 0.8, "3-17": 0.8, "3-18": 1.1, "3-22": 0.7, "3-23": 0.8, "3-24": 0.9,
};   // 开口前
const EXTRA = {
  "1-1": 1.4, "1-2": 1.4, "1-3": 2.0, "1-4": 2.4, "2-1": 1.6, "2-3": 1.6, "2-4": 1.6, "2-7": 1.6,
  "4-1": 1.4, "4-2": 2.0, "4-6": 1.8, "4-7": 2.0, "4-8": 2.0,
  // 第五块衔接处不留长空：念完后 1 秒左右就切下一镜（录屏的动作都在念的时候做完）
  "5-1": 0.9, "5-2": 1.0, "5-3": 1.0, "5-4": 1.0, "5-5": 1.2, "5-6": 1.0, "5-7": 5.5,   // 镜 5-7 念完后出片尾一行
  "3-1": 1.6, "3-5": 0.6, "3-6": 1.4, "3-7": 1.0, "3-8": 0.6, "3-9": 1.6, "3-10": 1.0, "3-11": 1.4, "3-12": 1.6, "3-14": 0.9,
  "3-15": 6.8, "3-16": 1.8, "3-17": 1.8, "3-19": 0.5, "3-20": 0.6, "3-21": 0.8, "3-22": 2.0, "3-23": 1.4, "3-24": 1.6,
};  // 念完后
// 没写的：第三板块前后各 0.35；其余各块念完后 0.9；代码镜、步骤镜开口前 1.0（代码行先升起来）、念完后 2.0
const leadOf = (s) => LEAD[s.id] ?? (s.board === 3 ? 0.35 : s.kind ? 1.0 : 0.35);
const extraOf = (s) => EXTRA[s.id] ?? (s.board === 3 ? 0.35 : s.kind ? 2.0 : 0.9);

// 选了哪几镜、在哪一页
// 选镜写 script.md 的镜号（“1-4”），或画面代码的板块号（“3” 是建模那一页）
const SHOT_IDS = JSON.parse(readFileSync(join(HERE, "shot_ids.json"), "utf8"));
const SPEC = process.argv[3] ?? "";
const pick = (s, spec) => !spec || spec.split(",").some((p) => (p.includes("-") ? s.label === p : String(s.board) === p));
// 第五块网页录屏的实际长度：--timeline 时不读（录之前要的是计划的时间表）
const REC_PATH = join(resolve(process.argv[2]), "rec", "rec_shots.json");
const REC = !process.argv.includes("--timeline") && existsSync(REC_PATH) ? JSON.parse(readFileSync(REC_PATH, "utf8")) : { lens: {} };
const REC_LENS = REC.lens;
// 录屏里每次按下鼠标的时刻（从镜 5-1 开头算，record.mjs 写的 cursor.json）：sfx2.js 在这些时刻放点击声
const CURSOR_PATH = join(resolve(process.argv[2]), "rec", "cursor.json");
if (existsSync(CURSOR_PATH)) REC.clicks = JSON.parse(readFileSync(CURSOR_PATH, "utf8")).events.filter((e) => e.down === true).map((e) => e.at);

// 每个字念起来占多少“字”的时间：汉字算 1；一串英文字母按一个词算；一串数字按位数算；标点是停顿
function speechWeights(text) {
  const weights = new Array(text.length).fill(1);
  for (const m of text.matchAll(/[A-Za-z]+|[0-9]+/g)) {
    const isWord = /[A-Za-z]/.test(m[0]);
    const total = isWord ? 1.2 + 0.15 * m[0].length : 0.3 + 0.9 * m[0].length;
    for (let i = 0; i < m[0].length; i++) weights[m.index + i] = total / m[0].length;
  }
  const pause = { "，": 0.9, "。": 1.3, "；": 1.1, "、": 0.6, " ": 0 };
  for (let i = 0; i < text.length; i++) if (text[i] in pause) weights[i] = pause[text[i]];
  return weights;
}

// ---------- 读分镜 ----------

// 每镜写成“**镜 2-4（S 秒）**”，代码镜、步骤镜在秒数前标“代码”“步骤”，下面一行“- 旁白：……”。
// 返回 [{id: "2-4", board: 2, seq: 4, kind: "代码" | "步骤" | null, voice}]
// 读 script.md 与 tools/unused_shots.md（unused: true）。script.md 的镜号经 shot_ids.json 换成画面代码的镜号，原号留在 label
function readScript() {
  const shots = [];
  for (const [path, unused] of [[join(VIDEO, "script.md"), false], [join(HERE, "unused_shots.md"), true]]) {
    let head = null;
    for (const line of readFileSync(path, "utf8").split("\n")) {
      const m = line.match(/^\*\*镜 (\d+)-(\d+)（(代码|步骤)?/);
      if (m) {
        const label = `${m[1]}-${m[2]}`;
        const id = unused ? label : SHOT_IDS[label];  // 非成片镜本来就是画面代码的镜号
        if (!id) throw new Error(`shot_ids.json 里没有镜 ${label}`);
        const [board, seq] = id.split("-").map(Number);
        head = { id, board, seq, kind: m[3] ?? null, unused, label: unused ? null : label };
      }
      const voice = line.match(/^- 旁白：(.+)$/);
      if (voice && head) {
        shots.push({ ...head, voice: voice[1].trim() });
        head = null;
      }
    }
  }
  return shots.sort((a, b) => a.board - b.board || a.seq - b.seq);
}
// 文件名：2-05
const stemOf = (s) => `${s.board}-${String(s.seq).padStart(2, "0")}`;

function readStoryboard(shots, voiceDir) {
  let start = 0;
  for (const shot of shots) {
    const lead = leadOf(shot);
    const extra = extraOf(shot);
    // times[i]：第 i 个字开始念的时刻；times[字数] 是念完的时刻
    if (voiceDir) {
      // 有配音：开口的那一刻落在镜头开始后 lead 秒，每个字的时刻照配音来。
      // 半边真时间、半边估算的片子对不上，所以缺了哪镜的配音、或者分镜改了字没重配，都直接报错
      const path = join(voiceDir, `${stemOf(shot)}.json`);
      if (!existsSync(path)) throw new Error(`镜 ${shot.id} 还没有配音：先跑 voice.py`);
      const v = JSON.parse(readFileSync(path, "utf8"));
      // 这次不录的镜改了旁白还没重配：按旧配音的字排时间，它的旧录像照样能复用，前后镜的时刻也对得上
      if (v.text !== shot.voice) {
        if (pick(shot, SPEC)) throw new Error(`镜 ${shot.id} 的旁白改过了，配音是旧的：重跑 voice.py`);
        shot.voice = v.text;
      }
      shot.audio = { path: path.replace(/\.json$/, ".wav"), at: lead - v.voiced_start };  // 音频第 0 秒在镜内的时刻
      shot.times = v.times.map((t) => start + shot.audio.at + t);
    } else {
      const weights = speechWeights(shot.voice);
      shot.times = [start + lead];
      for (const w of weights) shot.times.push(shot.times[shot.times.length - 1] + w / RATE);
    }
    shot.start = start;
    shot.secs = Math.round((shot.times[shot.times.length - 1] - start + extra) * FPS) / FPS;
    // 查询那几镜按网页实际录了多长来（record.mjs 写的 rec_shots.json）：等待快进过的镜会比计划短一点
    if (REC_LENS[shot.id]) shot.secs = Math.round(REC_LENS[shot.id] * FPS) / FPS;
    shot.subs = splitSubtitles(shot);
    start += shot.secs;
  }
  return shots;
}

// 一镜的旁白切成几句字幕，一次显示一句：先按逗号、句号切成小句（句号、分号和配音里插了停顿的地方一定断开），
// 再把相邻的小句拼起来，每句不超过 MAX_CHARS 个字。每句在念到它的第一个字时出现
const MAX_CHARS = 24;
function splitSubtitles(shot) {
  const pieces = [...shot.voice.matchAll(/[^，。；]+[，。；]?/g)].map((m) => ({ text: m[0], index: m.index }));
  const lines = [];
  for (const p of pieces) {
    const last = lines[lines.length - 1];
    // 前一小句念完到这一小句开口隔了 1 秒以上（voice.py 插的停顿）：另起一句，两张图的话不挂在同一行
    const paused = p.index > 0 && shot.times[p.index] - shot.times[p.index - 1] > 1.0;
    const ended = last && /[。；]$/.test(last.text);
    if (last && !paused && !ended && (last.text + p.text).length <= MAX_CHARS) last.text += p.text;
    else lines.push({ ...p });
  }
  const shotEnd = shot.start + shot.secs;
  const speakEnd = shot.times[shot.times.length - 1];
  return lines.map((l, i) => ({
    // 字幕习惯：句末标点去掉，句中的逗号、句号换成空格
    text: l.text.replace(/[，。；]$/, "").replace(/[，。；]/g, " "),
    start: shot.times[l.index],
    end: i + 1 < lines.length ? shot.times[lines[i + 1].index] : Math.min(speakEnd + 0.5, shotEnd - 0.05),
  }));
}

// ---------- 字幕文件（以后配音、或上传视频网站时用） ----------

function srtTime(sec) {
  const ms = Math.max(0, Math.round(sec * 1000));
  const pad = (n, w = 2) => String(n).padStart(w, "0");
  return `${pad(Math.floor(ms / 3600000))}:${pad(Math.floor(ms / 60000) % 60)}:${pad(Math.floor(ms / 1000) % 60)},${pad(ms % 1000, 3)}`;
}
function writeSrt(shots, path, offset) {
  const blocks = [];
  for (const shot of shots) {
    for (const sub of shot.subs) {
      blocks.push(`${blocks.length + 1}\n${srtTime(sub.start - offset)} --> ${srtTime(sub.end - offset)}\n${sub.text}\n`);
    }
  }
  writeFileSync(path, blocks.join("\n"));
}

// ---------- 浏览器 ----------

async function openFilm(buildDir, story, PAGE) {
  const browser = await chromium.launch(launchOptions());
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  page.on("pageerror", (e) => console.error("页面出错：", e));
  page.on("console", (m) => m.type() === "error" && console.error("页面报错：", m.text()));

  // 页面用一个假域名打开，请求由这里从硬盘上取：页面代码在仓库里，数据和字体在构建目录里。
  // 用 https：WebCodecs 只在安全上下文里有
  await page.route("https://film.local/**", (route) => {
    const name = new URL(route.request().url()).pathname.slice(1);
    const fromBuild = name === "data.json" || name.startsWith("fonts/") || name.startsWith("img/");
    // 代码镜要读仓库里的源文件：src/ 下的请求从仓库根目录取
    const fromRepo = name.startsWith("src/");
    route.fulfill({ path: fromBuild ? join(buildDir, name) : fromRepo ? join(VIDEO, "..", name) : join(SCENES, name) });
  });
  await page.goto(`https://film.local/${PAGE}.html`);
  const data = JSON.parse(readFileSync(join(buildDir, "data.json"), "utf8"));
  const fontBase = existsSync(join(buildDir, "fonts")) ? "https://film.local/fonts" : null;
  await page.evaluate(async ([s, d, f]) => await setup(s, d, f), [story, data, fontBase]);
  return { browser, page };
}

async function frameJpeg(page, t) {
  await page.evaluate((time) => renderFrame(time), t);
  return page.screenshot({ type: "jpeg", quality: 94 });
}

// 在页面里编码：每帧画完直接从画布取帧交给 Chrome 的硬件 H.264 编码器，
// 只把压好的码流传回来，省掉截图、JPEG 和逐帧传图。码流先存成 .h264，再由 ffmpeg 原样装进 MP4
const PAGE_ENCODER = (HWACCEL) => {
  window.__startEncoder = (fps, bitrate) => {
    window.__chunks = [];
    window.__encError = null;
    window.__enc = new VideoEncoder({
      output: (chunk) => {
        const bytes = new Uint8Array(chunk.byteLength);
        chunk.copyTo(bytes);
        window.__chunks.push(bytes);
      },
      error: (e) => { window.__encError = String(e); },
    });
    window.__enc.configure({
      codec: "avc1.640033", width: W, height: H, framerate: fps, bitrate, bitrateMode: "variable",
      hardwareAcceleration: HWACCEL, latencyMode: "quality", avc: { format: "annexb" },
    });
  };
  // 画 [f0, f1) 这几帧并送进编码器；编码器排队太长时等它消化，免得显存堆满
  window.__encodeFrames = async (start, f0, f1, fps) => {
    const canvas = document.getElementById("film");
    for (let f = f0; f < f1; f++) {
      renderFrame(start + f / fps);
      const frame = new VideoFrame(canvas, { timestamp: Math.round((f * 1e6) / fps), duration: Math.round(1e6 / fps) });
      window.__enc.encode(frame, { keyFrame: f % (fps * 2) === 0 });
      frame.close();
      while (window.__enc.encodeQueueSize > 6) await new Promise((r) => window.__enc.addEventListener("dequeue", r, { once: true }));
      if (window.__encError) throw new Error(window.__encError);
    }
  };
  // 取走目前编好的码流（base64），done 时先等编码器全部吐完
  window.__takeChunks = async (done) => {
    if (done) {
      await window.__enc.flush();
      window.__enc.close();
    }
    if (window.__encError) throw new Error(window.__encError);
    const blob = new Blob(window.__chunks);
    window.__chunks = [];
    const url = await new Promise((r) => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(blob); });
    return url.slice(url.indexOf(",") + 1);
  };
};

async function renderShotWebCodecs(page, shot, outPath) {
  const frames = Math.round(shot.secs * FPS);
  const raw = outPath.replace(/\.mp4$/, ".h264");
  await page.evaluate(PAGE_ENCODER, WEBCODECS_HW);
  await page.evaluate(([fps, rate]) => window.__startEncoder(fps, rate), [FPS, WEBCODECS_BITRATE]);
  const parts = [];
  for (let f = 0; f < frames; f += 60) {
    await page.evaluate(([s, a, b, fps]) => window.__encodeFrames(s, a, b, fps), [shot.start, f, Math.min(frames, f + 60), FPS]);
    parts.push(Buffer.from(await page.evaluate(() => window.__takeChunks(false)), "base64"));
  }
  parts.push(Buffer.from(await page.evaluate(() => window.__takeChunks(true)), "base64"));
  writeFileSync(raw, Buffer.concat(parts));
  // 码流里带的帧率不对，输入端用 -r 强制按 60 帧/秒排时间戳（-framerate 不管用）
  await run("ffmpeg", ["-y", "-loglevel", "error", "-r", String(FPS), "-f", "h264", "-i", raw,
    "-c:v", "copy", outPath]);
  unlinkSync(raw);
  // 帧数对不上说明编码器丢了帧，直接报错
  const got = Number(execFileSync("ffprobe", ["-v", "error", "-count_packets", "-select_streams", "v:0",
    "-show_entries", "stream=nb_read_packets", "-of", "csv=p=0", outPath]).toString().trim());
  if (got !== frames) throw new Error(`镜 ${shot.id} 应有 ${frames} 帧，编出 ${got} 帧`);
}

// 录一镜：逐帧画、截图，图片从管道直接进 ffmpeg
async function renderShot(page, shot, outPath) {
  if (WEBCODECS) return renderShotWebCodecs(page, shot, outPath);
  const ffmpeg = spawn("ffmpeg", [
    "-y", "-loglevel", "error",
    "-f", "image2pipe", "-vcodec", "mjpeg", "-framerate", String(FPS), "-i", "-",
    ...ENCODER, outPath,
  ], { stdio: ["pipe", "inherit", "inherit"] });
  const frames = Math.round(shot.secs * FPS);
  for (let f = 0; f < frames; f++) {
    const jpeg = await frameJpeg(page, shot.start + f / FPS);
    if (!ffmpeg.stdin.write(jpeg)) await new Promise((r) => ffmpeg.stdin.once("drain", r));
  }
  ffmpeg.stdin.end();
  await new Promise((r, j) => ffmpeg.on("close", (code) => (code === 0 ? r() : j(new Error(`ffmpeg 退出码 ${code}`)))));
}

function run(cmd, args) {
  return new Promise((r, j) => {
    const p = spawn(cmd, args, { stdio: "inherit" });
    p.on("close", (code) => (code === 0 ? r() : j(new Error(`${cmd} 退出码 ${code}`))));
  });
}

// ---------- 声音 ----------

// 拼出一段和画面一样长的配音：每镜的音频放到它在镜内的时刻，前后补静音，截成正好一镜长，再一镜接一镜。
// norm：接好后统一响度。单镜的配音轨不统一，留给 assemble.py 拼好整片后一起统一
async function buildAudio(shots, outPath, norm = true) {
  const args = ["-y", "-loglevel", "error"];
  const filters = [];
  shots.forEach((s, i) => {
    args.push("-i", s.audio.path);
    const cut = Math.max(0, -s.audio.at);  // 音频开头的静音比 lead 还长时，剪掉多出来的那一点
    const delay = Math.round(Math.max(0, s.audio.at) * 1000);
    filters.push(`[${i}:a]atrim=start=${cut.toFixed(4)},asetpts=PTS-STARTPTS,adelay=${delay}:all=1,apad,atrim=end=${s.secs.toFixed(4)}[a${i}]`);
  });
  // 接好后统一响度：配音原样偏小（平均约 -24 dB），拉到网络视频常用的 -16 LUFS，峰值压在 -1.5 dB 以下
  const loud = norm ? ",loudnorm=I=-16:TP=-1.5:LRA=11" : "";
  filters.push(`${shots.map((_, i) => `[a${i}]`).join("")}concat=n=${shots.length}:v=0:a=1${loud},aresample=48000[out]`);
  await run("ffmpeg", [...args, "-filter_complex", filters.join(";"), "-map", "[out]", "-c:a", "pcm_s16le", outPath]);
}

// 读 48 kHz 单声道 16 位的 wav，返回 -1 到 1 的采样
function readWav(path) {
  const buf = readFileSync(path);
  let p = 12;
  let fmt = null;
  while (p < buf.length) {
    const id = buf.toString("ascii", p, p + 4);
    const size = buf.readUInt32LE(p + 4);
    if (id === "fmt ") fmt = { channels: buf.readUInt16LE(p + 10), rate: buf.readUInt32LE(p + 12), bits: buf.readUInt16LE(p + 22) };
    if (id === "data") {
      if (!fmt || fmt.channels !== 1 || fmt.rate !== 48000 || fmt.bits !== 16) throw new Error(`${path} 不是 48 kHz 单声道 16 位`);
      const out = new Float32Array(size / 2);
      for (let i = 0; i < out.length; i++) out[i] = buf.readInt16LE(p + 8 + i * 2) / 32768;
      return out;
    }
    p += 8 + size + (size % 2);
  }
  throw new Error(`${path} 里没有音频数据`);
}

function writeWav(path, samples) {
  const buf = Buffer.alloc(44 + samples.length * 2);
  buf.write("RIFF", 0);
  buf.writeUInt32LE(36 + samples.length * 2, 4);
  buf.write("WAVEfmt ", 8);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);       // PCM
  buf.writeUInt16LE(1, 22);       // 单声道
  buf.writeUInt32LE(48000, 24);
  buf.writeUInt32LE(96000, 28);   // 每秒字节数
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write("data", 36);
  buf.writeUInt32LE(samples.length * 2, 40);
  for (let i = 0; i < samples.length; i++) buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, samples[i])) * 32767), 44 + i * 2);
  writeFileSync(path, buf);
}

// 音效轨：每个声音按 sfx.js 里定的峰值缩放，让它的落点对准画面动作，全部叠到一条和画面一样长的轨上。
// offset 是这段成片在全片里的起点，cues 里的时刻是全片时刻
function buildSfx(cues, sounds, offset, secs, outPath) {
  const track = new Float32Array(Math.round(secs * 48000));
  const loaded = {};
  for (const { t, sound, dur } of cues) {
    if (!(sound in sounds)) throw new Error(`sfx.js 里没有叫 ${sound} 的声音`);
    const s = sounds[sound];
    if (s === null) continue;  // 设成 null 的声音是这一版不用的
    if (!loaded[sound]) {
      const samples = readWav(join(AUDIO, "sfx", s.file));
      const peak = samples.reduce((m, x) => Math.max(m, Math.abs(x)), 0);
      const gain = Math.pow(10, s.db / 20) / peak;
      loaded[sound] = samples.map((x) => x * gain);
    }
    const samples = loaded[sound];
    const at = Math.round((t - offset - s.hit) * 48000);
    // 只放文件的一段：lead 是落点前留几秒（上升音太长，只要最后一截，开头 0.25 秒淡入）；
    // cut 是落点后留几秒、dur 是动作多长（截断处 0.12 秒淡出，免得戛然而止）
    const from = s.lead ? Math.max(0, Math.round((s.hit - s.lead) * 48000)) : 0;
    const after = dur ?? s.cut;
    const end = after != null ? Math.min(samples.length, Math.round((s.hit + after) * 48000)) : samples.length;
    const fadeIn = s.lead ? Math.round(0.25 * 48000) : 0;
    const fadeOut = after != null ? Math.round(0.12 * 48000) : 0;
    for (let i = Math.max(from, -at); i < end && at + i < track.length; i++) {
      let g = 1;
      if (fadeIn && i < from + fadeIn) g = (i - from) / fadeIn;
      if (fadeOut && i > end - fadeOut) g = Math.min(g, (end - i) / fadeOut);
      track[at + i] += samples[i] * g;
    }
  }
  writeWav(outPath, track);
}

// 三条轨相加：配音（已统一响度）、音效、背景音乐。不再整体调响度，免得音效一响把配音压下去；
// 最后用限幅器兜底，峰值不超过 -1.5 dB。
// 背景音乐：从全片第 from 秒对应的位置接着放（不够长就循环），先统一到 music.lufs，
// 有人声时再自动压低一截（侧链压缩：用配音的音量去控制音乐的音量），开头淡入、结尾淡出
async function mixAll(voiceWav, sfxWav, music, from, secs, outPath) {
  const args = ["-y", "-loglevel", "error", "-i", voiceWav, "-i", sfxWav];
  const stereo = "aformat=sample_rates=48000:channel_layouts=stereo";
  let graph = `[0:a]${stereo},asplit=2[voice][key];[1:a]${stereo}[sfx];`;
  if (music) {
    args.push("-stream_loop", "-1", "-i", join(AUDIO, music.file));
    const fadeIn = from === 0 ? "afade=t=in:d=1.5," : "";
    graph += `[2:a]${stereo},loudnorm=I=${music.lufs}:TP=-6,aresample=48000,` +
      `atrim=start=${from.toFixed(3)}:duration=${secs.toFixed(3)},asetpts=PTS-STARTPTS,` +
      `${fadeIn}afade=t=out:st=${Math.max(0, secs - 2.5).toFixed(3)}:d=2.5[bed];` +
      `[bed][key]sidechaincompress=threshold=0.02:ratio=4:attack=30:release=500[music];` +
      `[voice][sfx][music]amix=inputs=3:normalize=0:duration=first`;
  } else {
    graph += `[key]anullsink;[voice][sfx]amix=inputs=2:normalize=0:duration=first`;
  }
  graph += ",alimiter=limit=0.84:level=false[out]";
  await run("ffmpeg", [...args, "-filter_complex", graph, "-map", "[out]", "-c:a", "pcm_s16le", outPath]);
}

// 画面原样拷过去，只加一条声音
async function mux(video, audio, out) {
  await run("ffmpeg", ["-y", "-loglevel", "error", "-i", video, "-i", audio,
    "-map", "0:v", "-map", "1:a", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", out]);
}

// "3.2,10-12/8" → [3.2, 10, 10.29, …, 12]
function parseTimes(spec) {
  const out = [];
  for (const part of spec.split(",")) {
    const m = part.match(/^([\d.]+)-([\d.]+)\/(\d+)$/);
    if (!m) {
      out.push(Number(part));
      continue;
    }
    const [a, b, n] = [Number(m[1]), Number(m[2]), Number(m[3])];
    for (let i = 0; i < n; i++) out.push(a + ((b - a) * i) / Math.max(1, n - 1));
  }
  return out;
}

// ---------- 主流程 ----------

const buildDir = resolve(process.argv[2]);
const atIndex = process.argv.indexOf("--at");

// 第三板块在 film.html，画面代码用原片镜号（n = 序号）；其余四块在 film2.html，n = 板块 × 100 + 序号
const script = readScript();
const picked = script.filter((s) => pick(s, SPEC));
const pages = new Set(picked.map((s) => (s.board === 3 ? "film" : "film2")));
if (pages.size !== 1) throw new Error("一次只能录同一页的镜：第三板块单独录");
const PAGE = [...pages][0];
const voiceDir = [join(buildDir, "voice")].find(existsSync) ?? null;
const all = readStoryboard(script.filter((s) => (s.board === 3) === (PAGE === "film"))
  .map((s) => ({ ...s, n: PAGE === "film" ? s.seq : s.board * 100 + s.seq })), voiceDir);
const chosen = all.filter((s) => pick(s, SPEC));
// --timeline <文件>：只把各镜的时间表写成 JSON（录网页的脚本按它排动作），不开浏览器
if (process.argv.includes("--timeline")) {
  const timelinePath = process.argv[process.argv.indexOf("--timeline") + 1];
  mkdirSync(dirname(resolve(timelinePath)), { recursive: true });
  writeFileSync(timelinePath, JSON.stringify(all.map(({ id, n, start, secs, voice, times }) => ({ id, n, start, secs, voice, times }))));
  process.exit(0);
}
for (const s of chosen) console.log(`镜 ${s.label ?? s.id}：${s.start.toFixed(2)} 秒起，${s.secs.toFixed(2)} 秒`);
// 章节按 PPT 五部分；card: false 只出左上角小标签
const chapters = PAGE === "film2"
  ? [{ from: 104, no: "00", name: "项目概况", opening: OPENING, title: ["基于 ETL 的 Steam 游戏销量估算与分析系统", "Java Web后端开发技术　软工2405 第06组"] },
    { from: 202, no: "01", name: "数据" }, { from: 403, no: "03", name: "演示" },
    { from: 507, no: "04", name: "总结", card: false },
    { from: 601, no: "02", name: "分析与建模" }]
  : [{ from: 1, no: "01", name: "数据", card: false }, { from: 7, no: "02", name: "分析与建模", card: false }];
// 不留退场：插入镜和非成片镜
const cuts = PAGE === "film2" ? all.filter((s) => s.board >= 6 || s.unused).map((s) => s.id) : [];
const { browser, page } = await openFilm(buildDir, { shots: all, chapters, rec: REC, cuts }, PAGE);
// --eval "<代码>"：打开页面后先执行一段代码，出样品时切换画法用，比如 --eval "BOX_STYLE='slant'"
const evalIndex = process.argv.indexOf("--eval");
if (evalIndex > 0) await page.evaluate(process.argv[evalIndex + 1]);

if (process.argv.includes("--beats")) {
  // 打印每个动作的时刻（秒），抽帧检查时对准用
  // 每段的动作时刻表叫 B、B2、B3……（第三板块）和 BI、BW、BQ（其余几块），有几段就合几段
  // 顶层的 let 不挂在 window 上，只能按名字 eval 取，没有这一段就跳过
  const beats = await page.evaluate(() => Object.assign({}, ...["B", "B2", "B3", "B4", "B5", "B6", "BI", "BW", "BQ"].map((name) => {
    try { return eval(name); } catch { return {}; }
  })));
  // 有的动作每种方法一个时刻，是个数组
  const show = (t) => (Array.isArray(t) ? t.map(show).join("  ") : Number.isFinite(t) ? t.toFixed(2) : "∞");
  for (const [name, t] of Object.entries(beats)) console.log(name.padEnd(10), show(t));
} else if (atIndex > 0) {
  const dir = join(buildDir, "stills");
  mkdirSync(dir, { recursive: true });
  for (const t of parseTimes(process.argv[atIndex + 1])) {
    await page.evaluate((time) => renderFrame(time), t);
    await page.screenshot({ path: join(dir, `t${t.toFixed(2).padStart(6, "0")}.png`) });
  }
} else {
  const shotDir = join(buildDir, "shots");
  mkdirSync(shotDir, { recursive: true });
  const audioOnly = process.argv.includes("--audio");
  const outOf = (shot) => join(shotDir, `${stemOf(shot)}.mp4`);
  const list = chosen.map((shot) => `file '${outOf(shot)}'`);
  if (!audioOnly) {
    // 录过的镜复用：每镜旁边存一份录它时的条件（.key.json），条件没变就跳过。
    // 条件不含镜的起点：前面的镜变长变短，这一镜的画面不变。条件里有 data.json、fonts/、img/ 的指纹。
    // 改了画面代码（scenes/*.js）不会自动发现：用 --force 3,5 重录这几镜，--force all 全部重录
    const force = option("--force", "");
    // 构建目录里画面要读的文件（数据、字体、截图）也算进条件：换了字体或截图，用到的镜自动重录
    const hash = createHash("sha1");
    for (const dir of ["", "fonts", "img"]) {
      const full = join(buildDir, dir);
      if (!existsSync(full)) continue;
      const names = dir ? readdirSync(full).sort() : ["data.json"];
      for (const name of names) hash.update(name).update(readFileSync(join(full, name)));
    }
    const dataHash = hash.digest("hex").slice(0, 12);
    // 有配音时每个字的时刻也算：换了配音，画面上跟着念到的词出现的动作要重录
    const timesOf = (shot) => createHash("sha1").update(shot.times.map((t) => (t - shot.start).toFixed(3)).join(",")).digest("hex").slice(0, 12);
    const keyOf = (shot) => JSON.stringify({ secs: shot.secs, voice: shot.voice, times: timesOf(shot), enc: option("--enc", "webcodecs"), data: dataHash, rec: REC_LENS[shot.id] ?? null, ...(PAGE === "film2" ? { board: REC.board ?? null, result: REC.result ?? null } : {}) });
    const keyPath = (shot) => outOf(shot).replace(/\.mp4$/, ".key.json");
    const fresh = (shot) => force !== "all" && !force.split(",").includes(shot.label)
      && existsSync(outOf(shot)) && existsSync(keyPath(shot)) && readFileSync(keyPath(shot), "utf8") === keyOf(shot);
    const reused = chosen.filter(fresh);
    if (reused.length) console.log(`复用已录好的 ${reused.length} 镜：${reused.map((s) => s.label ?? s.id).join(", ")}`);
    // 长镜先录，N 个浏览器从同一个队列里取镜，谁空了谁取下一镜
    const queue = chosen.filter((s) => !fresh(s)).sort((a, b) => b.secs - a.secs);
    const jobs = Math.min(JOBS, queue.length);
    const pages = [page];
    for (let i = 1; i < jobs; i++) pages.push((await openFilm(buildDir, { shots: all, chapters, rec: REC, cuts }, PAGE)).page);
    for (const p of pages.slice(1)) {
      if (evalIndex > 0) await p.evaluate(process.argv[evalIndex + 1]);
    }
    const began = Date.now();
    let frames = 0;
    await Promise.all(pages.map(async (p) => {
      for (let shot; (shot = queue.shift()); ) {
        const t0 = Date.now();
        if (existsSync(keyPath(shot))) unlinkSync(keyPath(shot));
        await renderShot(p, shot, outOf(shot));
        writeFileSync(keyPath(shot), keyOf(shot));
        frames += Math.round(shot.secs * FPS);
        console.log(`镜 ${shot.label ?? shot.id} 录完，${((Date.now() - t0) / 1000).toFixed(0)} 秒；剩 ${queue.length} 镜`);
      }
    }));
    const secs = (Date.now() - began) / 1000;
    if (frames) console.log(`${chosen.length - reused.length} 镜 ${frames} 帧，${jobs} 路，用了 ${secs.toFixed(0)} 秒，${(frames / secs).toFixed(1)} 帧/秒`);
    for (const p of pages.slice(1)) await p.context().browser().close();
  }
  const name = SPEC.replace(/,/g, "_") || PAGE;
  const outDir = join(buildDir, "out");
  mkdirSync(outDir, { recursive: true });
  const final = join(outDir, `${name}.mp4`);
  const silent = voiceDir ? join(outDir, `${name}_silent.mp4`) : final;
  writeFileSync(join(outDir, `${name}.txt`), list.join("\n") + "\n");
  await run("ffmpeg", ["-y", "-loglevel", "error", "-f", "concat", "-safe", "0",
    "-i", join(outDir, `${name}.txt`), "-c", "copy", silent]);
  if (voiceDir) {
    const wav = join(outDir, `${name}.wav`);
    await buildAudio(chosen, wav);
    // 音效：取落在这几镜里的，时刻是无穷大（这次没发生的动作）的跳过
    const from = chosen[0].start;
    const secs = chosen.reduce((sum, s) => sum + s.secs, 0);
    // 音效：建模那一片 sfx.js，其余四块 sfx2.js
    const { cues, sounds, music } = await page.evaluate(() => (typeof soundCues === "function"
      ? { cues: soundCues(), sounds: SOUNDS, music: MUSIC } : { cues: [], sounds: {}, music: null }));
    // 写错了动作名会得到 undefined/NaN，直接报错；Infinity 是这次没发生的动作，跳过
    const bad = cues.filter((c) => typeof c.t !== "number" || Number.isNaN(c.t));
    if (bad.length) throw new Error(`sfx.js 里有 ${bad.length} 个音效的时刻不是数：${JSON.stringify(bad)}`);
    const inRange = cues.filter((c) => Number.isFinite(c.t) && c.t >= from && c.t < from + secs);
    console.log(`音效 ${inRange.length} 个，背景音乐 ${music ? music.file : "无"}`);
    const sfx = join(outDir, `${name}_sfx.wav`);
    const mixed = join(outDir, `${name}_mix.wav`);
    buildSfx(inRange, sounds, from, secs, sfx);
    await mixAll(wav, sfx, music, from, secs, mixed);
    await mux(silent, mixed, final);
    // 每镜的配音轨、音效轨：和这一镜的画面一样长，assemble.py 按插镜顺序拼
    await Promise.all(chosen.map(async (shot) => {
      const base = outOf(shot).replace(/\.mp4$/, "");
      await buildAudio([shot], `${base}.voice.wav`, false);
      buildSfx(inRange.filter((c) => c.t >= shot.start && c.t < shot.start + shot.secs), sounds, shot.start, shot.secs, `${base}.sfx.wav`);
    }));
    for (const f of [silent, wav, mixed]) unlinkSync(f);
    if (!process.argv.includes("--keep-sfx")) unlinkSync(sfx);
  }
  writeSrt(chosen, join(outDir, `${name}.srt`), chosen[0].start);
  console.log("成片：", join(outDir, `${name}.mp4`));
}
await browser.close();
