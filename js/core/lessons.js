// teisan · core/lessons（P4-4e：大祭司三段课程 —— 纯逻辑 + L1 课程文案；不碰 DOM、不改入参）
// 循环（用户 2026-12-03 定，见 docs/教学大纲-三层.md 七~十）：
//   大祭司讲第 N 层 → 情報屋指路 → 出村找第 N 层先生（路上遇敌）→ 先生验收 3 题 → 解锁第 N+1 层
//   → 三段全过 → 大祭司 gate 验收 3 题 → 放行 Boss（门槛 = phase === 3 && gate）
// 存档：save.lessons[stage] = { phase: 0..3, cleared: [1,2,3 的子集], gate: bool }
//   phase = 已听过的最高层（0 = 还没听课）；cleared = 先生验收通过的层；gate = 大祭司放行
// 不越级：第 N 层先生只在 phase === N 时验收；大祭司只在第 phase 层已通过时讲下一层。
export const LESSON_LAYERS = 3;
export const LESSON_QUIZ_LEN = 3;
export const PRIEST_ID = 'i-shrine-1';
export const LAYER_NAMES = { 1: '名まえ', 2: 'つなぎ方', 3: '使い分け' };

// 每层验收的奖励（课程是新流程，不改任何旧数值）：本层通过给一次金币
export const TEACHER_REWARD_COINS = 10;

// ---- 课程文案（硬编码回退；P4-6 起优先读 levels/n5/lessons.json，见下方 installLessons）----
// 题目：{ q, zh, choices: [3], answer: 正解下标 }。答错可重试、不扣血（app 层只换提示，不动 HP）
const L = (ja, zh) => ({ who: '大祭司', ja: ja, zh: zh });
export const LESSONS = {
  L1: {
    lecture: {
      1: [
        L('第1層「名まえ」。まず 文字と 読みを つなげよう。', '第 1 层「名字」：先把文字和读音连起来。'),
        L('ひらがなは 五十音。か に「゛」を つけると が、は に「゜」で ぱ。', '平假名是五十音。か 加浊点变 が，は 加半浊点变 ぱ。'),
        L('小さい「っ」は つまる音、「がっこう」の「う」は のばす音だ。', '小「っ」是促音；「がっこう」的「う」是长音。'),
        L('村の 外に 第1層の 先生が いる。情報屋に 場所を 聞きなさい。', '村外有第 1 层的先生。去问情报屋他在哪。')
      ],
      2: [
        L('第2層「つなぎ方」。名まえを つないで 文に しよう。', '第 2 层「连接」：把名字连成句子。'),
        L('「Aは Bです」—— わたしは 学生です。', '「A は B です」—— 我是学生。'),
        L('ちがう ときは「Bじゃないです」。わたしは 先生じゃないです。', '不是的时候说「B じゃないです」。'),
        L('第2層の 先生も 村の 外だ。情報屋に 聞きなさい。', '第 2 层的先生也在村外，去问情报屋。')
      ],
      3: [
        L('第3層「使い分け」。にて いる ことばを 使い分けよう。', '第 3 层「区别使用」：分清相似的说法。'),
        L('だれ・なにを 聞く ときは「が」。だれが 来ましたか。', '问「谁 / 什么」时用「が」：だれが 来ましたか。'),
        L('先生には「です」、友だちには「だ」。', '对老师用「です」，对朋友用「だ」。'),
        L('最後の 先生に 合格したら、わたしの ところへ 戻りなさい。', '通过最后一位先生后，回到我这里来。')
      ]
    },
    teacherQuiz: {
      1: [
        { q: '「本」の 読みは？', zh: '「本」怎么读？', choices: ['ぼん', 'ほん', 'ぽん'], answer: 1 },
        { q: '「学校」の 読みは？', zh: '「学校」怎么读？', choices: ['がっこう', 'がこう', 'がっこ'], answer: 0 },
        { q: '「先生」の 読みは？', zh: '「先生」怎么读？', choices: ['せんせ', 'せいせん', 'せんせい'], answer: 2 }
      ],
      2: [
        { q: 'わたし ___ 学生です。', zh: '我是学生。', choices: ['を', 'は', 'に'], answer: 1 },
        { q: 'これは ペン ___。', zh: '这是笔。', choices: ['です', 'ます', 'を'], answer: 0 },
        { q: 'わたしは 先生 ___。', zh: '我不是老师。', choices: ['です', 'がです', 'じゃないです'], answer: 2 }
      ],
      3: [
        { q: 'だれ ___ 来ましたか。', zh: '谁来了？', choices: ['が', 'は', 'を'], answer: 0 },
        { q: '（友だちに）これ、ぼくの 本 ___。', zh: '（对朋友）这是我的书。', choices: ['です', 'ます', 'だ'], answer: 2 },
        { q: '（先生に）これは わたしの 本 ___。', zh: '（对老师）这是我的书。', choices: ['だ', 'です', 'じゃん'], answer: 1 }
      ]
    },
    gateQuiz: [
      { q: '「水」の 読みは？', zh: '「水」怎么读？', choices: ['みず', 'みづ', 'みす'], answer: 0 },
      { q: 'あれは 駅 ___。', zh: '那是车站。', choices: ['を', 'です', 'に'], answer: 1 },
      { q: 'なに ___ ありますか。', zh: '有什么？', choices: ['で', 'は', 'が'], answer: 2 }
    ]
  }
};

// ---- P4-6：课程数据外置 —— levels/n5/lessons.json 优先；缺文件 / 某关数据不全 → 该关回退上面的硬编码 LESSONS ----
// JSON 契约（甜心生成）：{ level, lessons: { L1: { lecture: { "1": { title, grammar, lines:[{who,ja,zh,jaRuby}] }, "2", "3" },
//   teacherQuiz: { "1": [{ wordId, ask, answer:'正解文字', choices:[...] }], "2", "3" }, gateQuiz: [3 题] } } }
// 转成内部形状：lecture[n] = lines；题目 { q, zh, choices, answer: 正解下标, wordId }
let lessonData = null;          // installLessons 装入的（按 stage）；null = 全用硬编码

function lessonQuizItem(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const q = typeof raw.ask === 'string' ? raw.ask : (typeof raw.q === 'string' ? raw.q : '');
  const choices = Array.isArray(raw.choices) ? raw.choices.filter(function (c) { return typeof c === 'string' && c; }) : [];
  if (!q || choices.length < 2 || choices.length !== raw.choices.length) return null;
  const answer = typeof raw.answer === 'number' ? raw.answer : choices.indexOf(raw.answer);
  if (!(answer >= 0 && answer < choices.length)) return null;
  return { q: q, zh: typeof raw.zh === 'string' ? raw.zh : '', choices: choices, answer: answer, wordId: typeof raw.wordId === 'string' ? raw.wordId : null };
}

function lessonQuizList(raw) {
  if (!Array.isArray(raw) || raw.length < LESSON_QUIZ_LEN) return null;
  const out = raw.map(lessonQuizItem);
  return out.every(Boolean) ? out : null;
}

function lessonLines(raw) {
  const list = raw && Array.isArray(raw.lines) ? raw.lines : (Array.isArray(raw) ? raw : null);
  if (!list || !list.length) return null;
  const out = list.map(function (l) {
    if (!l || typeof l.ja !== 'string' || !l.ja) return null;
    const line = { who: typeof l.who === 'string' && l.who ? l.who : '大祭司', ja: l.ja, zh: typeof l.zh === 'string' ? l.zh : '' };
    if (typeof l.jaRuby === 'string' && l.jaRuby) line.jaRuby = l.jaRuby;
    return line;
  });
  return out.every(Boolean) ? out : null;
}

// 旧三段（lecture / teacherQuiz / gateQuiz）：任何一块缺 / 坏 → null（不混用半套题）
function legacyStageFromJson(raw) {
  const lecture = {};
  const teacherQuiz = {};
  for (let n = 1; n <= LESSON_LAYERS; n += 1) {
    const lines = lessonLines(raw.lecture && raw.lecture[n]);
    const qs = lessonQuizList(raw.teacherQuiz && raw.teacherQuiz[n]);
    if (!lines || !qs) return null;
    lecture[n] = lines;
    teacherQuiz[n] = qs;
  }
  const gateQuiz = lessonQuizList(raw.gateQuiz);
  if (!gateQuiz) return null;
  return { lecture: lecture, teacherQuiz: teacherQuiz, gateQuiz: gateQuiz };
}

// ---- P4-7：v2 三阶段（phases × sections × words）+ 验证链的证（tokens）----
// 契约见任务书 3.3；本仓库数据另加 section.token（这一节归哪张证）与 phase.tokens（证名 / 考官 NPC）
const TEACH_FIELDS = ['id', 'word', 'reading', 'romaji', 'zh', 'example', 'exampleZh'];
function teachWordFromJson(w) {
  if (!w || typeof w !== 'object') return null;
  for (const k of TEACH_FIELDS) if (typeof w[k] !== 'string' || !w[k]) return null;
  const out = {};
  for (const k of TEACH_FIELDS) out[k] = w[k];
  if (typeof w.exampleRuby === 'string' && w.exampleRuby) out.exampleRuby = w.exampleRuby;   // P4-7 收尾 八：显示用（{漢字|かんじ}）；example 仍是纯文本给 TTS
  return out;
}
function phasesFromJson(raw) {
  if (!Array.isArray(raw) || raw.length !== LESSON_LAYERS) return null;
  const seen = {};
  const tokenIds = {};
  const out = [];
  for (let i = 0; i < raw.length; i += 1) {
    const p = raw[i];
    if (!p || Number(p.id) !== i + 1 || typeof p.title !== 'string' || !Array.isArray(p.sections) || !p.sections.length) return null;
    const sections = [];
    for (const sec of p.sections) {
      if (!sec || typeof sec.id !== 'string' || !sec.id || typeof sec.name !== 'string' || !Array.isArray(sec.words) || !sec.words.length) return null;
      const words = sec.words.map(teachWordFromJson);
      if (!words.every(Boolean)) return null;
      for (const w of words) { if (seen[w.id]) return null; seen[w.id] = true; }
      sections.push({ id: sec.id, name: sec.name, token: typeof sec.token === 'string' ? sec.token : '', words: words });
    }
    const tokens = (Array.isArray(p.tokens) ? p.tokens : []).filter(function (t) {
      return t && typeof t.id === 'string' && t.id && typeof t.npc === 'string' && t.npc && !tokenIds[t.id];
    }).map(function (t) { tokenIds[t.id] = true; return { id: t.id, name: typeof t.name === 'string' && t.name ? t.name : t.id, npc: t.npc }; });
    if (!tokens.length) return null;
    // 每张证至少要有一节；每节都要归到本阶段的某张证
    for (const sec of sections) if (!tokens.some(function (t) { return t.id === sec.token; })) return null;
    for (const t of tokens) if (!sections.some(function (sec) { return sec.token === t.id; })) return null;
    out.push({ id: i + 1, title: p.title, grammar: Array.isArray(p.grammar) ? p.grammar.slice() : [], sections: sections, tokens: tokens });
  }
  return out;
}
function tokenQuizFromJson(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const rate = Number(r.passRate);
  const n = Math.trunc(Number(r.questions));
  const out = { passRate: rate > 0 && rate <= 1 ? rate : 0.8, questions: n >= 1 && n <= 10 ? n : 5 };
  // P46c：grammarCount（5 题里几题语法）—— 0..questions 的整数才收；没写 / 不合法 → 不写字段（examGrammarCount 默认 2）
  const g = Number(r.grammarCount);
  if (Number.isInteger(g) && g >= 0 && g <= out.questions) out.grammarCount = g;
  return out;
}

// 一关的 JSON → 内部形状：v2 phases 与旧三段各自校验；两者都坏 → null（整关回退硬编码）
function lessonStageFromJson(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const legacy = legacyStageFromJson(raw);
  const phases = phasesFromJson(raw.phases);
  if (!legacy && !phases) return null;
  const out = legacy ? legacy : { lecture: {}, teacherQuiz: {}, gateQuiz: [], legacyBad: true };
  if (phases) { out.phases = phases; out.tokenQuiz = tokenQuizFromJson(raw.tokenQuiz); }
  // 旧三段 lecture[n].grammar（lecture 内部形状只留台词，语法 id 单独收在这里，给得证奖语法卡用）
  const lg = [];
  for (let n = 1; n <= LESSON_LAYERS; n += 1) {
    const g = raw.lecture && raw.lecture[n] && raw.lecture[n].grammar;
    if (Array.isArray(g)) for (const id of g) if (typeof id === 'string' && id && lg.indexOf(id) === -1) lg.push(id);
  }
  if (lg.length) out.lectureGrammar = lg;
  return out;
}

// 纯转换：lessons.json → { lessons: { L1: … }, bad: [不合格的关] }；不改模块状态
export function lessonsFromJson(raw) {
  const all = raw && typeof raw === 'object' && raw.lessons && typeof raw.lessons === 'object' && !Array.isArray(raw.lessons) ? raw.lessons : null;
  const lessons = {};
  const bad = [];
  if (!all) return { lessons: lessons, bad: bad };
  for (const k of Object.keys(all)) {
    let st = null;
    try { st = lessonStageFromJson(all[k]); } catch (err) { st = null; }
    // v2 好、旧三段坏 → 旧三段用硬编码补（teacherQuiz / gateQuiz 只作回退，不留空）
    if (st && st.legacyBad && LESSONS[k]) {
      st.lecture = LESSONS[k].lecture; st.teacherQuiz = LESSONS[k].teacherQuiz; st.gateQuiz = LESSONS[k].gateQuiz;
    }
    if (st) lessons[k] = st; else bad.push(k);
  }
  return { lessons: lessons, bad: bad };
}

// app 启动时装入（loadJson 的结果，可能是 null）；返回 { ok, stages, bad }。传 null = 清空，全回硬编码
export function installLessons(raw) {
  const r = lessonsFromJson(raw);
  const stages = Object.keys(r.lessons);
  lessonData = stages.length ? r.lessons : null;
  return { ok: stages.length > 0, stages: stages, bad: r.bad };
}

// 这一关的课程现在从哪来：'data' | 'builtin' | null
export function lessonSource(stage) {
  if (lessonData && lessonData[stage]) return 'data';
  return LESSONS[stage] ? 'builtin' : null;
}

function lessonDef(stage) {
  return (lessonData && lessonData[stage]) || LESSONS[stage] || null;
}

function layerNum(v) {
  const n = Math.trunc(Number(v));
  return n >= 1 && n <= LESSON_LAYERS ? n : 0;
}

// 一条课程进度的规范化：phase 0..3；cleared 只留 ≤ phase 的层（去重升序）；gate 只在三段全过时成立
// P4-7：另有 v2 字段 taught / mastery / tokens / given / legacy —— 有内容才写（旧档、旧断言的形状不变）
//   taught = { "1": [wid…], "2", "3" } 每阶段已点「覚えた」的词；mastery = { wid: { c, w } } 答对 / 答错次数
//   tokens = { 证id: true } 验证链拿到的证；given = [已交证的阶段]；legacy = 旧三段流程的老档（phase 保留数值、不阻断）
export function normLesson(raw) {
  const r = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const phase = Math.max(0, Math.min(LESSON_LAYERS, Math.trunc(Number(r.phase)) || 0));
  const cleared = Array.from(new Set((Array.isArray(r.cleared) ? r.cleared : []).map(layerNum)))
    .filter(function (n) { return n > 0 && n <= phase; }).sort();
  const all = phase === LESSON_LAYERS && cleared.length === LESSON_LAYERS;
  const out = { phase: phase, cleared: cleared, gate: all && r.gate === true };
  const taught = {};
  let nTaught = 0;
  const tRaw = r.taught && typeof r.taught === 'object' && !Array.isArray(r.taught) ? r.taught : {};
  for (let n = 1; n <= LESSON_LAYERS; n += 1) {
    const list = Array.from(new Set((Array.isArray(tRaw[n]) ? tRaw[n] : []).filter(function (x) { return typeof x === 'string' && x; })));
    taught[n] = list;
    nTaught += list.length;
  }
  const mastery = {};
  const mRaw = r.mastery && typeof r.mastery === 'object' && !Array.isArray(r.mastery) ? r.mastery : {};
  for (const k of Object.keys(mRaw)) {
    const m = mRaw[k] || {};
    const c = Math.max(0, Math.trunc(Number(m.c)) || 0);
    const w = Math.max(0, Math.trunc(Number(m.w)) || 0);
    if (c || w) mastery[k] = { c: c, w: w };
  }
  const tokens = {};
  const kRaw = r.tokens && typeof r.tokens === 'object' && !Array.isArray(r.tokens) ? r.tokens : {};
  for (const k of Object.keys(kRaw)) if (kRaw[k] === true) tokens[k] = true;
  const given = Array.from(new Set((Array.isArray(r.given) ? r.given : []).map(layerNum))).filter(Boolean).sort();
  // P46-4：考官考失败那场的题 id —— { 证id: [题id…] }；下次同一张证重抽时题集不能和它完全一样；拿证后清掉
  const lastExam = {};
  const eRaw = r.lastExam && typeof r.lastExam === 'object' && !Array.isArray(r.lastExam) ? r.lastExam : {};
  for (const k of Object.keys(eRaw)) {
    const ids = (Array.isArray(eRaw[k]) ? eRaw[k] : []).filter(function (x) { return typeof x === 'string' && x; });
    if (ids.length) lastExam[k] = ids;
  }
  if (nTaught) out.taught = taught;
  if (Object.keys(mastery).length) out.mastery = mastery;
  if (Object.keys(tokens).length) out.tokens = tokens;
  if (given.length) out.given = given;
  if (Object.keys(lastExam).length) out.lastExam = lastExam;
  if (r.legacy === true) out.legacy = true;   // 标过就一直留着（不清零旧进度）
  return out;
}

// 存档里的 lessons（normalizeSave 用）：只留合法 stage 键；全空 → null（不写字段，旧档 / 新档形状不变）
export function normalizeLessons(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const out = {};
  for (const k of Object.keys(raw)) {
    if (!/^[A-Za-z0-9_-]{1,16}$/.test(k)) continue;
    out[k] = normLesson(raw[k]);
  }
  return Object.keys(out).length ? out : null;
}

export function lessonOf(save, stage) {
  const all = save && save.lessons && typeof save.lessons === 'object' ? save.lessons : {};
  return normLesson(all[stage]);
}

function withLesson(save, stage, rec) {
  const s = save || {};
  const lessons = Object.assign({}, s.lessons || {});
  const prev = lessons[stage] && typeof lessons[stage] === 'object' ? lessons[stage] : {};
  // 旧三段流程只传 phase / cleared / gate：v2 字段沿用原值（不被旧流程抹掉）
  const keep = {};
  for (const k of ['taught', 'mastery', 'tokens', 'given', 'legacy', 'lastExam']) if (prev[k] !== undefined && rec[k] === undefined) keep[k] = prev[k];
  for (const k of Object.keys(rec || {})) if (rec[k] !== undefined) keep[k] = rec[k];
  lessons[stage] = normLesson(keep);
  return Object.assign({}, s, { lessons: lessons });
}

// 大祭司下一节能讲第几层：0 = 现在没课可讲（还没通过本层验收，或三层都讲完了）
export function nextLecture(rec) {
  const r = normLesson(rec);
  if (r.phase === 0) return 1;
  if (r.phase < LESSON_LAYERS && r.cleared.indexOf(r.phase) !== -1) return r.phase + 1;
  return 0;
}

// 听课：phase 前进一层（不越级）
export function takeLecture(save, stage) {
  const rec = lessonOf(save, stage);
  const layer = nextLecture(rec);
  if (!layer) return { ok: false, reason: rec.phase >= LESSON_LAYERS ? 'all' : 'not-cleared', save: save, layer: 0 };
  return { ok: true, save: withLesson(save, stage, { phase: layer, cleared: rec.cleared, gate: false }), layer: layer };
}

// 第 layer 层先生能不能验收：'ok' | 'early'（还没听到这层课）| 'done'（已通过）
export function teacherState(rec, layer) {
  const r = normLesson(rec);
  const n = layerNum(layer);
  if (!n) return 'early';
  if (r.cleared.indexOf(n) !== -1) return 'done';
  if (r.phase !== n) return 'early';
  return 'ok';
}

// 先生验收通过：cleared 加本层 + 金币奖励（只在 'ok' 状态下生效）
export function passTeacher(save, stage, layer) {
  const rec = lessonOf(save, stage);
  if (teacherState(rec, layer) !== 'ok') return { ok: false, save: save, coins: 0 };
  const next = withLesson(save, stage, { phase: rec.phase, cleared: rec.cleared.concat([layerNum(layer)]), gate: false });
  next.coins = Math.max(0, Number(next.coins) || 0) + TEACHER_REWARD_COINS;
  return { ok: true, save: next, coins: TEACHER_REWARD_COINS };
}

// 大祭司 gate：三段全过、还没放行
export function canGate(rec) {
  const r = normLesson(rec);
  return r.phase === LESSON_LAYERS && r.cleared.length === LESSON_LAYERS && !r.gate;
}
export function passGate(save, stage) {
  const rec = lessonOf(save, stage);
  if (!canGate(rec)) return { ok: false, save: save };
  return { ok: true, save: withLesson(save, stage, { phase: rec.phase, cleared: rec.cleared, gate: true }) };
}

// Boss 门槛（替代语法卡数量）：旧三段只看 phase === 3 && gate；
// P4-7 v2（数据有 phases）：三阶段的证全部集齐（L1 = 7 证）才放行；兼容老档 gate === true
export function lessonGateOf(save, stage) {
  const r = lessonOf(save, stage);
  const legacyOk = r.phase === LESSON_LAYERS && r.gate === true;
  const ps = lessonPhases(stage);
  if (!ps) return { ok: legacyOk, phase: r.phase, cleared: r.cleared, gate: r.gate };
  const all = allTokens(stage);
  const have = all.filter(function (t) { return r.tokens && r.tokens[t.id] === true; }).length;
  return { ok: legacyOk || (all.length > 0 && have === all.length), phase: r.phase, cleared: r.cleared, gate: r.gate,
    v2: true, tokens: have, tokensNeed: all.length, given: (r.given || []).slice() };
}

// P44 §2：这一关学完了几层（0~3）—— 从第 1 层起，该层的证（tokens）全部拿到才算学完；中间断了就停（第 2 层没齐、第 3 层齐了 → 1）
//   课程整体已过（lessonGateOf ok：7 证齐 / 老存档 phase 3 + gate）→ 全部层数
export function lessonLayersDone(save, stage) {
  const ps = lessonPhases(stage);
  if (lessonGateOf(save, stage).ok) return ps ? ps.length : LESSON_LAYERS;
  if (!ps) return 0;
  const tok = lessonOf(save, stage).tokens || {};
  let n = 0;
  for (const p of ps) {
    const list = Array.isArray(p.tokens) ? p.tokens : [];
    if (!list.length || !list.every(function (t) { return tok[t.id] === true; })) break;
    n += 1;
  }
  return n;
}

// 这张图属于哪一关的课程（core/mainmap 装配时写 sub.lessonStage；没有 = 本图没有课程，不设课程门槛）
export function lessonStageOf(sub) {
  return sub && typeof sub.lessonStage === 'string' && lessonDef(sub.lessonStage) ? sub.lessonStage : null;
}

export function quizOf(stage, kind, layer) {
  const c = lessonDef(stage);
  if (!c) return [];
  return (kind === 'gate' ? c.gateQuiz : (c.teacherQuiz[layer] || [])).slice(0, LESSON_QUIZ_LEN);
}
export function lectureOf(stage, layer) {
  const c = lessonDef(stage);
  return c && c.lecture[layer] ? c.lecture[layer].slice() : [];
}

// 答题：对 / 错（错可重试 —— 本函数不改任何状态）
export function quizAnswer(item, choice) {
  return !!item && Number(choice) === item.answer;
}

// 八方位（以 from 为原点；y 向下为南）
export function compassOf(from, to) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (!dx && !dy) return 'ここ';
  const ns = Math.abs(dy) * 2 >= Math.abs(dx) ? (dy < 0 ? '北' : '南') : '';
  const ew = Math.abs(dx) * 2 >= Math.abs(dy) ? (dx < 0 ? '西' : '東') : '';
  return ns + ew;
}

const COMPASS_ZH = { '北': '北', '南': '南', '東': '东', '西': '西', '北東': '东北', '北西': '西北', '南東': '东南', '南西': '西南' };

// 情報屋：按进度指路。teachers = [{ layer, at:{x,y} }]；from = 村中心（没有就用情報屋自己）
export function infoLines(rec, teachers, from) {
  const r = normLesson(rec);
  const who = '情報屋';
  const say = (ja, zh) => ({ who: who, ja: ja, zh: zh });
  if (r.phase === 0) return [say('まずは 学習センターの 大祭司に 会いな。宇宙船の そばだ。', '先去学习中心见大祭司，就在飞船旁边。')];
  if (r.cleared.length === LESSON_LAYERS) return [say('大祭司が 待っている。', '大祭司在等你。')];
  if (r.cleared.indexOf(r.phase) !== -1) {
    return [say('第' + r.phase + '層は 合格だな。大祭司の ところで 次の 授業を 受けな。', '第 ' + r.phase + ' 层过了。回大祭司那里听下一课。')];
  }
  const t = (teachers || []).filter(function (x) { return x && x.layer === r.phase; })[0];
  if (!t || !t.at) return [say('第' + r.phase + '層の 先生は 村の 外に いる。', '第 ' + r.phase + ' 层的先生在村外。')];
  const dir = compassOf(from || t.at, t.at);
  const dirZh = COMPASS_ZH[dir] || dir;
  return [
    say('第' + r.phase + '層の 先生は 村の ' + dir + '、(' + t.at.x + ',' + t.at.y + ') あたりに いる。', '第 ' + r.phase + ' 层的先生在村子' + dirZh + '边，大约 (' + t.at.x + ',' + t.at.y + ')。'),
    say('道中、魔物が 出るぞ。気をつけな。', '路上会遇到魔物，小心。')
  ];
}


// =====================================================================
// P4-7 B / C：黑板三阶段教学 + 验证链（拼词换证 → 交大祭司 → 下一阶段）—— 纯逻辑
// 进度只看 taught / tokens / given（不看旧 phase）；teacherQuiz / gateQuiz 保留作数据回退，v2 流程不调用
// =====================================================================

// 这一关有没有 v2 教学数据（没有 → 走旧三段流程）
export function lessonPhases(stage) {
  const c = lessonDef(stage);
  return c && Array.isArray(c.phases) && c.phases.length ? c.phases : null;
}
export function lessonPhase(stage, phaseId) {
  const ps = lessonPhases(stage);
  return ps ? ps.filter(function (p) { return p.id === Number(phaseId); })[0] || null : null;
}
export function tokenQuizOf(stage) {
  const c = lessonDef(stage);
  return c && c.tokenQuiz ? c.tokenQuiz : { passRate: 0.8, questions: 5 };
}
export function allTokens(stage) {
  const ps = lessonPhases(stage) || [];
  const out = [];
  for (const p of ps) for (const t of p.tokens) out.push({ id: t.id, name: t.name, npc: t.npc, phase: p.id });
  return out;
}
export function tokenDef(stage, tokenId) {
  return examTokens(stage).filter(function (t) { return t.id === tokenId; })[0] || null;
}

// ---- P7：武器 = 一种特殊的「证」（任务书 3.3：复用考官机制，不另写考试逻辑）----
//   武器考试走同一套 examTokenOfNpc / examPick / examPassed / grantToken；拿到 = save.lessons[stage].tokens[武器 id] = true
//   与课程证的区别只有三处：① 不算进 allTokens（Boss 课程门槛 lessonGateOf 不看武器）；
//   ② 考题 = weapons.json 的 exam.words ∩ 本关课程词 ∩ 已学词，抽 exam.pick 个；③ 必须全对（任务书「全对 → 给武器」）
let weaponExams = [];
export function installWeaponExams(list) {
  weaponExams = (Array.isArray(list) ? list : []).filter(function (w) { return w && w.id && w.npc; }).map(function (w) {
    const exam = w.exam || {};
    return { id: w.id, name: w.name, npc: w.npc, effect: w.effect,
      pick: Math.max(1, Math.trunc(Number(exam.pick)) || 3), words: Array.isArray(exam.words) ? exam.words.slice() : [] };
  });
  return weaponExams.length;
}
export function weaponExamDef(tokenId) {
  return weaponExams.filter(function (w) { return w.id === tokenId; })[0] || null;
}
// 考官能考的全部证 = 课程证 + 武器（武器只在有 v2 课程的关里出现）
export function examTokens(stage) {
  const base = allTokens(stage);
  if (!lessonPhases(stage)) return base;
  return base.concat(weaponExams.map(function (w) { return { id: w.id, name: w.name, npc: w.npc, phase: 0, weapon: true, pick: w.pick }; }));
}
function weaponExamWords(save, stage, tokenId) {
  const w = weaponExamDef(tokenId);
  const ps = lessonPhases(stage);
  if (!w || !ps) return [];
  const learned = save && save.learned && Array.isArray(save.learned.words) ? save.learned.words : [];
  const out = [];
  const seen = {};
  for (const p of ps) for (const sec of p.sections) for (const tw of sec.words) {
    if (seen[tw.id] || w.words.indexOf(tw.id) === -1 || learned.indexOf(tw.id) === -1) continue;
    seen[tw.id] = true;
    out.push(tw);
  }
  return out;
}
// 一场考试出几题：武器 = exam.pick；课程证 = tokenQuizOf().questions
export function examCount(stage, tokenId) {
  const w = weaponExamDef(tokenId);
  return w ? w.pick : tokenQuizOf(stage).questions;
}
// 已拿到的武器 id（按 weapons.json 顺序）
export function weaponsOwned(save, stage) {
  const r = lessonOf(save, stage);
  return weaponExams.filter(function (w) { return r.tokens && r.tokens[w.id] === true; }).map(function (w) { return w.id; });
}

// 一个阶段的词（按节顺序）
export function phaseWords(stage, phaseId) {
  const p = lessonPhase(stage, phaseId);
  const out = [];
  if (!p) return out;
  for (const sec of p.sections) for (const w of sec.words) out.push(w);
  return out;
}
function tokenWords(stage, tokenId) {
  const t = tokenDef(stage, tokenId);
  const p = t ? lessonPhase(stage, t.phase) : null;
  const out = [];
  if (!p) return out;
  for (const sec of p.sections) if (sec.token === tokenId) for (const w of sec.words) out.push(w);
  return out;
}

// 老档识别（甜心 12-04 裁决）：v2 第一次写进度时，phase > 0 且没有任何 v2 进度 → 标 legacy:true
//   （phase 保留原值、不阻断；v2 判定不看 phase）。只在 v2 写入时打标，旧三段流程的存档形状不变
function v2Base(r) {
  const fresh = !(r.taught && Object.keys(r.taught).length) && !r.tokens && !r.given;
  return { phase: r.phase, cleared: r.cleared, gate: r.gate, legacy: r.legacy === true || (r.phase > 0 && fresh) ? true : undefined };
}

function taughtSet(rec, phaseId) {
  const t = rec.taught && rec.taught[phaseId];
  return new Set(Array.isArray(t) ? t : []);
}

// 现在开放的阶段：1 + 已交证的阶段数（连续）；3 个都交了 → 0
export function openPhaseOf(save, stage) {
  const ps = lessonPhases(stage);
  if (!ps) return 0;
  const r = lessonOf(save, stage);
  const given = r.given || [];
  for (const p of ps) if (given.indexOf(p.id) === -1) return p.id;
  return 0;
}

// 某阶段 / 某节的进度
export function phaseProgress(save, stage, phaseId) {
  const r = lessonOf(save, stage);
  const set = taughtSet(r, phaseId);
  const words = phaseWords(stage, phaseId);
  const done = words.filter(function (w) { return set.has(w.id); }).length;
  return { done: done, total: words.length, all: words.length > 0 && done === words.length };
}
export function sectionProgress(save, stage, phaseId, secIdx) {
  const p = lessonPhase(stage, phaseId);
  const sec = p ? p.sections[secIdx] : null;
  if (!sec) return { done: 0, total: 0, all: false, marks: [] };
  const set = taughtSet(lessonOf(save, stage), phaseId);
  const marks = sec.words.map(function (w) { return set.has(w.id); });
  const done = marks.filter(Boolean).length;
  return { done: done, total: marks.length, all: done === marks.length, marks: marks };
}

// 续学位置：本阶段第一个没教过的词 → { secIdx, wordIdx }；全教完 → null
export function nextTeachPos(save, stage, phaseId) {
  const p = lessonPhase(stage, phaseId);
  if (!p) return null;
  const set = taughtSet(lessonOf(save, stage), phaseId);
  for (let i = 0; i < p.sections.length; i += 1) {
    const ws = p.sections[i].words;
    for (let j = 0; j < ws.length; j += 1) if (!set.has(ws[j].id)) return { secIdx: i, wordIdx: j };
  }
  return null;
}
// 本节里 after 之后（绕回开头）第一个没教过的词；没有 → -1（「あとで」跳过用）
export function nextUntaughtInSection(save, stage, phaseId, secIdx, after) {
  const p = lessonPhase(stage, phaseId);
  const sec = p ? p.sections[secIdx] : null;
  if (!sec) return -1;
  const set = taughtSet(lessonOf(save, stage), phaseId);
  const n = sec.words.length;
  for (let k = 1; k <= n; k += 1) {
    const j = (Number(after) + k) % n;
    if (!set.has(sec.words[j].id)) return j;
  }
  return -1;
}

// 「覚えた」：只在开放阶段生效（已交证的阶段 = 只读复习，不改进度）
export function teachWord(save, stage, phaseId, wordId) {
  const pid = Number(phaseId);
  if (pid !== openPhaseOf(save, stage)) return { ok: false, reason: 'not-open', save: save };
  if (!phaseWords(stage, pid).some(function (w) { return w.id === wordId; })) return { ok: false, reason: 'not-in-phase', save: save };
  const r = lessonOf(save, stage);
  const set = taughtSet(r, pid);
  if (set.has(wordId)) return { ok: false, reason: 'already', save: save };
  const taught = Object.assign({ 1: [], 2: [], 3: [] }, r.taught || {});
  taught[pid] = (taught[pid] || []).concat([wordId]);
  return { ok: true, reason: '', save: syncTaughtWords(withLesson(save, stage, Object.assign(v2Base(r), { taught: taught })), [wordId]) };
}

// P9-1：学习中心学会的词 → 同时进 save.words（背包词卡 / 拼词战出题）与 learned.words（假名雨 / 守节小怪）
// 三处一起写，不分开；幂等、只加不删、保序。下游 wordsBag / rainPool / sectionLearned 口径不变。
export function syncTaughtWords(save, ids) {
  const s = Object.assign({}, save || {});
  const add = (Array.isArray(ids) ? ids : []).filter(function (x) { return typeof x === 'string' && x; });
  if (!add.length) return s;
  const words = Array.isArray(s.words) ? s.words.slice() : [];
  const l = s.learned && typeof s.learned === 'object' && !Array.isArray(s.learned) ? s.learned : {};
  const lw = Array.isArray(l.words) ? l.words.slice() : [];
  for (const id of add) {
    if (words.indexOf(id) === -1) words.push(id);
    if (lw.indexOf(id) === -1) lw.push(id);
  }
  s.words = words;
  s.learned = { words: lw, grammar: Array.isArray(l.grammar) ? l.grammar.slice() : [] };
  return s;
}

// P9-1 老档迁移用：存档里所有关、所有阶段教过的词（lessons[*].taught[*] 的全集，保序去重）
export function taughtWordIds(lessons) {
  const out = [];
  if (!lessons || typeof lessons !== 'object' || Array.isArray(lessons)) return out;
  for (const stage of Object.keys(lessons)) {
    const t = lessons[stage] && lessons[stage].taught;
    if (!t || typeof t !== 'object') continue;
    for (const k of Object.keys(t)) {
      for (const id of (Array.isArray(t[k]) ? t[k] : [])) if (typeof id === 'string' && id && out.indexOf(id) === -1) out.push(id);
    }
  }
  return out;
}

// 答题记录：对 → c +1；错 → w +1（验证链与野外拼词战共用）
export function recordAnswer(save, stage, wordId, ok) {
  if (!stage || !wordId) return save;
  const r = lessonOf(save, stage);
  const mastery = Object.assign({}, r.mastery || {});
  const m = Object.assign({ c: 0, w: 0 }, mastery[wordId] || {});
  if (ok) m.c += 1; else m.w += 1;
  mastery[wordId] = m;
  return withLesson(save, stage, Object.assign(v2Base(r), { mastery: mastery }));
}

// 考官现在能不能考这张证：'ok' | 'early'（本阶段还没教完）| 'done'（已拿到）| 'closed'（不是开放阶段的证）
export function examState(save, stage, tokenId) {
  const t = tokenDef(stage, tokenId);
  if (!t) return 'closed';
  const r = lessonOf(save, stage);
  if (r.tokens && r.tokens[tokenId] === true) return 'done';
  if (t.weapon) return weaponExamWords(save, stage, tokenId).length >= t.pick ? 'ok' : 'early';   // P7：已学够考题数就能考
  if (t.phase !== openPhaseOf(save, stage)) return 'closed';
  return phaseProgress(save, stage, t.phase).all ? 'ok' : 'early';
}

// NPC 负责的证里，按「开放阶段 → 还没拿到」挑一张（n-vinyl-1 / n-wrench-2 一人管两张）
export function examTokenOfNpc(save, stage, npcId) {
  const mine = examTokens(stage).filter(function (t) { return t.npc === npcId; });
  if (!mine.length) return null;
  const order = ['ok', 'early', 'done', 'closed'];
  const scored = mine.map(function (t) { return { t: t, st: examState(save, stage, t.id) }; });
  scored.sort(function (a, b) { return order.indexOf(a.st) - order.indexOf(b.st); });
  return { token: scored[0].t, state: scored[0].st };
}

// 出题：从这张证的词里抽 n 个 —— 先答错过的（w 多的优先），不足补没答过的，再不足随机补（任务书 4.3）
// P41-5（用户 12-21 选 ③：只打乱题序 + 每次重抽，九宫格拼写不变）：
//   课程证的词池 = 该证所在层（phase）里**已学（taught）**的词（原来只取本证自己那节的词：14 / 14 / 38 …）；一个都没学 → 退回本证自己的词
//   抽法：错过的词（mastery.w > 0）随机挑，最多占一半名额；其余从池里随机补满；最后整体再打乱 → 每次题目、题序都不同
//   武器考试（weapons.json）词池不变（武器列的词 ∩ 已学）
function examPool(save, stage, tokenId) {
  if (weaponExamDef(tokenId)) return weaponExamWords(save, stage, tokenId);
  const t = tokenDef(stage, tokenId);
  const taught = t ? taughtSet(lessonOf(save, stage), t.phase) : new Set();
  const learned = t ? phaseWords(stage, t.phase).filter(function (w) { return taught.has(w.id); }) : [];
  return learned.length ? learned : tokenWords(stage, tokenId);
}
// P46-1（用户 12-25「每个验证 NPC 加语法题」）：一场 = 拼词 + 语法 4 选 1（levels/n5/grammar-quiz.json）
//   课程证：语法题数 = tokenQuiz.grammarCount（读不到默认 2）→ 5 题 = 3 拼词 + 2 语法；题池 = 该证那一层 lessons.phases[].grammar 的题
//   武器考：exam.pick 不变（3 题）= 2 拼词 + WEAPON_EXAM_GRAMMAR（1）语法；题池 = 已交 / 开放各层的语法（都没有 → 全部层）
//   题库没装 / 这层没题 → 全部出拼词（同 P46 以前）；拼词不够 → 语法补位
//   语法题形状：{ kind: 'grammar', id, gid, phase, prompt, options[4], answer(下标), answerText, zh }；拼词题照旧是词对象（没有 kind）
// P46-4：上一场考失败的题集（lastExam[证id]）→ 这次重抽，完全一样就再抽（最多 EXAM_REDRAW 次），还一样就换掉其中 1 题
export const EXAM_GRAMMAR_DEFAULT = 2;
export const WEAPON_EXAM_GRAMMAR = 1;
export const EXAM_REDRAW = 8;
let grammarQuiz = [];
export function installGrammarQuiz(raw) {
  const list = raw && Array.isArray(raw.questions) ? raw.questions : (Array.isArray(raw) ? raw : []);
  const seen = {};
  grammarQuiz = list.filter(function (q) {
    const ok = q && typeof q.id === 'string' && q.id && !seen[q.id] && typeof q.gid === 'string' && typeof q.prompt === 'string' && q.prompt &&
      Array.isArray(q.options) && q.options.length === 4 && q.options.every(function (o) { return typeof o === 'string' && o; }) &&
      Number.isInteger(q.answer) && q.answer >= 0 && q.answer < 4;
    if (ok) seen[q.id] = true;
    return ok;
  }).map(function (q) {
    return { kind: 'grammar', id: q.id, gid: q.gid, phase: Math.trunc(Number(q.phase)) || 0, prompt: q.prompt, options: q.options.slice(),
      answer: q.answer, answerText: q.options[q.answer], zh: typeof q.zh === 'string' ? q.zh : '' };
  });
  return grammarQuiz.length;
}
export function examGrammarCount(stage, tokenId) {
  if (weaponExamDef(tokenId)) return WEAPON_EXAM_GRAMMAR;
  const g = Math.trunc(Number(tokenQuizOf(stage).grammarCount));
  return Number.isFinite(g) && g >= 0 ? g : EXAM_GRAMMAR_DEFAULT;
}
export function examGrammarPool(save, stage, tokenId) {
  if (!grammarQuiz.length) return [];
  let phases;
  if (weaponExamDef(tokenId)) {
    const r = lessonOf(save, stage);
    const open = openPhaseOf(save, stage);
    phases = (r.given || []).concat(open ? [open] : []);
    if (!phases.length) phases = (lessonPhases(stage) || []).map(function (p) { return p.id; });
  } else {
    const t = tokenDef(stage, tokenId);
    phases = t ? [t.phase] : [];
  }
  const gids = [];
  for (const pid of phases) {
    const p = lessonPhase(stage, pid);
    for (const g of (p && Array.isArray(p.grammar) ? p.grammar : [])) if (gids.indexOf(g) === -1) gids.push(g);
  }
  return grammarQuiz.filter(function (q) { return gids.indexOf(q.gid) !== -1; });
}
export function isGrammarQ(q) { return !!(q && q.kind === 'grammar'); }
function sameIdSet(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
  const sa = a.slice().sort(), sb = b.slice().sort();
  return sa.every(function (x, i) { return x === sb[i]; });
}
// 一场的题型配比：{ words, grammar, total }（考官菜单「N 問」用；examPick 同口径）
function examMixOf(words, gPool, stage, tokenId, n) {
  const total = Math.max(1, Math.trunc(Number(n)) || tokenQuizOf(stage).questions);
  let gN = Math.min(gPool.length, examGrammarCount(stage, tokenId), total);
  const wN = Math.min(words.length, total - gN);
  if (gN + wN < total) gN = Math.min(gPool.length, total - wN);   // 拼词不够 → 语法补位
  return { words: wN, grammar: gN, total: wN + gN };
}
export function examMix(save, stage, tokenId, n) {
  return examMixOf(examPool(save, stage, tokenId), examGrammarPool(save, stage, tokenId), stage, tokenId, n == null ? examCount(stage, tokenId) : n);
}
// 这张证要不要全对（武器 = 1；课程证看 tokenQuiz.passRate）
export function examAllRight(stage, tokenId) {
  return !!weaponExamDef(tokenId) || tokenQuizOf(stage).passRate >= 1 - 1e-9;
}
export function examPick(save, stage, tokenId, n, rng) {
  const words = examPool(save, stage, tokenId);
  const gPool = examGrammarPool(save, stage, tokenId);
  const mix = examMixOf(words, gPool, stage, tokenId, n);
  const wN = mix.words, gN = mix.grammar;
  const ms = lessonOf(save, stage).mastery || {};
  const rand = typeof rng === 'function' ? rng : Math.random;
  const shuffle = function (list) {
    const a = list.slice();
    for (let i = a.length - 1; i > 0; i -= 1) {
      const j = Math.min(i, Math.floor(Math.max(0, Number(rand()) || 0) * (i + 1)));
      const t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  };
  const draw = function () {
    const wrong = shuffle(words.filter(function (w) { return ms[w.id] && ms[w.id].w > 0; })).slice(0, Math.ceil(wN / 2));
    const rest = shuffle(words.filter(function (w) { return wrong.indexOf(w) === -1; }));
    const ws = wrong.concat(rest).slice(0, wN);
    return gN ? shuffle(ws.concat(shuffle(gPool).slice(0, gN))) : shuffle(ws);
  };
  const ids = function (list) { return list.map(function (q) { return q.id; }); };
  const last = (lessonOf(save, stage).lastExam || {})[tokenId];
  let qs = draw();
  for (let k = 0; last && k < EXAM_REDRAW && sameIdSet(ids(qs), last); k += 1) qs = draw();
  if (last && sameIdSet(ids(qs), last)) {
    // 还一样 → 找一道能换的题（同类池里有这场没出的）换掉
    for (let i = 0; i < qs.length; i += 1) {
      const pool = isGrammarQ(qs[i]) ? gPool : words;
      const alt = shuffle(pool.filter(function (x) { return qs.indexOf(x) === -1; }))[0];
      if (alt) { qs = qs.slice(); qs[i] = alt; break; }
    }
  }
  return qs;
}
// P46-4：考失败 → 记下这场的题 id（下次 examPick 避开完全相同的题集）
export function examRecordFail(save, stage, tokenId, qids) {
  const r = lessonOf(save, stage);
  const ids = (Array.isArray(qids) ? qids : []).filter(function (x) { return typeof x === 'string' && x; });
  if (!tokenId || !ids.length) return save;
  const lastExam = Object.assign({}, r.lastExam || {});
  lastExam[tokenId] = ids;
  return withLesson(save, stage, Object.assign(v2Base(r), { lastExam: lastExam }));
}
export function examPoolIds(save, stage, tokenId) { return examPool(save, stage, tokenId).map(function (w) { return w.id; }); }

// 判定：正确率 ≥ passRate（P46-3：lessons.json passRate 1.0 → 5/5 才过；读不到数据的硬编码仍 0.8）
// P7：第 4 参 tokenId 是武器 → 必须全对（passRate 视为 1）；不传 / 课程证 → 原规则不变
export function examPassed(stage, correct, total, tokenId) {
  const t = Math.max(1, Number(total) || 0);
  const rate = tokenId && weaponExamDef(tokenId) ? 1 : tokenQuizOf(stage).passRate;
  return (Number(correct) || 0) / t >= rate - 1e-9;
}

// 得证
export function grantToken(save, stage, tokenId) {
  if (examState(save, stage, tokenId) !== 'ok') return { ok: false, save: save };
  const r = lessonOf(save, stage);
  const tokens = Object.assign({}, r.tokens || {});
  tokens[tokenId] = true;
  const lastExam = Object.assign({}, r.lastExam || {});   // P46-4：拿到证 → 清掉这张证的失败记录
  delete lastExam[tokenId];
  return { ok: true, save: withLesson(save, stage, Object.assign(v2Base(r), { tokens: tokens, lastExam: lastExam })) };
}

// P4-7 收尾 一：得证奖语法卡（语法卡不再卖）。每拿 1 张证 → 奖 GRAMMAR_PER_TOKEN 张，已有的不重复发
// 奖池 = 本关课程里出现过的语法 id（phases[].grammar 在前，再 lecture[1..3].grammar），按出现顺序去重
//   L1：14 个 = f01 全部语法点；7 证 × 2 = 14 张正好发完
// valid（可选）= 实际存在的语法卡 id 集合（Set / 数组），不在里面的跳过
export const GRAMMAR_PER_TOKEN = 2;
export function lessonGrammarPool(stage) {
  const c = lessonDef(stage);
  if (!c) return [];
  const out = [];
  const add = function (list) { for (const id of (Array.isArray(list) ? list : [])) if (typeof id === 'string' && id && out.indexOf(id) === -1) out.push(id); };
  for (const p of (c.phases || [])) add(p.grammar);
  add(c.lectureGrammar);
  return out;
}
export function tokenGrammarReward(save, stage, valid) {
  const owned = save && Array.isArray(save.grammarOwned) ? save.grammarOwned : [];
  const ok = valid ? (typeof valid.has === 'function' ? function (id) { return valid.has(id); } : function (id) { return valid.indexOf(id) !== -1; }) : function () { return true; };
  const ids = lessonGrammarPool(stage).filter(function (id) { return owned.indexOf(id) === -1 && ok(id); }).slice(0, GRAMMAR_PER_TOKEN);
  if (!ids.length) return { save: save, ids: [] };
  return { save: Object.assign({}, save, { grammarOwned: owned.concat(ids) }), ids: ids };
}

// 交证（大祭司）：开放阶段的证集齐 → given 加这一阶段（phase+1：新档 phase 同步为已交阶段数；老档 phase 保留原值）
export function canDeliver(save, stage) {
  const pid = openPhaseOf(save, stage);
  const p = pid ? lessonPhase(stage, pid) : null;
  if (!p) return false;
  const r = lessonOf(save, stage);
  return p.tokens.every(function (t) { return r.tokens && r.tokens[t.id] === true; });
}
export function deliverTokens(save, stage) {
  if (!canDeliver(save, stage)) return { ok: false, save: save, phase: 0 };
  const pid = openPhaseOf(save, stage);
  const r = lessonOf(save, stage);
  const given = (r.given || []).concat([pid]);
  const base = v2Base(r);
  base.phase = base.legacy ? r.phase : Math.max(r.phase, given.length);
  return { ok: true, phase: pid, save: withLesson(save, stage, Object.assign(base, { given: given })) };
}

// 情報屋（v2）：按进度指路。npcs = [{ id, name, at, place? }]；from = 村中心
//   P26-5：place = 住的那间屋的名字（野外小屋 K1~K6 等）→ 说屋名，坐标改成「入口」的补充
export function infoLinesV2(save, stage, npcs, from) {
  const who = '情報屋';
  const say = (ja, zh) => ({ who: who, ja: ja, zh: zh });
  const pid = openPhaseOf(save, stage);
  if (!pid) return [say('すべての 証が そろったな。ボスの ところへ 行きな。', '证都集齐了。去 Boss 那里吧。')];
  if (!phaseProgress(save, stage, pid).all) {
    return [say('まずは 学習センターの 大祭司の 黒板で 第' + pid + '層を 学びな。', '先去学习中心，在大祭司的黑板上学第 ' + pid + ' 层。')];
  }
  if (canDeliver(save, stage)) return [say('証が そろったな。大祭司に わたしな。', '证集齐了，交给大祭司吧。')];
  const p = lessonPhase(stage, pid);
  const r = lessonOf(save, stage);
  const lines = [];
  for (const t of p.tokens) {
    if (r.tokens && r.tokens[t.id]) continue;
    const n = (npcs || []).filter(function (x) { return x && x.id === t.npc; })[0];
    const name = n && n.name ? n.name : t.npc;
    if (n && n.at && from && n.place) {
      const dir = compassOf(from, n.at);
      lines.push(say('「' + t.name + '」は ' + name + 'だ。村の ' + dir + '、' + n.place + 'に いる。入口は (' + n.at.x + ',' + n.at.y + ') あたり。',
        '「' + t.name + '」找' + name + '，在村子' + (COMPASS_ZH[dir] || dir) + '边的' + n.place + '里，门口大约 (' + n.at.x + ',' + n.at.y + ')。'));
    } else if (n && n.at && from) {
      const dir = compassOf(from, n.at);
      lines.push(say('「' + t.name + '」は ' + name + 'だ。村の ' + dir + '、(' + n.at.x + ',' + n.at.y + ') あたり。',
        '「' + t.name + '」找' + name + '，在村子' + (COMPASS_ZH[dir] || dir) + '边，大约 (' + n.at.x + ',' + n.at.y + ')。'));
    } else {
      lines.push(say('「' + t.name + '」は ' + name + 'に 聞きな。', '「' + t.name + '」去问' + name + '。'));
    }
  }
  return lines.length ? lines : [say('大祭司の ところへ 行きな。', '去大祭司那里吧。')];
}
