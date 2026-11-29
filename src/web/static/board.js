/* 市场看板：7 张图，数据来自 /api/board（web/board.py，现场查询后后台重算），用 ECharts 画。
   口径、分档、配色和 FineBI 看板一致（讲稿第 18 节）。进看板时取一次最新数据，数据变了才重画。 */
(() => {
  const INK = '#10202E', INK2 = '#4E6072', INK3 = '#98A8B8', HAIR = '#CDD8E2', SKY = '#F5F7F9';
  const BLUES = ['#B5D4F4', '#85B7EB', '#378ADD', '#185FA5', '#0C447C', '#042C53'];
  const BLUE = '#378ADD', GREY = '#B4B2A9', MUTED = '#E6E9EC';
  // 每款销量中位数的同一把尺子：图 3、图 4 都按它分六段
  const MED_EDGES = [3000, 5500, 10000, 30000, 100000];
  const MED_LABELS = ['<3000', '3000–5500', '5500–1 万', '1–3 万', '3–10 万', '10 万+'];
  const PREF_EDGES = [0.5, 0.8, 1.25, 2];
  const PREF_COLORS = ['#D85A30', '#F0997B', '#F1EFE8', '#85B7EB', '#185FA5'];
  const PREF_LABELS = ['<0.5', '0.5–0.8', '0.8–1.25', '1.25–2', '≥2'];
  const LANG_SHORT = { 英语: '英语', 俄语: '俄语', 简体中文: '简中', 繁体中文: '繁中', 西班牙语: '西语', 巴西葡萄牙语: '巴葡',
    德语: '德语', 法语: '法语', 波兰语: '波兰', 土耳其语: '土耳其', 韩语: '韩语', 日语: '日语' };
  const FONT = '"Noto Sans SC","Microsoft YaHei",sans-serif';

  const $ = s => document.querySelector(s);
  const step = (edges, v) => edges.filter(e => v >= e).length;
  const medColor = v => BLUES[step(MED_EDGES, v)];
  const prefColor = v => PREF_COLORS[step(PREF_EDGES, v)];
  const dark = hex => { const n = parseInt(hex.slice(1), 16); return (n >> 16) * .299 + (n >> 8 & 255) * .587 + (n & 255) * .114 < 150; };
  // 销量写法和讲稿一致：1 万以下写整数，以上写 X 万、X 亿
  const wan = v => v >= 1e8 ? `${+(v / 1e8).toFixed(2)} 亿` : v >= 1e4 ? `${+(v / 1e4).toFixed(1)} 万` : Math.round(v).toLocaleString('en-US');
  const pct = (v, d = 1) => `${(v * 100).toFixed(d)}%`;
  const tip = (title, rows) => `<div class="tt-h">${title}</div>` + rows.map(([k, v]) => `<div class="tt-r"><span>${k}</span><b>${v}</b></div>`).join('');

  const base = {
    animationDuration: 700, animationEasing: 'cubicOut',
    textStyle: { fontFamily: FONT, color: INK2, fontSize: 12 },
    tooltip: {
      confine: true, backgroundColor: '#fff', borderColor: HAIR, borderWidth: 1, padding: [8, 10],
      textStyle: { color: INK, fontSize: 12, fontFamily: FONT }, extraCssText: 'box-shadow:0 6px 18px rgba(16,32,46,.10);border-radius:0',
    },
  };
  const axisLine = { lineStyle: { color: HAIR } };
  const split = { lineStyle: { color: HAIR, type: [3, 3] } };
  const axisName = (name, extra = {}) => ({ name, nameTextStyle: { color: INK3, fontSize: 11 }, ...extra });

  function legend(id, colors, labels, title) {
    $('#lg-' + id).innerHTML = (title ? `<b>${title}</b>` : '') + labels.map((l, i) => `<span><i style="background:${colors[i]}"></i>${l}</span>`).join('');
  }

  /* ---------- 01 销量分档：两根 100% 堆积条 ---------- */
  function sales(d) {
    const games = d.reduce((a, r) => a + r.games, 0), total = d.reduce((a, r) => a + r.sales, 0);
    legend('sales', BLUES, d.map(r => r.tier), '销量档');
    return {
      grid: { left: 56, right: 16, top: 16, bottom: 28 },
      tooltip: { trigger: 'item', formatter: p => { const r = d[p.seriesIndex]; return tip(r.tier, [['游戏', `${r.games.toLocaleString()} 款 · ${pct(r.games / games)}`], ['玩家', `${wan(r.sales)} · ${pct(r.sales / total)}`]]); } },
      xAxis: { type: 'value', max: 1, axisLabel: { formatter: v => `${v * 100}%`, color: INK2 }, splitLine: { show: false }, axisLine },
      yAxis: { type: 'category', data: ['玩家数', '游戏数'], axisTick: { show: false }, axisLine: { show: false }, axisLabel: { color: INK2 } },
      series: d.map((r, i) => ({
        type: 'bar', stack: 's', barWidth: '46%', itemStyle: { color: BLUES[i] }, emphasis: { focus: 'series' },
        data: [r.sales / total, r.games / games],
        label: { show: true, color: dark(BLUES[i]) ? '#fff' : INK, fontSize: 11,
          formatter: p => p.value >= .06 ? (p.value >= .1 ? pct(p.value, 0) : pct(p.value)) : '' },
      })),
    };
  }

  /* ---------- 02 价格档：气泡，横轴每款中位数（对数），纵轴整档玩家，泡大小是款数 ---------- */
  function price(d) {
    const maxN = Math.max(...d.map(r => r.games));
    return {
      grid: { left: 64, right: 24, top: 24, bottom: 44 },
      tooltip: { trigger: 'item', formatter: p => { const r = d[p.dataIndex]; return tip(r.tier, [['游戏', `${r.games.toLocaleString()} 款`], ['每款销量中位数', wan(r.median)], ['整档玩家', wan(r.total)]]); } },
      xAxis: { type: 'log', min: 1000, max: 1e6, ...axisName('每款销量中位数', { nameLocation: 'middle', nameGap: 26 }), axisLabel: { formatter: wan, color: INK2 }, splitLine: { show: false }, axisLine },
      yAxis: { type: 'value', ...axisName('整档玩家'), axisLabel: { formatter: wan, color: INK2 }, splitLine: split, axisLine: { show: false } },
      series: [{
        type: 'scatter',
        data: d.map(r => ({ value: [r.median, r.total], itemStyle: { color: r.tier === '免费' ? GREY : BLUE, opacity: .8, borderColor: '#fff', borderWidth: 1 },
          label: { position: r.tier === '$20–40' ? 'bottom' : 'top' } })),  // 免费和 $20–40 挨得近，一个放上一个放下
        symbolSize: (v, p) => 8 + 56 * Math.sqrt(d[p.dataIndex].games / maxN),
        label: { show: true, formatter: p => d[p.dataIndex].tier, color: INK, fontSize: 11 },
        emphasis: { scale: 1.08, itemStyle: { opacity: 1 } },
      }],
    };
  }

  /* ---------- 03 标签：矩形树图，面积是分到的玩家，颜色是每款中位数 ---------- */
  function tag(d) {
    const total = d.reduce((a, r) => a + r.area, 0);
    const byTag = Object.fromEntries(d.map(r => [r.tag, r]));
    legend('tag', BLUES, MED_LABELS, '每款销量中位数');
    return {
      tooltip: { trigger: 'item', formatter: p => { const r = byTag[p.name]; return r ? tip(r.tag, [['游戏', `${r.games.toLocaleString()} 款`], ['每款销量中位数', wan(r.median)], ['分到的玩家', `${wan(r.area)} · ${pct(r.area / total)}`]]) : ''; } },
      series: [{
        type: 'treemap', left: 0, right: 0, top: 0, bottom: 0, roam: false, nodeClick: false, breadcrumb: { show: false },
        squareRatio: 1, visibleMin: 1,
        itemStyle: { borderColor: SKY, borderWidth: 1, gapWidth: 0 },
        label: { show: true, position: 'insideTopLeft', fontSize: 11, overflow: 'truncate', ellipsis: '…',
          formatter: p => p.name },
        upperLabel: { show: false },
        emphasis: { itemStyle: { borderColor: INK, borderWidth: 1.5 } },
        data: d.map(r => { const c = medColor(r.median); return { name: r.tag, value: r.area, itemStyle: { color: c }, label: { show: r.area / total >= .016, color: dark(c) ? '#fff' : INK } }; }),
      }],
    };
  }

  /* ---------- 04 打折：一年几次 × 平均降价，格子是每款中位数，不到 30 款置灰 ---------- */
  function discount(d) {
    const freqs = [...new Set(d.map(r => r.freq))], cuts = [...new Set(d.map(r => r.cut))];
    legend('discount', BLUES, MED_LABELS, '每款销量中位数');
    return {
      grid: { left: 96, right: 8, top: 40, bottom: 8 },
      tooltip: { trigger: 'item', formatter: p => { const r = d[p.dataIndex]; return tip(`${r.freq} · 降 ${r.cut}`, [['游戏', `${r.games.toLocaleString()} 款`], ['每款销量中位数', wan(r.median) + (r.counts ? '' : '（款数太少）')]]); } },
      xAxis: { type: 'category', data: cuts, position: 'top', ...axisName('平均降价', { nameLocation: 'middle', nameGap: 26 }), axisTick: { show: false }, axisLine: { show: false }, axisLabel: { color: INK2 } },
      yAxis: { type: 'category', data: freqs, inverse: true, axisTick: { show: false }, axisLine: { show: false }, axisLabel: { color: INK2 } },
      series: [{
        type: 'heatmap',
        data: d.map(r => { const c = r.counts ? medColor(r.median) : MUTED;
          return { value: [cuts.indexOf(r.cut), freqs.indexOf(r.freq), r.median], itemStyle: { color: c, borderColor: SKY, borderWidth: 2 },
            label: { color: r.counts ? (dark(c) ? '#fff' : INK) : INK3 } }; }),
        label: { show: true, fontSize: 12, formatter: p => wan(p.value[2]) },
        emphasis: { itemStyle: { borderColor: INK, borderWidth: 1.5 } },
      }],
    };
  }

  /* ---------- 05 上架月份：上面每款中位数，下面在线玩家比全年平均，共用月份 ---------- */
  function month(d) {
    const months = d.map(r => `${r.mon} 月`);
    return {
      grid: [{ left: 56, right: 8, top: 30, height: '48%' }, { left: 56, right: 8, top: '72%', bottom: 26 }],
      tooltip: { trigger: 'axis', axisPointer: { type: 'shadow', shadowStyle: { color: 'rgba(55,138,221,.08)' } },
        formatter: ps => { const r = d[ps[0].dataIndex]; return tip(`${r.mon} 月上架`, [['游戏', `${r.games.toLocaleString()} 款`], ['每款销量中位数', wan(r.median)], ['玩家合计', wan(r.total)], ['这个月在线比全年平均', `${r.vs >= 0 ? '+' : ''}${pct(r.vs)}`]]); } },
      axisPointer: { link: [{ xAxisIndex: 'all' }] },
      xAxis: [
        { type: 'category', data: months, gridIndex: 0, axisLabel: { show: false }, axisTick: { show: false }, axisLine },
        { type: 'category', data: months, gridIndex: 1, position: 'bottom', axisTick: { show: false }, axisLine: { show: false }, axisLabel: { color: INK2 } },
      ],
      yAxis: [
        { type: 'value', gridIndex: 0, ...axisName('每款销量中位数'), axisLabel: { formatter: wan, color: INK2 }, splitLine: split, axisLine: { show: false } },
        { type: 'value', gridIndex: 1, min: -0.1, max: 0.1, interval: 0.1, ...axisName('在线比全年平均', { nameLocation: 'end', nameGap: 8 }),
          axisLabel: { formatter: v => v ? `${v > 0 ? '+' : ''}${Math.round(v * 100)}%` : '0', color: INK2 }, splitLine: split, axisLine: { show: false } },
      ],
      series: [
        { type: 'bar', xAxisIndex: 0, yAxisIndex: 0, barWidth: '52%', data: d.map(r => r.median), itemStyle: { color: BLUE } },
        { type: 'bar', xAxisIndex: 1, yAxisIndex: 1, barWidth: '52%', data: d.map(r => r.vs), itemStyle: { color: BLUE } },
      ],
    };
  }

  /* ---------- 06 游玩时长：七档连成线，纵轴对数 ---------- */
  function playtime(d) {
    const games = d.reduce((a, r) => a + r.games, 0), total = d.reduce((a, r) => a + r.total, 0);
    return {
      grid: { left: 64, right: 24, top: 28, bottom: 28 },
      tooltip: { trigger: 'axis', axisPointer: { type: 'line', lineStyle: { color: HAIR } },
        formatter: ps => { const r = d[ps[0].dataIndex]; return tip(`写评测时玩了 ${r.tier}`, [['游戏', `${r.games.toLocaleString()} 款 · ${pct(r.games / games)}`], ['每款销量中位数', wan(r.median)], ['玩家合计', `${wan(r.total)} · ${pct(r.total / total)}`]]); } },
      xAxis: { type: 'category', data: d.map(r => r.tier), boundaryGap: true, axisTick: { show: false }, axisLine, axisLabel: { color: INK2, fontSize: 11, interval: 0 } },
      yAxis: { type: 'log', min: 1000, max: 1e7, ...axisName('每款销量中位数'), axisLabel: { formatter: wan, color: INK2 }, splitLine: split, axisLine: { show: false } },
      series: [{
        type: 'line', data: d.map(r => r.median), smooth: false, symbol: 'circle', symbolSize: 7,
        lineStyle: { color: BLUE, width: 2 }, itemStyle: { color: BLUE, borderColor: '#fff', borderWidth: 1.5 },
        label: { show: true, position: 'top', color: INK, fontSize: 11, formatter: p => wan(p.value) },
        emphasis: { scale: 1.6 },
      }],
    };
  }

  /* ---------- 07 语言：标签 × 语言的偏好倍数 ---------- */
  function language(d) {
    const cell = {};
    d.cells.forEach(c => { cell[c.tag + '|' + c.lang] = c; });
    const tags = d.tags.map(t => t === 'Massively Multiplayer' ? 'MMO' : t);
    legend('language', PREF_COLORS, PREF_LABELS, '偏好倍数');
    const data = [];
    d.tags.forEach((t, i) => d.langs.forEach((l, j) => {
      const c = cell[t + '|' + l]; if (!c) return;
      const color = prefColor(c.pref);
      data.push({ value: [i, j, c.pref], c, itemStyle: { color, borderColor: SKY, borderWidth: 2 }, label: { color: dark(color) ? '#fff' : INK } });
    }));
    return {
      grid: { left: 56, right: 8, top: 28, bottom: 8 },
      tooltip: { trigger: 'item', formatter: p => { const c = p.data.c; return tip(`${c.tag} · ${c.lang}`, [['偏好倍数', c.pref.toFixed(2)], ['这类游戏的玩家里占', pct(c.share)], ['全市场占', pct(c.market)], ['游戏', `${c.games.toLocaleString()} 款`]]); } },
      xAxis: { type: 'category', data: tags, position: 'top', axisTick: { show: false }, axisLine: { show: false }, axisLabel: { color: INK2, interval: 0 } },
      yAxis: { type: 'category', data: d.langs.map(l => LANG_SHORT[l]), inverse: true, axisTick: { show: false }, axisLine: { show: false }, axisLabel: { color: INK2 } },
      series: [{ type: 'heatmap', data, label: { show: true, fontSize: 12, formatter: p => p.value[2].toFixed(1) },
        emphasis: { itemStyle: { borderColor: INK, borderWidth: 1.5 } } }],
    };
  }

  const CHARTS = { sales: d => sales(d.sales_tier), price: d => price(d.price), tag: d => tag(d.tag), discount: d => discount(d.discount),
    month: d => month(d.month), playtime: d => playtime(d.playtime), language: d => language(d.language) };
  const inst = {};
  let drawn = null;

  function draw(d) {
    if (!window.echarts || drawn === d.computed_at) return;
    drawn = d.computed_at;
    $('#mkAt').textContent = `${d.games.toLocaleString()} 款 · ${d.computed_at}`;
    for (const [id, make] of Object.entries(CHARTS)) {
      const el = $('#ch-' + id);
      inst[id] = inst[id] || echarts.init(el, null, { renderer: 'svg' });
      const opt = make(d);
      inst[id].setOption({ ...base, ...opt, tooltip: { ...base.tooltip, ...opt.tooltip } }, true);
    }
  }

  async function show() {
    try {
      const r = await fetch('/api/board');
      if (r.ok) draw(await r.json());
    } catch (err) { /* 后端没开：图保持上一次的样子 */ }
  }

  addEventListener('resize', () => Object.values(inst).forEach(c => c.resize()));
  window.Board = { show };
})();
