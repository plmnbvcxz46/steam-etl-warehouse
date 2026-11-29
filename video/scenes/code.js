// 代码镜 C1–C4（script.md“代码镜”）：左边是仓库里的真实代码，念到哪句，对应的行变朱红、其余行压淡；
// 右边是这段代码的运行结果。代码在录制时从源文件读：按开头那行的文字找位置，源码改了重录就跟着变。
//
// blocks：每块从包含 from 的那一行起取 n 行（整行注释和空行不显示、也不算进 n），块与块之间空半行、行号栏画“⋯”
// marks：念到 word 时，包含 text 的行变朱红；{ b, text } 只在第 b 块里找（同样的文字出现在几块里时用）

const CODE_SHOTS = {
  1: {
    file: "src/etl/crawler/http.py",
    blocks: [
      { from: "TIMEOUT = 15", n: 3 },
      { from: "for attempt in range(MAX_RETRIES", n: 6 },
      { from: "elif resp.status_code == 429", n: 6 },
      { from: "if attempt == MAX_RETRIES", n: 5 },
    ],
    marks: [
      { word: "十五秒", lines: ["TIMEOUT = 15", "timeout=TIMEOUT"] },
      { word: "限流", lines: ["elif resp.status_code == 429", "status = resp.status_code"] },
      { word: "逐次加倍", lines: ["BACKOFF_BASE = 2", "delay = BACKOFF_BASE"] },
      { word: "最多重试四次", lines: ["MAX_RETRIES = 4", "if attempt == MAX_RETRIES", "重试 {MAX_RETRIES} 次仍失败"] },
      { word: "直接放弃", lines: [{ b: 2, text: "else:" }, { b: 2, text: "raise CrawlError(" }, "resp.status_code, f", { b: 2, text: ")" }] },
    ],
  },
  2: {
    file: "src/etl/pipeline/games.py",
    blocks: [
      { from: "for game_id, name, app_type, release_ts", n: 5 },
      { from: 'rewrite_table(conn, "cleaned_games"', n: 8 },
    ],
    marks: [
      { word: "类型代码", lines: ["if app_type != APP_TYPE_GAME"] },
      { word: "记一行日志", lines: ["不是游戏（app_type", "not_game_count += 1"] },
      { word: "最后汇总", lines: [{ b: 1, text: "logger.info(" }, "raw_store_items 共", "len(raw_rows)", "len(cleaned_rows)", "not_game_count,", "no_release_count"] },
    ],
  },
  3: {
    file: "src/etl/warehouse/sql/01_tables.sql",
    blocks: [{ from: "CREATE TABLE IF NOT EXISTS fact_sales", n: 13 }],
    marks: [
      { word: "主键", lines: ["PRIMARY KEY (sample_id)", "sample_id      VARCHAR"] },
      { word: "只能有一行", lines: ["UNIQUE KEY uk_game_cutoff"] },
      { word: "维度表", lines: ["FOREIGN KEY (appid) REFERENCES dim_game"] },
      { word: "引用中心表", lines: ["PRIMARY KEY (sample_id)"] },
    ],
  },
  4: {
    file: "src/etl/warehouse/load.py",
    blocks: [
      { from: "return pymysql.connect(", n: 1 },
      { from: 'database=env["MYSQL_DATABASE"]', n: 4 },
      { from: "def load_table(", n: 16 },
    ],
    marks: [
      { word: "PyMySQL", lines: ["return pymysql.connect("] },
      { word: "关闭自动提交", lines: ["autocommit=False"] },
      { word: "读入行数", lines: ["assert read == written"] },
      { word: "才提交", lines: ["my.commit()"] },
      { word: "整表回滚", lines: ["my.rollback()", "raise"] },
      { word: "etl_log", lines: ["write_log(my, table"] },
    ],
  },
};

// 右边结果用的数，都是查实过的：
//   C2 是 data/logs/games.log 里 2026-11-28 全量清洗的汇总行和非游戏的日志行；
//   C4 是 MySQL etl_log 里 2026-11-27 09:24 那次全量装载的 9 行
const CODE_FACTS = {
  retries: [2, 4, 8, 16],
  cleanLog: [
    "appid=1840 不是游戏（app_type=6），不写入",
    "appid=204840 不是游戏（app_type=7），不写入",
    "appid=223850 不是游戏（app_type=6），不写入",
  ],
  clean: [
    { label: "读入", value: 12522 },
    { label: "写入", value: 12407 },
    { label: "非游戏", value: 44, acc: true },
    { label: "没有上架日", value: 71 },
  ],
  etlLog: [
    ["dim_game", 12407, 12407, 0],
    ["dim_game_tag", 141921, 141921, 0],
    ["fact_sales", 11836, 11836, 0],
    ["fact_review_summary", 11836, 11836, 0],
    ["fact_language_summary", 165704, 165704, 0],
    ["fact_price_summary", 11836, 11836, 0],
    ["fact_price_history", 1146131, 1109092, 37039],
    ["fact_players_monthly", 435098, 427568, 7530],
    ["fact_review", 1740618, 1732462, 8156],
  ],
};

let CODE_LINES = {};  // 镜号 → [{no, text, block}]，读源文件得到
let BC = null;        // 动作时刻

// 版面：代码在左，结果在右
// 字号按 FIT_CHARS 个字符一行来定，更长的行在版面右边缘截断，不为一行长代码把整段缩小；
// 但念到时要亮的行（不算行尾注释）必须整行放得下
const CODE_BOX = { x: 96, y: 168, w: 1180, maxH: 780, maxSize: 30 };
const FIT_CHARS = 80;
const RESULT_X = 1360;

async function loadCode() {
  for (const [n, spec] of Object.entries(CODE_SHOTS)) {
    const text = await (await fetch(spec.file)).text();
    const src = text.replace(/\r/g, "").split("\n");
    const isComment = (s) => /^\s*(#|--)/.test(s) || s.trim() === "";
    const lines = [];
    let from = 0;
    spec.blocks.forEach((b, bi) => {
      const start = src.findIndex((s, i) => i >= from && s.includes(b.from));
      if (start < 0) throw new Error(`${spec.file} 里找不到“${b.from}”`);
      let i = start;
      let taken = 0;
      while (taken < b.n && i < src.length) {
        if (!isComment(src[i])) {
          lines.push({ no: i + 1, text: src[i], block: bi });
          taken++;
        }
        i++;
      }
      from = i;
    });
    // 去掉公共缩进
    const indent = Math.min(...lines.map((l) => l.text.match(/^ */)[0].length));
    for (const l of lines) l.text = l.text.slice(indent);
    CODE_LINES[n] = lines;
  }
}
LOADS.push(loadCode());

function prepareCode() {
  BC = {};
  for (const n of Object.keys(CODE_SHOTS).map(Number)) {
    const lines = CODE_LINES[n];
    // 每个 mark 换成念到的时刻和命中的行号下标
    BC[n] = CODE_SHOTS[n].marks.map((m) => {
      const hit = new Set();
      for (const want of m.lines) {
        const text = typeof want === "string" ? want : want.text;
        const found = lines.map((l, i) => [l, i]).filter(([l]) => (typeof want === "string" || l.block === want.b) && (text === ")" ? l.text.trim() === ")" : l.text.includes(text)));
        if (!found.length) throw new Error(`镜 C${n} 的代码里没有“${text}”`);
        for (const [, i] of found) hit.add(i);
      }
      return { at: word(n, m.word), hit };
    });
  }
}

// 一行代码拆成代码和行尾注释两段，注释用浅色
function splitComment(text) {
  const m = text.match(/^(.*?\S)(\s+(?:#|--)\s.*)$/);
  return m ? [m[1], m[2]] : [text, ""];
}

function drawCodePanel(ctx, n, t) {
  const lines = CODE_LINES[n];
  const spec = CODE_SHOTS[n];
  const gaps = spec.blocks.length - 1;
  // 字号：放得下最长的一行，也放得下所有行
  setFont(ctx, FONT.code, 100, 500);
  const charW = ctx.measureText("0").width / 100;
  const gutterChars = 5;
  const widthOf = (text) => [...text].reduce((w, ch) => w + (ch.charCodeAt(0) > 0x2e80 ? 1.7 : 1), 0);
  const litLines = new Set(BC[n].flatMap((m) => [...m.hit]));
  const litChars = Math.max(0, ...[...litLines].map((i) => widthOf(splitComment(lines[i].text)[0])));
  const longest = Math.max(...lines.map((l) => widthOf(l.text)));
  let maxChars = Math.max(litChars, Math.min(FIT_CHARS, longest));
  if (longest - maxChars <= 4) maxChars = longest;  // 只差几个字（比如一个右括号）就整行放下
  const size = Math.min(CODE_BOX.maxSize, CODE_BOX.w / ((maxChars + gutterChars) * charW), CODE_BOX.maxH / ((lines.length + gaps * 0.5) * 1.5));
  const lh = size * 1.5;
  const t0 = s0(n);

  // 文件名
  riseSegs(ctx, [{ text: spec.file, family: FONT.code, size: 22, weight: 500, color: COLOR.dim }], CODE_BOX.x, CODE_BOX.y - 40, ramp(t, t0 + 0.1, t0 + 0.5));
  ctx.fillStyle = COLOR.line;
  const ruleW = CODE_BOX.w * ease.outExpo(ramp(t, t0 + 0.15, t0 + 0.8));
  ctx.fillRect(CODE_BOX.x, CODE_BOX.y - 22, ruleW, 2);

  // 当前亮哪几行；换一组时 0.25 秒过渡
  const marks = BC[n];
  let k = -1;
  for (let i = 0; i < marks.length; i++) if (t >= marks[i].at) k = i;
  const lit = (i, kk) => (kk < 0 ? null : marks[kk].hit.has(i));
  const blend = k >= 0 ? ease.outQuint(ramp(t, marks[k].at, marks[k].at + 0.25)) : 1;

  let y = CODE_BOX.y + size;
  lines.forEach((l, i) => {
    if (i > 0 && l.block !== lines[i - 1].block) {
      // 块之间：行号栏里一个“⋯”
      riseSegs(ctx, [{ text: "⋯", family: FONT.code, size, weight: 500, color: COLOR.dim }], CODE_BOX.x, y - lh * 0.25, ramp(t, t0 + 0.3 + i * 0.025, t0 + 0.7 + i * 0.025));
      y += lh * 0.5;
    }
    const enter = ramp(t, t0 + 0.3 + i * 0.025, t0 + 0.7 + i * 0.025);
    // 透明度：没亮任何行时全亮；亮了一组时，组里的行 1、其余 0.45（再淡投影上就看不清上下文）
    const alphaOf = (kk) => (kk < 0 ? 1 : lit(i, kk) ? 1 : 0.45);
    const alpha = lerp(alphaOf(k - 1 >= -1 ? k - 1 : -1), alphaOf(k), blend);
    const on = lit(i, k);
    const [code, comment] = splitComment(l.text);
    const color = on ? COLOR.acc : COLOR.ink;
    const segs = [
      { text: String(l.no).padStart(4) + " ", family: FONT.code, size, weight: 400, color: on ? COLOR.acc : COLOR.dim },
      { text: code, family: FONT.code, size, weight: on ? 600 : 500, color },
    ];
    if (comment) segs.push({ text: comment, family: FONT.code, size, weight: 400, color: COLOR.dim });
    ctx.save();
    ctx.globalAlpha *= alpha;
    // 太长的行裁在版面右边缘
    ctx.beginPath();
    ctx.rect(CODE_BOX.x - 10, y - lh, CODE_BOX.w + 20, lh * 1.4);
    ctx.clip();
    riseSegs(ctx, segs, CODE_BOX.x, y, enter);
    ctx.restore();
    // 亮着的行，行号左边一道朱红竖条
    if (on) {
      ctx.fillStyle = COLOR.acc;
      ctx.fillRect(CODE_BOX.x - 22, y - size * 0.95, 4, lh * 0.95 * blend);
    }
    y += lh;
  });
}

// ---------- 右边的结果 ----------

function resultTitle(ctx, text, y, enter) {
  riseSegs(ctx, [cjk(text, 26, COLOR.dim, 500)], RESULT_X, y, enter);
}

// C1：重试前等待的秒数，一根比一根长；最后一行“4xx 放弃”
function drawRetry(ctx, t) {
  const at = word(1, "逐次加倍");
  const first = word(1, "二、四");
  resultTitle(ctx, "重试前等待", 330, ramp(t, first - 0.3, first + 0.1));
  CODE_FACTS.retries.forEach((s, i) => {
    const y = 400 + i * 84;
    const p = ramp(t, first + i * 0.35, first + i * 0.35 + 0.6);
    riseSegs(ctx, [cjk(`第 ${i + 1} 次`, 22, COLOR.dim)], RESULT_X, y + 8, p);
    const w = s * 17 * ease.outExpo(p);
    ctx.fillStyle = i === 3 && t >= at ? COLOR.acc : COLOR.ink;
    if (p > 0) ctx.fillRect(RESULT_X + 100, y - 22, w, 34);
    riseSegs(ctx, [num(String(s), 32), cjk(" 秒", 22, COLOR.dim)], RESULT_X + 112 + s * 17, y + 8, ramp(t, first + i * 0.35 + 0.3, first + i * 0.35 + 0.7));
  });
  const give = word(1, "直接放弃");
  riseSegs(ctx, [num("4xx", 32, COLOR.acc), cjk("  放弃", 24, COLOR.acc)], RESULT_X, 790, ramp(t, give, give + 0.4));
}

// C2：三行真实日志，然后汇总的四个数从 0 滚上去
function drawCleanLog(ctx, t) {
  const logAt = word(2, "记一行日志");
  resultTitle(ctx, "games.log", 300, ramp(t, logAt - 0.2, logAt + 0.2));
  CODE_FACTS.cleanLog.forEach((line, i) => {
    riseSegs(ctx, [{ text: line, family: FONT.code, size: 21, weight: 500, color: COLOR.ink }], RESULT_X, 350 + i * 42, ramp(t, logAt + i * 0.2, logAt + i * 0.2 + 0.4));
  });
  const sum = word(2, "最后汇总");
  CODE_FACTS.clean.forEach((c, i) => {
    const y = 560 + i * 76;
    const p = ramp(t, sum + 0.3 + i * 0.2, sum + 1.6 + i * 0.2);
    riseSegs(ctx, [num(rolled(c.value, p), 44, c.acc ? COLOR.acc : COLOR.ink)], RESULT_X, y, ramp(t, sum + i * 0.2, sum + 0.4 + i * 0.2));
    riseSegs(ctx, [cjk(c.label, 24, c.acc ? COLOR.acc : COLOR.dim)], RESULT_X + 200, y, ramp(t, sum + 0.1 + i * 0.2, sum + 0.5 + i * 0.2));
  });
}

// C3：dim_game ← fact_sales ← 汇总表，外键箭头
function drawSchemaKeys(ctx, t) {
  const pk = word(3, "主键");
  const uq = word(3, "只能有一行");
  const fk = word(3, "维度表");
  const ref = word(3, "引用中心表");
  const box = (name, y, at, acc, tag) => {
    const p = ramp(t, at, at + 0.5);
    growBox(ctx, RESULT_X, y, 420, 76, p, { color: acc ? COLOR.acc : COLOR.ink, width: acc ? 3 : 2 });
    riseSegs(ctx, [{ text: name, family: FONT.code, size: 26, weight: 600, color: acc ? COLOR.acc : COLOR.ink }], RESULT_X + 24, y + 48, ramp(t, at + 0.15, at + 0.55));
    if (tag) riseSegs(ctx, [{ text: tag, family: FONT.code, size: 18, weight: 500, color: COLOR.dim }], RESULT_X + 400, y + 46, ramp(t, at + 0.3, at + 0.7), 0, "right");
  };
  box("dim_game", 230, fk, false, "PK appid");
  box("fact_sales", 470, pk, true, "PK sample_id");
  riseSegs(ctx, [{ text: "UNIQUE (appid, cutoff_date)", family: FONT.code, size: 18, weight: 500, color: COLOR.acc }], RESULT_X + 60, 586, ramp(t, uq, uq + 0.4));
  // fact_sales → dim_game 的外键
  growArrow(ctx, [[RESULT_X + 210, 470], [RESULT_X + 210, 306]], ramp(t, fk + 0.3, fk + 0.9), { color: COLOR.ink });
  riseSegs(ctx, [{ text: "FK appid", family: FONT.code, size: 18, weight: 500, color: COLOR.dim }], RESULT_X + 226, 396, ramp(t, fk + 0.6, fk + 1.0));
  // 汇总表排在下面，各自指向 fact_sales
  const subs = ["fact_review_summary", "fact_language_summary", "fact_price_summary", "fact_estimate"];
  subs.forEach((name, i) => {
    const y = 680 + i * 40;
    riseSegs(ctx, [{ text: name, family: FONT.code, size: 20, weight: 500, color: COLOR.ink }], RESULT_X + 60, y + 6, ramp(t, ref + i * 0.12, ref + 0.4 + i * 0.12));
  });
  const p = ramp(t, ref + 0.5, ref + 1.1);
  growLine(ctx, [[RESULT_X + 30, 668], [RESULT_X + 30, 808]], ease.outQuint(p), { color: COLOR.ink, width: 2 });
  growArrow(ctx, [[RESULT_X + 30, 668], [RESULT_X + 30, 560]], ramp(t, ref + 0.8, ref + 1.4), { color: COLOR.ink });
}

// C4：etl_log 最近一次全量装载，逐行出读、写、丢，最后合计
function drawEtlLog(ctx, t) {
  const at = word(4, "etl_log");
  const total = word(4, "三百六十余万");
  const cols = [RESULT_X + 330, RESULT_X + 440, RESULT_X + 520];
  const head = ramp(t, at - 0.2, at + 0.2);
  riseSegs(ctx, [{ text: "etl_log", family: FONT.code, size: 26, weight: 600, color: COLOR.acc }], RESULT_X, 240, head);
  ["读", "写", "丢"].forEach((h, i) => riseSegs(ctx, [cjk(h, 20, COLOR.dim)], cols[i], 290, head, 0, "right"));
  const fmt = (v) => v.toLocaleString("en-US");
  CODE_FACTS.etlLog.forEach((row, i) => {
    const y = 336 + i * 44;
    const p = ramp(t, at + 0.2 + i * 0.12, at + 0.6 + i * 0.12);
    riseSegs(ctx, [{ text: row[0], family: FONT.code, size: 17, weight: 500, color: COLOR.ink }], RESULT_X, y, p);
    row.slice(1).forEach((v, j) => {
      const color = j === 2 && v > 0 ? COLOR.acc : j === 2 ? COLOR.dim : COLOR.ink;
      riseSegs(ctx, [{ text: fmt(v), family: FONT.code, size: 17, weight: 500, color }], cols[j], y, p, 0, "right");
    });
  });
  const sum = CODE_FACTS.etlLog.reduce((s, r) => s + r[2], 0);
  ctx.fillStyle = COLOR.line;
  ctx.fillRect(RESULT_X, 336 + 9 * 44 - 22, 530 * ease.outExpo(ramp(t, total - 0.3, total + 0.3)), 2);
  const p = ramp(t, total, total + 1.2);
  riseSegs(ctx, [cjk("合计  ", 24, COLOR.dim), num(Number(rolled(sum, p)).toLocaleString("en-US"), 40, COLOR.acc), cjk(" 行", 24, COLOR.dim)], RESULT_X, 336 + 9 * 44 + 40, ramp(t, total - 0.1, total + 0.3));
}

const RESULTS = { 1: drawRetry, 2: drawCleanLog, 3: drawSchemaKeys, 4: drawEtlLog };

function drawCode(ctx, chart, t) {
  const n = currentShot(t).n;
  drawCodePanel(ctx, n, t);
  RESULTS[n](ctx, t);
}

PARTS.push({ first: 1, last: 4, prepare: prepareCode, draw: drawCode });
