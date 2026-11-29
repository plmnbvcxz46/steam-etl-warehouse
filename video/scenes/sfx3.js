// 代码镜 C1–C4 的音效（film3.html）：念到哪行亮哪行，一次轻滴答；右边的结果按 sounds.js 开头的规则配声。

function soundCues() {
  const cues = [];
  const add = (t, sound, dur) => cues.push({ t, sound, dur });
  const roll = (t, dur) => { add(t, "counter", dur); add(t + dur, "pop"); };

  // 每镜整屏换成代码：换镜后 0.3 秒一声
  for (const n of [1, 2, 3, 4]) add(s0(n) + 0.3, "transition");
  // 代码行亮起：一次 mark 一声
  for (const n of [1, 2, 3, 4]) for (const m of BC[n]) add(m.at, "tick");

  // C1：重试前等待四根条依次长出：头尾；最后“4xx 放弃”
  const first = word(1, "二、四");
  add(first, "pop");
  add(first + 3 * 0.35, "pop");
  add(word(1, "直接放弃"), "thud");
  // C2：三行日志：头尾；汇总四个数一起滚
  const logAt = word(2, "记一行日志");
  add(logAt, "pop");
  add(logAt + 0.4, "pop");
  roll(word(2, "最后汇总") + 0.3, 1.3);
  // C3：主键表、维度表依次出来，外键箭头画上去
  add(word(3, "主键"), "pop");
  add(word(3, "维度表"), "pop");
  add(word(3, "维度表") + 0.3, "whoosh");
  add(word(3, "引用中心表") + 0.5, "pop");
  // C4：etl_log 九行依次写出：头尾；合计滚上去
  const at = word(4, "etl_log");
  add(at + 0.2, "pop");
  add(at + 0.2 + 8 * 0.12, "pop");
  roll(word(4, "三百六十余万"), 1.2);
  return cues;
}
