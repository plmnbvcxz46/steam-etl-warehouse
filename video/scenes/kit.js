// 新写的几块（script.md：背景、爬取、数仓）共用的小零件：镜头起止、框、箭头、滚动的数字。
// 风格和原片一致：米白纸面，近黑线条，朱红只给当前这一步；直角，不用圆角和阴影。

// 本片要用的数，都是查实过的：
//   来源款数见 docs/PRESENTATION.md 7.7 节；采集日志、在线人数、样本表的行数直接数 steam.db；
//   数仓表的行数见 docs/DEVELOPMENT.md 第 10 节；市场分档见 docs/PRESENTATION.md 18.1 节
const FACTS = {
  games: 12407,              // dim_game
  ars: 13275, store: 12319, counts: 11768, windows: 12446, itad: 13131, charts: 4589,
  train: 11716, calib: 116,
  requests: 321544,          // raw_crawl_log 的行数
  samples: 11833,            // cleaned_samples 里 train + calib
  nonGame: 44, dupIds: 6, badPrice: 82,
  tiers: [                   // v_market 的六个销量档：占游戏、占玩家
    { name: "1 万以下", games: 0.59, players: 0.009 },
    { name: "1–5 万", games: 0.20, players: 0.032 },
    { name: "5–10 万", games: 0.064, players: 0.030 },
    { name: "10–50 万", games: 0.10, players: 0.14 },
    { name: "50–100 万", games: 0.021, players: 0.099 },
    { name: "100 万以上", games: 0.029, players: 0.69 },
  ],
};

// 第 n 镜的起点、终点（下一镜的起点）
function s0(n) {
  return shot(n).start;
}
function s1(n) {
  const s = shot(n);
  return s.start + s.secs;
}
// 这一镜的东西什么时候退场：下一镜开始时往上升出去，0.4 秒走完。
// 后面插了代码镜的镜（STORY.cuts）不留退场：下一镜接在代码镜后面，开头不能再冒出这一镜的东西
function isCut(n) {
  return (STORY.cuts || []).includes(n);
}
function exitOf(n, t) {
  if (isCut(n)) return t >= s1(n) ? 1 : 0;
  return ramp(t, s1(n) - 0.05, s1(n) + 0.35);
}
function visible(n, t) {
  return t >= s0(n) && t < s1(n) + (isCut(n) ? 0 : 0.4);
}

// 一个直角框：边框从左上角起一笔画出来，progress 0 到 1
function growBox(ctx, x, y, w, h, progress, opts = {}) {
  if (progress <= 0) return;
  const pts = [[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y]];
  if (opts.fill && progress >= 1) {
    ctx.save();
    ctx.fillStyle = opts.fill;
    ctx.fillRect(x, y, w, h);
    ctx.restore();
  }
  growLine(ctx, pts, ease.outQuint(progress), { color: opts.color || COLOR.ink, width: opts.width || 2, cap: "square", alpha: opts.alpha });
}

// 带箭头的线：线长完了，箭头再弹出来
function growArrow(ctx, points, progress, opts = {}) {
  if (progress <= 0) return;
  const color = opts.color || COLOR.ink;
  growLine(ctx, points, ease.outQuint(progress), { color, width: opts.width || 2.5, dash: opts.dash, alpha: opts.alpha });
  const head = ease.outQuint(ramp(progress, 0.7, 1));
  if (head <= 0) return;
  const [x1, y1] = points[points.length - 1];
  const [x0, y0] = points[points.length - 2];
  const a = Math.atan2(y1 - y0, x1 - x0);
  const s = (opts.head || 13) * head;
  ctx.save();
  if (opts.alpha !== undefined) ctx.globalAlpha *= opts.alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x1 - s * Math.cos(a - 0.42), y1 - s * Math.sin(a - 0.42));
  ctx.lineTo(x1 - s * Math.cos(a + 0.42), y1 - s * Math.sin(a + 0.42));
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

// 滚动的整数：p 从 0 到 1，先快后慢滚到 value
function rolled(value, p) {
  return String(Math.round(value * ease.outExpo(clamp01(p))));
}

// 一块“数字 + 单位”，右栏和框里都用
function numUnit(value, unit, size, color = COLOR.ink) {
  return [num(value, size, color), { ...disp(" " + unit, Math.round(size * 0.45), color) }];
}

// 等宽的小字（表名、日志）：Inter 写英文表名，中文跟着思源黑体
function mono(text, size, color = COLOR.ink, weight = 500) {
  return { text, family: FONT.num, size, weight, color };
}

// 整组东西一起往上升出去、淡掉：退场用
function withExit(ctx, exit, fn) {
  if (exit >= 1) return;
  ctx.save();
  const e = ease.inCubic(exit);
  ctx.globalAlpha *= 1 - e;
  ctx.translate(0, -40 * e);
  fn();
  ctx.restore();
}
