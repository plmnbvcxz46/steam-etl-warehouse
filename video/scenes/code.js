// 代码镜（script.md 里标“代码”的镜）：左边是仓库里的真实代码，念到哪句，对应的行变朱红、其余行压淡；
// 右边是这段代码的运行结果。代码在录制时从源文件读：按开头那行的文字找位置，源码改了重录就跟着变。
//
// blocks：每块从包含 from 的那一行起取 n 行（整行注释、空行和文档字符串不显示、也不算进 n），块与块之间空半行、行号栏画“⋯”；
//   块带 file 时从那个文件读（后面的块接着用它），块前面写上文件名。同一个文件里从上一块之后往下找，找不到再从头找
// marks：念到 word 时，包含 text 的行变朱红；{ b, text } 只在第 b 块里找（同样的文字出现在几块里时用）
// codeW：代码占多宽（右边要放截图时窄一些）

const CODE_SHOTS = {
  "2-2": {
    file: "src/etl/crawler/http.py",
    blocks: [
      { from: "TIMEOUT = 15", n: 3 },
      { from: "my_slot = max(now, last_slot + min_interval)", n: 2 },
      { from: "for attempt in range(MAX_RETRIES", n: 5 },
      { from: "elif resp.status_code == 429", n: 7 },
      { from: "if attempt == MAX_RETRIES", n: 4 },
    ],
    marks: [
      { word: "单独限速", lines: ["my_slot = max(now, last_slot + min_interval)", "_next_slot[host] = my_slot", "_wait_for_turn(url, min_interval)"] },
      { word: "十五秒", lines: ["TIMEOUT = 15", "timeout=TIMEOUT"] },
      { word: "限流", lines: ["elif resp.status_code == 429", "status = resp.status_code"] },
      { word: "加倍", lines: ["BACKOFF_BASE = 2", "delay = BACKOFF_BASE"] },
      { word: "最多重试四次", lines: ["MAX_RETRIES = 4", "if attempt == MAX_RETRIES", "重试 {MAX_RETRIES} 次仍失败"] },
      { word: "直接放弃", lines: [{ b: 3, text: "else:" }, { b: 3, text: "raise CrawlError(" }, "resp.status_code, f", { b: 3, text: ")" }] },
    ],
  },
  "2-5": {
    file: "src/etl/crawler/crawl_log.py",
    blocks: [
      { from: "CREATE TABLE IF NOT EXISTS raw_crawl_log", n: 7 },
      { from: 'PARSE_ERROR = "parse_error"', n: 2 },
      { from: "def record(", n: 6 },
      { from: "def done_keys(", n: 5 },
      { file: "src/etl/crawler/sources/review_counts.py", from: 'return f"{appid}|{cutoff_date}|{query}"', n: 1 },
      { file: "src/etl/crawler/sources/reviews.py", from: 'return f"{appid}|{cutoff_date}|{window}"', n: 1 },
    ],
    marks: [
      { word: "记一行", lines: ["def record(", "INSERT OR REPLACE INTO raw_crawl_log"] },
      { word: "数据源加请求键", lines: ["PRIMARY KEY (source, request_key)"] },
      { word: "游戏编号", lines: ["request_key TEXT NOT NULL"] },
      { word: "截止日和口径", lines: ['f"{appid}|{cutoff_date}|{query}"'] },
      { word: "截止日和段号", lines: ['f"{appid}|{cutoff_date}|{window}"'] },
      { word: "有结果", lines: ["DONE_STATUSES = (", "def done_keys(", "return {key for key"] },
      { word: "下次重试", lines: ['PARSE_ERROR = "parse_error"'] },
    ],
  },
  "2-6": {
    file: "src/etl/pipeline/games.py",
    blocks: [
      { from: "for game_id, name, app_type, release_ts", n: 12 },
      { from: 'rewrite_table(conn, "cleaned_games"', n: 3 },
      { file: "src/etl/pipeline/review_counts.py", from: "def merge_queries(", n: 4 },
      { from: "row = merge_queries(game_id", n: 4 },
    ],
    marks: [
      { word: "检查类型", lines: ["if app_type != APP_TYPE_GAME", "不是游戏（app_type", "not_game_count += 1"] },
      { word: "最早的", lines: ["chosen_ts, source = pick_release("] },
      { word: "一个都没有就不写入", lines: ["if chosen_ts is None", "没有上架时刻也没有评测", "no_release_count += 1"] },
      { word: "十五个口径", lines: ["def merge_queries(", "if set(counts) != EXPECTED_QUERIES"] },
      { word: "直接报错", lines: ["raise ValueError("] },
      { word: "无从算起", lines: ['if row["total_reviews"] == 0', "zero_review_count += 1"] },
      { word: "记日志", lines: ["不是游戏（app_type", "没有上架时刻也没有评测"] },
      { word: "去掉多少", lines: ['"raw_store_items 共'] },
    ],
  },
  "2-8": {
    file: "src/etl/pipeline/samples/build.py",
    blocks: [
      { from: "def select_train(", n: 1 },
      { from: "SELECT a.appid, r.cutoff_date", n: 7 },
    ],
    marks: [
      { word: "2018 年的玩家数", lines: ["FROM raw_ars_players_2018 a"] },
      { word: "是游戏", lines: ["JOIN cleaned_games g"] },
      { word: "评测数大于零", lines: ["JOIN cleaned_review_counts r"] },
      { word: "已上架", lines: ["WHERE g.release_date < r.cutoff_date"] },
      { word: "表连接", lines: ["FROM raw_ars_players_2018 a", "JOIN cleaned_games g", "JOIN cleaned_review_counts r"] },
      { word: "筛选条件", lines: ["WHERE g.release_date < r.cutoff_date"] },
    ],
  },
  "2-9": {
    file: "src/etl/pipeline/samples/price_features.py",
    blocks: [
      { from: "chosen = first_with_regular(candidates, {previous_regular})", n: 4 },
      { from: "if (", n: 6 },
      { from: "def segments_before_cutoff(", n: 7 },
      { from: "if cut > 0 and days > MAX_DISCOUNT_DAYS", n: 4 },
      { from: "features = {", n: 7 },
    ],
    marks: [
      { word: "接得上的那条", lines: ["chosen = first_with_regular(candidates, {previous_regular})", "chosen = first_with_regular(candidates, next_regulars)"] },
      { word: "截止日之前", lines: ["def segments_before_cutoff(", "if started_at >= cutoff_moment", "end = min(ended_at, cutoff_moment)"] },
      { word: "最多算三十天", lines: ["if cut > 0 and days > MAX_DISCOUNT_DAYS", "discount_days = MAX_DISCOUNT_DAYS"] },
      { word: "记错的一截", lines: ["and runs[i - 1][2] == runs[i + 1][2]", "and days_between(started_at, ended_at) <= MAX_SPIKE_DAYS", "return runs[i - 1][2], runs[i]"] },
      { word: "改过价就不改", lines: ["and runs[i - 1][2] == runs[i + 1][2]"] },
      { word: "五个价格特征", lines: ['"price_at_cutoff_usd": price_at_cutoff', '"avg_price_usd": paid / total_days', 'features[f"frac_time_cut{level}"]'] },
    ],
  },
  "2-10": {
    file: "src/etl/crawler/sources/reviews.py",
    blocks: [
      { from: "edges = []", n: 10 },
      { file: "src/etl/pipeline/samples/playtime_features.py", from: "def weighted_median(", n: 8 },
      { from: "weights.append(window_totals", n: 1 },
    ],
    marks: [
      { word: "均分五段", lines: ["for i in range(WINDOW_COUNT + 1)", "edges.append(start + (end - start) * i // WINDOW_COUNT)", "window_start = 1"] },
      { word: "按段加权", lines: ["weights.append(window_totals[window] / count_by_window[window])"] },
      { word: "权重过半", lines: ["half = sum(weights) / 2", "if cumulative >= half"] },
    ],
  },
  "4-3": {
    file: "src/etl/warehouse/sql/01_tables.sql",
    blocks: [{ from: "CREATE TABLE IF NOT EXISTS fact_sales", n: 13 }],
    marks: [
      { word: "主键", lines: ["PRIMARY KEY (sample_id)", "sample_id      VARCHAR"] },
      { word: "只能有一行", lines: ["UNIQUE KEY uk_game_cutoff"] },
      { word: "维度表", lines: ["FOREIGN KEY (appid) REFERENCES dim_game"] },
      { word: "引用中心表", lines: ["PRIMARY KEY (sample_id)"] },
    ],
  },
  "4-4": {
    file: "src/etl/warehouse/load.py",
    blocks: [
      { from: "return pymysql.connect(", n: 1 },
      { from: 'database=env["MYSQL_DATABASE"]', n: 3 },
      { from: "def keep_known(", n: 6 },
      { from: "def load_table(", n: 16 },
    ],
    marks: [
      { word: "PyMySQL", lines: ["return pymysql.connect("] },
      { word: "关闭自动提交", lines: ["autocommit=False"] },
      { word: "外键对不上", lines: ["def keep_known(", "if key(row) in known", "dropped[reason] += 1"] },
      { word: "读入行数", lines: ["assert read == written"] },
      { word: "才提交", lines: ["my.commit()"] },
      { word: "整表回滚", lines: ["my.rollback()", { b: 3, text: "raise" }] },
      { word: "etl_log", lines: ["write_log(my, table"] },
    ],
  },
  "4-5": {
    file: "src/etl/warehouse/sql/02_views.sql",
    blocks: [{ from: "CREATE OR REPLACE VIEW v_market", n: 24 }],
    marks: [
      { word: "按截止日", lines: ["ROW_NUMBER() OVER (PARTITION BY appid", "ORDER BY cutoff_date DESC) AS rn"] },
      { word: "最新的一行", lines: ["WHERE rn = 1"] },
      { word: "估计值", lines: ["SELECT s.*, estimate AS sales"] },
      { word: "六个销量档", lines: ["CASE WHEN sales < 10000", "ELT(sales_tier_no"] },
    ],
  },
  "4-9": {
    file: "src/etl/warehouse/sql/02_views.sql", codeW: 860,
    blocks: [
      { from: "CREATE OR REPLACE VIEW v_discount", n: 3 },
      { from: "LAG(h.cut, 1, 0) OVER", n: 2 },
      { from: "per_game AS (", n: 5 },
      { from: "CASE WHEN d.discounts_per_year < 2", n: 4 },
    ],
    marks: [
      { word: "相邻两段", lines: ["LAG(h.cut, 1, 0) OVER (PARTITION BY m.appid", "ORDER BY h.started_at) AS prev_cut"] },
      { word: "记一次", lines: ["SUM(cut > 0 AND prev_cut = 0)"] },
      { word: "一年打几次", lines: ["/ GREATEST(DATEDIFF", "AS discounts_per_year", "CASE WHEN d.discounts_per_year < 2", "ELSE 4 END AS freq_tier_no"] },
    ],
    board: { i: 3, lit: "不到两次", marks: [{ word: "降 51% 到 75%", mark: { x: 978, y: 357, w: 292, h: 65 } }] },
    notes: [["不到两次", "不到 2 次", "3097"], ["八次以上", "8 次以上", "4 万"], ["降 51% 到 75%", "4–8 次、降 51–75%", "3.2 万"]],
  },
  "4-10": {
    file: "src/etl/warehouse/sql/02_views.sql", codeW: 860,
    blocks: [{ from: "CREATE OR REPLACE VIEW v_season", n: 14 }],
    marks: [
      { word: "满两年", lines: ["WHERE g.release_date < MAKEDATE"] },
      { word: "加起来", lines: ["SUM(p.avg_players)"] },
      { word: "当年的月平均", lines: ["players / AVG(players) OVER (PARTITION BY yr)"] },
    ],
    board: { i: 4, lit: "当年的月平均", marks: [{ word: "九、十月", mark: { x: 1118, y: 100, w: 196, h: 500 } }] },
    notes: [["九、十月", "9、10 月", "2.8 万"], ["六月只有", "6 月", "1.4 万"], ["在线玩家最少", "在线", "−6%"]],
  },
  "4-11": {
    file: "src/etl/warehouse/sql/02_views.sql", codeW: 860,
    blocks: [{ from: "CREATE OR REPLACE VIEW v_playtime", n: 17 }],
    marks: [
      { word: "编号", lines: ["ROW_NUMBER() OVER (PARTITION BY m.appid", "ORDER BY f.playtime_at_review_min) AS rn", "COUNT(*) OVER (PARTITION BY m.appid) AS review_n"] },
      { word: "正中间", lines: ["WHERE rn IN (FLOOR((review_n + 1) / 2), CEIL((review_n + 1) / 2))", "AVG(hrs) AS playtime_hrs"] },
    ],
    board: { i: 5, lit: "玩得越久", marks: [{ word: "135 万", mark: { cx: 1475, cy: 112, r: 62 } }] },
    notes: [["不到一小时", "不到 1 小时", "4112"], ["135 万", "50 小时以上", "135 万"], ["相差三百多倍", "", "8262 款"]],
  },
  "4-12": {
    file: "src/etl/warehouse/sql/02_views.sql", codeW: 860,
    blocks: [{ from: "CREATE OR REPLACE VIEW v_language", n: 17 }],
    marks: [
      { word: "拆开", lines: ["m.sales * l.share AS lang_sales"] },
      { word: "全市场的占比", lines: ["SELECT lang_code, SUM(lang_sales) / SUM(sales) AS market_share"] },
      { word: "偏好倍数", lines: ["SELECT g.appid, g.sales, g.lang_name, g.lang_sales, k.market_share"] },
    ],
    board: { i: 6, lit: "偏好倍数", marks: [{ word: "1.7 倍", mark: { x: 862, y: 306, w: 120, h: 59 } }] },
    notes: [["英语占了", "英语", "51.2%"], ["1.7 倍", "经营 德语", "1.7 倍"], ["偏爱赛车", "赛车 法语、土耳其语", "1.5 倍"]],
  },
  "5-2": {
    file: "src/web/app.py",
    blocks: [
      { from: "def search(", n: 1 },
      { from: 'appid = int(q) if q.isdigit() else -1', n: 7 },
      { from: 'if request.args.get("steam") and appid < 0', n: 2 },
      { from: "resp = requests.get(STEAM_SEARCH", n: 1 },
    ],
    marks: [
      { word: "模糊查询", lines: ['"SELECT g.appid, g.name FROM dim_game g"', '" WHERE g.appid = %s OR g.name LIKE %s"', '" ORDER BY g.appid = %s DESC'] },
      { word: "Steam 商店", lines: ["steam_search(q) if a not in seen", '"l": "schinese"'] },
      { word: "appid", lines: ["appid = int(q) if q.isdigit() else -1", "and appid < 0"] },
    ],
  },
};

// 右边结果用的数，都是查实过的：
//   2-6 是 data/logs 里 2026-11-28 全量清洗的汇总日志；4-4 是 MySQL etl_log 里 2026-11-27 那次全量装载的 9 行；
//   2-9、2-10 的数是 2026-11-29 数 steam.db 得到的；5-2 的候选是 2026-11-30 搜“Obscur”得到的
const CODE_FACTS = {
  retries: [2, 4, 8, 16],
  cleanRows: [
    { from: "商店信息", a: 12523, to: "游戏", b: 12408, drops: ["−44 非游戏", "−71 没有上架日"], key: "检查类型" },
    { from: "评测计数", a: 12575, to: "", b: 11896, drops: ["15 行 → 1 行", "−679 评测为 0"], key: "十五个口径" },
    { from: "价格", a: 1146139, to: "", b: 1146139, tag: "切段" },
    { from: "在线人数", a: 435112, to: "", b: 435112, tag: "换算小时" },
    { from: "销量真值", a: 118, to: "", b: 118, tag: "合并" },
  ],
  cleanLog: [
    "raw_store_items 共 12523 行：写入 12408，不是游戏 44，没有上架日 71",
    "raw_review_counts 共 12575 款：写入 11896，评测数为 0 的 679",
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
  arkWindows: [140596, 10015, 5824, 3421, 4613],
  obscurDw: ["Camera Obscura", "Obscure", "Obscure II (Obscure: The Aftermath)", "Metropolis: Lux Obscura", "N.E.R.O.: Nothing Ever Remains Obscure", "Obscure - Challenge Your Mind™"],
  obscurSteam: ["光与影：33号远征队", "光与影：33号远征队 豪华升级版", "光与影：33号远征队 - 原声音乐", "光与影：33号远征队 - 维尔索的草稿"],
};

let CODE_LINES = {};  // 镜号 → [{no, text, block, file}]，读源文件得到
let BC = null;        // 动作时刻

// 版面：代码在左，结果在右
// 字号按 FIT_CHARS 个字符一行来定，更长的行在版面右边缘截断，不为一行长代码把整段缩小；
// 念到时要亮的行（不算行尾注释）尽量整行放得下
const CODE_BOX = { x: 96, y: 168, w: 1180, maxH: 800, maxSize: 30 };
const FIT_CHARS = 80;
const MAX_LIT_CHARS = 96;
const RX = 1360;  // 右边结果的左边缘

// 不显示的行：整行注释、空行；Python 的文档字符串整段跳过（赋给变量的多行字符串照常显示，比如建表语句）
function visibleLines(src) {
  const keep = [];
  let inDoc = false;
  let inString = false;  // 赋给变量的多行字符串里
  for (let i = 0; i < src.length; i++) {
    const s = src[i].trim();
    const quotes = (s.match(/"""/g) || []).length;
    if (inDoc) {
      if (quotes) inDoc = false;
      continue;
    }
    if (inString) {
      if (quotes) inString = false;
      if (s !== '"""') keep.push(i);
      continue;
    }
    if (quotes === 1 && !s.startsWith('"""')) {
      inString = true;
      keep.push(i);
      continue;
    }
    if (s.startsWith('"""')) {
      if (quotes === 1) inDoc = true;
      continue;
    }
    if (s === "" || /^(#|--)/.test(s)) continue;
    keep.push(i);
  }
  return keep;
}

async function loadCode() {
  const files = {};
  const read = async (file) => (files[file] ??= (await (await fetch(file)).text()).replace(/\r/g, "").split("\n"));
  for (const [id, spec] of Object.entries(CODE_SHOTS)) {
    const lines = [];
    let pos = {};
    let file = spec.file;
    for (const [bi, b] of spec.blocks.entries()) {
      const prevFile = file;
      file = b.file ?? file;
      const src = await read(file);
      const shown = visibleLines(src);
      let k = shown.findIndex((i) => i >= (pos[file] ?? 0) && src[i].includes(b.from));
      if (k < 0) k = shown.findIndex((i) => src[i].includes(b.from));
      if (k < 0) throw new Error(`${file} 里找不到“${b.from}”`);
      const taken = shown.slice(k, k + b.n);
      for (const i of taken) lines.push({ no: i + 1, text: src[i], block: bi, file: file !== prevFile ? file : null });
      pos[file] = taken[taken.length - 1] + 1;
    }
    // 去掉公共缩进
    const indent = Math.min(...lines.map((l) => l.text.match(/^ */)[0].length));
    for (const l of lines) l.text = l.text.slice(indent);
    CODE_LINES[id] = lines;
  }
}
LOADS.push(loadCode());

function prepareCode() {
  BC = {};
  for (const id of Object.keys(CODE_SHOTS)) {
    const lines = CODE_LINES[id];
    // 每个 mark 换成念到的时刻和命中的行号下标
    BC[id] = CODE_SHOTS[id].marks.map((m) => {
      const hit = new Set();
      for (const want of m.lines) {
        const text = typeof want === "string" ? want : want.text;
        const exact = text === ")" || text === "raise" || text === "else:";
        const found = lines.map((l, i) => [l, i]).filter(([l]) => (typeof want === "string" || l.block === want.b) && (exact ? l.text.trim() === text : l.text.includes(text)));
        if (!found.length) throw new Error(`镜 ${id} 的代码里没有“${text}”`);
        for (const [, i] of found) hit.add(i);
      }
      return { at: word(id, m.word), hit };
    });
  }
}

// 一行代码拆成代码和行尾注释两段，注释用浅色
function splitComment(text) {
  const m = text.match(/^(.*?\S)(\s+(?:#|--)\s.*)$/);
  return m ? [m[1], m[2]] : [text, ""];
}

function drawCodePanel(ctx, id, t) {
  const lines = CODE_LINES[id];
  const spec = CODE_SHOTS[id];
  const boxW = spec.codeW ?? CODE_BOX.w;
  const gaps = lines.filter((l, i) => i > 0 && l.block !== lines[i - 1].block).map((l) => (l.file ? 1.2 : 0.5)).reduce((a, b) => a + b, 0);
  // 字号：放得下要亮的最长一行，也放得下所有行
  setFont(ctx, FONT.code, 100, 500);
  const charW = ctx.measureText("0").width / 100;
  const gutterChars = 5;
  const widthOf = (text) => [...text].reduce((w, ch) => w + (ch.charCodeAt(0) > 0x2e80 ? 1.7 : 1), 0);
  const litLines = new Set(BC[id].flatMap((m) => [...m.hit]));
  // 要亮的行整行放得下，但最多按 MAX_LIT_CHARS 个字符算：更长的（多是带长日志文字的一行）裁掉尾巴，不为它把整段缩得看不清
  const litChars = Math.min(MAX_LIT_CHARS, Math.max(0, ...[...litLines].map((i) => widthOf(splitComment(lines[i].text)[0]))));
  const longest = Math.max(...lines.map((l) => widthOf(l.text)));
  let maxChars = Math.max(litChars, Math.min(FIT_CHARS, longest));
  if (longest - maxChars <= 4) maxChars = longest;  // 只差几个字（比如一个右括号）就整行放下
  const size = Math.min(CODE_BOX.maxSize, boxW / ((maxChars + gutterChars) * charW), CODE_BOX.maxH / ((lines.length + gaps) * 1.5));
  const lh = size * 1.5;
  const t0 = s0(id);

  // 文件名
  riseSegs(ctx, [{ text: spec.file, family: FONT.code, size: 22, weight: 500, color: COLOR.dim }], CODE_BOX.x, CODE_BOX.y - 40, ramp(t, t0 + 0.1, t0 + 0.5));
  ctx.fillStyle = COLOR.line;
  ctx.fillRect(CODE_BOX.x, CODE_BOX.y - 22, boxW * ease.outExpo(ramp(t, t0 + 0.15, t0 + 0.8)), 2);

  // 当前亮哪几行；换一组时 0.25 秒过渡
  const marks = BC[id];
  let k = -1;
  for (let i = 0; i < marks.length; i++) if (t >= marks[i].at) k = i;
  const lit = (i, kk) => (kk < 0 ? null : marks[kk].hit.has(i));
  const blend = k >= 0 ? ease.outQuint(ramp(t, marks[k].at, marks[k].at + 0.25)) : 1;

  let y = CODE_BOX.y + size;
  lines.forEach((l, i) => {
    const enter = ramp(t, t0 + 0.3 + i * 0.025, t0 + 0.7 + i * 0.025);
    if (i > 0 && l.block !== lines[i - 1].block) {
      if (l.file) {
        // 换了文件：写上文件名
        y += lh * 0.2;
        riseSegs(ctx, [{ text: l.file, family: FONT.code, size: Math.min(20, size * 0.9), weight: 500, color: COLOR.dim }], CODE_BOX.x, y, enter);
        y += lh;
      } else {
        // 块之间：行号栏里一个“⋯”
        riseSegs(ctx, [{ text: "⋯", family: FONT.code, size, weight: 500, color: COLOR.dim }], CODE_BOX.x, y - lh * 0.25, enter);
        y += lh * 0.5;
      }
    }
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
    ctx.rect(CODE_BOX.x - 10, y - lh, boxW + 20, lh * 1.4);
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

const codeMono = (text, size, color = COLOR.ink, weight = 500) => ({ text, family: FONT.code, size, weight, color });
const up = (t, at, d = 0.4) => ramp(t, at, at + d);

// 2-2：请求轨道、重试前等待
function drawRate(ctx, t) {
  const id = "2-2";
  const one = word(id, "单独限速");
  const four = word(id, "四个线程");
  const hour = word(id, "一小时");
  const lanesY = 300;
  riseSegs(ctx, [cjk("请求", 22, COLOR.dim)], RX, lanesY - 40, up(t, one - 0.2));
  // 一条轨道：请求按固定间隔一格一格排开；四个线程时并成四条，格子交错
  const merge = ease.inOutCubic(ramp(t, four, four + 0.6));
  for (let lane = 0; lane < 4; lane++) {
    const y = lanesY + lane * 46 * merge;
    if (lane > 0 && merge <= 0) continue;
    growLine(ctx, [[RX, y + 30], [RX + 480, y + 30]], lane === 0 ? ease.outQuint(up(t, one, 0.6)) : merge, { color: COLOR.line, width: 2 });
    for (let j = 0; j < 16; j++) {
      const slot = lane === 0 ? lerp(j * 4, j * 4, merge) : j * 4 + lane;
      const at = lane === 0 ? one + 0.2 + j * 0.12 : four + 0.3 + j * 0.05;
      const p = ease.outQuint(up(t, at, 0.3));
      if (p <= 0) continue;
      ctx.fillStyle = COLOR.ink;
      ctx.globalAlpha = 0.8 * p;
      ctx.fillRect(RX + slot * 7.5, y + 30 - 24 * p, 6, 24 * p);
      ctx.globalAlpha = 1;
    }
  }
  riseSegs(ctx, [cjk("合计 ", 22, COLOR.dim), num("4", 34), cjk(" 次/秒", 22, COLOR.dim)], RX + 480, lanesY - 40, up(t, four + 0.4), up(t, hour - 0.2), "right");
  riseSegs(ctx, [cjk("约 ", 22, COLOR.dim), num("1", 34, COLOR.acc), cjk(" 小时", 22, COLOR.acc)], RX + 480, lanesY - 40, up(t, hour), 0, "right");
  // 限流：一格变红；加倍：后面依次长出四根等待的条
  const limit = word(id, "限流");
  const twice = word(id, "加倍");
  const ry = 600;
  riseSegs(ctx, [cjk("重试前等待", 22, COLOR.dim)], RX, ry, up(t, twice - 0.3));
  const red = ease.outQuint(up(t, limit, 0.3));
  if (red > 0) {
    ctx.fillStyle = COLOR.acc;
    ctx.fillRect(RX, ry + 30, 24, 24 * red);
    riseSegs(ctx, [codeMono("429 / 5xx", 18, COLOR.acc)], RX + 36, ry + 50, red);
  }
  CODE_FACTS.retries.forEach((s, i) => {
    const y = ry + 100 + i * 54;
    const p = up(t, twice + i * 0.35, 0.6);
    if (p <= 0) return;
    ctx.fillStyle = COLOR.ink;
    ctx.fillRect(RX, y - 20, s * 18 * ease.outExpo(p), 26);
    riseSegs(ctx, [num(String(s), 28), cjk(" 秒", 20, COLOR.dim)], RX + s * 18 + 14, y + 4, up(t, twice + i * 0.35 + 0.3));
  });
  const give = word(id, "直接放弃");
  riseSegs(ctx, [num("4xx", 32, COLOR.acc), cjk("  放弃", 24, COLOR.acc)], RX, 950, up(t, give));
}

// 2-5：请求键，拿 Stardew Valley 举例
function drawKeys(ctx, t) {
  const id = "2-5";
  const pk = word(id, "数据源加请求键");
  riseSegs(ctx, [cjk("主键：数据源 + 请求键", 24, COLOR.acc)], RX, 250, up(t, pk));
  const game = word(id, "游戏编号");
  riseSegs(ctx, [cjk("Stardew Valley", 22, COLOR.dim)], RX, 320, up(t, game - 0.2));
  riseSegs(ctx, [codeMono("413150", 26, COLOR.ink, 600)], RX, 372, up(t, game));
  riseSegs(ctx, [cjk("商店信息、ITAD、在线人数", 20, COLOR.dim)], RX, 408, up(t, game + 0.2));
  // 一段一段拼出来
  const keyRow = (parts, at, y, tail) => {
    let x = RX;
    parts.forEach((p, i) => {
      const w = riseSegs(ctx, [codeMono(p, 22, i === parts.length - 1 ? COLOR.acc : COLOR.ink, 600)], x, y, up(t, at + i * 0.3));
      setFont(ctx, FONT.code, 22, 600);
      x += ctx.measureText(p).width;
    });
    riseSegs(ctx, [cjk(tail, 20, COLOR.dim)], RX, y + 36, up(t, at + 0.9));
  };
  keyRow(["413150", "|2018-07-01", "|lang:schinese"], word(id, "截止日和口径"), 490, "× 15 口径");
  keyRow(["413150", "|2018-07-01", "|3"], word(id, "截止日和段号"), 610, "× 5 段");
  const many = word(id, "几十个请求");
  riseSegs(ctx, numUnit(rolled(64, up(t, many, 1.0)), "次", 56, COLOR.acc), RX, 750, up(t, many));
  const done = word(id, "有结果");
  const retry = word(id, "下次重试");
  const tag = (text, at, y, color) => {
    const p = up(t, at, 0.5);
    growBox(ctx, RX, y - 34, 480, 50, p, { color, width: 2 });
    riseSegs(ctx, [cjk(text, 20, color)], RX + 16, y, up(t, at + 0.1));
  };
  tag("跳过：200、未收录、空结果", done, 850, COLOR.ink);
  tag("重试：超时、断线、parse_error", retry, 920, COLOR.acc);
}

// 2-6：五张表 raw → cleaned 的行数
function drawCleanRows(ctx, t) {
  const id = "2-6";
  const start = word(id, "直接可用的表");
  const two = word(id, "两张会删行");
  const keep = word(id, "不删行");
  CODE_FACTS.cleanRows.forEach((r, i) => {
    const y = 270 + i * 112;
    const at = start + i * 0.2;
    const red = i < 2 && t >= two;
    const color = red ? COLOR.acc : COLOR.ink;
    riseSegs(ctx, [cjk(r.from + " ", 22, COLOR.dim), num(String(r.a), 26, COLOR.ink, 500), cjk("  →  ", 22, COLOR.dim), cjk(r.to ? r.to + " " : "", 22, color), num(String(r.b), 26, color)], RX, y, up(t, at));
    if (r.drops) {
      const at1 = r.key === "检查类型" ? [word(id, "检查类型"), word(id, "一个都没有就不写入")] : [word(id, "十五个口径"), word(id, "无从算起")];
      r.drops.forEach((d, j) => riseSegs(ctx, [cjk(d, 20, COLOR.acc)], RX + j * 200, y + 40, up(t, at1[j] + 0.2)));
    }
    if (r.tag) riseSegs(ctx, [cjk(r.tag, 20, COLOR.dim)], RX, y + 40, up(t, keep + (i - 2) * 0.35));
  });
  const sum = word(id, "去掉多少");
  CODE_FACTS.cleanLog.forEach((line, i) => riseSegs(ctx, [codeMono(line, 14, COLOR.ink)], RX, 860 + i * 34, up(t, sum + i * 0.25)));
}

// 2-8：四个条件，训练、校准、查询的行数
function drawConditions(ctx, t) {
  const id = "2-8";
  const four = word(id, "四个条件");
  const conds = [["有 2018 玩家数", "2018 年的玩家数", "JOIN"], ["是游戏", "是游戏", "JOIN"], ["评测数 > 0", "评测数大于零", "JOIN"], ["已上架", "已上架", "WHERE"]];
  const join = word(id, "表连接");
  const where = word(id, "筛选条件");
  conds.forEach(([text, w, how], i) => {
    const at = word(id, w);
    const y = 290 + i * 66;
    const p = up(t, at);
    ctx.fillStyle = COLOR.acc;
    ctx.globalAlpha = p;
    ctx.fillRect(RX, y - 18, 12, 12);
    ctx.globalAlpha = 1;
    riseSegs(ctx, [cjk(text, 26)], RX + 30, y, p);
    riseSegs(ctx, [codeMono(how, 20, COLOR.acc, 600)], RX + 470, y, up(t, how === "JOIN" ? join + i * 0.15 : where), 0, "right");
  });
  const rows = [["训练", FACTS.train, four], ["校准", FACTS.calib, word(id, "沿用同一套条件")], ["查询", FACTS.query, word(id, "沿用同一套条件") + 0.3]];
  rows.forEach(([name, n, at], i) => {
    const y = 640 + i * 90;
    riseSegs(ctx, [cjk(name, 26, COLOR.dim)], RX, y, up(t, at));
    riseSegs(ctx, numUnit(rolled(n, up(t, at, 1.0)), "行", 48, i === 0 ? COLOR.acc : COLOR.ink), RX + 100, y, up(t, at));
  });
}

// 2-9：Team Fortress 2 的原价折线，记错的一截
function drawPrices(ctx, t) {
  const id = "2-9";
  const a = word(id, "接得上的那条");
  riseSegs(ctx, [cjk("同一时刻多条 ", 20, COLOR.dim), num("490", 28), cjk(" 处", 20, COLOR.dim)], RX, 250, up(t, a + 0.3));
  const d30 = word(id, "最多算三十天");
  riseSegs(ctx, [cjk("折扣超过 30 天 ", 20, COLOR.dim), num("4380", 28), cjk(" 段", 20, COLOR.dim)], RX, 300, up(t, d30 + 0.3));
  // 折线：2017-11 到 2019-03，原价一直 0，2018-05-30 到 11-07 记成 19.99
  const wrong = word(id, "记错的一截");
  const tf2 = word(id, "Team Fortress 2");
  const day = (y, m, d) => Date.UTC(y, m - 1, d);
  const x0 = day(2017, 11, 1);
  const x1 = day(2019, 3, 1);
  const X = (ms) => RX + 20 + ((ms - x0) / (x1 - x0)) * 440;
  const base = 560;
  const top = 420;
  const pts = [[X(x0), base], [X(day(2018, 5, 30)), base], [X(day(2018, 5, 30)), top], [X(day(2018, 11, 7)), top], [X(day(2018, 11, 7)), base], [X(x1), base]];
  const lp = ease.outQuint(up(t, wrong - 0.2, 1.0));
  growLine(ctx, [[RX, base + 2], [RX + 480, base + 2]], lp, { color: COLOR.line, width: 2 });
  growLine(ctx, pts, lp, { color: COLOR.ink, width: 3 });
  const redP = ease.outQuint(up(t, tf2, 0.5));
  if (redP > 0) growLine(ctx, pts.slice(1, 5), redP, { color: COLOR.acc, width: 4 });
  const cx = X(day(2018, 7, 1));
  growLine(ctx, [[cx, base + 30], [cx, top - 40]], ease.outQuint(up(t, wrong + 0.3, 0.4)), { color: COLOR.dim, width: 2, dash: [6, 6] });
  riseSegs(ctx, [cjk("截止日", 18, COLOR.dim)], cx, base + 56, up(t, wrong + 0.4), 0, "center");
  riseSegs(ctx, [num("19.99", 20, COLOR.acc)], (pts[2][0] + pts[3][0]) / 2, top - 12, up(t, wrong + 0.6), 0, "center");
  riseSegs(ctx, [cjk("Team Fortress 2", 24)], RX, 380, up(t, tf2));
  riseSegs(ctx, [num("19.99", 26, COLOR.dim), cjk("  →  ", 22, COLOR.dim), num("0", 26, COLOR.acc)], RX, 640, up(t, tf2 + 0.4));
  riseSegs(ctx, [cjk("原价记错 ", 20, COLOR.dim), num("82", 28, COLOR.acc), cjk(" 个样本", 20, COLOR.dim)], RX, 690, up(t, tf2 + 0.7));
  const keep = word(id, "改过价就不改");
  riseSegs(ctx, [cjk("CS:GO 真转免费：前后不同，不改", 20, COLOR.dim)], RX, 740, up(t, keep));
  const five = word(id, "五个价格特征");
  [["截止日原价", "平均实付价"], ["降 25%", "降 50%", "降 75%"]].forEach((row, r) => {
    row.forEach((name, j) => riseSegs(ctx, [cjk(name, 22, COLOR.ink)], RX + j * (r ? 150 : 200), 830 + r * 50, up(t, five + (r * 2 + j) * 0.12)));
  });
}

// 2-10：ARK 的五段评测、抽样、加权中位数
function drawWindows(ctx, t) {
  const id = "2-10";
  const rnd = word(id, "随机抽样");
  const five = word(id, "均分五段");
  const total = word(id, "评测总数");
  const hundred = word(id, "至多一百条");
  const weigh = word(id, "按段加权");
  const half = word(id, "权重过半");
  const hrs = word(id, "人均小时");
  riseSegs(ctx, [cjk("ARK: Survival Evolved", 24)], RX, 230, up(t, rnd - 0.3));
  const ax = RX;
  const aw = 480;
  const ay = 520;
  growLine(ctx, [[ax, ay], [ax + aw, ay]], ease.outQuint(up(t, rnd, 0.6)), { color: COLOR.ink, width: 2 });
  riseSegs(ctx, [cjk("上架", 18, COLOR.dim)], ax, ay + 30, up(t, rnd + 0.2));
  riseSegs(ctx, [num("2018-07-01", 18, COLOR.dim, 500)], ax + aw, ay + 30, up(t, rnd + 0.2), 0, "right");
  const rand = seededRandom(3);
  const seg = aw / 5;
  // 只看最新的一百条：全挤在截止日前不久；分段后每段各取一百条
  const split = ease.inOutCubic(up(t, hundred, 0.8));
  const crowdOut = up(t, five, 0.4);
  const dots = [];
  for (let i = 0; i < 100; i++) dots.push([rand(), rand()]);
  ctx.save();
  if (crowdOut < 1) {
    ctx.globalAlpha = 1 - crowdOut;
    ctx.fillStyle = COLOR.ink;
    dots.forEach(([u, v], i) => {
      if (t < rnd + 0.3 + i * 0.008) return;
      ctx.beginPath();
      ctx.arc(ax + aw - 4 - u * 30, ay + 40 + v * 60, 2.2, 0, Math.PI * 2);
      ctx.fill();
    });
  }
  ctx.restore();
  for (let k = 0; k < 5; k++) {
    // 分界线
    if (k > 0) growLine(ctx, [[ax + k * seg, ay - 230], [ax + k * seg, ay + 110]], ease.outQuint(up(t, five + k * 0.1, 0.4)), { color: COLOR.line, width: 2 });
    // 每段的评测总数：柱子（开方刻度，第一段太高）
    const n = CODE_FACTS.arkWindows[k];
    const p = ease.outQuint(up(t, total + k * 0.12, 0.6));
    const h = (Math.sqrt(n) / Math.sqrt(CODE_FACTS.arkWindows[0])) * 180 * p;
    ctx.fillStyle = k === 0 ? COLOR.acc : COLOR.ink;
    ctx.globalAlpha = 0.8;
    ctx.fillRect(ax + k * seg + 18, ay - h, seg - 36, h);
    ctx.globalAlpha = 1;
    riseSegs(ctx, [num(String(n), 18, k === 0 ? COLOR.acc : COLOR.ink, 500)], ax + k * seg + seg / 2, ay - h - 10, up(t, total + k * 0.12 + 0.2), 0, "center");
    // 每段一百个抽样点；按段加权后点按权重放大缩小
    const w = ease.outQuint(up(t, weigh, 0.6));
    const r = lerp(1.8, 1.3 + 3.2 * Math.sqrt(n / CODE_FACTS.arkWindows[0]), w);  // 点的面积跟每点代表几条走
    ctx.fillStyle = k === 0 ? COLOR.acc : COLOR.ink;
    ctx.globalAlpha = split * (k === 0 ? 0.55 : 0.5);
    dots.forEach(([u, v]) => {
      ctx.beginPath();
      ctx.arc(ax + k * seg + 8 + u * (seg - 16), ay + 30 + v * 70, r, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.globalAlpha = 1;
  }
  riseSegs(ctx, [cjk("含抢先体验期", 16, COLOR.acc)], ax, ay - 230, up(t, total + 0.4));
  riseSegs(ctx, [cjk("每点 ", 18, COLOR.dim), num("× 1406", 22, COLOR.acc)], ax, ay + 160, up(t, weigh + 0.3));
  riseSegs(ctx, [cjk("普通中位数 ", 20, COLOR.dim), num("95.3", 32, COLOR.dim), cjk(" 小时", 20, COLOR.dim)], RX, 760, up(t, half));
  riseSegs(ctx, [cjk("加权中位数 ", 20, COLOR.acc), num("121.8", 40, COLOR.acc), cjk(" 小时", 20, COLOR.acc)], RX, 830, up(t, half + 0.4));
  riseSegs(ctx, [cjk("模型特征｜信号 B", 22, COLOR.ink)], RX, 890, up(t, hrs));
}

// 4-3：dim_game ← fact_sales ← 汇总表，外键箭头
function drawSchemaKeys(ctx, t) {
  const id = "4-3";
  const pk = word(id, "主键");
  const uq = word(id, "只能有一行");
  const fk = word(id, "维度表");
  const ref = word(id, "引用中心表");
  const box = (name, y, at, acc, tag) => {
    const p = ramp(t, at, at + 0.5);
    growBox(ctx, RX, y, 420, 76, p, { color: acc ? COLOR.acc : COLOR.ink, width: acc ? 3 : 2 });
    riseSegs(ctx, [codeMono(name, 26, acc ? COLOR.acc : COLOR.ink, 600)], RX + 24, y + 48, ramp(t, at + 0.15, at + 0.55));
    if (tag) riseSegs(ctx, [codeMono(tag, 18, COLOR.dim)], RX + 400, y + 46, ramp(t, at + 0.3, at + 0.7), 0, "right");
  };
  box("dim_game", 230, fk, false, "PK appid");
  box("fact_sales", 470, pk, true, "PK sample_id");
  riseSegs(ctx, [codeMono("UNIQUE (appid, cutoff_date)", 18, COLOR.acc)], RX + 60, 586, ramp(t, uq, uq + 0.4));
  growArrow(ctx, [[RX + 210, 470], [RX + 210, 306]], ramp(t, fk + 0.3, fk + 0.9), { color: COLOR.ink });
  riseSegs(ctx, [codeMono("FK appid", 18, COLOR.dim)], RX + 226, 396, ramp(t, fk + 0.6, fk + 1.0));
  const subs = ["fact_review_summary", "fact_language_summary", "fact_price_summary", "fact_estimate"];
  subs.forEach((name, i) => riseSegs(ctx, [codeMono(name, 20)], RX + 60, 686 + i * 40, ramp(t, ref + i * 0.12, ref + 0.4 + i * 0.12)));
  growLine(ctx, [[RX + 30, 668], [RX + 30, 808]], ease.outQuint(ramp(t, ref + 0.5, ref + 1.1)), { color: COLOR.ink, width: 2 });
  growArrow(ctx, [[RX + 30, 668], [RX + 30, 560]], ramp(t, ref + 0.8, ref + 1.4), { color: COLOR.ink });
}

// 4-4：fact_price_history 一批行流进 MySQL，外键对不上的掉下去；COMMIT；etl_log
function drawLoadLog(ctx, t) {
  const id = "4-4";
  const pym = word(id, "PyMySQL");
  const fk = word(id, "外键对不上");
  const commit = word(id, "才提交");
  riseSegs(ctx, [codeMono("fact_price_history", 22, COLOR.ink, 600)], RX, 200, up(t, pym));
  // 一批行从左往右流进框，外键对不上的变灰掉落
  const bx = RX + 220;
  const by = 230;
  ctx.save();
  ctx.strokeStyle = t >= commit ? COLOR.acc : COLOR.dim;
  ctx.lineWidth = t >= commit ? 3 : 2;
  if (t < commit) ctx.setLineDash([8, 6]);
  ctx.globalAlpha = up(t, pym);
  ctx.strokeRect(bx, by, 260, 150);
  ctx.restore();
  for (let i = 0; i < 10; i++) {
    const at = pym + 0.4 + i * 0.25;
    const p = ease.outQuint(up(t, at, 0.5));
    if (p <= 0) continue;
    const bad = i === 3 || i === 7;
    const fall = bad ? ease.inCubic(up(t, Math.max(at + 0.4, fk + 0.2 + (i === 7 ? 0.3 : 0)), 0.6)) : 0;
    const y = by + 12 + (i % 10) * 13 + fall * 200;
    ctx.fillStyle = bad && t >= fk ? COLOR.dim : COLOR.ink;
    ctx.globalAlpha = (bad && t >= fk ? 0.5 : 0.75) * (1 - fall);
    ctx.fillRect(lerp(RX, bx + 16, p), y, 228 * Math.min(1, p + 0.2), 8);
    ctx.globalAlpha = 1;
  }
  riseSegs(ctx, [cjk("游戏不在 dim_game 里 ", 18, COLOR.dim), num("36554", 22, COLOR.acc), cjk(" 行", 18, COLOR.dim)], RX, 470, up(t, fk + 0.4));
  const pop = spring(t - commit, 2.4, 0.5);
  if (pop > 0) {
    ctx.save();
    ctx.translate(bx + 130, by + 196);
    ctx.scale(pop, pop);
    drawSegs(ctx, [codeMono("COMMIT", 30, COLOR.acc, 700)], -56, 10);
    ctx.restore();
  }
  // etl_log：先写 fact_price_history 一行，再逐行出其余各表，最后合计
  const at = word(id, "etl_log");
  const total = word(id, "三百六十余万");
  const cols = [RX + 330, RX + 420, RX + 490];
  const top = 520;
  riseSegs(ctx, [codeMono("etl_log", 24, COLOR.acc, 600)], RX, top, up(t, at - 0.2));
  ["读", "写", "丢"].forEach((h, i) => riseSegs(ctx, [cjk(h, 18, COLOR.dim)], cols[i], top, up(t, at - 0.2), 0, "right"));
  const order = [6, 0, 1, 2, 3, 4, 5, 7, 8];
  order.forEach((ri, k) => {
    const row = CODE_FACTS.etlLog[ri];
    const y = top + 40 + ri * 30;
    const p = up(t, at + (k === 0 ? 0.1 : 0.6 + k * 0.1));
    riseSegs(ctx, [codeMono(row[0], 15, ri === 6 ? COLOR.acc : COLOR.ink)], RX, y, p);
    row.slice(1).forEach((v, j) => riseSegs(ctx, [codeMono(String(v), 15, j === 2 && v > 0 ? COLOR.acc : j === 2 ? COLOR.dim : COLOR.ink)], cols[j], y, p, 0, "right"));
  });
  const sum = CODE_FACTS.etlLog.reduce((s, r) => s + r[2], 0);
  ctx.fillStyle = COLOR.line;
  ctx.fillRect(RX, top + 40 + 9 * 30 - 18, 500 * ease.outExpo(up(t, total - 0.3, 0.6)), 2);
  riseSegs(ctx, [cjk("合计  ", 22, COLOR.dim), num(rolled(sum, up(t, total, 1.2)), 36, COLOR.acc), cjk(" 行", 22, COLOR.dim)], RX, top + 40 + 9 * 30 + 30, up(t, total - 0.1));
}

// 4-5：v_market 拿 Stardew Valley 举例：三行按截止日排序，留最新一行
function drawLatest(ctx, t) {
  const id = "4-5";
  const t0 = s0(id) + 0.8;
  const sort = word(id, "按截止日");
  const keep = word(id, "最新的一行");
  const est = word(id, "估计值");
  const tier = word(id, "六个销量档");
  const web = word(id, "网页查询");
  const reg = word(id, "定期");
  riseSegs(ctx, [cjk("Stardew Valley", 26)], RX, 240, up(t, t0));
  riseSegs(ctx, [codeMono("413150", 20, COLOR.dim)], RX + 200, 240, up(t, t0 + 0.1));
  const rows = [["2018-07-01", "训练", "491 万", true], ["2022-05-15", "校准", "1300 万", true], ["2026-11-29", "查询", "5768 万", false]];
  const sorted = ease.inOutCubic(up(t, sort + 0.2, 0.7));
  const gone = ease.inCubic(up(t, keep + 0.4, 0.5));
  rows.forEach(([date, split, v, ph], i) => {
    const rank = 2 - i;  // 从新到旧：查询排第 1
    const y = 330 + lerp(i, rank, sorted) * 80;
    const at = t0 + 0.3 + i * 0.3;
    const kept = rank === 0;
    ctx.save();
    if (!kept) ctx.globalAlpha *= 1 - 0.75 * ease.inOutCubic(up(t, keep, 0.4)) - 0.25 * gone;
    riseSegs(ctx, [num(String(rank + 1), 20, COLOR.acc)], RX - 30, y, up(t, sort + 0.6));
    riseSegs(ctx, [num(date, 22, COLOR.dim, 500)], RX, y, up(t, at));
    riseSegs(ctx, [cjk(split, 22)], RX + 150, y, up(t, at + 0.05));
    riseSegs(ctx, [num(v, 26, kept && t >= est ? COLOR.acc : COLOR.ink)], RX + 240, y, up(t, at + 0.1));
    if (ph) riseSegs(ctx, [cjk("占位", 18, COLOR.dim)], RX + 400, y, up(t, at + 0.2));
    ctx.restore();
  });
  // 查询那一行：网页写的今天的估计
  const box = up(t, web, 0.5);
  growBox(ctx, RX - 44, 330 - 40, 520, 60, box, { color: COLOR.acc, width: 3 });
  riseSegs(ctx, [codeMono("sales", 20, COLOR.dim), cjk("  = 估计值", 20, COLOR.dim)], RX, 450, up(t, est));
  riseSegs(ctx, [cjk("100 万以上", 26, COLOR.acc)], RX, 520, up(t, tier + 0.3));
  // 定期更新：一道循环箭头
  const p = up(t, reg, 0.9);
  if (p > 0) {
    const cx = RX + 80;
    const cy = 720;
    const pts = [];
    for (let i = 0; i <= 40; i++) {
      const a = -Math.PI / 2 + (i / 40) * Math.PI * 1.7;
      pts.push([cx + Math.cos(a) * 50, cy + Math.sin(a) * 50]);
    }
    growArrow(ctx, pts, p, { color: COLOR.ink, width: 3 });
    riseSegs(ctx, [cjk("定期更新", 26)], cx + 80, cy + 10, up(t, reg + 0.4));
  }
}

// 4-9 到 4-12：右边是 FineBI 截图，先压淡，念到时亮起，再框出要看的地方；截图下面几个数
function drawViewBoard(ctx, t, id) {
  const spec = CODE_SHOTS[id];
  const b = spec.board;
  const t0 = s0(id);
  const enter = ease.outQuint(up(t, t0 + 0.4, 0.6));
  const lit = ease.inOutCubic(up(t, word(id, b.lit), 0.5));
  const marks = b.marks.map((m) => ({ mark: m.mark, p: up(t, word(id, m.word), 0.5) }));
  ctx.save();
  ctx.translate(0, (1 - enter) * 40);
  drawBoard(ctx, b.i, 1440, 470, 820, 560, enter * lerp(0.3, 1, lit), marks);
  ctx.restore();
  spec.notes.forEach(([w, label, value], i) => {
    const at = word(id, w);
    const y = 850 + i * 50;
    riseSegs(ctx, [cjk(label, 22, COLOR.dim)], 1080, y, up(t, at));
    riseSegs(ctx, [num(value, 30, i === spec.notes.length - 1 || label === "" ? COLOR.ink : COLOR.acc)], 1800, y, up(t, at + 0.1), 0, "right");
  });
}

// 5-2：候选列表，两段请求分两段长出来
function drawCandidates(ctx, t) {
  const id = "5-2";
  const dw = word(id, "模糊查询");
  const st = word(id, "Steam 商店");
  const ap = word(id, "appid");
  const t0 = s0(id) + 0.6;
  growBox(ctx, RX, 200, 480, 54, up(t, t0, 0.5), { color: COLOR.ink, width: 2 });
  riseSegs(ctx, [cjk("Obscur", 24)], RX + 18, 236, up(t, t0 + 0.2));
  riseSegs(ctx, [cjk("数仓 ", 20, COLOR.dim), num("6", 24), cjk(" 款  ", 20, COLOR.dim), num("0.11", 24), cjk(" 秒", 20, COLOR.dim)], RX, 300, up(t, dw + 0.2));
  CODE_FACTS.obscurDw.forEach((n, i) => riseSegs(ctx, [cjk(n, 19)], RX + 18, 344 + i * 38, up(t, dw + 0.4 + i * 0.08)));
  riseSegs(ctx, [cjk("Steam ", 20, COLOR.dim), num("4", 24), cjk(" 款  ", 20, COLOR.dim), num("3.5", 24), cjk(" 秒", 20, COLOR.dim)], RX, 600, up(t, st + 0.2));
  CODE_FACTS.obscurSteam.forEach((n, i) => riseSegs(ctx, [cjk(n, 19, i === 0 ? COLOR.acc : COLOR.ink)], RX + 18, 644 + i * 38, up(t, st + 0.5 + i * 0.1)));
  riseSegs(ctx, [num("1903340", 19, COLOR.acc, 500)], RX + 480, 644, up(t, st + 0.8), 0, "right");
  growBox(ctx, RX, 840, 480, 54, up(t, ap, 0.5), { color: COLOR.acc, width: 2 });
  riseSegs(ctx, [num("1903340", 24, COLOR.acc)], RX + 18, 876, up(t, ap + 0.2));
  riseSegs(ctx, [cjk("直接查询", 20, COLOR.acc)], RX + 462, 876, up(t, ap + 0.4), 0, "right");
}

const RESULTS = {
  "2-2": drawRate, "2-5": drawKeys, "2-6": drawCleanRows, "2-8": drawConditions, "2-9": drawPrices, "2-10": drawWindows,
  "4-3": drawSchemaKeys, "4-4": drawLoadLog, "4-5": drawLatest,
  "4-9": (c, t) => drawViewBoard(c, t, "4-9"), "4-10": (c, t) => drawViewBoard(c, t, "4-10"),
  "4-11": (c, t) => drawViewBoard(c, t, "4-11"), "4-12": (c, t) => drawViewBoard(c, t, "4-12"),
  "5-2": drawCandidates,
};

// 代码镜在下一镜开头 0.4 秒里整屏升出去
function drawCode(ctx, chart, t) {
  for (const id of Object.keys(CODE_SHOTS)) {
    if (!visible(id, t)) continue;
    withExit(ctx, exitOf(id, t), () => {
      drawCodePanel(ctx, id, t);
      RESULTS[id](ctx, t);
    });
  }
}

PARTS.push({ first: "2-1", last: "5-6", prepare: prepareCode, draw: drawCode });
