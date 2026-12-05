// 右上角的技术栈小标签：这一镜用到的库，写法和 PPT 每页右上角一样（NumPy、pandas、matplotlib、FineBI……）。
// 只是一行浅色小字加细框，不配声、不挂旁白；相邻两镜标签一样就一直留着，换了才淡入淡出。
// 两页（film.html、film2.html）共用，film.js 的 renderFrame 在章节标签之前画它，标题卡会盖住它。

const NP = "NumPy", PD = "pandas", MPL = "matplotlib", SK = "scikit-learn";
const TECH = {
  "2-2": ["requests"], "2-3": ["SQLite"], "2-4": ["SQLite"], "2-5": ["SQLite"], "2-6": ["SQLite"], "2-7": ["SQLite"], "2-8": ["SQLite"],
  "3-2": [NP, MPL], "3-3": [NP], "3-4": [NP], "3-5": [NP, MPL], "3-6": [NP, MPL],
  "3-7": [NP], "3-8": [NP, PD, SK], "3-9": [SK, MPL], "3-10": [SK], "3-12": [NP],
  "3-13": [NP, PD], "3-14": [NP, PD], "3-15": [NP, PD], "3-16": [MPL], "3-17": [NP],
  "3-18": [NP], "3-19": [NP], "3-20": [NP], "3-21": [NP], "3-22": [NP], "3-23": [PD, MPL], "3-24": [NP],
  "6-1": [PD, NP], "6-2": [NP], "6-3": [MPL], "6-4": [NP, SK], "6-5": [NP, PD, MPL], "6-6": [NP], "6-7": [NP], "6-8": [NP],
  "4-1": ["SQLite", "MySQL"], "4-2": ["MySQL"], "4-3": ["MySQL"], "4-4": ["PyMySQL", "MySQL"], "4-5": ["MySQL"], "4-6": ["FineBI"],
  "4-7": ["FineBI"], "4-8": ["FineBI"], "7-1": [PD], "4-9": ["MySQL", "FineBI"], "4-10": ["MySQL", "FineBI"], "4-11": ["MySQL", "FineBI"], "4-12": ["MySQL", "FineBI"],
  "5-1": ["Flask"], "5-2": ["Flask"], "5-3": ["Flask"], "5-4": ["Flask"], "5-5": ["Flask"], "5-6": ["Flask", "MCP"],
};

const techKey = (s) => (s && TECH[s.id] ? TECH[s.id].join("|") : "");

function drawTechTags(ctx, t) {
  const s = currentShot(t);
  const tags = TECH[s.id];
  if (!tags) return;
  const i = STORY.shots.indexOf(s);
  const key = techKey(s);
  const fadeIn = techKey(STORY.shots[i - 1]) === key ? 1 : ease.outQuint(ramp(t, s.start + 0.3, s.start + 0.8));
  const end = s.start + s.secs;
  const fadeOut = techKey(STORY.shots[i + 1]) === key ? 1 : 1 - ramp(t, end - 0.35, end);
  ctx.save();
  ctx.globalAlpha *= fadeIn * fadeOut;
  let x = W - 64;
  for (const name of [...tags].reverse()) {
    const segs = [num(name, 17, COLOR.dim, 500)];
    const w = measureSegs(ctx, segs) + 24;
    x -= w;
    ctx.strokeStyle = COLOR.line;
    ctx.lineWidth = 1.5;
    roundRect(ctx, x, 40, w, 32, 16);
    ctx.stroke();
    drawSegs(ctx, segs, x + 12, 62);
    x -= 10;
  }
  ctx.restore();
}
