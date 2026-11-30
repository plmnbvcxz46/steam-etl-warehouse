(() => {
/* ---------- 市场基准与误差常量 ---------- */
/* 校准集里各方法估到真值 ±30% 内的比例（%） */
const METHODS = [
  ["全部游戏", [["固定 k", 35, ""], ["树模型原值", 34, "a0"], ["信号 A", 38, "a"], ["融合", 39, "est"]]],
  ["有在线人数", [["信号 A", 47, "a"], ["信号 B 原值", 47, "b0"], ["信号 B", 53, "b"], ["融合", 49, "est"]]],
];
/* 全市场销量分布：log10(销量) 从 1 到 8 每 0.025 一格的款数，来自 /api/market（v_market） */
let MARKET = [0], MED = 0, TOTAL = 1, MAXC = 1, SHARE = [0, 0, 0];
function setMarket(d) {
  MARKET = d.bins; MED = d.median; TOTAL = Math.max(1, d.total); MAXC = Math.max(1, ...MARKET);
  const r = [0, 0, 0];
  MARKET.forEach((v, i) => { const lg = 1 + .025 * (i + .5); r[lg < 4 ? 0 : lg < 6 ? 1 : 2] += v; });
  SHARE = r.map(v => v / TOTAL * 100);
}
const QV = q => { let c = 0; for (let i = 0; i < MARKET.length; i++) { if (MARKET[i] && c + MARKET[i] >= q * TOTAL) return 10 ** (1 + .025 * (i + (q * TOTAL - c) / MARKET[i])); c += MARKET[i]; } return 1e8; };

/* ---------- 工具 ---------- */
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const R = document.documentElement, B = document.body;
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const fmt = n => Math.round(n).toLocaleString('en-US');
const wan = n => Math.round(n / 1e4) + '万';
const fmtU = v => v < 1e4 ? fmt(v) : v < 1e5 ? (v / 1e4).toFixed(1) + '万' : v < 1e8 ? wan(v) : (v / 1e8).toFixed(2) + '亿';
const f1 = v => (+v).toFixed(1);
const pct = v => (v >= 10 ? Math.round(v) : v.toFixed(1)) + '%';
const dt = s => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10) || 1);
const area = P => Math.abs(P.reduce((s, p, i) => { const q = P[(i + 1) % P.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;
const dp = P => 'M' + P.map(p => f1(p[0]) + ',' + f1(p[1])).join('L') + 'Z';
const dl = P => 'M' + P.map(p => f1(p[0]) + ',' + f1(p[1])).join('L');
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const T = (x, y, cls, s, at = '') => `<text x="${f1(x)}" y="${f1(y)}" class="${cls}" ${at}>${s}</text>`;
const L = (x1, y1, x2, y2, cls, at = '') => `<line x1="${f1(x1)}" y1="${f1(y1)}" x2="${f1(x2)}" y2="${f1(y2)}" class="${cls}" ${at}/>`;
const Rc = (x, y, w, h, cls, at = '') => `<rect x="${f1(x)}" y="${f1(y)}" width="${f1(Math.max(0, w))}" height="${f1(Math.max(0, h))}" class="${cls}" ${at}/>`;
const sp = (s, cls, at = '') => `<tspan class="${cls}" ${at}>${s}</tspan>`;
const END = 'text-anchor="end"', MID = 'text-anchor="middle"';

function kv(x, y, label, val, unit, under, o = {}) {
  const c1 = under ? 'fw2' : 'fi2', c2 = o.c || (under ? 'fw' : 'fi'), fs = o.fs || 26, an = o.an || '';
  return T(x, y - fs * .78 - 10, 'z ' + c1, label, `font-size="12" letter-spacing="1.5" ${an}`)
       + T(x, y, 'n ' + c2, val + (unit ? sp(unit, 'z ' + c1, `font-size="${Math.round(clamp(fs * .5, 12, 20))}" dx="4" font-weight="400"`) : ''), `font-size="${fs}" font-weight="600" ${an}`);
}
function hd(x, y, w, title, unit, under, right) {
  const c = under ? 'fw2' : 'fi2';
  return T(x, y, 'z ' + c, title + (unit ? sp(unit, 'n', 'dx="8" font-weight="400" fill-opacity=".7"') : ''), 'font-size="12" letter-spacing="2" font-weight="500"')
    + (right ? T(x + w, y, 'z ' + c, right, `font-size="12" letter-spacing="1" ${END}`) : '')
    + L(x, y + 10, x + w, y + 10, under ? 'sW4' : 'sH');
}

/* 自适应漂亮上限与刻度 */
function niceScale(maxVal) {
  const v = Math.max(1000, maxVal);
  const p = 10 ** Math.floor(Math.log10(v));
  const m = v / p;
  const top = (m <= 1.2 ? 1.2 : m <= 1.5 ? 1.5 : m <= 2 ? 2 : m <= 3 ? 3 : m <= 5 ? 5 : m <= 8 ? 8 : 10) * p;
  if (Math.abs(top - 2e6) < 1) return { top: 2e6, ticks: [1e5, 2.5e5, 5e5, 1e6, 1.5e6, 2e6] };
  if (Math.abs(top - 3e6) < 1) return { top: 3e6, ticks: [5e5, 1e6, 1.5e6, 2e6, 2.5e6, 3e6] };
  const step = top / 4;
  return { top, ticks: [step * .5, step, step * 2, step * 3, top] };
}

/* 置信标签（与 query/__main__.py 的 confidence_label 规则一致） */
function calcConfidence(reviews, hasB, ka, kb, override) {
  if (override) {
    const level = override.slice(0, 1);
    const note = override.replace(/^[高中低][（(]?|[）)]$/g, '');
    return { full: override, level, note };
  }
  if (hasB) {
    const d = Math.abs(Math.log(ka) - Math.log(kb));
    if (d > 0.5) return { full: "低（两路估计分歧大）", level: "低", note: "两路分歧大" };
    if (reviews >= 500) return { full: "高", level: "高", note: "双路一致" };
    return { full: "中", level: "中", note: "评测较少" };
  }
  if (reviews >= 500) return { full: "中（没有在线人数数据）", level: "中", note: "无在线数据" };
  return { full: "低（外推：无在线且评测少）", level: "低", note: "外推·无在线" };
}

/* ---------- 当前游戏派生状态 G ---------- */
let G = null;

function buildGame(raw) {
  const reviews = Math.max(1, +raw.reviews || 1);
  const ka = Math.max(1, +raw.ka || 30);
  /* 在线人数按月连续排，缺的月份是 null；pv 只放有数的月份 */
  const players = Array.isArray(raw.players) ? raw.players.map(v => v != null && isFinite(v) && v >= 0 ? +v : null) : [];
  const pv = players.filter(v => v != null);
  let pkIdx = -1, lastIdx = -1;
  players.forEach((v, i) => { if (v == null) return; if (pkIdx < 0 || v > players[pkIdx]) pkIdx = i; lastIdx = i; });
  const hasB = pv.length > 0 && raw.kb != null && isFinite(+raw.kb) && +raw.kb > 0;
  const kb = hasB ? +raw.kb : null;
  const wa = hasB ? clamp(raw.wa != null ? +raw.wa : .55, 0, 1) : 1;
  const wb = hasB ? (raw.wb != null ? +raw.wb : +(1 - wa).toFixed(2)) : 0;
  const k = raw.k != null && isFinite(+raw.k) && +raw.k > 0
    ? +raw.k
    : (hasB ? Math.exp(wa * Math.log(ka) + wb * Math.log(kb)) : ka);
  const loR = raw.lo != null ? +raw.lo : (hasB ? 0.5948584174204974 : 0.428);
  const hiR = raw.hi != null ? +raw.hi : (hasB ? 1.727210648009371 : 3.287);
  const U = reviews * k, LO = U * loR, HI = U * hiR;

  const f = (Math.log10(Math.max(10, U)) - 1) / .025, b = clamp(Math.floor(f), 0, MARKET.length - 1);
  let above = 0;
  for (let i = b + 1; i < MARKET.length; i++) above += MARKET[i];
  const PCT = clamp((above + MARKET[b] * (1 - clamp(f - b, 0, 1))) / TOTAL * 100, 0.05, 99.9);

  const cutoff = raw.cutoff || "2026-11-16";
  const rel = raw.rel || "2021-03-04";
  const fullPrice = raw.fullPrice != null ? +raw.fullPrice
    : (Array.isArray(raw.prices) && raw.prices.length ? Math.max(...raw.prices.map(p => +p[2])) : 0);
  const prices = Array.isArray(raw.prices) && raw.prices.length
    ? raw.prices
    : [[rel, cutoff, fullPrice]];

  const pStartStr = raw.playersStart || rel.slice(0, 7);
  const pY0 = +pStartStr.slice(0, 4), pM0 = +pStartStr.slice(5, 7) - 1;
  const mon = i => { const d = new Date(Date.UTC(pY0, pM0 + i, 1)); return d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0'); };

  const t0 = Math.min(dt(prices[0][0]), players.length ? Date.UTC(pY0, pM0, 1) : Infinity);
  const t1 = Math.max(dt(prices[prices.length - 1][1]), players.length ? Date.UTC(pY0, pM0 + players.length, 1) : t0 + 864e5 * 30);

  let discN = 0, discT = 0, minP = Infinity, maxP = fullPrice;
  prices.forEach(([a, e, v]) => {
    if (fullPrice > 0 && v < fullPrice - .001) { discN++; discT += Math.max(0, dt(e) - dt(a)); }
    minP = Math.min(minP, v); maxP = Math.max(maxP, v);
  });
  if (!isFinite(minP)) minP = fullPrice;
  const discShare = t1 > t0 ? discT / (t1 - t0) * 100 : 0;
  const pMean = pv.length ? pv.reduce((s, v) => s + v, 0) / pv.length : 0;

  const yStart = new Date(t0).getUTCFullYear(), yEnd = new Date(t1 - 864e5).getUTCFullYear();
  const allYears = [];
  for (let y = yStart; y <= yEnd; y++) {
    const a = Math.max(t0, Date.UTC(y, 0, 1)), e = Math.min(t1, Date.UTC(y + 1, 0, 1));
    if (e <= a) continue;
    let pw = 0, dd = 0, cov = 0;
    prices.forEach(([s, ed, v]) => {
      const s1 = Math.max(a, dt(s)), e1 = Math.min(e, dt(ed));
      if (e1 > s1) { pw += v * (e1 - s1); cov += (e1 - s1); if (fullPrice > 0 && v < fullPrice - .001) dd += e1 - s1; }
    });
    const ms = players.filter((v, i) => v != null && new Date(Date.UTC(pY0, pM0 + i, 1)).getUTCFullYear() === y);
    allYears.push({
      y, a, b: e,
      price: cov > 0 ? pw / cov : fullPrice,
      disc: cov > 0 ? dd / cov * 100 : 0,
      pl: ms.length ? ms.reduce((s, v) => s + v, 0) / ms.length : null
    });
  }
  /* 若跨度超过 7 年，最多取最近 7 年进年表，防止列字重叠 */
  const years = allYears.length > 7 ? allYears.slice(-7) : allYears;
  const yrsOn = Math.max(0.1, (t1 - dt(rel)) / 864e5 / 365.25);

  const conf = calcConfidence(reviews, hasB, ka, kb, raw.confidence);

  return {
    id: raw.id || 0,
    n: raw.n || "Unknown Game",
    cutoff,
    rel,
    positiveRate: raw.positiveRate != null ? +raw.positiveRate : null,
    steamPurchase: raw.steamPurchase != null ? +raw.steamPurchase : null,
    playtimeHrs: raw.playtimeHrs != null ? +raw.playtimeHrs : null,
    reviews,
    langs: raw.langs > 0 ? Math.round(+raw.langs) : null,
    sample: raw.sample || null,
    fullPrice,
    minP, maxP,
    discN, discShare,
    tags: Array.isArray(raw.tags) && raw.tags.length ? raw.tags.slice(0, 6) : ["Indie"],
    hasB, hasPl: pv.length > 0, ka, kb, wa, wb, k, U, LO, HI, PCT,
    conf,
    prices, players, pv, pkIdx, lastIdx, pY0, pM0, mon, pMean,
    t0, t1, allYears, years, yrsOn
  };
}

const N = 5;
const NAMES = ['估算', '历史', '模型', '销量', '反馈'];
let W = 0, H = 0, WL = 0, WLH = 0, WLM = 0, M = 16, mode = 'home';
const WLA = 48;  // 审核：分界线升到顶，上方只留 48px
let pos = 0, vel = 0, target = 0, posD = 0, velD = 0, cur = 0, held = false;
const C = i => M + i * (W - 2 * M) / 12;

const stage = $('#stage'), bar = $('#bar'), home = $('#home'), q = $('#q'), list = $('#list'), hstat = $('#hstat');
const pages = $$('.pg').map(el => ({ el, up: el.querySelector('.up'), dn: el.querySelector('.dn'),
  su: el.querySelector('.up svg'), sd: el.querySelector('.dn svg') }));

/* ---------- 页签 ---------- */
const tabsEl = $('#tabs');
const tabs = NAMES.map((name, i) => {
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'tab'; b.id = 'tab' + i;
  b.setAttribute('role', 'tab'); b.style.setProperty('--i', i);
  b.innerHTML = `<span class="ti">0${i + 1}</span><span class="tx">${name}</span><span class="tu"></span>`;
  b.addEventListener('click', () => go(i));
  tabsEl.appendChild(b);
  return b;
});

/* ---------- 尺寸 ---------- */
function measure() {
  W = innerWidth; H = innerHeight;
  const pl = parseFloat(getComputedStyle($('#probe')).paddingLeft) || 16;
  M = Math.max(pl, Math.round(W * .05));
  R.style.setProperty('--m', M + 'px');
  WLH = Math.round(H * .618);
  WL = Math.round(H * .382);
  WLM = H - 48;
  R.style.setProperty('--wlh', WLH + 'px');
  R.style.setProperty('--wlr', WL + 'px');
  R.style.setProperty('--wlm', WLM + 'px');
  R.style.setProperty('--wl', (mode === 'home' ? WLH : mode === 'mkt' ? WLM : mode === 'adm' ? WLA : WL) + 'px');
}
function size(svg, w, h) { svg.setAttribute('width', w); svg.setAttribute('height', h); svg.setAttribute('viewBox', `0 0 ${w} ${h}`); }

/* ---------- 数值展示辅助 ---------- */
function heroParts(v) {
  if (v >= 1e8) return [(v / 1e8).toFixed(2), '亿'];
  if (v >= 1e5) return [String(Math.round(v / 1e4)), '万'];
  if (v >= 1e4) return [(v / 1e4).toFixed(1), '万'];
  return [fmt(v), '份'];
}
function rangeParts(lo, hi) {
  if (hi >= 1e8) return [`${(lo / 1e8).toFixed(2)}–${(hi / 1e8).toFixed(2)}`, '亿'];
  if (hi >= 1e5) return [`${Math.round(lo / 1e4)}–${Math.round(hi / 1e4)}`, '万'];
  if (hi >= 1e4) return [`${(lo / 1e4).toFixed(1)}–${(hi / 1e4).toFixed(1)}`, '万'];
  return [`${fmt(lo)}–${fmt(hi)}`, '份'];
}

/* ---------- 01 估算：上方三角是评测数，下方是销量，面积比 = 份/评测 ---------- */
const BODY = [[-.5, 0], [.5, 0], [.4, .4], [.12, 1], [-.18, .84], [-.45, .38]];
const TIP = [[-.5, 0], [-.2, -.6], [.04, -1], [.5, 0]];
function draw0() {
  const p = pages[0], Hd = H - WL;
  const cx = Math.round(C(2.5));
  const sc = niceScale(G.HI * 1.12);
  const sTop = Math.min(Hd - 52, W * .36 * Math.sqrt(sc.top / G.HI));
  const yv = v => sTop * Math.sqrt(Math.max(0, v) / sc.top), sE = yv(G.U);
  let tw = .3 * sE, th = area(BODY) * sE * sE / G.k / Math.max(1, tw * area(TIP));
  const maxTh = Math.max(24, WL - 116);
  if (th > maxTh) { th = maxTh; tw = area(BODY) * sE * sE / G.k / (th * area(TIP)); }
  const rx = cx + .5 * Math.max(sE, tw) + 40;
  const bx = Math.round(Math.max(rx + 120, C(6.5))), bw = W - M - bx, g4 = bw / 4;

  /* 上半区 */
  let u = `<path d="${dp(TIP.map(([x, y]) => [cx + x * tw, WL + y * th]))}" class="fi"/>`;
  u += kv(cx + .04 * tw, WL - th - 14, '评测', fmt(G.reviews), '条', false, { an: MID, fs: 24 });
  const yR2 = Math.min(242, WL - 40), g0 = clamp((yR2 - 72) / 2, 54, 76);
  const yR1 = Math.min(166, yR2 - g0), yHd = Math.max(72, Math.min(102, yR1 - g0));
  u += hd(bx, yHd, bw, '游戏', '', false, '截止 ' + G.cutoff);
  const pStr = G.fullPrice === 0 ? '免费' : '$' + G.fullPrice.toFixed(2);
  const minStr = G.fullPrice === 0 && G.minP === 0 ? '免费' : '$' + G.minP.toFixed(2);
  [['原价', pStr], ['史低', minStr], ['好评', G.positiveRate == null ? '—' : G.positiveRate.toFixed(1) + '%'], ['上架', G.rel]]
    .forEach(([l, v], i) => { u += kv(bx + i * g4, yR1, l, v, '', false, { fs: 24 }); });
  [['在线峰值', G.hasPl ? fmt(G.players[G.pkIdx]) : '—'], ['最近在线', G.hasPl ? fmt(G.players[G.lastIdx]) : '—'], ['折扣', G.discN, '次'], ['标签', G.tags.length, '个']]
    .forEach(([l, v, un], i) => { u += kv(bx + i * g4, yR2, l, v, un || '', false, { fs: 24 }); });
  p.su.innerHTML = u;

  /* 下半区 */
  let s = `<path d="${dp(BODY.map(([x, y]) => [cx + x * sE, y * sE]))}" class="fe"/>`;
  s += L(rx, 0, rx, yv(sc.top), 'sW3');
  sc.ticks.forEach(v => {
    const y = yv(v); s += L(rx, y, rx + 6, y, 'sW3');
    if (Math.abs(y - sE) > 14) s += T(rx + 12, y + 4, 'n fw3', fmtU(v), 'font-size="12"');
  });
  s += Rc(rx - 3, yv(G.LO), 6, Math.max(2, yv(G.HI) - yv(G.LO)), 'fe');
  s += L(cx + .12 * sE + 4, sE, rx + 8, sE, 'sE', 'stroke-width="1.5"');
  s += T(rx + 12, sE + 5, 'n fe', fmtU(G.U), 'font-size="14" font-weight="600"');

  s += hd(bx, 40, bw, '估算销量', '份', true);

  const F = clamp(Math.min(bw / 2.6, Hd * .3), 64, 148), yb = 70 + .72 * F;
  const [hNum, hUnit] = heroParts(G.U);
  s += T(bx - Math.round(F * .055), yb, 'n fe', hNum + sp(hUnit, 'z fe', `font-size="${Math.round(F * .26)}" dx="${Math.round(F * .05)}" font-weight="500"`), `font-size="${Math.round(F)}" font-weight="600"`);

  const r1 = yb + 84;
  const [rStr, rUnit] = rangeParts(G.LO, G.HI);
  const confCol = G.conf.level === '高' ? 'fb' : G.conf.level === '中' ? 'fe' : 'fx';
  s += kv(bx, r1, '80% 区间', rStr, rUnit, true);
  s += kv(bx + bw * .34, r1, '置信度', G.conf.level, '', true, { c: confCol });
  s += kv(bx + bw * .56, r1, '份 / 评测', G.k.toFixed(1), '', true);
  s += kv(bx + bw * .78, r1, '排位', '前 ' + G.PCT.toFixed(1) + '%', '', true);

  const h2 = r1 + 50, r2 = h2 + 66;
  s += hd(bx, h2, bw, '校准误差', '', true);
  s += kv(bx, r2, '全部 116 款', '×1.80', '', true, { fs: 24 });
  s += kv(bx + bw * .4, r2, '有在线 78 款', '×1.51', '', true, { fs: 24 });
  s += kv(bx + bw * .7, r2, '±30% 内', '39%', '', true, { fs: 24 });
  p.sd.innerHTML = s;
}

/* ---------- 02 历史：分界线是时间轴，上面在线人数，下面价格和年表 ---------- */
function draw1() {
  const p = pages[1], Hd = H - WL;
  const x0 = M + 52, sx = Math.round(C(9)), x1 = sx - 64, sw = W - M - sx;
  const span = Math.max(864e5, G.t1 - G.t0);
  const tx = t => x0 + clamp((t - G.t0) / span, 0, 1) * (x1 - x0);

  /* 上半区；标题和右边两行数字都跟着分界线走：最后一行离分界线至少 40px，屏幕矮了整块往上收，不互相压 */
  const r2 = Math.min(252, WL - 40), g = clamp((r2 - 70) / 2, 54, 72);
  const r1 = Math.min(168, r2 - g), hy = Math.max(70, Math.min(92, r1 - g));
  let u = hd(M, hy, x1 - M, '月均在线人数', '人');
  if (G.hasPl) {
    const top = hy + 26, hP = WL - 6 - top;
    const minPl = Math.max(1, Math.min(...G.pv)), maxPl = Math.max(10, Math.max(...G.pv));
    const lmin = Math.min(2, Math.floor(Math.log10(minPl))), lmax = Math.max(lmin + 1, Math.log10(maxPl * 1.22));
    const yP = v => WL - 6 - clamp((Math.log10(Math.max(1, v)) - lmin) / (lmax - lmin), 0, 1) * hP;
    const ptAt = i => [tx(Date.UTC(G.pY0, G.pM0 + i, 15)), yP(G.players[i])];
    const pts = G.players.map((v, i) => v == null ? null : ptAt(i)).filter(Boolean);
    for (let e = Math.ceil(lmin); e <= Math.floor(lmax); e++) {
      const v = 10 ** e, y = yP(v);
      if (y > top + 8 && y < WL - 14) {
        u += L(x0, y, x1, y, 'sH', 'stroke-dasharray="2 4"');
        u += T(x0 - 10, y + 4, 'n fi3', fmt(v), `font-size="12" ${END}`);
      }
    }
    u += `<path d="${dp([[pts[0][0], WL], ...pts, [pts[pts.length - 1][0], WL]])}" class="fbd" fill-opacity=".16"/>`;
    u += `<path d="${dl(pts)}" class="ln sBd" stroke-width="1.6"/>`;
    const pkIdx = G.pkIdx, pp = ptAt(pkIdx), lp = ptAt(G.lastIdx);
    u += T(pp[0] + 8, Math.max(top + 12, pp[1] + 4), 'n fi', fmt(G.players[pkIdx]), 'font-size="15" font-weight="600"');
    if (pkIdx !== G.lastIdx && Math.abs(lp[0] - pp[0]) > 48) {
      u += T(lp[0] + 8, lp[1] + 4, 'n fi', fmt(G.players[G.lastIdx]), 'font-size="15" font-weight="600"');
    }
    u += hd(sx, hy, sw, '在线');
    u += kv(sx, r1, '峰值 ' + G.mon(pkIdx), fmt(G.players[pkIdx]), '', false, { c: 'fbd' });
    u += kv(sx + sw / 2, r1, '平均', fmt(G.pMean), '', false);
    u += kv(sx, r2, '最近 ' + G.mon(G.lastIdx), fmt(G.players[G.lastIdx]), '', false);
    u += kv(sx + sw / 2, r2, '月数', G.pv.length, '', false);
  } else {
    const ym = Math.round((hy + 26 + WL) / 2);
    u += L(x0, WL - 18, x1, WL - 18, 'sH', 'stroke-dasharray="4 4"');
    u += T((x0 + x1) / 2, ym, 'z fi2', '无在线数据', `font-size="14" ${MID}`);
    u += hd(sx, hy, sw, '在线');
    u += kv(sx, r1, '峰值', '—', '', false);
    u += kv(sx + sw / 2, r1, '平均', '—', '', false);
    u += kv(sx, r2, '最近', '—', '', false);
    u += kv(sx + sw / 2, r2, '月数', 0, '', false);
  }
  p.su.innerHTML = u;

  /* 下半区 */
  let s = '';
  const y0Yr = new Date(G.t0).getUTCFullYear(), y1Yr = new Date(G.t1 - 864e5).getUTCFullYear();
  const yrStep = Math.max(1, Math.ceil((y1Yr - y0Yr) / 8));
  s += T(x0, 21, 'n fw2', y0Yr, 'font-size="12" font-weight="500"');
  for (let y = y0Yr + yrStep; y <= y1Yr; y += yrStep) {
    const x = tx(Date.UTC(y, 0, 1));
    if (x > x0 + 36 && x < x1 - 20) { s += L(x, 0, x, 8, 'sW'); s += T(x + 4, 21, 'n fw2', y, 'font-size="12" font-weight="500"'); }
  }

  s += hd(M, 56, x1 - M, '美区价格', 'USD', true);
  const pT = 84, Dp = Math.min(Hd * .38, 190);
  const pTop = G.maxP <= 0 ? 15 : G.maxP <= 15 ? 15 : G.maxP <= 30 ? 30 : G.maxP <= 45 ? 45 : G.maxP <= 60 ? 60 : Math.ceil(G.maxP / 20) * 20;
  const yQ = v => pT + (pTop - clamp(v, 0, pTop)) / pTop * Dp;
  [pTop, Math.round(pTop * 2 / 3), Math.round(pTop / 3), 0].forEach(v => {
    const y = yQ(v); s += L(x0, y, x1, y, 'sW4'); s += T(x0 - 10, y + 4, 'n fw3', '$' + v, `font-size="12" ${END}`);
  });
  if (G.fullPrice === 0 && G.maxP === 0) {
    s += L(x0, yQ(0), x1, yQ(0), 'sB', 'stroke-width="2"');
    s += T((x0 + x1) / 2, pT + Dp / 2, 'z fw2', '免费', `font-size="14" ${MID}`);
  } else {
    const step = []; G.prices.forEach(([a, b, v]) => { step.push([tx(dt(a)), yQ(v)], [tx(dt(b)), yQ(v)]); });
    s += `<path d="${dp([[tx(dt(G.prices[0][0])), pT], ...step, [tx(dt(G.prices[G.prices.length - 1][1])), pT]])}" class="fw" fill-opacity=".2"/>`;
    s += `<path d="${dl(step)}" class="ln sW" stroke-width="1.4"/>`;
  }

  /* 年表：少于等于 7 年与时间轴对齐，超出时等距列出最近 7 年 */
  const ty0 = pT + Dp + 42;
  s += L(M, ty0 - 22, x1, ty0 - 22, 'sW4');
  const alignTime = G.allYears.length <= 7;
  const colX = (o, idx) => alignTime ? (tx(o.a) + tx(o.b)) / 2 : x0 + 48 + (idx + .5) / G.years.length * (x1 - x0 - 60);
  G.years.forEach((o, idx) => { s += T(colX(o, idx), ty0, 'n fw', o.y, `font-size="13" font-weight="700" ${MID}`); });
  [['月均在线', o => o.pl != null ? fmt(o.pl) : '—'], ['均价', o => o.price === 0 ? '免费' : '$' + o.price.toFixed(2)], ['折扣天数', o => pct(o.disc)]].forEach(([l, fn], r) => {
    const y = ty0 + 32 + r * 30;
    s += T(M, y, 'z fw2', l, 'font-size="12" letter-spacing="1"');
    G.years.forEach((o, idx) => { s += T(colX(o, idx), y, 'n fw', fn(o), `font-size="16" font-weight="500" ${MID}`); });
  });

  s += hd(sx, 56, sw, '价格', 'USD', true);
  s += kv(sx, 130, '原价', G.fullPrice === 0 ? '免费' : '$' + G.fullPrice.toFixed(2), '', true);
  s += kv(sx + sw / 2, 130, '史低', G.fullPrice === 0 && G.minP === 0 ? '免费' : '$' + G.minP.toFixed(2), '', true);
  s += kv(sx, 212, '折扣', G.discN, '次', true);
  s += kv(sx + sw / 2, 212, '折扣天数', pct(G.discShare), '', true);
  s += hd(sx, 270, sw, '上架', '', true);
  s += kv(sx, 344, '日期', G.rel, '', true, { fs: 22 });
  s += kv(sx + sw / 2, 344, '在售', G.yrsOn.toFixed(1), '年', true);
  p.sd.innerHTML = s;
}

/* ---------- 03 模型：两路测深，合成一个 份/评测；旁边是各方法误差 ---------- */
/* 实心 = 校准后，空心 = 原值，同一个颜色 = 同一路信号；白 = 基准 */
const COLS = { '': { f: 'fw', o: .55 }, a0: { s: 'sA' }, a: { f: 'fa' }, b0: { s: 'sB' }, b: { f: 'fb' }, est: { f: 'fe' } };
function draw2() {
  const p = pages[2], Hd = H - WL;
  const xA = Math.round(C(1.0)), xB = Math.round(C(3.7)), wB = Math.round(C(5.8) - xB), xBc = xB + wB / 2;
  const wA = Math.max(180, xB - xA - 28);
  const ex0 = Math.round(C(6.5)), ew = W - M - ex0;

  /* 上半区：左路信号 A（梯度提升树 8 组特征 + 年龄校准），右路信号 B（在线时长推算） */
  const tagText = (() => {
    const t2 = G.tags.slice(0, 2).join(' · ');
    return t2.length > 22 ? G.tags[0] + (G.tags.length > 1 ? ` +${G.tags.length - 1}` : '') : t2;
  })();
  const featRows = [
    ['在售年龄', `${G.yrsOn.toFixed(1)} 年`],
    ['Steam 购买 / 好评', `${G.steamPurchase == null ? '—' : G.steamPurchase.toFixed(0) + '%'} · ${G.positiveRate == null ? '—' : G.positiveRate.toFixed(1) + '%'}`],
    ['定价 / 折扣', `${G.fullPrice === 0 ? '免费' : '$' + G.fullPrice.toFixed(2)} · ${G.discN} 次`],
    ['中位时长', `${G.playtimeHrs == null ? '—' : G.playtimeHrs.toFixed(1) + ' 小时'}${G.langs ? ' · ' + G.langs + ' 语种' : ''}`],
    ['商店标签', tagText]
  ];
  const lh = 21, yLast = WL - 22, yFirst = yLast - (featRows.length - 1) * lh, yTop = Math.min(WL - 142, yFirst - 36);
  let u = hd(xA, yTop, wA, '信号 A 梯度提升树');
  featRows.forEach(([kLbl, vLbl], i) => {
    const ry = yFirst + i * lh;
    u += T(xA + 14, ry, 'z fi2', kLbl, 'font-size="12.5"');
    u += T(xA + 124, ry, 'n fi', esc(vLbl), 'font-size="14.5" font-weight="600"');
  });
  u += L(xA, yTop + 18, xA, WL, 'sAd');

  u += hd(xB, yTop, wB, '信号 B 在线推算');
  if (G.hasB) {
    const hS = Math.min(92, yLast - yTop - 26);
    const minPl = Math.max(1, Math.min(...G.pv)), maxPl = Math.max(10, Math.max(...G.pv));
    const lmin = Math.min(2, Math.floor(Math.log10(minPl))), lmax = Math.max(lmin + 1, Math.log10(maxPl * 1.22));
    const pts = G.players.map((v, i) => v == null ? null : [
      xB + (G.players.length > 1 ? i / (G.players.length - 1) : .5) * wB,
      yLast - clamp((Math.log10(Math.max(1, v)) - lmin) / (lmax - lmin), 0, 1) * hS
    ]).filter(Boolean);
    u += `<path d="${dp([[xB, yLast], ...pts, [xB + wB, yLast]])}" class="fbd" fill-opacity=".16"/><path d="${dl(pts)}" class="ln sBd" stroke-width="1.4"/>`;
    u += L(xB, yLast, xB + wB, yLast, 'sBd') + L(xBc, yLast, xBc, WL, 'sBd');
  } else {
    u += L(xB, yLast, xB + wB, yLast, 'sH', 'stroke-dasharray="3 4"');
    u += T(xBc, (yTop + 26 + yLast) / 2, 'z fi3', '无在线数据', `font-size="13" ${MID}`);
  }

  const yIn = yTop + 76;
  u += hd(ex0, yTop, ew, '模型输入');
  u += kv(ex0, yIn, '评测总数', fmt(G.reviews), '条', false);
  u += kv(ex0 + ew * .38, yIn, '信号 A 特征', 8, '组', false, { c: 'fad' });
  u += kv(ex0 + ew * .70, yIn, '信号 B 在线', G.hasB ? G.pv.length : '—', G.hasB ? '个月' : '', false, { c: G.hasB ? 'fbd' : 'fi3' });
  p.su.innerHTML = u;

  /* 下半区：左边测深 */
  const kx = M + 24, y0 = 62, D = Math.min(Hd * .47, 240);
  const kTop = Math.max(60, Math.ceil(Math.max(G.ka, G.kb || 0, G.k) * 1.15 / 20) * 20);
  const kStep = kTop <= 60 ? 10 : 20;
  const yk = k => y0 + k / kTop * D;
  let s = hd(M, 36, ex0 - 40 - M, '份 / 评测', '', true);
  s += L(kx, y0, kx, yk(kTop), 'sW3');
  for (let k = 0; k <= kTop; k += kStep) { const y = yk(k); s += L(kx - 5, y, kx, y, 'sW3') + T(kx - 10, y + 4, 'n fw3', k, `font-size="12" ${END}`); }
  const bob = (x, k, w, f, st) => {
    const y = yk(k), z = 8 + 18 * w;
    return L(x, 0, x, y - z / 2, st) + Rc(x - z / 2, y - z / 2, z, z, f)
      + T(x + z / 2 + 10, y + 9, 'n ' + f, k.toFixed(1), 'font-size="26" font-weight="600"');
  };
  s += bob(xA, G.ka, G.wa, 'fa', 'sA');
  if (G.hasB) s += bob(xBc, G.kb, G.wb, 'fb', 'sB');
  s += L(kx, yk(G.k), ex0 - 40, yk(G.k), 'sE', 'stroke-width="2"');
  s += T(ex0 - 44, yk(G.k) - 8, 'n fe', G.k.toFixed(1), `font-size="16" font-weight="600" ${END}`);

  const ly = yk(kTop) + 42;
  s += T(M, ly, 'z fw2', '权重', 'font-size="12" letter-spacing="2" font-weight="500"');
  [['fa', '信号 A', Math.round(G.wa * 100) + '%'], ['fb', '信号 B', G.hasB ? Math.round(G.wb * 100) + '%' : '未参与']].forEach(([f, n, wTxt], i) => {
    const x = M + 52 + i * 218;
    s += Rc(x, ly - 11, 11, 11, f, !G.hasB && i === 1 ? 'fill-opacity=".28"' : '')
      + T(x + 18, ly, 'z fw2', n, 'font-size="13"')
      + T(x + 116, ly, (G.hasB || i === 0 ? 'n fw' : 'z fw3'), wTxt, `font-size="${G.hasB || i === 0 ? 18 : 13}" font-weight="600"`);
  });
  const [uNum, uUnit] = heroParts(G.U);
  s += T(M, Math.min(Hd - 26, ly + 62), 'n fw',
    fmt(G.reviews) + sp(' × ', 'fw3') + sp(G.k.toFixed(1), 'fe') + sp(' = ', 'fw3') + sp(uNum, 'fe') + sp(uUnit === '份' ? '份' : uUnit + '份', 'z fe', 'font-size="20" dx="4" font-weight="500"'),
    'font-size="40" font-weight="600"');

  /* 下半区：右边误差，只画估到真值 ±30% 内的比例 */
  const vx = W - M, bx0 = ex0 + 114, bw = vx - 64 - bx0, top = 60, xp = v => bx0 + v / top * bw;
  s += hd(ex0, 36, ew, '误差 ±30% 内', '', true);
  let y = 56;
  const yAx0 = y;
  METHODS.forEach(([g, rows], gi) => {
    y += gi ? 20 : 10;
    s += T(ex0, y + 14, 'z fw', g, 'font-size="14" font-weight="700"');
    y += 24;
    rows.forEach(([name, hit, key]) => {
      const c = COLS[key], len = xp(hit) - bx0, bold = key === 'est' ? ' font-weight="700"' : '';
      s += T(ex0, y + 15, 'z fw', name, `font-size="14"${bold}`);
      s += c.s
        ? Rc(bx0 + .75, y + 4.75, len - 1.5, 10.5, c.s, 'fill="none" stroke-width="1.5"')
        : Rc(bx0, y + 4, len, 12, c.f, c.o ? `fill-opacity="${c.o}"` : '');
      s += T(vx, y + 15, 'n fw', hit + '%', `font-size="16" font-weight="${key === 'est' ? 700 : 600}" ${END}`);
      y += 28;
    });
  });
  y += 6;
  s += L(bx0, yAx0, bx0, y, 'sW4') + L(bx0, y, bx0 + bw, y, 'sW3');
  [0, 20, 40, 60].forEach(v => { const x = xp(v); s += L(x, y, x, y + 5, 'sW3') + T(x, y + 20, 'n fw3', v + '%', `font-size="12" ${MID}`); });
  p.sd.innerHTML = s;
}

/* ---------- 04 销量：11,801 款按销量沉到不同深度 ---------- */
function draw3() {
  const p = pages[3], Hd = H - WL;

  /* 上半区 */
  const lw = Math.round(C(5.4)) - M;
  let u = hd(M, WL - 124, lw, '销量');
  u += kv(M, WL - 36, '游戏', fmt(TOTAL), '款', false, { fs: 30 });
  u += kv(M + lw * .36, WL - 36, '中位', fmt(MED), '份', false, { fs: 30 });
  u += kv(M + lw * .7, WL - 36, '百万以上', fmt(SHARE[2] * TOTAL / 100), '款', false, { fs: 30 });
  const sb0 = Math.round(C(6.5)), sb1 = W - M, sw = sb1 - sb0, ops = [.22, .5, 1];
  const labs = ['1万以下', '1万–100万', '100万以上'];
  u += hd(sb0, WL - 124, sw, '销量分段');
  let acc = sb0;
  SHARE.forEach((v, i) => {
    const w = v / 100 * sw;
    u += Rc(acc, WL - 52, w - (i < 2 ? 2 : 0), 18, 'fi', `fill-opacity="${ops[i]}"`);
    u += i < 2 ? kv(acc, WL - 66, labs[i], pct(v), '', false, { fs: 22 }) : kv(sb1, WL - 66, labs[i], pct(v), '', false, { fs: 22, an: END });
    acc += w;
  });
  p.su.innerHTML = u;

  /* 下半区：分布 */
  const x0 = M + 64, bw = Math.round(C(7)) - x0, top = 86, yL = lg => top + (lg - 1) / 7 * (Hd - top - 34);
  let s = hd(M, 36, x0 + bw - M, '销量分布', '款', true);
  [0, 50, 100].forEach(c => { const x = x0 + c / MAXC * bw; s += L(x, top - 6, x, yL(8), 'sW4'); s += T(x, top - 14, 'n fw3', c, `font-size="11" ${c ? MID : ''}`); });
  MARKET.forEach((c, i) => {
    if (!c) return;
    const lg = 1 + .025 * i, y = yL(lg), h = yL(lg + .025) - y;
    s += Rc(x0, y, c / MAXC * bw, Math.max(1, h - .3), 'fw', `fill-opacity="${lg < 4 ? .38 : lg < 6 ? .72 : 1}"`);
  });
  ['10', '100', '1,000', '1万', '10万', '100万', '1000万', '1亿'].forEach((t, i) => {
    const y = yL(i + 1); s += L(x0 - 6, y, x0, y, 'sW3') + T(x0 - 12, y + 4, 'n fw2', t, `font-size="12" ${END}`);
  });
  s += L(x0, yL(1) - 4, x0, yL(8), 'sW3');
  [4, 6].forEach(lg => { s += L(x0, yL(lg), x0 + bw, yL(lg), 'sW3', 'stroke-dasharray="3 4"'); });
  const ym = yL(Math.log10(MED)), yu = yL(clamp(Math.log10(Math.max(10, G.U)), 1, 8)), xe = x0 + bw + 14;
  s += L(x0, ym, xe, ym, 'sW', 'stroke-dasharray="1 3"');
  s += T(xe + 8, ym + 5, 'z fw2', '中位' + sp(fmt(MED), 'n fw', 'dx="8" font-size="16" font-weight="600"'), 'font-size="12"');
  s += L(x0, yu, xe, yu, 'sE', 'stroke-width="2"');
  const yLbl = Math.abs(yu - ym) < 16 ? (yu < ym ? ym - 16 : ym + 20) : yu + 5;
  s += T(xe + 8, yLbl, 'n fe', esc(G.n) + sp(fmtU(G.U), 'n', 'dx="8" font-size="18" font-weight="700"'), 'font-size="13" font-weight="600" data-cut');

  /* 下半区：分位数 */
  const qx = Math.round(C(9.2)), qw = W - M - qx;
  s += hd(qx, 36, qw, '分位数', '份', true);
  [[.1, '10%'], [.25, '25%'], [.5, '50%'], [.75, '75%'], [.9, '90%'], [.99, '99%']].forEach(([qq, l], i) => {
    const y = 78 + i * 32;
    s += T(qx, y, 'n fw2', l, 'font-size="14"') + T(W - M, y, 'n fw', fmtU(qq === .5 ? MED : QV(qq)), `font-size="18" font-weight="600" ${END}`);
    if (i < 5) s += L(qx, y + 12, W - M, y + 12, 'sW4');
  });
  s += hd(qx, 290, qw, esc(G.n), '', true);
  s += kv(qx, 362, '估算', fmtU(G.U), '', true, { c: 'fe' });
  s += kv(qx + qw * .5, 362, '排位', '前 ' + G.PCT.toFixed(1) + '%', '', true);
  p.sd.innerHTML = s;
  /* 游戏名太长会压到右边的分位数：名字从尾部截短，加省略号 */
  const lbl = p.sd.querySelector('[data-cut]'), nm = lbl && lbl.firstChild;
  if (nm && nm.nodeType === 3) {
    const full = nm.data;
    for (let k = full.length; k > 1 && lbl.getBBox().x + lbl.getBBox().width > qx - 24; k--) nm.data = full.slice(0, k - 1).trimEnd() + '…';
  }
}

/* ---------- 05 反馈：填的数和估算区间比 ---------- */
let G4 = null;
function draw4() {
  const p = pages[4], Hd = H - WL;
  p.su.innerHTML = hd(M, WL - 140, W - 2 * M, '反馈', '', false, '样本截止 ' + G.cutoff);
  const lw = Math.round(C(5.6)) - M;
  const rx = Math.round(C(1.4)), y0 = 72, y1 = Hd - 40, bw = Math.round(C(4.4)) - rx;
  const sc = niceScale(Math.max(G.HI * 1.6, 1e4));
  const vMax = sc.top, yv = v => y0 + clamp(v, 0, vMax) / vMax * (y1 - y0);

  let s = hd(M, 36, lw, '销量', '份', true);
  s += L(rx, y0, rx, y1, 'sW3');
  const step = vMax / 6;
  for (let i = 0; i <= 6; i++) {
    const v = step * i, y = yv(v);
    s += L(rx - 6, y, rx, y, 'sW3') + T(rx - 12, y + 4, 'n fw3', v ? fmtU(v) : '0', `font-size="12" ${END}`);
  }
  s += Rc(rx + 1, yv(G.LO), bw, Math.max(2, yv(G.HI) - yv(G.LO)), 'fe', 'fill-opacity=".2"');
  s += L(rx, yv(G.U), rx + bw, yv(G.U), 'sE', 'stroke-width="2"');
  s += T(rx + bw + 12, yv(G.U) + 6, 'n fe', fmtU(G.U), 'font-size="20" font-weight="600"');
  s += T(rx + bw + 12, yv(G.LO) + 5, 'n fe', fmtU(G.LO), 'font-size="13" font-weight="500"');
  s += T(rx + bw + 12, yv(G.HI) + 5, 'n fe', fmtU(G.HI), 'font-size="13" font-weight="500"');
  s += `<g id="claim" opacity="0"><line id="cl" x1="${rx}" x2="${rx + bw}" y1="0" y2="0" class="sW" stroke-width="3" stroke-dasharray="7 5"/>`
     + `<text id="ct" x="${f1(rx + bw + 12)}" y="0" class="n fw" font-size="20" font-weight="600"></text></g>`;

  const gx = Math.round(C(6.5)), gw = W - M - gx;
  s += hd(gx, 36, gw, '实测 / 估算', '', true);
  s += `<text id="rv" x="${gx - 8}" y="178" class="n fw" font-size="148" font-weight="600">×—</text>`;
  const r1 = 262;
  s += T(gx, r1 - 30, 'z fw2', '80% 区间', 'font-size="12" letter-spacing="1.5"');
  s += `<text id="inb" x="${gx}" y="${r1}" class="z fw" font-size="26" font-weight="700">—</text>`;
  s += T(gx + gw * .36, r1 - 30, 'z fw2', '偏差', 'font-size="12" letter-spacing="1.5"');
  s += `<text id="dev" x="${f1(gx + gw * .36)}" y="${r1}" class="n fw" font-size="26" font-weight="600">—</text>`;
  s += T(gx + gw * .70, r1 - 30, 'z fw2', '定性评价', 'font-size="12" letter-spacing="1.5"');
  s += `<text id="vrd" x="${f1(gx + gw * .70)}" y="${r1}" class="z fw" font-size="26" font-weight="700">—</text>`;

  const h2 = r1 + 50, sy = h2 + 76, lr3 = Math.log(3), xr = r => gx + (Math.log(r) + lr3) / (2 * lr3) * gw;
  s += hd(gx, h2, gw, '误差参考', '倍数', true);
  s += Rc(xr(1 / 1.3), sy - 8, xr(1.3) - xr(1 / 1.3), 16, 'fw', 'fill-opacity=".22"');
  s += L(gx, sy, gx + gw, sy, 'sW3');
  s += L(xr(1 / 1.8), sy - 14, xr(1 / 1.8), sy + 14, 'sW3') + L(xr(1.8), sy - 14, xr(1.8), sy + 14, 'sW3');
  s += T(xr(1), sy - 22, 'n fw2', '±30%', `font-size="12" ${MID}`);
  s += T(xr(1.8), sy - 22, 'z fw2', '中位' + sp('×1.80', 'n', 'dx="4"'), `font-size="12" ${MID}`);
  s += T(xr(1 / 1.8), sy - 22, 'n fw2', '÷1.80', `font-size="12" ${MID}`);
  [[1 / 3, '÷3'], [1 / 2, '÷2'], [1, '1'], [2, '×2'], [3, '×3']].forEach(([r, l]) => { const x = xr(r); s += L(x, sy, x, sy + 6, 'sW3') + T(x, sy + 26, 'n fw3', l, `font-size="12" ${MID}`); });
  s += `<g id="mk" opacity="0"><path d="M0,${f1(sy - 12)}l-7,-10h14z" class="fw"/><line x1="0" x2="0" y1="${f1(sy - 10)}" y2="${f1(sy + 10)}" class="sW" stroke-width="2.5"/></g>`;
  p.sd.innerHTML = s;
  G4 = { rx, bw, yv, xr, vMax };
  placeClaim();
}

function updateTopBar() {
  $('#topName').textContent = G.n;
  $('#topId').textContent = G.id;
}

function render() {
  measure();
  if (!G) return;
  pages.forEach(p => { size(p.su, W, WL); size(p.sd, W, H - WL); });
  $('#surf').setAttribute('viewBox', `0 0 ${W} 24`);
  $('#surfLine').setAttribute('viewBox', `0 0 ${W} 24`);
  draw0(); draw1(); draw2(); draw3(); draw4();
  lastP = lastD = NaN; apply();
}

/* ---------- 换页 ---------- */
let lastP = NaN, lastD = NaN;
function apply() {
  if (pos === lastP && posD === lastD) return;
  lastP = pos; lastD = posD;
  pages.forEach((p, i) => {
    p.up.style.transform = `translate3d(${((i - pos) * W).toFixed(2)}px,0,0)`;
    p.dn.style.transform = `translate3d(${((i - posD) * W).toFixed(2)}px,0,0)`;
    p.el.style.visibility = (Math.abs(i - pos) < 1.25 || Math.abs(i - posD) < 1.25) ? '' : 'hidden';
  });
  tabs.forEach((t, i) => t.style.setProperty('--a', clamp(1 - Math.abs(i - pos), 0, 1).toFixed(3)));
  // 红色序号和粗体：拖动时跟着手走，过一半就换；松手或点页签时立刻换到目标页
  const live = held ? clamp(Math.round(pos), 0, N - 1) : cur;
  tabs.forEach((t, i) => t.classList.toggle('on', i === live));
}
function sync() {
  lastP = NaN;  // 让 apply 重新标一次当前页签
  tabs.forEach((t, i) => { t.setAttribute('aria-selected', i === cur ? 'true' : 'false'); t.tabIndex = i === cur ? 0 : -1; t.setAttribute('aria-controls', 'pg' + i); });
  pages.forEach((p, i) => { p.el.id = 'pg' + i; p.el.setAttribute('aria-labelledby', 'tab' + i); p.el.inert = i !== cur; });
}
function go(i) {
  cur = target = clamp(i, 0, N - 1);
  if (reduce.matches) pos = posD = target;
  sync();
}
const rubber = v => v < 0 ? v * .3 : v > N - 1 ? N - 1 + (v - N + 1) * .3 : v;

/* 拖动 */
let ptr = null;
stage.addEventListener('pointerdown', e => {
  if (mode !== 'res' || e.button > 0) return;
  if (e.target.closest('input,button,label,textarea,select')) return;
  ptr = { id: e.pointerId, x: e.clientX, y: e.clientY, p: pos, on: false, s: [[e.clientX, e.timeStamp]] };
});
stage.addEventListener('pointermove', e => {
  if (!ptr || e.pointerId !== ptr.id) return;
  const dx = e.clientX - ptr.x, dy = e.clientY - ptr.y;
  if (ptr.down) {  // 竖着往下拖：分界线跟着往下移一点，够远松手就回首页
    R.style.setProperty('--pull', Math.max(0, dy * .35).toFixed(1) + 'px');
    return;
  }
  if (!ptr.on) {
    if (Math.abs(dx) > 6 && Math.abs(dx) > Math.abs(dy)) {
      ptr.on = true; held = true; vel = 0;
      try { stage.setPointerCapture(e.pointerId); } catch (_) {}
      stage.classList.add('drag');
    } else if (dy > 12 && dy > Math.abs(dx)) {
      ptr.down = true;
      try { stage.setPointerCapture(e.pointerId); } catch (_) {}
      B.classList.add('pull');
      return;
    } else if (Math.abs(dy) > 12) { ptr = null; return; } else return;
  }
  pos = rubber(ptr.p - dx / W);
  ptr.s.push([e.clientX, e.timeStamp]);
  while (ptr.s.length > 2 && e.timeStamp - ptr.s[0][1] > 90) ptr.s.shift();
});
function endPtr(e) {
  if (!ptr || e.pointerId !== ptr.id) return;
  if (ptr.down) {
    const far = e.clientY - ptr.y > 110;
    B.classList.remove('pull'); R.style.setProperty('--pull', '0px');
    ptr = null;
    if (far && e.type === 'pointerup') goHome();
    else { B.classList.add('unpull'); setTimeout(() => B.classList.remove('unpull'), 450); bump(e.clientX, 3); }
    return;
  }
  if (ptr.on) {
    const a = ptr.s[0], b = ptr.s[ptr.s.length - 1];
    const v = b[1] > a[1] ? (b[0] - a[0]) / (b[1] - a[1]) : 0;
    let t = Math.round(pos);
    if (v < -.3) t = Math.ceil(pos - .02); else if (v > .3) t = Math.floor(pos + .02);
    const st = Math.round(ptr.p);
    held = false; vel = -v * 1000 / W;
    go(clamp(t, st - 1, st + 1));
  }
  ptr = null; stage.classList.remove('drag');
}
stage.addEventListener('pointerup', endPtr);
stage.addEventListener('pointercancel', endPtr);

/* 触控板横滑；竖着往下滑（滚轮往上）够多就回首页 */
let wh = null, upAcc = 0, upT = 0;
addEventListener('wheel', e => {
  if (mode !== 'res') return;
  const ax = Math.abs(e.deltaX), ay = Math.abs(e.deltaY);
  if (ay > ax && !(e.target.closest && e.target.closest('input,textarea,select'))) {
    if (e.timeStamp - upT > 300) upAcc = 0;
    upT = e.timeStamp;
    upAcc = e.deltaY < 0 ? upAcc + e.deltaY * (e.deltaMode === 1 ? 16 : 1) : 0;
    if (upAcc < -160) { upAcc = 0; goHome(); }
  }
  let dx = ax > ay ? e.deltaX : (e.shiftKey ? e.deltaY : 0);
  if (!dx) return;
  e.preventDefault();
  if (e.deltaMode === 1) dx *= 16;
  if (!wh) { wh = { p0: cur }; held = true; vel = 0; }
  pos = rubber(clamp(pos + dx / W * 1.1, wh.p0 - 1, wh.p0 + 1));
  clearTimeout(wh.t);
  wh.t = setTimeout(() => {
    const d = pos - wh.p0; let t = wh.p0;
    if (d > .1) t++; else if (d < -.1) t--;
    held = false; wh = null; go(t);
  }, 140);
}, { passive: false });

/* 方向键与快捷键 */
addEventListener('keydown', e => {
  if (mode !== 'res') return;
  const t = e.target;
  if (t && t.matches && t.matches('input,textarea,select')) { if (e.key === 'Escape') t.blur(); return; }
  const onTab = t && t.classList && t.classList.contains('tab');
  let n = null;
  if (e.key === 'ArrowRight') n = cur + 1;
  else if (e.key === 'ArrowLeft') n = cur - 1;
  else if (e.key === 'Home' && onTab) n = 0;
  else if (e.key === 'End' && onTab) n = N - 1;
  else if (e.key === 'Escape') { goHome(); return; }
  if (n === null) return;
  e.preventDefault(); go(n);
  if (onTab) tabs[cur].focus({ preventScroll: true });
});

/* ---------- 进出 ---------- */
let kbd = false;
addEventListener('keydown', () => { kbd = true; }, true);
addEventListener('pointerdown', () => { kbd = false; }, true);
function enter() {
  stopHomeStat();
  if (mode === 'res') return;
  mode = 'res'; B.classList.add('res');
  R.style.setProperty('--wl', WL + 'px');
  pos = posD = target = 0; vel = velD = 0; lastP = NaN; go(0); apply();
  home.inert = true; stage.inert = false; bar.inert = false;
  q.blur(); bump(W * .5, 4);
  if (kbd) setTimeout(() => { if (mode === 'res') tabs[cur].focus({ preventScroll: true }); }, reduce.matches ? 0 : 1300);
}
function goHome() {
  stopHomeStat();
  if (mode === 'home') return;
  mode = 'home'; B.classList.remove('res', 'mkt', 'adm');
  R.style.setProperty('--wl', WLH + 'px');
  home.inert = false; stage.inert = true; bar.inert = true; mkt.inert = true; adm.inert = true;
  bump(W * .5, 3); loadRecent();
  setTimeout(() => { if (mode === 'home') { q.focus({ preventScroll: true }); q.select(); } }, reduce.matches ? 0 : 800);
}
$('#homeBtn').addEventListener('click', goHome);

/* ---------- 市场看板：首页往下拉分界线下降，和搜索时分界线上升相反 ---------- */
const mkt = $('#mkt');
function enterMkt() {
  if (mode !== 'home') return;
  stopHomeStat();
  mode = 'mkt'; B.classList.add('mkt');
  R.style.setProperty('--wl', WLM + 'px');
  home.inert = true; mkt.inert = false; mkt.scrollTop = 0;
  q.blur(); bump(W * .5, 3);
  if (window.Board) Board.show();  // board.js：取最新数据、画图
}
$('#mktBtn').addEventListener('click', () => { if (mode === 'mkt') goHome(); else enterMkt(); });
/* 和详情页一样“往下拉”：首页往下拉，分界线降下去露出看板；看板里往上推，分界线升回首页 */
let mkWheel = 0, mkT = 0;
addEventListener('wheel', e => {
  if (e.target.closest && e.target.closest('#list')) { mkWheel = 0; return; }  // 在候选上滚是翻候选
  if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
  if (e.timeStamp - mkT > 300) mkWheel = 0;
  mkT = e.timeStamp;
  const dy = e.deltaY * (e.deltaMode === 1 ? 16 : 1);
  if (mode === 'home') {
    // 触控板往下滑 / 滚轮往上：进看板；登录后反过来往上推：进审核。换方向就重新累计
    if (dy > 0 && !ADMIN) mkWheel = 0;
    else mkWheel = Math.sign(dy) === Math.sign(mkWheel) ? mkWheel + dy : dy;
    if (mkWheel < -160) { mkWheel = 0; enterMkt(); }
    else if (mkWheel > 160) { mkWheel = 0; enterAdm(); }
  } else if (mode === 'adm') {
    // 审核表滚到顶以后继续往下拉
    mkWheel = dy < 0 && adm.scrollTop <= 0 ? mkWheel + dy : 0;
    if (mkWheel < -160) { mkWheel = 0; goHome(); }
  } else if (mode === 'mkt') {
    // 看板滚到底以后继续往上推
    const atEnd = mkt.scrollTop + mkt.clientHeight >= mkt.scrollHeight - 2;
    mkWheel = dy > 0 && atEnd ? mkWheel + dy : 0;
    if (mkWheel > 160) { mkWheel = 0; goHome(); }
  }
}, { passive: true });

/* 鼠标 / 手指拖：首页往下拖进看板、登录后往上推进审核；看板里往上、审核里往下拖回首页；分界线跟着手走 */
let hp = null;
const pullDirs = () => mode === 'home' ? (ADMIN ? [1, -1] : [1]) : mode === 'mkt' ? [-1] : [1];
addEventListener('pointerdown', e => {
  if ((mode !== 'home' && mode !== 'mkt' && mode !== 'adm') || e.button > 0) return;
  if (e.target.closest('input,button,a,label,textarea,select,form,#recent,#adTbl')) return;
  hp = { id: e.pointerId, x: e.clientX, y: e.clientY, on: false, dir: 0 };
});
addEventListener('pointermove', e => {
  if (!hp || e.pointerId !== hp.id) return;
  const dx = e.clientX - hp.x, dy = e.clientY - hp.y;
  if (!hp.on) {
    if (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx) && pullDirs().includes(Math.sign(dy))) {
      hp.on = true; hp.dir = Math.sign(dy); B.classList.add('pull');
    } else if (Math.abs(dx) > 12 || Math.abs(dy) > 12) { hp = null; return; } else return;
  }
  R.style.setProperty('--pull', (hp.dir * Math.max(0, hp.dir * dy) * .35).toFixed(1) + 'px');
});
function endHp(e) {
  if (!hp || e.pointerId !== hp.id) return;
  const on = hp.on, dir = hp.dir, far = dir * (e.clientY - hp.y) > 110;
  hp = null;
  if (!on) return;
  B.classList.remove('pull'); R.style.setProperty('--pull', '0px');
  if (far && e.type === 'pointerup') { if (mode !== 'home') goHome(); else if (dir > 0) enterMkt(); else enterAdm(); }
  else { B.classList.add('unpull'); setTimeout(() => B.classList.remove('unpull'), 450); bump(e.clientX, 3); }
}
addEventListener('pointerup', endHp);
addEventListener('pointercancel', endHp);
addEventListener('keydown', e => {
  if ((mode === 'mkt' || mode === 'adm') && e.key === 'Escape') goHome();
  else if (mode === 'home' && e.key === 'PageDown') enterMkt();
  else if (mode === 'home' && e.key === 'PageUp' && ADMIN) enterAdm();
});

/* ---------- 首页上半区：最近查询的几款，点了直接打开 ---------- */
const rcList = $('#rcList');
async function loadRecent() {
  try {
    const r = await fetch('/api/recent');
    const rows = r.ok ? await r.json() : [];
    rcList.innerHTML = rows.map((g, i) => `<li style="--d:${i}"><button type="button" class="rc" data-id="${g.id}">`
      + `<span class="rn">${esc(g.n)}</span><span class="ri">${g.id}</span><span class="rd">${esc(g.d.slice(5))}</span></button></li>`).join('');
    $('#recent').hidden = !rows.length;
  } catch (err) { /* 数仓连不上就不列 */ }
}
rcList.addEventListener('click', e => { const b = e.target.closest('.rc'); if (b && mode === 'home') openGame(+b.dataset.id); });

/* ---------- 管理员：右上角钥匙登录；登录后首页往上推，分界线升到顶，下半区是审核表 ---------- */
let ADMIN = false;
const adm = $('#adm'), pw = $('#pw'), login = $('#login'), adBody = $('#adTbl tbody');
function setAdmin(on) {
  ADMIN = on;
  B.classList.toggle('admin', on);
  $('#keyBtn').setAttribute('aria-label', on ? '退出管理员' : '管理员登录');
}
fetch('/api/admin').then(r => r.json()).then(d => setAdmin(!!d.admin)).catch(() => {});
$('#keyBtn').addEventListener('click', async () => {
  if (ADMIN) { await fetch('/api/admin', { method: 'DELETE' }); setAdmin(false); return; }
  const open = !login.classList.contains('open');
  login.classList.toggle('open', open); login.classList.remove('bad');
  if (open) { pw.value = ''; pw.focus(); } else q.focus({ preventScroll: true });
});
login.addEventListener('submit', async e => {
  e.preventDefault();
  let r = null;
  try { r = await fetch('/api/admin', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: pw.value }) }); }
  catch (err) { /* 连不上按失败处理 */ }
  if (!r || !r.ok) { login.classList.add('bad'); pw.select(); return; }
  pw.value = ''; login.classList.remove('open', 'bad'); setAdmin(true);
  bump(W * .5, 4); q.focus({ preventScroll: true });
});
pw.addEventListener('keydown', e => {
  if (e.key === 'Escape') { e.stopPropagation(); login.classList.remove('open', 'bad'); q.focus({ preventScroll: true }); }
});
$('#logout').addEventListener('click', async () => { await fetch('/api/admin', { method: 'DELETE' }); setAdmin(false); goHome(); });
$('#admBtn').addEventListener('click', () => { if (mode === 'adm') goHome(); else enterAdm(); });

function enterAdm() {
  if (mode !== 'home' || !ADMIN) return;
  stopHomeStat();
  login.classList.remove('open', 'bad');
  mode = 'adm'; B.classList.add('adm');
  R.style.setProperty('--wl', WLA + 'px');
  home.inert = true; adm.inert = false; adm.scrollTop = 0;
  q.blur(); bump(W * .5, 3);
  loadReview();
}
const VERDICT_MARK = { '偏高': '↑ 偏高', '偏低': '↓ 偏低', '差不多': '≈ 差不多' };
function doneText(f) {
  const res = f._res;
  if (f.status === '驳回') return '驳回';
  if (!res) return '采纳';
  return ['采纳', res.truth ? '真值入库' : '', res.backflow ? '已回流' : res.backflow === false ? '回流失败' : ''].filter(Boolean).join(' · ');
}
function reviewRow(f) {
  const pending = f.status === '待核实';
  const url = (f.note || '').match(/https?:\/\/\S+/);
  const note = !f.note ? '' : url ? `<a href="${esc(url[0])}" target="_blank" rel="noopener noreferrer">${esc(f.note)}</a>` : esc(f.note);
  return `<tr data-id="${f.id}" class="${pending ? '' : 'done'}">`
    + `<td class="nm">${f.id}</td><td class="gm">${esc(f.n)}<span>${f.appid}</span></td>`
    + `<td class="nm">${esc(f.at.slice(5, 16))}</td><td class="nm">${esc(f.date)}</td>`
    + `<td class="nm est">${f.shown == null ? '' : fmt(f.shown)}</td><td>${VERDICT_MARK[f.verdict] || esc(f.verdict)}</td>`
    + `<td class="nm cl">${f.claimed == null ? '' : fmt(f.claimed)}</td><td class="src">${note}</td>`
    + `<td class="op">${pending ? '<button type="button" class="hs-act" data-a="采纳">采纳</button><button type="button" class="hs-act" data-a="驳回">驳回</button>'
      : `<span>${doneText(f)}</span>`}</td></tr>`;
}
let REVIEW = [];
function paintReview() {
  adBody.innerHTML = REVIEW.length ? REVIEW.map(reviewRow).join('') : '<tr class="done"><td colspan="9">无反馈</td></tr>';
  $('#adN').textContent = `待核实 ${REVIEW.filter(f => f.status === '待核实').length}`;
}
async function loadReview() {
  try {
    const r = await fetch('/api/admin/feedback');
    if (r.status === 401) { setAdmin(false); goHome(); return; }
    REVIEW = await r.json();
  } catch (err) { REVIEW = []; }
  paintReview();
}
adBody.addEventListener('click', async e => {
  const b = e.target.closest('button[data-a]');
  if (!b) return;
  const tr = b.closest('tr'), id = +tr.dataset.id, f = REVIEW.find(x => x.id === id);
  tr.querySelectorAll('button').forEach(x => { x.disabled = true; });
  let res;
  try {
    const r = await fetch(`/api/admin/feedback/${id}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: b.dataset.a }) });
    res = await r.json();
    if (!r.ok) throw new Error(res.error || r.status);
  } catch (err) {
    tr.querySelector('.op').innerHTML = `<span class="bad">${esc(String(err.message || err))}</span>`;
    return;
  }
  f.status = res.status; f._res = res;
  paintReview();
  bump(W * .5, 3);
});

/* ---------- 首页现场采集等待态与异常提示 ---------- */
let crawlTimer = null, crawlWave = null, crawlClock = null;
function stopHomeStat() {
  clearTimeout(crawlTimer); clearInterval(crawlWave); clearInterval(crawlClock);
  crawlTimer = crawlWave = crawlClock = null;
  q.disabled = false; $('#goBtn').disabled = false;
  hstat.hidden = true; hstat.innerHTML = '';
  if (B.classList.contains('qry')) {  // 取消或出错：分界线退回首页的位置
    B.classList.remove('qry');
    if (mode === 'home') R.style.setProperty('--wl', WLH + 'px');
  }
}
/* 数仓里没有的游戏：后台跑单款查询（采集、清洗）再重新装载数仓，前端每 1.5 秒问一次走到哪。
   进度就是分界线高度：从首页的 61.8% 往上升，每走完一步升一截，涨到 38.2% 正好进结果页。
   每步 [名字, 涨到首页→结果页这段的几成, 用几秒涨过去]；采集约 7 秒，所以第一段涨得慢 */
const STEPS = [['采集', .6, 9], ['装载', .82, 1.4], ['估算', .92, .8]];
function riseTo(idx) {
  const [, f, t] = STEPS[Math.min(idx, STEPS.length - 1)];
  R.style.setProperty('--qt', t + 's');
  R.style.setProperty('--wl', Math.round(WLH - (WLH - WL) * f) + 'px');
}
function startQuery(appid) {
  if (mode === 'res') goHome();
  const hit = hits.find(g => String(g.id) === String(appid));
  stopHomeStat();
  list.innerHTML = '';
  q.value = hit ? hit.n : String(appid);
  q.disabled = true; $('#goBtn').disabled = true;
  let cancelled = false, shown = -1;
  const t0 = performance.now();
  hstat.innerHTML = `<div class="hs-hd"><div class="hs-t"><span id="hsStep"></span><span class="hs-s" id="hsSec">0 s</span></div>`
    + `<button type="button" class="hs-act" id="hsCancel">取消</button></div>`;
  $('#hsCancel').onclick = () => { cancelled = true; stopHomeStat(); q.focus(); };
  const paint = idx => {
    if (idx === shown) return;
    shown = idx;
    $('#hsStep').textContent = STEPS[Math.min(idx, STEPS.length - 1)][0];
    riseTo(idx);
  };
  crawlClock = setInterval(() => { $('#hsSec').textContent = Math.floor((performance.now() - t0) / 1000) + ' s'; }, 250);
  B.classList.add('qry');
  hstat.hidden = false; paint(0); bump(W * .5, 3);
  crawlWave = setInterval(() => bump(W * (.35 + .3 * Math.random()), 2.1), 650);
  const poll = async first => {
    if (cancelled) return;
    let job;
    try {
      const r = await fetch(`/api/query/${appid}`, { method: first ? 'POST' : 'GET' });
      job = await r.json();
      if (!r.ok) throw new Error(job.error || r.status);
    } catch (err) { showCrawlErr(appid, '连接失败'); return; }
    if (cancelled) return;
    if (job.state === 'error') { showCrawlErr(appid, job.error || '失败'); return; }
    paint(job.step);
    if (job.state === 'done') { await openGame(appid, true); return; }
    crawlTimer = setTimeout(() => poll(false), 1500);
  };
  poll(true);
}
function showCrawlErr(appid, reason) {
  if (mode === 'res') goHome();
  stopHomeStat();
  list.innerHTML = '';
  q.value = String(appid);
  hstat.innerHTML = `<div class="hs-hd"><div class="hs-t"><span class="hs-dot err"></span><span>无法估算 · ${esc(appid)}</span></div>`
    + `<button type="button" class="hs-act" id="hsClear">清除</button></div>`
    + `<p class="hs-msg">${esc(reason)}</p>`;
  hstat.hidden = false;
  $('#hsClear').onclick = () => { stopHomeStat(); q.value = ''; hits = []; renderList(); q.focus(); };
  bump(W * .5, 3.5);
}

/* 打开一款游戏：数仓里有就直接画；没有就走现场查询（afterQuery 时不再重试，免得来回转） */
async function openGame(appid, afterQuery = false) {
  let r;
  try { r = await fetch(`/api/game/${appid}`); } catch (err) { showCrawlErr(appid, '连接失败'); return; }
  if (r.ok) {
    const raw = await r.json();
    stopHomeStat(); q.value = ''; hits = []; renderList();
    setGame(raw); enter();
  } else if (r.status === 404 && !afterQuery) {
    startQuery(appid);
  } else {
    showCrawlErr(appid, r.status === 404 ? 'DLC / 0 评测' : '服务出错');
  }
}

/* ---------- 搜索：按名字或 appid 查，先数仓（dim_game）后 Steam 商店 ---------- */
let hits = [], searchSeq = 0, searchTimer = null;
async function runSearch() {
  const s = q.value.trim(), seq = ++searchSeq;
  if (!s) { hits = []; renderList(); return; }
  /* 先出数仓里的（快，只有英文名），再带 steam=1 补上 Steam 搜到的、配上中文名（要等一两秒） */
  for (const more of ['', '&steam=1']) {
    try {
      const r = await fetch('/api/search?q=' + encodeURIComponent(s) + more);
      const data = r.ok ? await r.json() : [];
      if (seq !== searchSeq) return;
      if (data.length >= hits.length || !more) { hits = data; renderList(); }
      if (/^\d+$/.test(s)) return;
    } catch (err) { /* 搜不到就不出候选，回车时按 appid 处理 */ }
  }
}
function renderList() {
  list.innerHTML = hits.map((g, i) =>
    `<li style="--d:${i}"><button type="button" class="cand" data-id="${g.id}"><span class="cn">${esc(g.n)}${g.z ? `<span class="cz">${esc(g.z)}</span>` : ''}</span><span class="ci">${g.id}</span></button></li>`).join('');
  list.scrollTop = 0; listFade();
}
/* 候选超出高度时可滚，上下哪头还有就在哪头渐隐 */
function listFade() {
  const more = list.scrollHeight - list.clientHeight;
  list.classList.toggle('mt', list.scrollTop > 2);
  list.classList.toggle('mb', list.scrollTop < more - 2);
}
list.addEventListener('scroll', listFade, { passive: true });
$('#search').addEventListener('focusin', () => requestAnimationFrame(listFade));
q.addEventListener('input', () => {
  if (!hstat.hidden) stopHomeStat();
  clearTimeout(searchTimer); searchTimer = setTimeout(runSearch, 160);
});
q.addEventListener('keydown', e => {
  if (e.key === 'ArrowDown') { const b = list.querySelector('.cand'); if (b) { e.preventDefault(); b.focus(); } }
  if (e.key === 'Escape') { stopHomeStat(); q.value = ''; hits = []; renderList(); }
});
list.addEventListener('click', e => {
  const b = e.target.closest('.cand');
  if (b) openGame(+b.dataset.id);
});
list.addEventListener('keydown', e => {
  if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
  e.preventDefault();
  const items = [...list.querySelectorAll('.cand')], i = items.indexOf(document.activeElement);
  if (e.key === 'ArrowDown') (items[i + 1] || items[i]).focus();
  else if (i <= 0) q.focus(); else items[i - 1].focus();
});
$('#search').addEventListener('submit', async e => {
  e.preventDefault();
  clearTimeout(searchTimer); await runSearch();
  const rawId = q.value.trim();
  if (/^\d{2,8}$/.test(rawId)) openGame(+rawId);
  else if (hits[0]) openGame(hits[0].id);
  else bump(W * .5, 3);
});

/* ---------- 实测反馈（对齐 fact_feedback：verdict 必填，claimed_value 可空，填销量则 source_note 必填） ---------- */
const fv = $('#fv'), fd = $('#fd'), fs = $('#fs'), fbtn = $('#fbtn'), fmsg = $('#fmsg');
const fverd = $('#fverd'), fslbl = $('#fslbl'), fvin = $('#fvin'), fsin = $('#fsin');
const vbtns = $$('.vbtn');
fd.max = new Date().toISOString().slice(0, 10);

let verdict = '', verdictManual = false;
function setVerdict(v, manual = false) {
  verdict = v;
  if (manual) verdictManual = true;
  vbtns.forEach(b => b.setAttribute('aria-checked', b.dataset.v === v ? 'true' : 'false'));
  fverd.classList.remove('err');
  placeClaim();
}
vbtns.forEach((b, idx) => {
  b.addEventListener('click', () => { unlockSubmit(); setVerdict(b.dataset.v, true); });
  b.addEventListener('keydown', e => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault(); e.stopPropagation();
      const next = vbtns[(idx + (e.key === 'ArrowRight' ? 1 : vbtns.length - 1)) % vbtns.length];
      next.focus(); unlockSubmit(); setVerdict(next.dataset.v, true);
    }
  });
});

const parseV = s => {
  const raw = String(s).trim();
  if (!raw) return 0;
  const n = parseFloat(raw.replace(/,/g, '').replace(/[^\d.-]/g, ''));
  return isFinite(n) && n > 0 ? n * (/亿/.test(raw) ? 1e8 : /万/.test(raw) ? 1e4 : 1) : -1;
};

function unlockSubmit() {
  fbtn.disabled = false; fbtn.textContent = '提交';
  fmsg.textContent = ''; fmsg.className = '';
  fvin.classList.remove('err'); fsin.classList.remove('err'); fverd.classList.remove('err');
}

function placeClaim() {
  if (!G4) return;
  const v = parseV(fv.value);
  const hasNum = v > 0;
  fslbl.innerHTML = hasNum ? '来源说明<span class="req">*</span>' : '来源说明';
  const g = $('#claim'), rv = $('#rv'), inb = $('#inb'), dev = $('#dev'), vrd = $('#vrd'), mk = $('#mk');
  vrd.textContent = verdict || '—';

  if (!hasNum) {
    g.setAttribute('opacity', '0'); mk.setAttribute('opacity', '0');
    rv.textContent = '×—'; inb.textContent = '—'; dev.textContent = '—';
    return;
  }
  const y = G4.yv(clamp(v, 0, G4.vMax)), cl = $('#cl'), ct = $('#ct');
  cl.setAttribute('y1', f1(y)); cl.setAttribute('y2', f1(y));
  cl.setAttribute('stroke-dasharray', fbtn.disabled ? 'none' : '7 5');
  let ty = y + 7;
  const yu = G4.yv(G.U);
  if (Math.abs(y - yu) < 24) ty = y < yu ? yu - 26 : yu + 32;
  ct.setAttribute('y', f1(ty));
  ct.textContent = fmtU(v);
  g.setAttribute('opacity', '1');
  const r = v / G.U;
  rv.textContent = '×' + (r >= 100 ? Math.round(r) : r.toFixed(2));
  inb.textContent = v >= G.LO && v <= G.HI ? '内' : '外';
  dev.textContent = (r >= 1 ? '+' : '−') + Math.abs(Math.round((r - 1) * 100)) + '%';
  mk.setAttribute('transform', `translate(${f1(G4.xr(clamp(r, 1 / 3, 3)))},0)`);
  mk.setAttribute('opacity', '1');
}

fv.addEventListener('input', () => {
  unlockSubmit();
  const v = parseV(fv.value);
  /* 未手动点选评价时，根据实测与估算的相对高低自动预选（估高了=偏高，估低了=偏低） */
  if (!verdictManual) {
    if (v > 0) {
      const r = v / G.U;
      setVerdict(r < 1 / 1.15 ? '偏高' : r > 1.15 ? '偏低' : '差不多', false);
    } else if (v === 0) {
      setVerdict('', false);
    }
  } else {
    placeClaim();
  }
});
fd.addEventListener('input', unlockSubmit);
fs.addEventListener('input', unlockSubmit);

function resetFeedbackForm() {
  fv.value = ''; fd.value = ''; fs.value = '';
  verdictManual = false;
  unlockSubmit();
  setVerdict('', false);
}

$('#fb').addEventListener('submit', async e => {
  e.preventDefault();
  const v = parseV(fv.value);
  if (!verdict) {
    fverd.classList.add('err');
    fmsg.textContent = '缺评价';
    fmsg.className = 'err';
    vbtns[0].focus();
    return;
  }
  if (v < 0) {
    fvin.classList.add('err');
    fmsg.textContent = '销量格式';
    fmsg.className = 'err';
    fv.focus();
    return;
  }
  if (v > 0 && !fs.value.trim()) {
    fsin.classList.add('err');
    fmsg.textContent = '缺来源';
    fmsg.className = 'err';
    fs.focus();
    return;
  }
  fbtn.disabled = true;
  try {
    const r = await fetch('/api/feedback', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sample: G.sample, verdict, claimed: v > 0 ? v : null, reportDate: fd.value || null, note: fs.value.trim() || null })
    });
    const res = await r.json();
    if (!r.ok) throw new Error(res.error || '提交失败');
  } catch (err) {
    fbtn.disabled = false;
    fmsg.textContent = err.message === 'Failed to fetch' ? '连接失败' : err.message;
    fmsg.className = 'err';
    return;
  }
  fbtn.textContent = '已提交';
  fmsg.textContent = '已提交 · 待核实';
  fmsg.className = 'ok';
  placeClaim(); bump(W * .3, 4);
});

/* ---------- 切换/载入游戏数据 ---------- */
let lastRaw = null;
function setGame(raw) {
  lastRaw = raw;
  G = buildGame(raw);
  updateTopBar();
  resetFeedbackForm();
  render();
}

/* ---------- 分界线 ---------- */
const surf = $('#surf'), sf = surf.querySelector('.f'), ss = $('#surfLine .s');
let ripples = [];
function bump(x, a) { if (reduce.matches) return; ripples.push({ x, t: performance.now() / 1000, a }); if (ripples.length > 8) ripples.shift(); }
/* 点空白处在点的位置起一圈波纹，离分界线越近波纹越大；点按钮、输入框、候选、看板图不起波纹 */
addEventListener('pointerdown', e => {
  if (e.button > 0 || e.target.closest('input,button,a,label,textarea,select,#list,#mkt,form')) return;
  const wl = parseFloat(getComputedStyle(R).getPropertyValue('--wl')) || H * .5;
  bump(e.clientX, 3 + 4 * Math.exp(-Math.abs(e.clientY - wl) / 220));
});
function drawSurf(t) {
  const still = reduce.matches;
  const idle = still ? 0 : .35;
  const sw = still ? 0 : Math.min(10, Math.abs(pos - posD) * 45);  // 翻页越快波纹越大
  const dir = pos - posD > 0 ? 1 : -1;
  ripples = ripples.filter(r => t - r.t < 3);
  let d = '';
  const step = 6;
  for (let x = 0; x <= W + step; x += step) {
    let y = idle * (Math.sin(x / 160 + t * .7) + .5 * Math.sin(x / 53 - t * 1.1));
    if (sw) y += sw * Math.sin(x / 120 + dir * t * 6) * (.65 + .35 * Math.sin(x / 400 + t));
    for (const r of ripples) {
      const dt = t - r.t, dd = Math.abs(x - r.x), front = dt * 380;
      if (dd < front) y += r.a * Math.exp(-dt * 1.6) * Math.exp(-dd / 320) * Math.sin((dd - front) / 16);
    }
    d += (x ? 'L' : 'M') + x + ',' + (clamp(y, -11, 11) + 12).toFixed(2);
  }
  ss.setAttribute('d', d);
  sf.setAttribute('d', d + `L${W + step},24L0,24Z`);
}

let lastT = performance.now();
function frame(now) {
  const dt = Math.min(.05, (now - lastT) / 1000); lastT = now;
  if (reduce.matches) { if (!held) pos = target; posD = pos; vel = velD = 0; }
  else {
    const n = Math.max(1, Math.ceil(dt / .008)), h = dt / n;
    for (let i = 0; i < n; i++) {
      if (!held) { vel += ((target - pos) * 180 - vel * 27) * h; pos += vel * h; }
      // 下半区：仍比上半区慢半拍；阻尼比 0.8，几乎不过冲，约 0.7s 停稳，尾巴不拖
      velD += ((pos - posD) * 150 - velD * 19.6) * h; posD += velD * h;
    }
    if (!held && Math.abs(target - pos) < 1e-4 && Math.abs(vel) < 1e-3) { pos = target; vel = 0; }
    if (Math.abs(pos - posD) < 2e-3 && Math.abs(velD) < 2e-2) { posD = pos; velD = 0; }
  }
  apply();
  drawSurf(now / 1000);
  requestAnimationFrame(frame);
}

addEventListener('resize', render);
measure();
fetch('/api/market').then(r => r.json()).then(d => { setMarket(d); if (lastRaw) { G = buildGame(lastRaw); render(); } }).catch(() => {});
sync();
home.inert = false;
loadRecent();
requestAnimationFrame(frame);
setTimeout(() => q.focus({ preventScroll: true }), 300);
})();
