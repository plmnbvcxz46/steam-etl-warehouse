// 插入的代码镜（script.md 第六、七板块）：左边是仓库里原有的 numpy、pandas、matplotlib 代码，
// 右边多数是这段代码画出的图（docs/figures/，拷进构建目录 img/），先压淡，念到 lit 那个词时亮起；
// 6-1、6-2、6-4 没有现成的图，右边按真实数字画几块。
// 先于 code.js 载入，由 code.js 并进 CODE_SHOTS、RESULTS；story 里没有这几镜时各处跳过。

const INSERT_FIGURES = {
  "6-3": { file: "method_comparison.png", lit: "分布曲线" },
  "6-5": { file: "feature_importance.png", lit: "竖线" },
  "6-6": { file: "signal_b_fit.png", lit: "对数直线" },
  "6-7": { file: "fusion_by_reviews_with_b.png", lit: "第一路" },
  "6-8": { file: "calibration_comparison_all.png", lit: "一次解出" },
  "7-1": { file: "finebi-2-price.png", dir: "docs/figures/finebi/", lit: "groupby" },
};

const INSERT_CODE = {
  "6-1": {
    file: "src/model/analysis/model_inputs.py", codeW: 1060,
    blocks: [
      { from: "def expand_tags(", n: 1 },
      { from: "for tag_string in tags:", to: "return pd.DataFrame(rows" },
      { from: "def merge_languages(", to: "return merged" },
      { from: "def build_inputs(", to: "return pd.concat(" },
      { file: "src/model/analysis/evaluation.py", from: "samples[\"ln_k\"] = np.log(", n: 1 },
    ],
    marks: [
      { word: "0/1 列", lines: ["game_tags = set(tag_string.split(", "rows.append([1 if tag in game_tags"] },
      { word: "加成九组", lines: ["merged[group] = samples[columns].sum(axis=1)"] },
      { word: "pd.concat", lines: ["return pd.concat("] },
      { word: "自然对数", lines: ["samples[\"ln_k\"] = np.log("] },
    ],
  },
  "6-2": {
    file: "src/model/analysis/evaluation.py", codeW: 1060,
    blocks: [
      { from: "def score(true_ln_k, predicted_ln_k):", n: 1 },
      { from: "errors = np.asarray(predicted_ln_k)", to: "return {\"rmse\": rmse" },
    ],
    marks: [
      { word: "误差数组", lines: ["errors = np.asarray(predicted_ln_k) - np.asarray(true_ln_k)"] },
      { word: "开方", lines: ["rmse = np.sqrt(np.mean(errors**2))"] },
      { word: "换回比值", lines: ["ratio = np.exp(errors)"] },
      { word: "零点七到一点三", lines: ["hits = (ratio >= HIT_LOW) & (ratio <= HIT_HIGH)"] },
      { word: "比例就是", lines: ["return {\"rmse\": rmse, \"hit_rate\": hits.mean()}"] },
    ],
  },
  "6-3": {
    file: "src/model/viz/method_comparison.py", codeW: 1100,
    blocks: [
      { from: "fig = plt.figure(figsize=", to: "fig.savefig(output_path" },
      { from: "bars = ax.bar(names", n: 2 },
    ],
    marks: [
      { word: "plt.figure", lines: ["fig = plt.figure("] },
      { word: "add_gridspec", lines: ["grid = fig.add_gridspec("] },
      { word: "分布曲线", lines: ["draw_distribution(fig.add_subplot("] },
      { word: "画柱子", lines: ["bars = ax.bar(names"] },
      { word: "bar_label", lines: ["ax.bar_label(bars"] },
      { word: "savefig", lines: ["fig.savefig(output_path"] },
    ],
  },
  "6-4": {
    file: "src/model/analysis/evaluation.py", codeW: 1060,
    blocks: [
      { from: "rng = np.random.default_rng(seed)", n: 4 },
      { file: "src/model/analysis/signal_a.py", from: "predicted = np.empty(len(ln_k))", to: "predicted[is_test] = model.predict(" },
    ],
    marks: [
      { word: "固定随机种子", lines: ["rng = np.random.default_rng(seed)", "shuffled = rng.permutation(n_samples)"] },
      { word: "对五取余", lines: ["folds[shuffled] = np.arange(n_samples) % N_FOLDS"] },
      { word: "整列比较", lines: ["is_test = folds == fold"] },
      { word: "取反", lines: ["model.fit(inputs[~is_test], ln_k[~is_test])"] },
      { word: "布尔索引", lines: ["predicted[is_test] = model.predict(inputs[is_test])"] },
    ],
  },
  "6-5": {
    file: "src/model/analysis/feature_importance.py", codeW: 1100,
    blocks: [
      { from: "def shuffle_group(", n: 1 },
      { from: "shuffled = test_inputs.copy()", to: "return shuffled" },
      { file: "src/model/viz/feature_importance.py", from: "ax.axvline(baseline, color=BASELINE_COLOR", n: 1 },
      { from: "ax.hlines(positions, baseline, means", n: 3 },
    ],
    marks: [
      { word: "同组特征", lines: ["def shuffle_group("] },
      { word: "随机置换", lines: ["order = rng.permutation(len(test_inputs))"] },
      { word: "to_numpy", lines: ["shuffled[columns] = test_inputs[columns].to_numpy()[order]"] },
      { word: "竖线", lines: ["ax.axvline(baseline"] },
      { word: "横向线段", lines: ["ax.hlines(positions, baseline"] },
      { word: "圆点", lines: ["ax.plot(means, positions"] },
    ],
  },
  "6-6": {
    file: "src/model/analysis/signal_b.py", codeW: 1100,
    blocks: [
      { from: "def fit_line(x, y):", n: 1 },
      { from: "b, a = np.polyfit(x, y, 1)", n: 2 },
      { from: "for fold in range(N_FOLDS):", to: "predicted[is_test] = ln_players" },
    ],
    marks: [
      { word: "总游玩小时", lines: ["ln_players = np.log(total_hours[is_test]) - guessed_ln_h"] },
      { word: "polyfit", lines: ["b, a = np.polyfit(x, y, 1)"] },
      { word: "其余四折", lines: ["a, b = fit_line(ln_t[~is_test], ln_h[~is_test])"] },
      { word: "对数相减", lines: ["guessed_ln_h = a + b * ln_t[is_test]", "ln_players = np.log(total_hours[is_test]) - guessed_ln_h"] },
    ],
  },
  "6-7": {
    file: "src/model/analysis/fusion.py", codeW: 1100,
    blocks: [{ from: "bins = np.digitize(", to: "fused[fuse_rows] = a_share" }],
    marks: [
      { word: "np.digitize", lines: ["bins = np.digitize(total_reviews"] },
      { word: "第一路", lines: ["fused = ln_a.copy()"] },
      { word: "标准差", lines: ["sigma_a = np.std(", "sigma_b = np.std("] },
      { word: "占比越大", lines: ["weight_a = 1 / sigma_a**2", "weight_b = 1 / sigma_b**2", "a_share = weight_a / (weight_a + weight_b)"] },
      { word: "加权合并", lines: ["fused[fuse_rows] = a_share"] },
    ],
  },
  "6-8": {
    file: "src/model/analysis/calibration.py", codeW: 1100,
    blocks: [{ from: "def fit_a_calibration(", to: "return coefficients" }],
    marks: [
      { word: "column_stack", lines: ["columns = np.column_stack("] },
      { word: "np.linalg.lstsq", lines: ["coefficients, *_ = np.linalg.lstsq("] },
    ],
  },
  "7-1": {
    file: "src/web/board.py", codeW: 1100,
    blocks: [
      { from: "def fetch(sql):", to: "df = pd.DataFrame(" },
      { from: "def price_tier(p):", to: "return \"$60+\"" },
      { from: "def price():", to: "return records(g.reindex" },
    ],
    marks: [
      { word: "DataFrame", lines: ["df = pd.DataFrame(list(cur.fetchall())"] },
      { word: "map 按原价", lines: ["df[\"tier\"] = df[\"price\"].map(price_tier)", "def price_tier(p):"] },
      { word: "groupby", lines: ["g = df.groupby(\"tier\").agg("] },
    ],
  },
};

// 6-4 右边：样本表前 20 款的真实折号，make_folds(9623) 的结果（种子是 evaluation.FOLD_SEED）
const FOLDS_HEAD = [4, 3, 2, 0, 2, 1, 4, 1, 1, 1, 2, 4, 4, 3, 1, 2, 2, 0, 4, 4];

const INSERT_IMG = {};

// 右边的图：白底卡片，先压淡，念到 lit 时亮起；卡片上方一行小字写文件名
function drawFigure(ctx, t, id) {
  const fig = INSERT_FIGURES[id];
  const img = INSERT_IMG[id];
  if (!img || !img.naturalWidth) return;
  const enter = ease.outQuint(up(t, s0(id) + 0.4, 0.6));
  const lit = ease.inOutCubic(up(t, word(id, fig.lit), 0.5));
  const cx = 1575;
  const cy = 540;
  const s = Math.min(600 / img.naturalWidth, 640 / img.naturalHeight);
  const w = img.naturalWidth * s;
  const h = img.naturalHeight * s;
  ctx.save();
  ctx.translate(0, (1 - enter) * 40);
  ctx.globalAlpha *= enter * lerp(0.3, 1, lit);
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(cx - w / 2 - 16, cy - h / 2 - 16, w + 32, h + 32);
  ctx.strokeStyle = COLOR.line;
  ctx.lineWidth = 2;
  ctx.strokeRect(cx - w / 2 - 16, cy - h / 2 - 16, w + 32, h + 32);
  ctx.drawImage(img, cx - w / 2, cy - h / 2, w, h);
  ctx.restore();
  riseSegs(ctx, [mono((fig.dir ?? "docs/figures/model/") + fig.file, 18, COLOR.dim)], cx - w / 2 - 16, cy - h / 2 - 34, up(t, s0(id) + 0.5));
}

// 6-1 右边：三块列依次长出，念到“左右拼接”时并成一条 211 列；念到“自然对数”写 ln k 的均值
function drawInputs(ctx, t) {
  const id = "6-1";
  const x = 1270;
  const parts = [["数值", "10", "0/1 列", 10], ["语言", "9", "加成九组", 9], ["标签", "192", "0/1 列", 192]];
  const join = ease.inOutCubic(up(t, word(id, "左右拼接"), 0.7));
  const order = [2, 1, 0];  // 念的顺序：标签、语言、数值（数值列跟着 pd.concat 出来）
  const full = 560;
  let offset = 0;
  parts.forEach(([name, n, w, cols], i) => {
    const at = i === 0 ? word(id, "pd.concat") : word(id, w);
    const width = Math.max(26, (cols / 211) * full);
    // 散开时三块上下排，并起来时左右接成一条
    const y = lerp(260 + order.indexOf(i) * 0 + [400, 250, 100][i], 480, join);
    const bx = lerp(x, x + offset, join);
    growBox(ctx, bx, y, width, 64, up(t, at, 0.5), { color: i === 2 ? COLOR.acc : COLOR.ink, width: 2 });
    riseSegs(ctx, [cjk(name + " ", 22, COLOR.dim), num(n, 28), cjk(" 列", 22, COLOR.dim)], x, y - 14, up(t, at + 0.1), join);
    offset += width;
  });
  riseSegs(ctx, [num("211", 56, COLOR.acc), cjk(" 列", 26, COLOR.dim)], x, 640, up(t, word(id, "左右拼接") + 0.5));
  riseSegs(ctx, [num("9623", 30), cjk(" 款游戏 × ", 22, COLOR.dim), num("211", 30), cjk(" 列", 22, COLOR.dim)], x, 700, up(t, word(id, "左右拼接") + 0.7));
  riseSegs(ctx, [{ text: "ln k", family: FONT.code, size: 30, weight: 500, color: COLOR.acc }, cjk("  均值 ", 22, COLOR.dim), num("4.38", 30)], x, 800, up(t, word(id, "自然对数")));
}

// 6-2 右边：成绩怎么算，最下面是树模型的五折成绩（和镜 3-9、PPT 第 15 页同一组数）
function drawScore(ctx, t) {
  const id = "6-2";
  const x = 1250;
  const code = (text, color = COLOR.ink) => ({ text, family: FONT.code, size: 24, weight: 500, color });
  riseSegs(ctx, [cjk("误差  ", 24, COLOR.dim), code("预测 ln k − 真值 ln k")], x, 330, up(t, word(id, "误差数组")));
  riseSegs(ctx, [cjk("均方根误差  ", 24, COLOR.dim), code("√ mean(误差²)")], x, 410, up(t, word(id, "开方")));
  riseSegs(ctx, [cjk("比值  ", 24, COLOR.dim), code("e^误差 = 估计 ÷ 真值")], x, 490, up(t, word(id, "换回比值")));
  riseSegs(ctx, [cjk("估对  ", 24, COLOR.acc), code("0.7 ≤ 估计 ÷ 真值 ≤ 1.3", COLOR.acc)], x, 570, up(t, word(id, "零点七到一点三")));
  const done = word(id, "比例就是");
  growLine(ctx, [[x, 640], [x + 560, 640]], ease.outQuint(up(t, done, 0.5)), { color: COLOR.line, width: 2, cap: "butt" });
  riseSegs(ctx, [cjk("树模型五折  ", 22, COLOR.dim), cjk("误差 ", 22, COLOR.dim), num("0.696", 40), cjk("   估对 ", 22, COLOR.dim), num("46.0", 40, COLOR.acc), cjk("%", 22, COLOR.acc)], x, 710, up(t, done + 0.2));
}

// 6-4 右边：20 格折号，念到“对五取余”依次写上；念到“整列比较”时 0 号折变朱红（考试），其余是训练
function drawFoldCells(ctx, t) {
  const id = "6-4";
  const x0 = 1270;
  const y0 = 330;
  const cell = 54;
  const deal = word(id, "对五取余");
  const cmp = word(id, "整列比较");
  const neg = word(id, "取反");
  riseSegs(ctx, [cjk("样本表前 20 款的折号", 22, COLOR.dim)], x0, y0 - 30, up(t, s0(id) + 0.5));
  FOLDS_HEAD.forEach((f, i) => {
    const cx = x0 + (i % 10) * cell;
    const cy = y0 + Math.floor(i / 10) * (cell + 20);
    const test = f === 0 && t >= cmp;
    growBox(ctx, cx, cy, cell - 8, cell - 8, up(t, s0(id) + 0.6 + i * 0.02, 0.4),
      { color: test ? COLOR.acc : COLOR.line, width: test ? 3 : 2, fill: test ? COLOR.accFill : null });
    riseSegs(ctx, [num(String(f), 26, test ? COLOR.acc : t >= cmp ? COLOR.dim : COLOR.ink)], cx + (cell - 8) / 2, cy + 36, up(t, deal + i * 0.04), 0, "center");
  });
  riseSegs(ctx, [{ text: "folds == 0", family: FONT.code, size: 24, weight: 500, color: COLOR.acc }, cjk("  考试", 22, COLOR.acc)], x0, 560, up(t, cmp + 0.3));
  riseSegs(ctx, [{ text: "~is_test", family: FONT.code, size: 24, weight: 500, color: COLOR.ink }, cjk("  训练（其余四折）", 22, COLOR.dim)], x0, 610, up(t, neg));
  riseSegs(ctx, [cjk("每折约 ", 22, COLOR.dim), num("1925", 40), cjk(" 款", 22, COLOR.dim)], x0, 720, up(t, neg + 0.4));
}

function prepareInserts() {
  for (const [id, fig] of Object.entries(INSERT_FIGURES)) {
    const img = new Image();
    img.src = `img/${fig.file}`;
    IMAGES.push(img);
    INSERT_IMG[id] = img;
  }
}

const INSERT_RESULTS = { "6-1": drawInputs, "6-2": drawScore, "6-4": drawFoldCells };
for (const id of Object.keys(INSERT_FIGURES)) INSERT_RESULTS[id] = (c, t) => drawFigure(c, t, id);

// 第六、七板块排在整页最后：画面交给 code.js 的 drawCode；图片只在 story 里有这几镜时才载入
PARTS.push({
  first: 601, last: 799,
  prepare: () => { if (STORY.shots.some((s) => s.board >= 6)) prepareInserts(); },
  draw: (c, chart, t) => drawCode(c, chart, t),
});
