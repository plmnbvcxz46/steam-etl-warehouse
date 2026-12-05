// 第三板块（film.html）：在原镜头的空处叠一块代码面板，放这一步在仓库里对应的 numpy、pandas、matplotlib 代码。
// 面板和各镜的代码照搬 steamguess 讲解视频的 code_overlays.js、engine/code_panel.js，镜号换成本片原片镜号：
//   镜 2–3 画散点图（matplotlib），镜 4–5 分档算百分位（numpy），镜 6 剔除个位数评测（numpy 布尔索引），
//   镜 7–9 三种方法（numpy、pandas、scikit-learn），镜 16 打乱各组后的成绩图（matplotlib），
//   镜 23 按年龄分档求平均再画折线（pandas 的 cut、groupby，matplotlib），镜 24 八成区间（numpy 的 quantile）。
// 为了让出位置，原有元素挪一挪：第一段右栏的公式和数字上移，镜 23 的折线图、柱子和标题下移 50 像素。
// 变量都带 O 结尾，免得和各段的名字撞上。

HEADER_Y = 140;  // 公式和散点图顶上的 1 亿那条格线齐平，下面依次是数字、代码
BIG_Y = 290;
AGE6.top += 50;
AGE6.base += 50;
BAR6.base += 50;
RECENT_Y6 = 320;

// ---------- 代码面板 ----------

const MONO_O = "JBMono";
const MONO_ADVANCE_O = 0.6;  // 等宽字体每个字符的宽度是字号的 0.6 倍

// 两个 #RRGGBB 颜色按 p 混合
function mixHexO(a, b, p) {
  const ca = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const cb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  return "#" + ca.map((v, i) => Math.round(lerp(v, cb[i], p)).toString(16).padStart(2, "0")).join("");
}

function monoO(text, size, color = COLOR.ink, weight = 500) {
  return { text, family: MONO_O, size, weight, color };
}

// spec：{ x, y, w, file, lines, maxSize, enter, exit, marks: [{ at, lines: [行号] }], visible, scroll }
// 面板不画底板，文件名一行小字加一道细线，代码直接排进版面
function codePanelSizeO(spec) {
  const longest = Math.max(...spec.lines.map((l) => l.length));
  const size = Math.min(spec.maxSize || 27, spec.w / (longest * MONO_ADVANCE_O));
  const lineH = size * 1.62;
  const headH = 34;
  const top = 14;
  const rows = spec.visible || spec.lines.length;
  return { size, lineH, headH, top, h: headH + top + rows * lineH + 6 };
}

// 现在滚到第几行（可以是小数）：每次滚动 0.6 秒
function scrollTopO(spec, t) {
  let top = 0;
  for (const s of spec.scroll || []) top = lerp(top, s.top, ease.inOutCubic(ramp(t, s.at, s.at + 0.6)));
  return top;
}

function drawCodePanelO(ctx, spec, t) {
  if (t < spec.enter) return;
  const { size, lineH, headH, top: topPad, h } = codePanelSizeO(spec);
  const out = ramp(t, spec.exit, spec.exit + 0.35);
  if (out >= 1) return;

  ctx.save();
  ctx.globalAlpha *= 1 - ease.inCubic(out);
  riseSegs(ctx, [monoO(spec.file, 18, COLOR.dim)], spec.x, spec.y + 20, ramp(t, spec.enter, spec.enter + 0.4));
  growLine(ctx, [[spec.x, spec.y + headH], [spec.x + spec.w, spec.y + headH]], ease.outQuint(ramp(t, spec.enter, spec.enter + 0.6)), { color: COLOR.line, width: 2, cap: "butt" });
  ctx.restore();

  // 念到哪几行，哪几行变朱红（0.25 秒），换下一组时上一组退回近黑
  const marks = spec.marks || [];
  const heat = new Array(spec.lines.length).fill(0);
  marks.forEach((m, i) => {
    const next = i + 1 < marks.length ? marks[i + 1].at : Infinity;
    const on = ramp(t, m.at, m.at + 0.25) * (1 - ramp(t, next, next + 0.25));
    for (const li of m.lines) heat[li] = Math.max(heat[li], on);
  });

  const scrolling = spec.visible !== undefined;
  const top = scrolling ? scrollTopO(spec, t) : 0;
  if (scrolling) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(spec.x - 30, spec.y + headH + topPad * 0.3, spec.w + 60, h - headH - topPad * 0.3);
    ctx.clip();
  }
  // 钉住的签名：已经滚出顶上的最后一个 def，可视的几行里没有别的 def 时钉在第一行，函数体在它下面滚
  const isDef = (i) => /^def /.test(spec.lines[i]);
  let pin = -1;
  if (scrolling) {
    for (let i = 0; i < spec.lines.length; i++) if (isDef(i) && i < top) pin = i;
    for (let i = Math.ceil(top); i < top + spec.visible; i++) if (i < spec.lines.length && isDef(i)) pin = -1;
  }
  const pinIn = pin >= 0 ? clamp01(top - pin) : 0;
  spec.lines.forEach((line, i) => {
    const y = spec.y + headH + topPad + (i - top + 0.78) * lineH;
    if (scrolling && (y < spec.y + headH - lineH || y > spec.y + h + lineH)) return;
    const above = scrolling ? clamp01(1 - (top + pinIn - i)) : 1;
    if (above <= 0) return;
    const at = spec.enter + 0.3 + i * 0.07;
    const enter = ramp(t, at, at + 0.4);
    const exit = ramp(t, spec.exit + i * 0.02, spec.exit + 0.3 + i * 0.02);
    const isGap = line.trim() === "…";
    const color = isGap ? COLOR.dim : mixHexO(COLOR.ink, COLOR.acc, heat[i]);
    if (heat[i] > 0 && exit < 1) {
      ctx.save();
      ctx.globalAlpha *= heat[i] * (1 - exit);
      ctx.fillStyle = COLOR.acc;
      ctx.fillRect(spec.x - 16, y - size * 0.95, 5, size * 1.25);
      ctx.restore();
    }
    ctx.save();
    ctx.globalAlpha *= above;
    riseSegs(ctx, [monoO(line, size, color)], spec.x, y, enter, exit);
    ctx.restore();
  });
  if (pin >= 0) {
    const exit = ramp(t, spec.exit, spec.exit + 0.3);
    ctx.save();
    ctx.globalAlpha *= pinIn;
    riseSegs(ctx, [monoO(spec.lines[pin], size, COLOR.ink)], spec.x, spec.y + headH + topPad + 0.78 * lineH, 1, exit);
    ctx.restore();
  }
  if (scrolling) ctx.restore();
}

// ---------- 各镜的面板 ----------

// 第一段右栏：公式、数字下面接着排代码，和公式下面那道线一样宽（镜 2、4–6）
const COLUMN1_O = { x: COL, y: 345, w: 700, maxSize: 22 };
// 第二段右栏：公式下面、柱子上面（镜 7–9）
const COLUMN2_O = { x: COL, y: 205, w: 700, maxSize: 22 };
// 镜 16：两栏成绩上面，从行名左边排到右栏的右端
const ABOVE_SCORES_O = { x: CH4.nameX, y: 84, w: CH4.hitF - CH4.nameX, maxSize: 22 };
// 镜 23：折线图和柱子上面，从折线图左边排到柱子的参照线右端
const ABOVE_AGE_O = { x: AGE6.x0, y: 90, w: BAR6.refX1 - AGE6.x0, maxSize: 22 };
// 镜 24：两行点上面，和下面的横轴一样宽
const ABOVE_RATIO_O = { x: RATIO6.x0, y: 60, w: RATIO6.x1 - RATIO6.x0, maxSize: 22 };

let PAGES_O = null;

const shotEndO = (n) => shot(n).start + shot(n).secs;
// 退场不晚于这一镜结尾前 0.8 秒：这几镜后面插着代码镜，叠化时不带着半截面板
const exitBeforeO = (n, at) => Math.min(at, shotEndO(n) - 0.8);
const speakEndO = (n) => shot(n).times[shot(n).times.length - 1];

function buildPagesO() {
  return [
    {
      // 镜 3：每款的 ln k、固定倍数、估计 ÷ 真值（numpy）
      ...COLUMN1_O, file: "src/model/viz/reviews_vs_players.py",
      lines: [
        "def fit_fixed_multiplier(points):",
        "    ln_k = []",
        "    for _, reviews, players in points:",
        "        if reviews >= DEFAULT_MIN_REVIEWS:",
        "            ln_k.append(np.log(players / reviews))",
        "    ln_k = np.array(ln_k)",
        "    multiplier = np.exp(ln_k.mean())",
        "    ratio = multiplier / np.exp(ln_k)",
        "    in_band = (ratio >= HIT_LOW) & (ratio <= HIT_HIGH)",
      ],
      enter: shot(3).start + 0.5,
      exit: shot(4).start + 0.1,
      marks: [
        { at: word(3, "并非紧贴"), lines: [4, 5] },
        { at: word(3, "十倍"), lines: [7, 8] },
      ],
    },
    {
      // 镜 2：散点图怎么画出来的
      ...COLUMN1_O, file: "src/model/viz/reviews_vs_players.py",
      lines: [
        "def draw(points, multiplier, in_band_rate, output_path):",
        "    fig, ax = plt.subplots(figsize=(8, 6))",
        "    ax.scatter(",
        "        reviews[in_training], players[in_training],",
        '        s=6, alpha=0.25, color="#2a6fb0", linewidths=0,',
        "    …",
        '    ax.set_xscale("log")',
        '    ax.set_yscale("log")',
        "    …",
        "    estimate = multiplier * line_x",
        "    ax.plot(",
        '        line_x, estimate, color="#c0561b", linewidth=1.2,',
      ],
      enter: word(2, "已知"),
      exit: shot(3).start + 0.3,
      marks: [
        { at: word(2, "已知") + 0.6, lines: [2, 3, 4] },
        { at: word(2, "双对数"), lines: [6, 7] },
        { at: word(2, "四十五度"), lines: [9, 10, 11] },
      ],
    },
    {
      // 镜 4：分档、每档算百分位（numpy）
      ...COLUMN1_O, file: "src/model/viz/k_by_reviews.py",
      lines: [
        "def summarize_bins(points):",
        "    k_by_bin = [[] for _ in BIN_STARTS]",
        "    for _, reviews, players in points:",
        "        …",
        "        k_by_bin[index].append(players / reviews)",
        "    …",
        "    for index, k_values in enumerate(k_by_bin):",
        "        low, median, high = np.percentile(k_values, [10, 50, 90])",
      ],
      enter: shot(4).start + 0.5,
      exit: shot(5).start + 0.1,
      marks: [
        { at: word(4, "分档"), lines: [1, 4] },
        { at: word(4, "百分位"), lines: [7] },
      ],
    },
    {
      // 镜 5：同一个文件往下翻到画图（matplotlib）：中位数圆点、倍数标注、对数纵轴
      ...COLUMN1_O, file: "src/model/viz/k_by_reviews.py",
      lines: [
        "def draw(summaries, output_path):",
        "    for x, s in zip(positions, summaries):",
        "        …",
        '        ax_k.plot(x, s["median"], "o", color=color, markersize=7)',
        "        ax_k.annotate(",
        "            f\"{s['high'] / s['low']:.0f} 倍\",",
        '            (x, s["high"]),',
        "    …",
        '    ax_k.set_yscale("log")',
      ],
      enter: shot(5).start + 0.5,
      exit: shot(6).start + 0.1,
      marks: [
        { at: word(5, "相差"), lines: [4, 5, 6] },
        { at: word(5, "评测越多"), lines: [3, 8] },
      ],
    },
    {
      // 镜 6：评测 1–9 条的游戏用布尔索引挑出来，不进训练
      ...COLUMN1_O, file: "src/model/analysis/evaluation.py · src/model/viz/reviews_vs_players.py",
      lines: [
        "DEFAULT_MIN_REVIEWS = 10",
        "…",
        "def draw(points, multiplier, in_band_rate, output_path):",
        "    in_training = reviews >= DEFAULT_MIN_REVIEWS",
        "    ax.scatter(",
        "        reviews[~in_training], players[~in_training],",
        '        s=6, alpha=0.25, color="#999999", linewidths=0,',
      ],
      enter: shot(6).start + 0.5,
      exit: exitBeforeO(6, speakEndO(6) + 0.3),
      marks: [
        { at: word(6, "个位数"), lines: [3, 5] },
        { at: word(6, "剔除"), lines: [0, 3] },
      ],
    },
    {
      // 镜 7：固定 k，numpy 布尔索引取其余四折的平均
      ...COLUMN2_O, file: "src/model/analysis/baselines.py",
      lines: [
        "def fixed_multiplier_cv(ln_k, folds):",
        "    predicted = np.empty(len(ln_k))",
        "    for fold in range(N_FOLDS):",
        "        is_test = folds == fold",
        "        train_mean = ln_k[~is_test].mean()",
        "        predicted[is_test] = train_mean",
      ],
      enter: shot(7).start + 1.0,
      exit: shot(8).start + 0.1,
      marks: [{ at: word(7, "固定 k"), lines: [4, 5] }],
    },
    {
      // 镜 8：线性回归，pandas 取对数、去列、按中位数补缺
      ...COLUMN2_O, visible: 6, file: "src/model/analysis/baselines.py",
      lines: [
        "def linear_inputs(inputs):",
        "    linear = inputs.copy()",
        "    for column in LOG_COLUMNS:",
        "        linear[column] = np.log(linear[column])",
        '    return linear.drop(columns=["lang_english"])',
        "def linear_regression_cv(inputs, ln_k, folds):",
        "    for fold in range(N_FOLDS):",
        "        …",
        "        medians = train_inputs.median()",
        "        train_inputs = train_inputs.fillna(medians)",
        "        test_inputs = test_inputs.fillna(medians)",
        "        model = LinearRegression()",
        "        model.fit(train_inputs, ln_k[~is_test])",
      ],
      enter: shot(8).start + 0.5,
      exit: shot(9).start + 0.1,
      marks: [
        { at: word(8, "线性回归"), lines: [3, 4] },
        { at: word(8, "直接相加"), lines: [8, 9, 12] },
      ],
      scroll: [{ at: word(8, "直接相加") - 0.3, top: 7 }],
    },
    {
      // 镜 9：树模型，和三根柱子怎么画
      ...COLUMN2_O, visible: 6, file: "src/model/analysis/signal_a.py · src/model/viz/method_comparison.py",
      lines: [
        "def tree_cv(inputs, ln_k, folds, params=TREE_PARAMS):",
        "    for fold in range(N_FOLDS):",
        "        …",
        "        model = HistGradientBoostingRegressor(**params)",
        "        model.fit(inputs[~is_test], ln_k[~is_test])",
        "        predicted[is_test] = model.predict(inputs[is_test])",
        "def draw_bars(ax, scores, key, title,",
        "              label_format, variants=VARIANTS):",
        "    …",
        "    bars = ax.bar(names, values, color=colors, width=0.6)",
      ],
      enter: shot(9).start + 0.5,
      exit: exitBeforeO(9, speakEndO(9) + 0.3),
      marks: [
        { at: word(9, "树模型"), lines: [3, 4] },
        { at: word(9, "估对比例"), lines: [9] },
      ],
      scroll: [{ at: word(9, "估对比例") - 0.3, top: 4 }],
    },
    {
      // 镜 16：打乱各组后的成绩图怎么画的（matplotlib）：基准竖线、横线段、圆点
      ...ABOVE_SCORES_O, file: "src/model/viz/feature_importance.py",
      lines: [
        'ax.axvline(baseline, color=BASELINE_COLOR, linewidth=2, label="全部特征原样")',
        "…",
        "ax.hlines(positions, baseline, means, color=BAR_COLOR, linewidth=6, alpha=0.35)",
        'ax.plot(means, positions, "o", color=BAR_COLOR, markersize=9, label="打乱该组后：5 种分折的平均值")',
      ],
      enter: shot(16).start + 1.0,
      exit: exitBeforeO(16, speakEndO(16) + 0.3),
      marks: [
        { at: shot(16).start + 1.4, lines: [0] },
        { at: word(16, "误差均增大"), lines: [2, 3] },
      ],
    },
    {
      // 镜 23：按年龄分 5 档，每档 ln k 求平均（pandas），再逐条画折线（matplotlib）
      ...ABOVE_AGE_O, file: "src/model/viz/calibration_age.py",
      lines: [
        "def load_points(conn):",
        '    train_bins = pd.cut(train["game_age_years"], AGE_EDGES, include_lowest=True)',
        '    points = {"train_truth": train.groupby(train_bins, observed=True)["ln_k"].mean().to_numpy()}',
        "def draw(points, counts, output_path):",
        "    for variant, (name, color) in LINES.items():",
        '        ax.plot(positions, np.exp(points[variant]), marker="o", color=color, linewidth=2, label=name)',
      ],
      enter: word(23, "越老") - 0.8,
      exit: shot(24).start + 0.1,
      marks: [
        { at: word(23, "越老"), lines: [1, 2] },
        { at: word(23, "不再成立"), lines: [5] },
      ],
    },
    {
      // 镜 24：留一法误差两头各去 10%，剩下的最小、最大就是八成区间（numpy）
      ...ABOVE_RATIO_O, file: "src/model/analysis/calibration.py",
      lines: [
        "def interval_ratios(true_ln_k, fused, has_b):",
        "    tail = (1 - INTERVAL_LEVEL) / 2",
        "    ratios = np.exp(true_ln_k - fused)",
        "    result = {}",
        "    for group in (True, False):",
        "        low, high = np.quantile(ratios[has_b == group], [tail, 1 - tail])",
      ],
      enter: shot(24).start + 0.9,
      exit: exitBeforeO(24, speakEndO(24) + 0.3),
      marks: [
        { at: word(24, "80% 区间"), lines: [1, 5] },
        { at: word(24, "两路估计"), lines: [4] },
      ],
    },
  ];
}

OVERLAYS.push((ctx, t) => {
  if (!PAGES_O) PAGES_O = buildPagesO();
  for (const page of PAGES_O) drawCodePanelO(ctx, page, t);
});
