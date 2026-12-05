// 代码镜（script.md 里标“代码”的镜）：左边是仓库里的真实代码，念到哪句，对应的行变朱红、其余行压淡；
// 右边是这段代码的运行结果。代码在录制时从源文件读：按开头那行的文字找位置，源码改了重录就跟着变。
//
// pages：代码一页放不下时分几页，每页写自己的 file、blocks、marks，第二页起写 at：念到这个词时翻到这一页。
//   只有一页的镜直接写 file、blocks、marks
// blocks：每块从包含 from 的那一行起取 n 行，或取到包含 to 的那一行（整行注释、空行和文档字符串不显示、也不算进 n），块与块之间空半行、行号栏画“⋯”；
//   块带 file 时从那个文件读（后面的块接着用它），块前面写上文件名。同一个文件里从上一块之后往下找，找不到再从头找
// marks：念到 word 时，包含 text 的行变朱红；{ b, text } 只在第 b 块里找（同样的文字出现在几块里时用）
// codeW：代码占多宽（右边要放截图时窄一些）
// right：右边也放一个代码窗（写法和一页一样：file、blocks、marks，不分页），左边的代码窗相应收窄到 codeW；
//   右边没有运行结果，这一镜不用写 RESULTS

const CODE_SHOTS = {
  // 第二章：代码尽量放全，一页放不下就分几页（pages），念到 at 时左边的代码窗翻到下一页
  "2-2": {
    pages: [
      {
        file: "src/etl/crawler/http.py",
        blocks: [
          { from: "TIMEOUT = 15", n: 3 },
          { from: "for attempt in range(MAX_RETRIES", to: 'status = "network"' },
          { from: "elif resp.status_code == 429", to: "time.sleep(delay)" },
        ],
        marks: [
          { word: "不稳定", lines: ['status = "timeout"', 'status = "network"', "elif resp.status_code == 429", "status = resp.status_code"] },
          { word: "耗时较多", lines: ["TIMEOUT = 15", "timeout=TIMEOUT"] },
          { word: "单路阻塞", lines: ["resp = _session.request("] },
          { word: "依次用", lines: ["BACKOFF_BASE = 2", "delay = BACKOFF_BASE", "time.sleep(delay)"] },
          { word: "最多重试四次", lines: ["MAX_RETRIES = 4", "if attempt == MAX_RETRIES", "重试 {MAX_RETRIES} 次仍失败"] },
        ],
      },
      {
        at: "多路并发采用",
        file: "src/etl/crawler/http.py",
        blocks: [
          { from: "POOL_SIZE = 32", n: 1 },
          { from: "_session = requests.Session()", n: 2 },
          { from: "def _wait_for_turn(", to: "time.sleep(wait)" },
          { file: "src/etl/crawler/sources/review_counts.py", from: "pool = ThreadPoolExecutor(max_workers=workers)", to: "save_result(conn, result)" },
        ],
        marks: [
          { word: "线程池", lines: ["pool = ThreadPoolExecutor(max_workers=workers)", "for result in pool.map(fetch_job, jobs)"] },
          { word: "请求池", lines: ["POOL_SIZE = 32", "_session = requests.Session()", "_session.mount("] },
          { word: "间隔优化", lines: ["my_slot = max(now, last_slot + min_interval)", "_next_slot[host] = my_slot", "time.sleep(wait)"] },
        ],
      },
    ],
  },
  "2-5": {
    pages: [
      {
        file: "src/etl/crawler/crawl_log.py",
        blocks: [
          { from: "CREATE TABLE IF NOT EXISTS raw_crawl_log", n: 7 },
          { from: 'NOT_FOUND = "未收录"', n: 4 },
          { from: "def record(", n: 6 },
          { from: "def done_keys(", n: 5 },
        ],
        marks: [
          { word: "一行数据", lines: ["def record(", "INSERT OR REPLACE INTO raw_crawl_log"] },
          { word: "数据源加请求键", lines: ["PRIMARY KEY (source, request_key)"] },
        ],
      },
      {
        at: "请求键根据",
        file: "src/etl/crawler/sources/itad.py",
        blocks: [
          { from: "crawl_log.record(conn, SOURCE_HISTORY, appid, 200 if rows", n: 1 },
          { file: "src/etl/crawler/sources/steamcharts.py", from: "crawl_log.record(conn, SOURCE, appid, 200 if rows", n: 1 },
          { file: "src/etl/crawler/sources/review_counts.py", from: "def make_request_key(", n: 2 },
          { from: "done = crawl_log.done_keys(conn, SOURCE)", to: "if key not in done:" },
          { file: "src/etl/crawler/sources/reviews.py", from: "def make_request_key(", n: 2 },
        ],
        marks: [
          { word: "游戏编号", lines: ["crawl_log.record(conn, SOURCE"] },
          { word: "截止日和口径", lines: ['f"{appid}|{cutoff_date}|{query}"', "key = make_request_key(appid, cutoff_date"] },
          { word: "截止日和段号", lines: ['f"{appid}|{cutoff_date}|{window}"'] },
          { word: "不冲突", lines: ['f"{appid}|{cutoff_date}|{query}"', 'f"{appid}|{cutoff_date}|{window}"'] },
          { word: "不重复", lines: ["done = crawl_log.done_keys(conn, SOURCE)", "if key not in done:"] },
        ],
      },
    ],
  },
  "2-6": {
    pages: [
      {
        file: "src/etl/pipeline/games.py",
        blocks: [{ from: "for game_id, name, app_type, release_ts", to: '"tags": clean_tags(tag_names),' }],
        marks: [
          { word: "检查类型", lines: ["if app_type != APP_TYPE_GAME"] },
          { word: "非游戏应用不写入", lines: ["不是游戏（app_type", "not_game_count += 1"] },
        ],
      },
      {
        at: "最早评测时间",
        file: "src/etl/pipeline/games.py",
        blocks: [
          { from: "def pick_release(", to: "return min(candidates" },
          { from: "chosen_ts, source = pick_release(", n: 5 },
        ],
        marks: [
          { word: "最早评测时间", lines: ["candidates.append((first_review_ts"] },
          { word: "抢先体验时间", lines: ["candidates.append((original_release_ts"] },
          { word: "上架时间中最早", lines: ["candidates.append((release_ts", "return min(candidates"] },
        ],
      },
      {
        at: "评测统计合并",
        file: "src/etl/pipeline/review_counts.py",
        blocks: [
          { from: "def merge_queries(", to: "return row" },
          { from: "row = merge_queries(game_id", n: 5 },
        ],
        marks: [
          { word: "评测统计合并", lines: ["def merge_queries(", '"total_reviews": total', 'row["reviews_" + language]', "row = merge_queries(game_id"] },
        ],
      },
      {
        at: "变价时刻",
        file: "src/etl/pipeline/prices.py",
        blocks: [{ from: "def make_segments(", to: "return segments" }],
        marks: [
          { word: "变价时刻", lines: ["times = sorted(", "end_of[time] = times[i + 1]"] },
          { word: "时间段", lines: ['"started_at": changed_at', '"ended_at": ended_at', '"days": days_between'] },
        ],
      },
      {
        at: "每月玩家小时",
        file: "src/etl/pipeline/charts.py",
        blocks: [
          { from: "def days_in_month(", to: "return calendar.monthrange" },
          { from: "def to_cleaned_row(", to: '"player_hours": avg_players' },
        ],
        marks: [
          { word: "每月玩家小时", lines: ["days = days_in_month(month)", '"player_hours": avg_players * days * HOURS_PER_DAY'] },
        ],
      },
      {
        at: "通过事务",
        file: "src/etl/pipeline/scope.py",
        blocks: [{ from: "def rewrite_table(", to: "conn.executemany(insert_sql, rows)" }],
        marks: [
          { word: "通过事务", lines: ["with conn:", 'conn.execute("BEGIN")', "conn.executemany(insert_sql, rows)"] },
        ],
      },
    ],
  },
  "2-8": {
    file: "src/etl/pipeline/samples/build.py",
    blocks: [
      { from: "def select_train(", n: 1 },
      { from: 'where, params = appid_condition(appid, "a.appid", "AND")', to: ").fetchall()" },
    ],
    marks: [
      { word: "有玩家数", lines: ["FROM raw_ars_players_2018 a"] },
      { word: "是游戏", lines: ["JOIN cleaned_games g"] },
      { word: "评测数大于零", lines: ["JOIN cleaned_review_counts r"] },
      { word: "已上架", lines: ["WHERE g.release_date < r.cutoff_date"] },
      { word: "表连接", lines: ["FROM raw_ars_players_2018 a", "JOIN cleaned_games g", "JOIN cleaned_review_counts r"] },
      { word: "where", lines: ["WHERE g.release_date < r.cutoff_date"] },
    ],
  },
  "2-9": {
    pages: [
      {
        file: "src/etl/pipeline/samples/price_features.py",
        blocks: [{ from: "def pick_one_per_time(", to: "return kept, unmatched" }],
        marks: [
          { word: "同一时刻", lines: ["by_time[started_at].append(segment)", "if len(candidates) == 1"] },
          { word: "前后原价一致", lines: ["previous_regular = kept[-1][2]", "chosen = first_with_regular(candidates, {previous_regular})", "next_regulars = {", "chosen = first_with_regular(candidates, next_regulars)"] },
        ],
      },
      {
        at: "截止日之前",
        file: "src/etl/pipeline/samples/price_features.py",
        blocks: [
          { from: "def segments_before_cutoff(", to: "return clipped" },
          { from: "for regular, price, cut, days in segments_before_cutoff", to: "total_days += days" },
        ],
        marks: [
          { word: "截止日之前", lines: ["if started_at >= cutoff_moment", "end = min(ended_at, cutoff_moment)", "for regular, price, cut, days in segments_before_cutoff"] },
          { word: "最多算三十天", lines: ["if cut > 0 and days > MAX_DISCOUNT_DAYS", "discount_days = MAX_DISCOUNT_DAYS"] },
          { word: "超出的部分", lines: ["full_price_days = days - discount_days", "paid += price * discount_days + regular * full_price_days"] },
        ],
      },
      {
        at: "ITAD 错误",
        file: "src/etl/pipeline/samples/price_features.py",
        blocks: [
          { from: "def regular_runs(", to: "return runs" },
          { from: "def regular_at_cutoff(", to: "return regular, None" },
        ],
        marks: [
          { word: "ITAD 错误", lines: ["and runs[i - 1][2] == runs[i + 1][2]", "and days_between(started_at, ended_at) <= MAX_SPIKE_DAYS"] },
          { word: "前后一致的原价", lines: ["return runs[i - 1][2], runs[i]"] },
        ],
      },
      {
        at: "五个价格特征",
        file: "src/etl/pipeline/samples/price_features.py",
        blocks: [
          { from: "price_at_cutoff, wrong_run = regular_at_cutoff(", n: 1 },
          { from: "features = {", to: 'features[f"frac_time_cut{level}"]' },
        ],
        marks: [
          { word: "五个价格特征", lines: ['"price_at_cutoff_usd": price_at_cutoff', '"avg_price_usd": paid / total_days', 'features[f"frac_time_cut{level}"]'] },
        ],
      },
    ],
  },
  "2-10": {
    pages: [
      {
        file: "src/etl/crawler/sources/reviews.py",
        blocks: [
          { from: "WINDOW_COUNT = 5", n: 2 },
          { from: "end = review_counts.cutoff_ts(cutoff_date)", to: "return windows" },
          { from: 'params["num_per_page"] = PER_PAGE', n: 3 },
          { from: 'total = body["query_summary"]["total_reviews"]', n: 1 },
        ],
        marks: [
          { word: "均分五段", lines: ["WINDOW_COUNT = 5", "for i in range(WINDOW_COUNT + 1)", "edges.append(start + (end - start) * i // WINDOW_COUNT)"] },
          { word: "评测总数", lines: ['total = body["query_summary"]["total_reviews"]', 'params["date_range_start"]', 'params["date_range_end"]'] },
          { word: "最多100条", lines: ["PER_PAGE = 100", 'params["num_per_page"] = PER_PAGE'] },
        ],
      },
      {
        at: "按段加权",
        file: "src/etl/pipeline/samples/playtime_features.py",
        blocks: [
          { from: "count_by_window = {}", to: 'return {"playtime_median_hrs": weighted_median' },
          { from: "def weighted_median(", to: "return value" },
        ],
        marks: [
          { word: "按段加权", lines: ["count_by_window[window] = count_by_window.get", "weights.append(window_totals[window] / count_by_window[window])"] },
          { word: "加权中位数", lines: ["weighted_median(hours, weights)", "def weighted_median("] },
          { word: "权重过半", lines: ["half = sum(weights) / 2", "if cumulative >= half"] },
        ],
      },
    ],
  },
  "4-3": {
    file: "src/etl/warehouse/sql/01_tables.sql",
    blocks: [{ from: "CREATE TABLE IF NOT EXISTS fact_sales", n: 13 }],
    marks: [
      { word: "主键", lines: ["PRIMARY KEY (sample_id)", "sample_id      VARCHAR"] },
      { word: "仅有一行", lines: ["UNIQUE KEY uk_game_cutoff"] },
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
      { word: "外键的完整性约束", lines: ["def keep_known(", "if key(row) in known", "dropped[reason] += 1"] },
      { word: "读入行数", lines: ["assert read == written"] },
      { word: "不会无故丢失数据", lines: ["my.commit()"] },
      { word: "整表回滚", lines: ["my.rollback()", { b: 3, text: "raise" }] },
      { word: "etl_log", lines: ["write_log(my, table"] },
    ],
  },
  "4-5": {
    file: "src/etl/warehouse/sql/02_views.sql",
    blocks: [{ from: "CREATE OR REPLACE VIEW v_market", n: 24 }],
    marks: [
      { word: "按截止日", lines: ["ROW_NUMBER() OVER (PARTITION BY appid", "ORDER BY cutoff_date DESC) AS rn"] },
      { word: "销量取这一行", lines: ["WHERE rn = 1"] },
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
    board: { i: 3, lit: "不到两次", marks: [] },
    notes: [["不到两次", "不到 2 次", "3097"], ["八次以上", "8 次以上", "4 万"]],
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
      { from: "hits = [(a, n, n) for a, n in rows]", n: 1 },
      { from: 'if request.args.get("steam") and appid < 0', n: 6 },
      { from: "en, zh = pool.map(", n: 1 },
      { from: "resp = requests.get(STEAM_SEARCH", n: 1 },
    ],
    marks: [
      { word: "模糊查询", lines: ['"SELECT g.appid, g.name FROM dim_game g"', '" WHERE g.appid = %s OR g.name LIKE %s"', '" ORDER BY g.appid = %s DESC'] },
      { word: "Steam 商店", lines: ["steam = steam_search(q)", "hits += [h for h in steam", "en, zh = pool.map(", '"l": lang'] },
      { word: "appid", lines: ["appid = int(q) if q.isdigit() else -1", "and appid < 0"] },
    ],
  },
  "5-3": {
    pages: [
      {
        file: "src/web/app.py",
        blocks: [
          { from: "STEPS = [", n: 4 },
          { from: "def run_job(", to: "board.refresh_in_background()" },
        ],
        marks: [
          { word: "采集", lines: ['"model.query"', "for i, cmd in enumerate(STEPS)", "result = subprocess.run("] },
          { word: "写入 MySQL", lines: ['"etl.warehouse", "--appid"'] },
          { word: "更新市场数据", lines: ["board.refresh_in_background()"] },
        ],
      },
      {
        at: "此外",
        file: "src/web/app.py",
        blocks: [
          { from: "REFRESH_SECONDS = 60", n: 1 },
          { from: "def stalest_appid(", n: 6 },
          { from: "def refresh_loop(", to: "run_job(appid)" },
        ],
        marks: [
          { word: "定期刷新", lines: ["def refresh_loop(", "while True:"] },
          { word: "数据最旧", lines: ["ORDER BY cutoff_date", "appid = stalest_appid()"] },
          { word: "60 秒", lines: ["REFRESH_SECONDS = 60", "time.sleep(REFRESH_SECONDS)"] },
        ],
      },
    ],
  },
  // 两个代码窗：左边网页的接口，右边 MCP 的工具，两边调的是同一套函数
  "5-6": {
    file: "src/web/app.py", codeW: 860,
    blocks: [
      { from: '@app.get("/api/search")', n: 2 },
      { from: '@app.get("/api/game/<int:appid>")', n: 2 },
      { from: '@app.post("/api/query/<int:appid>")', n: 2 },
      { from: '@app.post("/api/feedback")', n: 2 },
      { from: '@app.get("/api/admin/feedback")', n: 2 },
      { from: '@app.post("/api/admin/feedback/<int:feedback_id>")', to: "return jsonify(result)" },
    ],
    marks: [
      { word: "网页的接口", lines: ["@app.get(", "@app.post("] },
      { word: "搜索游戏", lines: ["def search("] },
      { word: "估算销量", lines: ["def game(", "def start_query("] },
      { word: "审核反馈", lines: ["def admin_feedback(", "def admin_review("] },
      { word: "同一个事务", lines: ["result = review.adopt("] },
    ],
    right: {
      file: "src/web/mcp_server.py",
      blocks: [
        { from: 'mcp = MCPServer("steam-sales")', n: 1 },
        { from: "@mcp.tool()", n: 2 },
        { from: "@mcp.tool()", n: 2 },
        { from: "@mcp.tool()", n: 2 },
        { from: "@mcp.tool()", n: 2 },
        { from: "@mcp.tool()", to: "return review.reject(my, feedback_id)" },
      ],
      marks: [
        { word: "MCP 服务", lines: ['mcp = MCPServer("steam-sales")', "@mcp.tool()"] },
        { word: "搜索游戏", lines: ["def search("] },
        { word: "估算销量", lines: ["def estimate("] },
        { word: "审核反馈", lines: ["def list_feedback(", "def review_feedback("] },
        { word: "同一个事务", lines: ["return review.adopt("] },
      ],
    },
  },
};
// 插入的代码镜（inserts.js，script.md 第六、七板块）：先于本文件载入，这里并进来；story 里没有这几镜时各处跳过
if (typeof INSERT_CODE !== "undefined") Object.assign(CODE_SHOTS, INSERT_CODE);
// 这一镜在不在这次的 story 里
const inStory = (id) => STORY.shots.some((s) => s.id === id);

// 右边结果用的数，都是查实过的：
//   2-6 是 data/logs 里 2026-11-28 全量清洗的汇总日志（和 2026-11-30 数 steam.db 一致）；4-4 是 MySQL etl_log 里 2026-11-27 那次全量装载的 9 行；
//   2-9、2-10 的数是 2026-11-29 数 steam.db 得到的；5-2 的候选和用时是 2026-11-30 搜“Baldur”得到的；
//   5-3 的最旧几款是 2026-11-30 查 v_market（ORDER BY cutoff_date, appid）得到的
const CODE_FACTS = {
  retries: [2, 4, 8, 16],
  cleanRows: [
    { from: "商店信息", a: 12523, to: "游戏", b: 12408, drops: ["−44 非游戏", "−71 没有上架日"], key: "检查类型" },
    { from: "评测计数", a: 12575, to: "", b: 11896, drops: ["15 行 → 1 行", "−679 评测为 0"], key: "评测统计合并" },
    { from: "价格", a: 1146139, to: "", b: 1146139, tag: "切段" },
    { from: "在线人数", a: 435112, to: "", b: 435112, tag: "换算小时" },
    { from: "销量真值", a: 118, to: "", b: 118, tag: "合并" },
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
  baldurDw: ["Baldur's Gate: Enhanced Edition", "Baldur's Gate II: Enhanced Edition"],
  stalest: [["2018-07-01", "Half-Life 2"], ["2018-07-01", "Counter-Strike: Source"], ["2018-07-01", "Day of Defeat: Source"], ["2018-07-01", "Half-Life 2: Episode One"]],
  // Steam 补上的：[英文名, 中文名]，Steam 上没有官方中文名的中文名留空
  baldurSteam: [["Baldur's Gate 3", "博德之门3"], ["Baldur's Gate 3 - Digital Deluxe Edition DLC", ""], ["Baldur's Gate: Siege of Dragonspear", ""],
    ["Baldur's Gate: Dark Alliance", ""], ["Baldur's Gate 3 Toolkit Data", ""], ["Baldur's Gate: Dark Alliance II", ""],
    ["Baldur's Gate: Enhanced Edition Official Soundtrack", ""], ["Baldur's Gate: Reflections Of Myth & Valor", ""]],
};

let CODE_PAGES = {};  // 镜号 → [{file, lines: [{no, text, block, file}]}]，读源文件得到
let BC = null;        // 镜号 → 念到哪行亮哪行的时刻（各页的 mark 连成一串，音效也读它）
let BP = null;        // 镜号 → 每页从什么时刻起显示

// 版面：代码在左，结果在右
// 字号按 FIT_CHARS 个字符一行来定，更长的行在版面右边缘截断，不为一行长代码把整段缩小；
// 念到时要亮的行（不算行尾注释）尽量整行放得下
const CODE_BOX = { x: 96, y: 168, w: 1180, maxH: 800, maxSize: 30 };
const FIT_CHARS = 80;
const MAX_LIT_CHARS = 96;
const RX = 1360;  // 右边结果的左边缘
const RIGHT_CODE_X = 1010;  // 两个代码窗的镜：右边代码窗的左边缘
const PAGE_TURN = 0.35;  // 翻页：旧的一页升出去用的秒数，新的一页紧接着升进来

// 只写了 blocks 的镜就是一页
const pagesOf = (spec) => spec.pages ?? [{ file: spec.file, blocks: spec.blocks, marks: spec.marks }];
// 所有代码窗：每镜左边一个（key 是镜号），带 right 的镜右边再一个（key 是镜号加 R）
const codePanels = () => Object.entries(CODE_SHOTS).flatMap(([id, spec]) => [
  { key: id, id, pages: pagesOf(spec) },
  ...(spec.right ? [{ key: id + "R", id, pages: [spec.right] }] : []),
]);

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

// 第 start 行所在的签名：Python 是外层最近的 def / class（带装饰器，多行参数取到冒号），SQL 是本条语句的 CREATE。
// 已经在签名行上、或在模块顶层时返回空
const DEF_RE = /^\s*((async\s+)?def|class)\s/;
function signatureOf(file, src, shown, start) {
  const k = shown.indexOf(start);
  if (file.endsWith(".sql")) {
    if (/^\s*CREATE\s/i.test(src[start])) return [];
    for (let j = k - 1; j >= 0; j--) {
      if (src[shown[j]].trim().endsWith(";")) return [];
      if (/^\s*CREATE\s/i.test(src[shown[j]])) return [shown[j]];
    }
    return [];
  }
  if (DEF_RE.test(src[start])) return [];
  const indent = (i) => src[i].match(/^ */)[0].length;
  let level = indent(start);
  for (let j = k - 1; j >= 0 && level > 0; j--) {
    const i = shown[j];
    if (indent(i) >= level) continue;
    level = indent(i);
    if (!DEF_RE.test(src[i])) continue;
    const out = [i];
    while (!/:\s*(#.*)?$/.test(src[out[out.length - 1]]) && out.length < 6) out.push(shown[shown.indexOf(out[out.length - 1]) + 1]);
    for (let d = shown.indexOf(i) - 1; d >= 0 && /^\s*@/.test(src[shown[d]]); d--) out.unshift(shown[d]);
    return out;
  }
  return [];
}

async function loadCode() {
  const files = {};
  const read = async (file) => (files[file] ??= (await (await fetch(file)).text()).replace(/\r/g, "").split("\n"));
  for (const { key, pages } of codePanels()) {
    CODE_PAGES[key] = [];
    for (const page of pages) {
      const lines = [];
      const pos = {};
      let file = page.file;
      for (const [bi, b] of page.blocks.entries()) {
        const prevFile = file;
        file = b.file ?? file;
        const src = await read(file);
        const shown = visibleLines(src);
        let k = shown.findIndex((i) => i >= (pos[file] ?? 0) && src[i].includes(b.from));
        if (k < 0) k = shown.findIndex((i) => src[i].includes(b.from));
        if (k < 0) throw new Error(`${file} 里找不到“${b.from}”`);
        // n：取几行；to：取到包含这段文字的那一行为止
        let end = k + (b.n ?? 1);
        if (b.to) {
          const j = shown.findIndex((i, jj) => jj >= k && src[i].includes(b.to));
          if (j < 0) throw new Error(`${file} 里“${b.from}”之后找不到“${b.to}”`);
          end = j + 1;
        }
        const taken = shown.slice(k, end);
        // 段落在函数（或建表、建视图语句）中间开始时，先补上它所在的签名
        const head = signatureOf(file, src, shown, taken[0]).filter((i) => !lines.some((l) => l.src === file && l.no === i + 1));
        const joined = head.length && shown.indexOf(taken[0]) === shown.indexOf(head[head.length - 1]) + 1;
        const newFile = file !== prevFile ? file : null;
        for (const [j, i] of head.entries()) lines.push({ no: i + 1, text: src[i], block: `${bi}h`, file: j === 0 ? newFile : null, src: file, auto: true });
        for (const [j, i] of taken.entries()) lines.push({ no: i + 1, text: src[i], block: joined ? `${bi}h` : bi, file: j === 0 && !head.length ? newFile : null, src: file });
        pos[file] = taken[taken.length - 1] + 1;
      }
      // 去掉公共缩进
      const indent = Math.min(...lines.map((l) => l.text.match(/^ */)[0].length));
      for (const l of lines) l.text = l.text.slice(indent);
      CODE_PAGES[key].push({ file: page.file, lines });
    }
  }
}
LOADS.push(loadCode());

function prepareCode() {
  BC = {};
  BP = {};
  for (const { key, id, pages } of codePanels()) {
    if (!inStory(id)) continue;
    BP[key] = pages.map((p) => (p.at ? word(id, p.at) : s0(id)));
    BC[key] = [];
    pages.forEach((page, pi) => {
      const lines = CODE_PAGES[key][pi].lines;
      // 每个 mark 换成念到的时刻和命中的行号下标（只在它所在的那一页里找）
      for (const m of page.marks) {
        const hit = new Set();
        for (const want of m.lines) {
          const text = typeof want === "string" ? want : want.text;
          const exact = text === ")" || text === "raise" || text === "else:";
          const found = lines.map((l, i) => [l, i]).filter(([l]) => !l.auto && (typeof want === "string" || l.block === want.b) && (exact ? l.text.trim() === text : l.text.includes(text)));
          if (!found.length) throw new Error(`镜 ${id} 第 ${pi + 1} 页的代码里没有“${text}”`);
          for (const [, i] of found) hit.add(i);
        }
        const at = word(id, m.word);
        if (at < BP[id][pi] || (pi + 1 < pages.length && at >= BP[id][pi + 1])) throw new Error(`镜 ${id} 的“${m.word}”念到时不在第 ${pi + 1} 页`);
        BC[key].push({ at, hit, page: pi });
      }
    });
  }
}

// 一行代码拆成代码和行尾注释两段，注释用浅色
function splitComment(text) {
  const m = text.match(/^(.*?\S)(\s+(?:#|--)\s.*)$/);
  return m ? [m[1], m[2]] : [text, ""];
}

// 当前显示第几页
function codePageAt(id, t) {
  let p = 0;
  BP[id].forEach((at, i) => { if (t >= at) p = i; });
  return p;
}

// key：哪个代码窗（左边是镜号，右边是镜号加 R）
function drawCodePanel(ctx, id, t, key = id, boxW = CODE_SHOTS[id].codeW ?? CODE_BOX.w) {
  const p = codePageAt(key, t);
  // 文件名下面的横线只在这一镜开头画一次
  const t0 = s0(id);
  ctx.fillStyle = COLOR.line;
  ctx.fillRect(CODE_BOX.x, CODE_BOX.y - 22, boxW * ease.outExpo(ramp(t, t0 + 0.15, t0 + 0.8)), 2);
  // 翻页：上一页往上升出去，这一页在它走完后升进来
  if (p > 0 && t < BP[key][p] + PAGE_TURN) {
    const out = ramp(t, BP[key][p], BP[key][p] + PAGE_TURN);
    ctx.save();
    ctx.globalAlpha *= 1 - ease.inCubic(out);
    ctx.translate(0, -40 * ease.inCubic(out));
    drawCodePage(ctx, id, p - 1, t, boxW, key);
    ctx.restore();
  }
  drawCodePage(ctx, id, p, t, boxW, key);
}

// 代码多到字号低于 MIN_CODE_SIZE 时不再缩小：签名钉在顶上，下面的代码随念到的行滚动
const MIN_CODE_SIZE = 20;
const SCROLL_SECS = 0.6;

function drawCodePage(ctx, id, p, t, boxW, key = id) {
  const { file, lines } = CODE_PAGES[key][p];
  const marks = BC[key].filter((m) => m.page === p);
  // 第一页跟着镜头进来；后面的页等上一页升出去再进来
  const t0 = p === 0 ? s0(id) : BP[key][p] + PAGE_TURN * 0.6;
  const gaps = lines.filter((l, i) => i > 0 && l.block !== lines[i - 1].block).map((l) => (l.file ? 1.2 : 0.5)).reduce((a, b) => a + b, 0);
  // 字号：放得下要亮的最长一行，也尽量放得下所有行
  setFont(ctx, FONT.code, 100, 500);
  const charW = ctx.measureText("0").width / 100;
  const gutterChars = 5;
  const widthOf = (text) => [...text].reduce((w, ch) => w + (ch.charCodeAt(0) > 0x2e80 ? 1.7 : 1), 0);
  const litLines = new Set(marks.flatMap((m) => [...m.hit]));
  // 要亮的行整行放得下，但最多按 MAX_LIT_CHARS 个字符算：更长的（多是带长日志文字的一行）裁掉尾巴，不为它把整段缩得看不清
  const litChars = Math.min(MAX_LIT_CHARS, Math.max(0, ...[...litLines].map((i) => widthOf(splitComment(lines[i].text)[0]))));
  const longest = Math.max(...lines.map((l) => widthOf(l.text)));
  let maxChars = Math.max(litChars, Math.min(FIT_CHARS, longest));
  if (longest - maxChars <= 4) maxChars = longest;  // 只差几个字（比如一个右括号）就整行放下
  const fitW = boxW / ((maxChars + gutterChars) * charW);
  const size = Math.min(CODE_BOX.maxSize, fitW, Math.max(Math.min(MIN_CODE_SIZE, fitW), CODE_BOX.maxH / ((lines.length + gaps) * 1.5)));
  const lh = size * 1.5;

  // 排版：每行的基线（从 0 起），块之间的“⋯”、换文件时的文件名也占位置
  const rows = [];
  let y = size;
  lines.forEach((l, i) => {
    if (i > 0 && l.block !== lines[i - 1].block) {
      if (l.file) {
        y += lh * 0.2;
        rows.push({ kind: "file", y, i });
        y += lh;
      } else {
        rows.push({ kind: "gap", y: y - lh * 0.25, i });
        y += lh * 0.5;
      }
    }
    rows.push({ kind: "line", y, i });
    y += lh;
  });
  const contentH = y - lh + size * 0.5;
  const scrolls = contentH > CODE_BOX.maxH;
  const lineY = (i) => rows.find((r) => r.kind === "line" && r.i === i).y;
  const isSig = (i) => DEF_RE.test(lines[i].text) || /^\s*CREATE\s/i.test(lines[i].text);

  // 文件名；几页的镜在右上角标页码
  riseSegs(ctx, [{ text: file, family: FONT.code, size: 22, weight: 500, color: COLOR.dim }], CODE_BOX.x, CODE_BOX.y - 40, ramp(t, t0 + 0.1, t0 + 0.5));
  if (BP[key].length > 1) riseSegs(ctx, [num(`${p + 1} / ${BP[key].length}`, 20, COLOR.dim, 500)], CODE_BOX.x + boxW, CODE_BOX.y - 40, ramp(t, t0 + 0.1, t0 + 0.5), 0, "right");

  // 当前亮哪几行；换一组时 0.25 秒过渡
  let k = -1;
  for (let i = 0; i < marks.length; i++) if (t >= marks[i].at) k = i;
  const lit = (i, kk) => (kk < 0 ? null : marks[kk].hit.has(i));
  const blend = k >= 0 ? ease.outQuint(ramp(t, marks[k].at, marks[k].at + 0.25)) : 1;

  // 滚动：每念到一组，把这组行移到可视区中间偏上（钉住的签名占顶上一行）
  const maxScroll = Math.max(0, contentH - CODE_BOX.maxH);
  // 钉住的签名占的高度（一行签名加下面的细线和空隙）；停下时第一行完整的代码正好贴在它下面
  const pinZone = lh + size * 0.35;
  const tops = rows.filter((r) => r.kind === "line").map((r) => r.y - size);
  const targetOf = (m) => {
    const ys = [...m.hit].map(lineY);
    const mid = (Math.min(...ys) + Math.max(...ys)) / 2;
    const raw = Math.min(maxScroll, Math.max(0, mid - CODE_BOX.maxH * 0.45));
    if (raw <= 0) return 0;
    const fits = tops.map((y) => y - pinZone).filter((v) => v > 0 && v <= maxScroll + lh * 0.3);
    if (!fits.length) return raw;
    return fits.reduce((best, v) => (Math.abs(v - raw) < Math.abs(best - raw) ? v : best));
  };
  let scroll = 0;
  if (scrolls) for (const m of marks) scroll = lerp(scroll, targetOf(m), ease.inOutCubic(ramp(t, m.at - 0.1, m.at - 0.1 + SCROLL_SECS)));
  // 钉住的签名：可视区顶上已经滚出去的最后一个签名，连同它的多行参数；
  // 下一个签名已经到了顶上一行时不钉，直接看到它
  let pin = [];
  if (scrolls && scroll > 0) {
    let sig = -1;
    for (let i = 0; i < lines.length; i++) if (isSig(i) && lineY(i) - size < scroll + lh * 0.3) sig = i;
    if (sig >= 0) {
      pin = [sig];
      // Python 的多行参数取到冒号为止
      if (!(lines[sig].src ?? file).endsWith(".sql")) while (pin.length < 6 && !/:\s*(#.*)?$/.test(lines[pin[pin.length - 1]].text) && pin[pin.length - 1] + 1 < lines.length) pin.push(pin[pin.length - 1] + 1);
      const next = lines.findIndex((l, i) => i > pin[pin.length - 1] && isSig(i));
      if (next >= 0 && lineY(next) - size - scroll < pin.length * lh + pinZone) pin = [];
      if (lineY(sig) - size >= scroll) pin = [];  // 签名本身还整行露着
    }
  }

  const drawLine = (l, i, by, enter) => {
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
    ctx.rect(CODE_BOX.x - 10, by - lh, boxW + 20, lh * 1.4);
    ctx.clip();
    riseSegs(ctx, segs, CODE_BOX.x, by, enter);
    ctx.restore();
    // 亮着的行，行号左边一道朱红竖条
    if (on && enter > 0) {
      ctx.fillStyle = COLOR.acc;
      ctx.fillRect(CODE_BOX.x - 22, by - size * 0.95, 4, lh * 0.95 * blend * ease.outQuint(enter));
    }
  };

  const pinH = pin.length * lh;
  const pinBottom = pinH;
  const top = CODE_BOX.y;
  ctx.save();
  if (scrolls) {
    // 钉住的签名下面留一点空：正在滚出去的行在细线以下就裁掉
    const clipTop = pin.length ? pinBottom + size * 0.35 : -size * 0.2;
    ctx.beginPath();
    ctx.rect(CODE_BOX.x - 40, top + clipTop, boxW + 80, CODE_BOX.maxH - clipTop + size * 0.4);
    ctx.clip();
  }
  for (const r of rows) {
    const by = top + r.y - scroll;
    if (scrolls && (by < top - lh || by > top + CODE_BOX.maxH + lh * 2)) continue;
    // 进场按在可视区里的位置排先后，滚出来的行不再重新升起
    const order = Math.max(0, (by - top) / lh);
    const enter = ramp(t, t0 + 0.3 + order * 0.025, t0 + 0.7 + order * 0.025);
    if (r.kind === "file") {
      riseSegs(ctx, [{ text: lines[r.i].file, family: FONT.code, size: Math.min(20, size * 0.9), weight: 500, color: COLOR.dim }], CODE_BOX.x, by, enter);
    } else if (r.kind === "gap") {
      riseSegs(ctx, [{ text: "⋯", family: FONT.code, size, weight: 500, color: COLOR.dim }], CODE_BOX.x, by, enter);
    } else {
      drawLine(lines[r.i], r.i, by, enter);
    }
  }
  ctx.restore();
  // 钉住的签名和下面一道细线
  if (pin.length) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(CODE_BOX.x - 40, top - size * 0.2, boxW + 80, pinBottom + size * 0.3);
    ctx.clip();
    pin.forEach((i, j) => drawLine(lines[i], i, top + size + j * lh, 1));
    ctx.restore();
    ctx.fillStyle = COLOR.line;
    ctx.fillRect(CODE_BOX.x, top + pinBottom + size * 0.15, boxW, 1.5);
  }
  // 滚动时可视区上下边缘：还有代码的一侧画一道细线
  if (scrolls && scroll < maxScroll - 1) {
    ctx.fillStyle = COLOR.line;
    ctx.fillRect(CODE_BOX.x, top + CODE_BOX.maxH + size * 0.3, boxW, 1.5);
  }
}

// ---------- 右边的结果 ----------

const codeMono = (text, size, color = COLOR.ink, weight = 500) => ({ text, family: FONT.code, size, weight, color });
const up = (t, at, d = 0.4) => ramp(t, at, at + d);

// 2-2：单路的请求一条接一条、失败了加倍等待；多路并发后四条轨道交错发出
// 2-2 开头：两类数据来源，念到哪个升起哪行；讲爬取时整块升出
function drawSourceList(ctx, t) {
  const id = "2-2";
  const out = up(t, word(id, "由于爬取") - 0.5, 0.4);
  if (out >= 1) return;
  const groups = [
    { title: "销量数据", at: word(id, "销量数据"), y: 250, color: COLOR.acc,
      rows: SALES_SRC.map((s, i) => ({ ...s, at: word(id, ["2018", "Gamalytic", "人工核实"][i]) })) },
    { title: "特征数据", at: word(id, "特征数据"), y: 500, color: COLOR.ink,
      rows: PUB_SRC.map((s, i) => ({ ...s, at: word(id, ["游戏详情", "评测，", "评测，", "价格历史", "在线人数"][i]) + (i === 2 ? 0.25 : 0) })) },
  ];
  for (const g of groups) {
    riseSegs(ctx, [cjk(g.title, 26, g.color, 700)], RX, g.y, up(t, g.at), out);
    growLine(ctx, [[RX, g.y + 18], [RX + 480, g.y + 18]], ease.outQuint(up(t, g.at, 0.6)) * (1 - out), { color: COLOR.line, width: 2 });
    g.rows.forEach((r, i) => {
      const y = g.y + 64 + i * 46;
      riseSegs(ctx, [cjk(`${r.name[0]} ${r.name[1]}`, 22)], RX, y, up(t, r.at), out);
      if (r.n != null) riseSegs(ctx, [num(String(r.n), 26), cjk(" 款", 20, COLOR.dim)], RX + 480, y, up(t, r.at + 0.1), out, "right");
    });
  }
}

function drawRate(ctx, t) {
  const id = "2-2";
  drawSourceList(ctx, t);
  const t0 = word(id, "由于爬取");
  const unstable = word(id, "不稳定");
  const widen = word(id, "提高两次请求间隔");
  const backoff = word(id, "依次用");
  const most = word(id, "最多重试四次");
  const multi = word(id, "多路并发采用");
  const pool = word(id, "线程池");
  const conns = word(id, "请求池");
  const gap = word(id, "间隔优化");
  const laneY = 330;
  const bar = 64;  // 一次请求占的长度：发出到收到回复
  const single = 1 - ramp(t, multi, multi + 0.3);
  const four = ease.outQuint(ramp(t, multi + 0.2, multi + 0.8));
  // 单路：发出、等回复、再发下一个；提高间隔后两次请求之间空得更开
  riseSegs(ctx, [cjk("单路", 22, COLOR.dim)], RX, laneY - 50, up(t, t0 - 0.2), up(t, multi, 0.3));
  if (single > 0) {
    ctx.save();
    ctx.globalAlpha *= single;
    growLine(ctx, [[RX, laneY + 30], [RX + 480, laneY + 30]], ease.outQuint(up(t, t0, 0.6)), { color: COLOR.line, width: 2 });
    const space = lerp(10, 44, ease.inOutCubic(up(t, widen, 0.8)));
    for (let j = 0; j < 7; j++) {
      const x = RX + j * (bar + space);
      if (x + bar > RX + 480) break;
      const p = ease.outQuint(up(t, t0 + 0.3 + j * 0.45, 0.4));
      if (p <= 0) continue;
      const fail = j === 2 && t >= unstable;
      ctx.fillStyle = fail ? COLOR.acc : COLOR.ink;
      ctx.globalAlpha = (fail ? 0.9 : 0.75) * single;
      ctx.fillRect(x, laneY + 6, bar * p, 24);
    }
    ctx.restore();
    riseSegs(ctx, [codeMono("429 / 超时", 18, COLOR.acc)], RX + 2 * (bar + 10), laneY - 4, up(t, unstable + 0.2), up(t, multi, 0.3));
  }
  // 多路并发：四条轨道，相邻两条只差一个发出间隔
  if (four > 0) {
    for (let lane = 0; lane < 4; lane++) {
      const y = laneY - 20 + lane * 44;
      growLine(ctx, [[RX, y + 30], [RX + 480, y + 30]], four, { color: COLOR.line, width: 2 });
      for (let j = 0; j < 6; j++) {
        const x = RX + lane * 36 + j * (bar + 16);
        if (x + bar > RX + 480) break;
        const p = ease.outQuint(up(t, multi + 0.4 + lane * 0.08 + j * 0.12, 0.35));
        if (p <= 0) continue;
        ctx.fillStyle = COLOR.ink;
        ctx.globalAlpha = 0.75;
        ctx.fillRect(x, y + 6, bar * p, 24);
        ctx.globalAlpha = 1;
      }
    }
  }
  riseSegs(ctx, [cjk("线程池 ", 22, COLOR.dim), num("4", 30), cjk(" 线程", 22, COLOR.dim)], RX, laneY - 50, up(t, pool));
  riseSegs(ctx, [cjk("连接复用 ", 20, COLOR.dim), num("32", 26), cjk(" 条", 20, COLOR.dim)], RX + 480, laneY - 50, up(t, conns), 0, "right");
  // 发出间隔：第一、二条轨道第一次请求的发出时刻之间
  const gp = ease.outQuint(up(t, gap, 0.5));
  if (gp > 0) {
    const x0 = RX;
    const x1 = RX + 36;
    const y = laneY + 170;
    growLine(ctx, [[x0, y - 14], [x0, y], [x1, y], [x1, y - 14]], gp, { color: COLOR.acc, width: 2 });
    riseSegs(ctx, [cjk("发出间隔", 20, COLOR.acc)], x1 + 16, y + 6, up(t, gap + 0.2));
    riseSegs(ctx, [cjk("合计 ", 22, COLOR.dim), num("4", 34, COLOR.acc), cjk(" 次/秒", 22, COLOR.dim)], RX + 480, y + 6, up(t, gap + 0.5), 0, "right");
  }
  // 指数退避：失败后等 2、4、8、16 秒再试
  const ry = 640;
  riseSegs(ctx, [cjk("重试前等待", 22, COLOR.dim)], RX, ry, up(t, backoff - 0.2));
  CODE_FACTS.retries.forEach((s, i) => {
    const y = ry + 60 + i * 54;
    const p = up(t, backoff + 0.3 + i * 0.45, 0.6);
    if (p <= 0) return;
    ctx.fillStyle = COLOR.ink;
    ctx.fillRect(RX, y - 20, s * 18 * ease.outExpo(p), 26);
    riseSegs(ctx, [num(String(s), 28), cjk(" 秒", 20, COLOR.dim)], RX + s * 18 + 14, y + 4, up(t, backoff + 0.3 + i * 0.45 + 0.3));
  });
  riseSegs(ctx, [cjk("最多 ", 22, COLOR.dim), num("4", 34, COLOR.acc), cjk(" 次", 22, COLOR.dim)], RX + 480, ry, up(t, most), 0, "right");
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
      riseSegs(ctx, [codeMono(p, 22, i === parts.length - 1 ? COLOR.acc : COLOR.ink, 600)], x, y, up(t, at + i * 0.3));
      setFont(ctx, FONT.code, 22, 600);
      x += ctx.measureText(p).width;
    });
    riseSegs(ctx, [cjk(tail, 20, COLOR.dim)], RX, y + 36, up(t, at + 0.9));
  };
  keyRow(["413150", "|2018-07-01", "|lang:schinese"], word(id, "截止日和口径"), 490, "× 15 口径");
  keyRow(["413150", "|2018-07-01", "|3"], word(id, "截止日和段号"), 610, "× 5 段");
  // 不冲突：这一款 3 个截止日一共 64 个请求，各有各的键；不重复：有定论的跳过
  const apart = word(id, "不冲突");
  riseSegs(ctx, numUnit(rolled(64, up(t, apart, 1.0)), "次", 56, COLOR.acc), RX, 750, up(t, apart));
  const again = word(id, "不重复");
  const tag = (text, at, y, color) => {
    const p = up(t, at, 0.5);
    growBox(ctx, RX, y - 34, 480, 50, p, { color, width: 2 });
    riseSegs(ctx, [cjk(text, 20, color)], RX + 16, y, up(t, at + 0.1));
  };
  tag("跳过：200、未收录、空结果", again, 850, COLOR.ink);
  tag("重试：超时、断线、parse_error", again + 0.4, 920, COLOR.acc);
}

// 2-6：五张表 raw → cleaned 的行数，念到哪张表就在那一行标上做了什么；最后是事务
function drawCleanRows(ctx, t) {
  const id = "2-6";
  const start = s0(id) + 0.6;
  const notGame = word(id, "非游戏应用不写入");
  const earliest = word(id, "上架时间中最早");
  const merge = word(id, "评测统计合并");
  const at = {
    "检查类型": [notGame, earliest + 0.6],
    "评测统计合并": [merge, merge + 0.5],
    "切段": word(id, "变价时刻"),
    "换算小时": word(id, "每月玩家小时"),
    "合并": word(id, "每月玩家小时") + 0.8,
  };
  CODE_FACTS.cleanRows.forEach((r, i) => {
    const y = 250 + i * 112;
    const red = (i === 0 && t >= notGame) || (i === 1 && t >= merge);
    const color = red ? COLOR.acc : COLOR.ink;
    riseSegs(ctx, [cjk(r.from + " ", 22, COLOR.dim), num(String(r.a), 26, COLOR.ink, 500), cjk("  →  ", 22, COLOR.dim), cjk(r.to ? r.to + " " : "", 22, color), num(String(r.b), 26, color)], RX, y, up(t, start + i * 0.2));
    if (r.drops) r.drops.forEach((d, j) => riseSegs(ctx, [cjk(d, 20, COLOR.acc)], RX + j * 200, y + 40, up(t, at[r.key][j] + 0.2)));
    if (r.tag) riseSegs(ctx, [cjk(r.tag, 20, COLOR.dim)], RX, y + 40, up(t, at[r.tag]));
  });
  // 事务：删旧表、建新表、写入一起提交；出错整体撤销，旧表原样
  const tx = word(id, "通过事务");
  const p = up(t, tx, 0.5);
  growBox(ctx, RX, 820, 480, 150, p, { color: COLOR.acc, width: 3 });
  riseSegs(ctx, [disp("事务", 28, COLOR.acc)], RX + 24, 868, up(t, tx + 0.1));
  riseSegs(ctx, [codeMono("DROP → CREATE → INSERT", 18, COLOR.ink)], RX + 24, 908, up(t, tx + 0.3));
  riseSegs(ctx, [cjk("出错 → 回滚，旧表保留", 20, COLOR.acc)], RX + 24, 946, up(t, tx + 0.6));
}

// 2-8：四个条件，训练、校准、查询的行数
function drawConditions(ctx, t) {
  const id = "2-8";
  const conds = [["有 2018 玩家数", "有玩家数", "JOIN"], ["是游戏", "是游戏", "JOIN"], ["评测数 > 0", "评测数大于零", "JOIN"], ["已上架", "已上架", "WHERE"]];
  const join = word(id, "表连接");
  const where = word(id, "where");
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
  // 三类先随开头一句升起，行数在条件讲完后滚出
  const rows = [["训练", FACTS.train, join + 0.6], ["校准", FACTS.calib, where + 0.5], ["查询", FACTS.query, where + 0.8]];
  rows.forEach(([name, n, at], i) => {
    const y = 640 + i * 90;
    riseSegs(ctx, [cjk(name, 26, COLOR.dim)], RX, y, up(t, word(id, name)));
    riseSegs(ctx, numUnit(rolled(n, up(t, at, 1.0)), "行", 48, i === 0 ? COLOR.acc : COLOR.ink), RX + 100, y, up(t, at));
  });
}

// 2-9：Team Fortress 2 的原价折线，记错的一截
function drawPrices(ctx, t) {
  const id = "2-9";
  const a = word(id, "前后原价一致");
  riseSegs(ctx, [cjk("同一时刻多条 ", 20, COLOR.dim), num("490", 28), cjk(" 处", 20, COLOR.dim)], RX, 250, up(t, a + 0.3));
  const d30 = word(id, "最多算三十天");
  riseSegs(ctx, [cjk("折扣超过 30 天 ", 20, COLOR.dim), num("4380", 28), cjk(" 段", 20, COLOR.dim)], RX, 300, up(t, d30 + 0.3));
  // 折线：2017-11 到 2019-03，原价一直 0，2018-05-30 到 11-07 记成 19.99
  const wrong = word(id, "ITAD 错误");
  const fix = word(id, "前后一致的原价");
  const day = (y, m, d) => Date.UTC(y, m - 1, d);
  const x0 = day(2017, 11, 1);
  const x1 = day(2019, 3, 1);
  const X = (ms) => RX + 20 + ((ms - x0) / (x1 - x0)) * 440;
  const base = 560;
  const top = 420;
  const pts = [[X(x0), base], [X(day(2018, 5, 30)), base], [X(day(2018, 5, 30)), top], [X(day(2018, 11, 7)), top], [X(day(2018, 11, 7)), base], [X(x1), base]];
  const lp = ease.outQuint(up(t, wrong - 0.2, 1.0));
  riseSegs(ctx, [cjk("Team Fortress 2", 24)], RX, 380, up(t, wrong - 0.2));
  growLine(ctx, [[RX, base + 2], [RX + 480, base + 2]], lp, { color: COLOR.line, width: 2 });
  growLine(ctx, pts, lp, { color: COLOR.ink, width: 3 });
  const redP = ease.outQuint(up(t, wrong + 0.6, 0.5));
  if (redP > 0) growLine(ctx, pts.slice(1, 5), redP, { color: COLOR.acc, width: 4 });
  const cx = X(day(2018, 7, 1));
  growLine(ctx, [[cx, base + 30], [cx, top - 40]], ease.outQuint(up(t, wrong + 0.3, 0.4)), { color: COLOR.dim, width: 2, dash: [6, 6] });
  riseSegs(ctx, [cjk("截止日", 18, COLOR.dim)], cx, base + 56, up(t, wrong + 0.4), 0, "center");
  riseSegs(ctx, [num("19.99", 20, COLOR.acc)], (pts[2][0] + pts[3][0]) / 2, top - 12, up(t, wrong + 0.6), 0, "center");
  riseSegs(ctx, [num("19.99", 26, COLOR.dim), cjk("  →  ", 22, COLOR.dim), num("0", 26, COLOR.acc)], RX, 660, up(t, fix));
  riseSegs(ctx, [cjk("原价记错 ", 20, COLOR.dim), num("82", 28, COLOR.acc), cjk(" 个样本", 20, COLOR.dim)], RX, 710, up(t, fix + 0.3));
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
  const hundred = word(id, "最多100条");
  const weigh = word(id, "按段加权");
  const half = word(id, "权重过半");
  const hrs = word(id, "人均小时");
  riseSegs(ctx, [cjk("ARK: Survival Evolved", 24)], RX, 230, up(t, rnd - 0.3));
  const ax = RX;
  const aw = 480;
  const ay = 520;
  growLine(ctx, [[ax, ay], [ax + aw, ay]], ease.outQuint(up(t, rnd, 0.6)), { color: COLOR.ink, width: 2 });
  riseSegs(ctx, [cjk("上架", 18, COLOR.dim)], ax, ay + 136, up(t, rnd + 0.2));
  riseSegs(ctx, [num("2018-07-01", 18, COLOR.dim, 500)], ax + aw, ay + 136, up(t, rnd + 0.2), 0, "right");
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
  riseSegs(ctx, [cjk("每点 ", 18, COLOR.dim), num("× 1406", 22, COLOR.acc)], ax, ay + 186, up(t, weigh + 0.3));
  riseSegs(ctx, [cjk("普通中位数 ", 20, COLOR.dim), num("95.3", 32, COLOR.dim), cjk(" 小时", 20, COLOR.dim)], RX, 760, up(t, half));
  riseSegs(ctx, [cjk("加权中位数 ", 20, COLOR.acc), num("121.8", 40, COLOR.acc), cjk(" 小时", 20, COLOR.acc)], RX, 830, up(t, half + 0.4));
  riseSegs(ctx, [cjk("模型特征｜信号 B", 22, COLOR.ink)], RX, 890, up(t, hrs));
}

// 4-3：dim_game ← fact_sales ← 汇总表，外键箭头
function drawSchemaKeys(ctx, t) {
  const id = "4-3";
  const pk = word(id, "主键");
  const uq = word(id, "仅有一行");
  const fk = word(id, "维度表");
  const ref = word(id, "引用中心表");
  const box = (name, y, at, acc, tag) => {
    const p = ramp(t, at, at + 0.5);
    growBox(ctx, RX, y, 420, 76, p, { color: acc ? COLOR.acc : COLOR.ink, width: acc ? 3 : 2 });
    riseSegs(ctx, [codeMono(name, 26, acc ? COLOR.acc : COLOR.ink, 600)], RX + 24, y + 48, ramp(t, at + 0.15, at + 0.55));
    if (tag) riseSegs(ctx, [codeMono(tag, 18, COLOR.dim)], RX + 400, y + 46, ramp(t, at + 0.3, at + 0.7), 0, "right");
  };
  // 开头一句：数仓规模，讲建表时升出
  const scale = word(id, "十一张表");
  const gone = up(t, word(id, "建表语句") - 0.5, 0.4);
  riseSegs(ctx, numUnit(rolled(11, up(t, scale, 0.8)), "张表", 64), RX, 400, up(t, scale), gone);
  riseSegs(ctx, numUnit(rolled(362, up(t, word(id, "三百六十余万行"), 1.0)), "万行", 64), RX, 520, up(t, word(id, "三百六十余万行")), gone);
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
  const fk = word(id, "外键的完整性约束");
  const commit = word(id, "不会无故丢失数据");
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
  const keep = word(id, "销量取这一行");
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
  riseSegs(ctx, [cjk("Baldur", 24)], RX + 18, 236, up(t, t0 + 0.2));
  const dwRows = CODE_FACTS.baldurDw;
  riseSegs(ctx, [cjk("数仓 ", 20, COLOR.dim), num(String(dwRows.length), 24), cjk(" 款  ", 20, COLOR.dim), num("0.16", 24), cjk(" 秒", 20, COLOR.dim)], RX, 300, up(t, dw + 0.2));
  dwRows.forEach((n, i) => riseSegs(ctx, [cjk(n, 19)], RX + 18, 344 + i * 38, up(t, dw + 0.4 + i * 0.08)));
  // Steam 补上的：中英文各问一次，有官方中文名的配上中文名（博德之门3）
  const stRows = CODE_FACTS.baldurSteam;
  riseSegs(ctx, [cjk("Steam ", 20, COLOR.dim), num(String(stRows.length), 24), cjk(" 款  ", 20, COLOR.dim), num("3.5", 24), cjk(" 秒", 20, COLOR.dim)], RX, 460, up(t, st + 0.2));
  stRows.forEach(([n, z], i) => {
    const segs = [cjk(n, 19, i === 0 ? COLOR.acc : COLOR.ink)];
    if (z) segs.push(cjk("  " + z, 19, i === 0 ? COLOR.acc : COLOR.dim));
    riseSegs(ctx, segs, RX + 18, 504 + i * 38, up(t, st + 0.5 + i * 0.08));
  });
  riseSegs(ctx, [num("1086940", 19, COLOR.acc, 500)], RX + 540, 504, up(t, st + 0.8), 0, "right");
  growBox(ctx, RX, 840, 480, 54, up(t, ap, 0.5), { color: COLOR.acc, width: 2 });
  riseSegs(ctx, [num("1086940", 24, COLOR.acc)], RX + 18, 876, up(t, ap + 0.2));
  riseSegs(ctx, [cjk("直接查询", 20, COLOR.acc)], RX + 462, 876, up(t, ap + 0.4), 0, "right");
}

// 5-3：第 1 页是一款游戏的现场 ETL 两步，第 2 页是市场里日期最旧的几款，每 60 秒刷新排头那款
function drawRefresh(ctx, t) {
  const id = "5-3";
  const t0 = s0(id) + 0.6;
  const crawl = word(id, "采集");
  const load = word(id, "写入 MySQL");
  const upd = word(id, "更新市场数据");
  const turn = word(id, "此外");
  const old = word(id, "数据最旧");
  const tick = word(id, "60 秒");
  // 第 1 页：翻页时淡出
  ctx.save();
  ctx.globalAlpha *= 1 - up(t, turn, PAGE_TURN);
  if (t < turn + PAGE_TURN) {
    riseSegs(ctx, [cjk("博德之门3", 26)], RX, 240, up(t, t0));
    riseSegs(ctx, [codeMono("1086940", 20, COLOR.dim)], RX, 280, up(t, t0 + 0.1));
    const steps = [[crawl, "采集 · 清洗 · 估算", "model.query"], [load, "装载", "etl.warehouse --appid"]];
    steps.forEach(([at, name, cmd], i) => {
      const y = 400 + i * 130;
      const lit = t >= at && (i + 1 === steps.length ? t < upd : t < steps[i + 1][0]);
      growBox(ctx, RX, y - 40, 480, 96, up(t, at, 0.5), { color: lit ? COLOR.acc : COLOR.ink, width: lit ? 3 : 2 });
      riseSegs(ctx, [num(String(i + 1), 24, COLOR.acc), cjk("  " + name, 26)], RX + 22, y, up(t, at + 0.1));
      riseSegs(ctx, [codeMono(cmd, 18, COLOR.dim)], RX + 58, y + 36, up(t, at + 0.2));
    });
    growArrow(ctx, [[RX + 40, 456], [RX + 40, 486]], up(t, load - 0.2, 0.4), { color: COLOR.ink, width: 2 });
    growArrow(ctx, [[RX + 40, 586], [RX + 40, 636]], up(t, upd - 0.2, 0.4), { color: COLOR.acc, width: 3 });
    riseSegs(ctx, [codeMono("v_market", 24), cjk("  +1 款", 28, COLOR.acc)], RX, 690, up(t, upd));
  }
  ctx.restore();
  if (t < turn) return;
  // 第 2 页：截止日从旧到新；念到“60 秒”排头那款换成今天、移到最后，下一款顶上来
  const rows = CODE_FACTS.stalest;
  riseSegs(ctx, [codeMono("v_market", 20, COLOR.dim), cjk("  截止日从旧到新", 20, COLOR.dim)], RX, 240, up(t, turn + 0.2));
  const shift = ease.inOutCubic(up(t, tick + 0.5, 0.7));
  rows.forEach(([date, name], i) => {
    const at = turn + 0.3 + i * 0.12;
    const first = i === 0;
    const y = 330 + (first ? lerp(0, rows.length - 1, shift) : i - shift) * 80;
    const today = first && t >= tick;
    riseSegs(ctx, [num(today ? "2026-11-30" : date, 22, today ? COLOR.acc : COLOR.dim, 500)], RX, y, up(t, at));
    riseSegs(ctx, [cjk(name, 22)], RX + 170, y, up(t, at + 0.05));
  });
  // 排头那款描朱红：念到“数据最旧”框住第一行，换成今天后框跟到新的排头
  growBox(ctx, RX - 20, 330 - 40, 540, 60, up(t, old, 0.5), { color: COLOR.acc, width: 3 });
  riseSegs(ctx, [cjk("每 ", 22, COLOR.dim), num("60", 30), cjk(" 秒 ", 22, COLOR.dim), num("1", 30), cjk(" 款", 22, COLOR.dim)], RX, 700, up(t, tick));
}

const RESULTS = {
  "2-2": drawRate, "2-5": drawKeys, "2-6": drawCleanRows, "2-8": drawConditions, "2-9": drawPrices, "2-10": drawWindows,
  "4-3": drawSchemaKeys, "4-4": drawLoadLog, "4-5": drawLatest,
  "4-9": (c, t) => drawViewBoard(c, t, "4-9"), "4-10": (c, t) => drawViewBoard(c, t, "4-10"),
  "4-11": (c, t) => drawViewBoard(c, t, "4-11"), "4-12": (c, t) => drawViewBoard(c, t, "4-12"),
  "5-2": drawCandidates, "5-3": drawRefresh,
};
if (typeof INSERT_RESULTS !== "undefined") Object.assign(RESULTS, INSERT_RESULTS);

// 代码镜在下一镜开头 0.4 秒里整屏升出去
function drawCode(ctx, chart, t) {
  for (const id of Object.keys(CODE_SHOTS)) {
    if (!inStory(id) || !visible(id, t)) continue;
    withExit(ctx, exitOf(id, t), () => {
      drawCodePanel(ctx, id, t);
      const right = CODE_SHOTS[id].right;
      if (right) {
        // 右边的代码窗：整个往右挪，宽度是剩下的版面
        ctx.save();
        ctx.translate(RIGHT_CODE_X - CODE_BOX.x, 0);
        drawCodePanel(ctx, id, t, id + "R", W - RIGHT_CODE_X - CODE_BOX.x);
        ctx.restore();
      } else RESULTS[id](ctx, t);
    });
  }
}

PARTS.push({ first: "2-1", last: "5-6", prepare: prepareCode, draw: drawCode });
