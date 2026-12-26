// teisan · app/lesson（P4-4e：大祭司三段课程 + 情報屋 + 先生验收 + gate）。纯规则在 core/lessons.js，这里只管弹窗 / 对话 / 存档写回。
//   大祭司（I1 i-shrine-1）：授業を受ける / 試験を受ける / 雑談 / 出る（没有可讲的层就不出现「授業」）
//   情報屋（role:'info'）：按 phase 指路；三段完成 →「大祭司が 待っている」
//   先生（role:'teacher', layer:N）：phase === N 才验收；3 题全对 → cleared + 奖励；答错可重试、不扣血
//   课程进度落档：save.lessons[stage] = { phase, cleared, gate }（markDirty；玩家自己存盘时写入）
import { weaponBroken,
  infoLines, lectureOf, lessonOf, lessonStageOf, markDirty, nextLecture, canGate, npcsOf,
  passGate, passTeacher, quizAnswer, quizOf, takeLecture, teacherState, PRIEST_ID,
  lessonPhases, lessonPhase, openPhaseOf, phaseProgress, sectionProgress, nextTeachPos, nextUntaughtInSection,
  teachWord, recordAnswer, examTokenOfNpc, examPick, examPassed, grantToken, canDeliver, deliverTokens, examCount, weaponExamDef, examRecordFail, isGrammarQ, examMix, examAllRight,
  infoLinesV2, syllSplit, rubyHtml, tokenGrammarReward, shopData, tIn, isInterior
} from '../core.js';
import { ensureShop } from './data.js';
import { climbShoesTalk } from './climb-shoes.js';
import { gridAppend, gridInit, gridPress } from '../input/kana-grid.js';
import {
  boardDoneHtml, boardHtml, examDoneHtml, examGrammarHtml, examMenuHtml, examQuizHtml, lessonGateHtml, priestMenuHtml, priestMenuV2Html,
  quizDoneHtml, quizHtml, teacherMenuHtml
} from '../view/panels/lesson.js';
import { showNote, updateHud } from '../view/panels/hud.js';
import { art } from './state.js';
import { syncCoins, touch } from './store.js';
import { closeAll, showModal } from './ui.js';
import { tx } from './texts.js';

// P10-4：剧情框一句 = 主行（日文 / English）+ 中文（剧情框自己会显示 zh 行）
function sayLine(who, k, v) { return { who: who, ja: tx(k, v), zh: tIn('zh', k, v) }; }

// 这张图的课程归属（主图 L1 / 学习中心 I1 → 'L1'）；没有课程 → null
function lessonStageHere() { return lessonStageOf(art.sub); }

function lessonIsPriest(npc) { return !!npc && (npc.npcId === PRIEST_ID || npc.id === PRIEST_ID); }

function lessonStory(id, portrait, lines) {
  if (!art.storyUI || !lines.length) return false;
  art.storyUI.open({ id: id, portrait: portrait || '', lines: lines });
  return true;
}

function lessonSave(next) {
  art.save = markDirty(next);
  touch();
}

// 对话入口：是课程相关 NPC → 接管并返回 true；否则 false（走普通台词）
export function lessonTalk(npc) {
  const stage = lessonStageHere();
  if (!stage || !npc || !art.save) return false;
  if (climbShoesTalk(npc)) return true;   // P47 §1-4：打赢 boss1 后找 K7 情報屋 → 带路去 K4 拿登山靴
  // P4-7：数据有 v2 phases → 黑板教学 + 验证链；旧三段（teacherQuiz / gateQuiz）只作数据回退，这里不再调用
  if (lessonPhases(stage)) return lessonTalkV2(npc, stage);
  if (lessonIsPriest(npc)) { lessonOpenPriest(npc, stage); return true; }
  if (npc.role === 'info') return lessonInfoTalk(npc, stage);
  if (npc.role === 'teacher' && npc.layer) { lessonOpenTeacher(npc, stage); return true; }
  return false;
}

// ---- 大祭司 ----
function lessonOpenPriest(npc, stage) {
  const rec = lessonOf(art.save, stage);
  art.lesson = { who: 'priest', npc: npc, stage: stage };
  showModal(priestMenuHtml(rec, nextLecture(rec), canGate(rec)), { bare: true });
  art.panelOpen = 'lesson';
  art.navIdx = null;
}

// ---- 情報屋 ----
function lessonInfoTalk(npc, stage) {
  const rec = lessonOf(art.save, stage);
  // P25-5：原来只看当前图（npcsOf(art.sub)）里的先生；先生住进野外小屋后改按本关找、报小屋门的坐标
  const teachers = stagePlaces(stage).filter(function (n) { return n.role === 'teacher'; })
    .map(function (n) { return { layer: n.layer, at: n.at }; });
  const v = art.sub && art.sub.village;
  const from = v ? { x: Math.round((v.x0 + v.x1) / 2), y: Math.round((v.y0 + v.y1) / 2) } : npc.at;
  art.lessonLast = { who: 'info', phase: rec.phase };
  return lessonStory('lesson:info', npc.portrait, infoLines(rec, teachers, from));
}

// ---- 先生 ----
function lessonOpenTeacher(npc, stage) {
  const rec = lessonOf(art.save, stage);
  const st = teacherState(rec, npc.layer);
  art.lessonLast = { who: 'teacher', layer: npc.layer, state: st };
  if (st === 'early') {
    lessonStory('lesson:early', npc.portrait, [sayLine(npc.name, 'npc.teacherEarly', { n: npc.layer })]);
    return;
  }
  if (st === 'done') {
    lessonStory('lesson:done', npc.portrait, [sayLine(npc.name, 'npc.teacherDone')]);
    return;
  }
  art.lesson = { who: 'teacher', npc: npc, stage: stage, layer: npc.layer };
  showModal(teacherMenuHtml(npc.name, npc.layer), { bare: true });
  art.panelOpen = 'lesson';
  art.navIdx = null;
}

// ---- 答题（先生 3 题 / 大祭司 gate 3 题）：答错只提示、可重试、不扣血 ----
function lessonStartQuiz(kind) {
  const L = art.lesson;
  if (!L) return;
  const qs = quizOf(L.stage, kind, L.layer);
  if (!qs.length) { closeAll(); return; }
  L.quiz = { kind: kind, qs: qs, i: 0, misses: 0, fb: '' };
  lessonRenderQuiz();
}

function lessonQuizTitle() {
  const L = art.lesson;
  return L.quiz.kind === 'gate' ? 'quiz.gateTitle' : { k: 'quiz.layerTitle', v: { n: L.layer } };
}

function lessonRenderQuiz() {
  const q = art.lesson.quiz;
  showModal(quizHtml(lessonQuizTitle(), q.qs[q.i], q.i, q.qs.length, q.fb), { bare: true });
  art.panelOpen = 'lesson';
  art.navIdx = null;
}

function lessonAnswer(choice) {
  const L = art.lesson;
  const q = L && L.quiz;
  if (!q) return;
  if (!quizAnswer(q.qs[q.i], choice)) {
    q.misses += 1;
    q.fb = 'miss';            // 错：留在本题重试（HP / 金币都不动）
    lessonRenderQuiz();
    return;
  }
  q.fb = '';
  q.i += 1;
  if (q.i < q.qs.length) { lessonRenderQuiz(); return; }
  lessonFinishQuiz();
}

function lessonFinishQuiz() {
  const L = art.lesson;
  const title = lessonQuizTitle();
  if (L.quiz.kind === 'gate') {
    const r = passGate(art.save, L.stage);
    if (r.ok) lessonSave(r.save);
    L.quiz = null;
    showModal(quizDoneHtml({ k: 'quiz.passed', v: { title: tx(title) } }, ['quiz.gateDone1', 'quiz.gateDone2']), { bare: true });
  } else {
    const r = passTeacher(art.save, L.stage, L.layer);
    if (r.ok) { lessonSave(r.save); syncCoins(); updateHud(); }
    L.quiz = null;
    showModal(quizDoneHtml({ k: 'quiz.passed', v: { title: tx(title) } }, [{ k: 'quiz.layerClear', v: { n: L.layer, coins: r.coins || 0 } },
      L.layer < 3 ? 'quiz.nextLecture' : 'quiz.gateNext']), { bare: true });
  }
  art.panelOpen = 'lesson';
  art.navIdx = null;
}

function lessonLecture() {
  const L = art.lesson;
  const r = takeLecture(art.save, L.stage);
  closeAll();
  if (!r.ok) { showNote('lesson.none'); return; }
  lessonSave(r.save);
  lessonStory('lesson:' + L.stage + ':' + r.layer, L.npc && L.npc.portrait, lectureOf(L.stage, r.layer));
}

// card-modal 的点击（menu.handleModalClick 先问这里）
export function handleLessonClick(t) {
  // P4-7：考官拼词的九宫格
  const g = art.lesson && art.lesson.who === 'exam' && t && t.closest ? t.closest('[data-kgrid]') : null;
  if (g) { examGrid(g); return true; }
  // P46-1：考官语法题的 4 个选项
  const op = art.lesson && art.lesson.who === 'exam' && t && t.closest ? t.closest('[data-exam-opt]') : null;
  if (op) { examOption(Number(op.getAttribute('data-exam-opt'))); return true; }
  const b = t && t.closest ? t.closest('[data-lesson]') : null;
  if (!b || !art.lesson) return false;
  const act = b.getAttribute('data-lesson');
  if (lessonClickV2(act)) return true;
  if (act === 'leave') { art.lesson = null; closeAll(); return true; }
  if (act === 'lecture') { lessonLecture(); return true; }
  if (act === 'gate') { lessonStartQuiz('gate'); return true; }
  if (act === 'exam') { lessonStartQuiz('teacher'); return true; }
  if (act === 'answer') { lessonAnswer(Number(b.getAttribute('data-choice'))); return true; }
  if (act === 'chat') {
    const npc = art.lesson.npc;
    art.lesson = null;
    closeAll();
    if (npc && art.storyUI && Array.isArray(npc.lines) && npc.lines.length) art.storyUI.open({ id: 'npc:' + npc.id, portrait: npc.portrait || '', lines: npc.lines });
    return true;
  }
  return false;
}

// Boss 门槛面板（课程版）
export function showLessonGate(boss, g) {
  const root = document.getElementById('gate-root');
  if (!root) return;
  art.gateOpen = true;
  root.hidden = false;
  root.innerHTML = lessonGateHtml(boss, g);
  const close = function () {
    art.gateOpen = false;
    root.removeEventListener('click', close);
    root.hidden = true;
    root.innerHTML = '';
  };
  root.addEventListener('click', close);
}


// =====================================================================
// P4-7 B / C：黑板三阶段教学 + 验证链（拼词换证 → 交大祭司 → 下一阶段）
// 大祭司：黒板で 学ぶ / 証を わたす / 復習する / 雑談 / 出る
// 考官（phase.tokens[].npc，用现有 NPC）：本阶段教完 → 拼 4 词 → 正确率 ≥ passRate → 得证
// 情報屋（role:'info'）：按进度指路（教完 → 告诉你哪张证找谁）
// =====================================================================

// 这一关课程涉及的所有 NPC（考官在主图 L1，大祭司在室内 I1：按 lessonStage 把各图的 NPC 合起来）
function stageNpcs(stage) {
  const subs = art.level && Array.isArray(art.level.subLevels) ? art.level.subLevels : [];
  const out = [];
  for (const sub of subs.concat(art.sub && subs.indexOf(art.sub) === -1 ? [art.sub] : [])) {
    if (lessonStageOf(sub) !== stage) continue;
    for (const n of npcsOf(sub)) out.push(n);
  }
  return out;
}
// P25-5：先生 / 考官住进野外小屋 K1~K6（甜心 f46df8a）—— 指路要报「屋子在主图上的门」，屋里的 (9,3) 对主图没意义
//   本关各图的 NPC → { id, name, role, layer, at }；住室内的 at = 主图上通往那间屋的门；找不到门 → at = null（指路改说「去问 谁」）
function stagePlaces(stage) {
  const subs = art.level && Array.isArray(art.level.subLevels) ? art.level.subLevels : [];
  const doorOf = function (room) {
    for (const o of subs) {
      if (o === room || isInterior(o)) continue;
      const e = (o.exits || []).filter(function (x) { return x && x.to && x.to.sub === room.id; })[0];
      if (e && e.at) return { x: e.at.x, y: e.at.y };
    }
    return null;
  };
  const out = [];
  for (const sub of subs.concat(art.sub && subs.indexOf(art.sub) === -1 ? [art.sub] : [])) {
    if (lessonStageOf(sub) !== stage) continue;
    const door = isInterior(sub) ? doorOf(sub) : null;
    const place = isInterior(sub) && sub.name ? String(sub.name) : null;   // P26-5：住在室内 → 情報屋说屋名（「かずの小屋」）
    for (const n of npcsOf(sub)) out.push({ id: n.id, name: n.name, role: n.role, layer: n.layer, at: isInterior(sub) ? door : n.at, place: place });
  }
  return out;
}
function npcName(id) {
  const st = lessonStageHere();
  const n = stageNpcs(st).filter(function (x) { return x.id === id || x.npcId === id; })[0];
  return n && n.name ? n.name : id;
}
// 交证指引：本阶段每张证 → 考官名 + 有没有拿到
function tokenGuide(stage, pid) {
  const p = lessonPhase(stage, pid);
  const rec = lessonOf(art.save, stage);
  return p ? p.tokens.map(function (t) {
    return { name: t.name, who: npcName(t.npc), have: !!(rec.tokens && rec.tokens[t.id]) };
  }) : [];
}

function lessonTalkV2(npc, stage) {
  if (lessonIsPriest(npc)) { priestV2(npc, stage); return true; }
  const ex = examTokenOfNpc(art.save, stage, npc.id || npc.npcId);
  if (ex && ex.state !== 'closed') { examTalk(npc, stage, ex); return true; }
  if (npc.role === 'info') {
    const v = art.sub && art.sub.village;
    const from = v ? { x: Math.round((v.x0 + v.x1) / 2), y: Math.round((v.y0 + v.y1) / 2) } : npc.at;
    const npcs = stagePlaces(stage).map(function (n) { return { id: n.id, name: n.name, at: n.at, place: n.place }; });   // P25-5：住小屋的报门的坐标；P26-5：带屋名
    art.lessonLast = { who: 'info', phase: openPhaseOf(art.save, stage) };
    return lessonStory('lesson:info', npc.portrait, infoLinesV2(art.save, stage, npcs, from));
  }
  return false;   // 旧「先生」等：v2 不再验收，照常闲聊
}

// ---- 大祭司（v2）----
function priestV2(npc, stage) {
  const pid = openPhaseOf(art.save, stage);
  const ps = lessonPhases(stage);
  const rec = lessonOf(art.save, stage);
  const given = rec.given || [];
  const cur = pid ? lessonPhase(stage, pid) : null;
  const prog = pid ? phaseProgress(art.save, stage, pid) : { done: 0, total: 0, all: false };
  const anyTaught = !!rec.taught && Object.keys(rec.taught).some(function (k) { return rec.taught[k].length > 0; });
  art.lesson = { who: 'priest', npc: npc, stage: stage, v2: true };
  showModal(priestMenuV2Html({
    phases: ps.map(function (p) { return { id: p.id, title: p.title, state: given.indexOf(p.id) !== -1 ? 'done' : p.id === pid ? 'now' : 'lock' }; }),
    phaseId: pid, title: cur ? cur.title : '', done: prog.done, total: prog.total, all: prog.all,
    guide: pid ? tokenGuide(stage, pid) : [], canDeliver: canDeliver(art.save, stage), anyTaught: anyTaught, finished: !pid,
    finishedLine: !pid ? priestFinishedLine(stage) : null
  }), { bare: true });
  art.panelOpen = 'lesson';
  art.navIdx = null;
}

// P47 §1-2：三层学完 / 证全交后，大祭司指路 —— 还没拿到武器（weapons.json 剩下的那把）→「守閣の そばの 旅の道具屋の小屋へ…「単語の禁断」を 受け取るのじゃ」；
//   拿到了 / 没有武器数据 → 原来那句 priest.finished。武器名 / 考官名从数据读（考官名 = 这把武器 npc 的名字）
function priestFinishedLine(stage) {
  const w = (art.weapons || [])[0];
  if (!w || (lessonOf(art.save, stage).tokens || {})[w.id] === true) return null;
  const giver = (art.level ? art.level.subLevels : []).reduce(function (hit, s) { return hit || npcsOf(s).filter(function (n) { return n.id === w.npc || n.npcId === w.npc; })[0] || null; }, null);
  return { k: 'priest.goWeapon', v: { weapon: w.name, npc: (giver && giver.name) || w.npc } };
}

// ---- 黑板 ----
export function jaVoiceReady() {
  try {
    const ss = typeof window !== 'undefined' ? window.speechSynthesis : null;
    if (!ss || typeof ss.getVoices !== 'function' || typeof SpeechSynthesisUtterance === 'undefined') return false;
    return ss.getVoices().some(function (v) { return v && /^ja/i.test(String(v.lang || '')); });
  } catch (err) { return false; }
}

// P4-7 收尾 七：词 / 句 两个按钮各读各的。词读 reading（rate 0.8），句读 example 去空格（rate 0.9；带空格 TTS 会一字一顿）
export const SPEAK_RATE = { word: 0.8, sentence: 0.9 };
export function speakTextOf(w, kind) {
  if (!w) return '';
  return kind === 'sentence' ? String(w.example || '').replace(/\s/g, '') : String(w.reading || '');
}
function lessonSpeak(text, rate) {
  const r = typeof rate === 'number' ? rate : 0.85;
  art.lastSpeech = { text: text, lang: 'ja-JP', rate: r, ok: false };
  if (!jaVoiceReady()) { showNote('lesson.noVoice'); return false; }
  try {
    const ss = window.speechSynthesis;
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'ja-JP';
    u.rate = r;
    const v = ss.getVoices().filter(function (x) { return /^ja/i.test(String(x.lang || '')); })[0];
    try { if (v) u.voice = v; } catch (err) { /* 拿不到 voice 对象也照样按 lang 朗读 */ }
    ss.cancel();   // 先打断上一个（连点 词 → 句 不叠音）
    ss.speak(u);
    art.lastSpeech.ok = true;
    return true;
  } catch (err) { return false; }
}

// Chrome 等浏览器的语音列表是异步加载的：黑板先画出来时可能还没有日语语音 → 列表到了再重绘一次（按钮解除置灰）
let voiceHooked = false;
function hookVoices() {
  if (voiceHooked) return;
  voiceHooked = true;
  try {
    const ss = typeof window !== 'undefined' ? window.speechSynthesis : null;
    if (ss && typeof ss.addEventListener === 'function') {
      ss.addEventListener('voiceschanged', function () { const L = art.lesson; if (L && L.who === 'board' && art.modalOpen && L.view !== 'done') boardRender(); });
    }
  } catch (err) { /* 没有语音 API：按钮保持置灰 + 提示 */ }
}

function boardTitle(stage, pid, secIdx) {
  const p = lessonPhase(stage, pid);
  const sec = p.sections[secIdx];
  return { k: 'board.title', v: { pid: pid, title: p.title, sec: sec.name, i: secIdx + 1, n: p.sections.length } };
}

function boardOpen(stage, npc) {
  const pid = openPhaseOf(art.save, stage);
  if (!pid) { closeAll(); return; }
  const pos = nextTeachPos(art.save, stage, pid) || { secIdx: 0, wordIdx: 0 };   // 可中断：从第一个没教过的继续
  art.lesson = { who: 'board', npc: npc, stage: stage, v2: true, pid: pid, secIdx: pos.secIdx, wordIdx: pos.wordIdx, view: 'word' };
  boardRender();
}

function boardRender() {
  hookVoices();
  const L = art.lesson;
  let html;
  if (L.view === 'review') {
    const it = L.rev.list[L.rev.i];
    const p = lessonPhase(L.stage, it.pid);
    const rw = p.sections[it.secIdx].words[it.wordIdx];
    html = boardHtml({ title: boardTitle(L.stage, it.pid, it.secIdx), word: rw, exHtml: rubyHtml(rw.example, rw.exampleRuby), review: true,
      revPos: L.rev.i, revTotal: L.rev.list.length, voice: jaVoiceReady() });
  } else if (L.view === 'done') {
    const pp = phaseProgress(art.save, L.stage, L.pid);
    html = boardDoneHtml({ title: boardTitle(L.stage, L.pid, L.secIdx), phaseDone: pp.all, phaseId: L.pid,
      nextSection: !pp.all, guide: pp.all ? tokenGuide(L.stage, L.pid) : [] });
  } else {
    const p = lessonPhase(L.stage, L.pid);
    const w = p.sections[L.secIdx].words[L.wordIdx];
    const sp = sectionProgress(art.save, L.stage, L.pid, L.secIdx);
    html = boardHtml({ title: boardTitle(L.stage, L.pid, L.secIdx), word: w, exHtml: rubyHtml(w.example, w.exampleRuby), taught: sp.marks[L.wordIdx], review: false,
      marks: sp.marks, cur: L.wordIdx, done: sp.done, total: sp.total, voice: jaVoiceReady() });
  }
  showModal(html, { bare: true, cls: 'is-board' });
  art.panelOpen = 'lesson';
  art.navIdx = null;
}

function boardCurrentWord() {
  const L = art.lesson;
  if (L.view === 'review') { const it = L.rev.list[L.rev.i]; return lessonPhase(L.stage, it.pid).sections[it.secIdx].words[it.wordIdx]; }
  if (L.view !== 'word') return null;
  return lessonPhase(L.stage, L.pid).sections[L.secIdx].words[L.wordIdx];
}

function boardGot() {
  const L = art.lesson;
  const w = boardCurrentWord();
  if (!w) return;
  const r = teachWord(art.save, L.stage, L.pid, w.id);
  if (r.ok) lessonSave(r.save);
  boardAdvance();
}
// 下一个没教过的（本节内绕回）；本节教完 → 「本节完成」
function boardAdvance() {
  const L = art.lesson;
  const j = nextUntaughtInSection(art.save, L.stage, L.pid, L.secIdx, L.wordIdx);
  if (j === -1) L.view = 'done';
  else L.wordIdx = j;
  boardRender();
}

function reviewOpen(stage, npc) {
  const rec = lessonOf(art.save, stage);
  const list = [];
  for (const p of lessonPhases(stage)) {
    const set = new Set((rec.taught && rec.taught[p.id]) || []);
    p.sections.forEach(function (sec, i) { sec.words.forEach(function (w, j) { if (set.has(w.id)) list.push({ pid: p.id, secIdx: i, wordIdx: j }); }); });
  }
  if (!list.length) { showNote('lesson.noLearned'); return; }
  art.lesson = { who: 'board', npc: npc, stage: stage, v2: true, view: 'review', rev: { list: list, i: 0 } };
  boardRender();
}

// ---- 考官（验证链）----
function examTalk(npc, stage, ex) {
  const name = npc.name || npcName(npc.id);
  // P7：武器考试 —— 同一套考官流程，只换台词；已拿到 → 再找他 = 换装这把
  if (ex.token.weapon && ex.state === 'early') {
    lessonStory('lesson:early', npc.portrait, [sayLine(name, 'npc.weaponEarly', { name: ex.token.name })]);
    art.lessonLast = { who: 'exam', token: ex.token.id, state: ex.state };
    return;
  }
  // P43-B：打 BOSS 碎掉的那把 —— 考官不再给（不重新装备）
  if (ex.token.weapon && ex.state === 'done' && weaponBroken(art.save, ex.token.id)) {
    lessonStory('lesson:done', npc.portrait, [sayLine(name, 'npc.weaponBroken', { name: ex.token.name })]);
    art.lessonLast = { who: 'exam', token: ex.token.id, state: ex.state, broken: true };
    return;
  }
  if (ex.token.weapon && ex.state === 'done') {
    lessonSave(Object.assign({}, art.save, { weapon: ex.token.id }));
    lessonStory('lesson:done', npc.portrait, [sayLine(name, 'npc.weaponDone', { name: ex.token.name })]);
    art.lessonLast = { who: 'exam', token: ex.token.id, state: ex.state, equip: ex.token.id };
    return;
  }
  if (ex.state === 'early') {
    lessonStory('lesson:early', npc.portrait, [sayLine(name, 'npc.examEarly', { n: ex.token.phase })]);
    art.lessonLast = { who: 'exam', token: ex.token.id, state: ex.state };
    return;
  }
  if (ex.state === 'done') {
    lessonStory('lesson:done', npc.portrait, [sayLine(name, 'npc.examDone', { name: ex.token.name })]);
    art.lessonLast = { who: 'exam', token: ex.token.id, state: ex.state };
    return;
  }
  art.lessonLast = { who: 'exam', token: ex.token.id, state: ex.state };
  art.lesson = { who: 'exam-menu', npc: npc, stage: stage, v2: true, token: ex.token };
  const wdef = ex.token.weapon ? weaponExamDef(ex.token.id) : null;
  const wdesc = wdef ? ((art.weapons || []).filter(function (w) { return w.id === wdef.id; })[0] || {}).desc || '' : '';
  const mix = examMix(art.save, stage, ex.token.id);   // P46-1：N 問 = 拼词 + 语法；P46-3：课程证也要全对 → 出「ぜんぶ 正解で 合格」
  showModal(examMenuHtml(name, ex.token.name, mix.total, wdef ? (wdesc || ex.token.name) : '', { grammar: mix.grammar, words: mix.words, allRight: examAllRight(stage, ex.token.id) }), { bare: true });
  art.panelOpen = 'lesson';
  art.navIdx = null;
}

function examStart() {
  const L = art.lesson;
  const qs = examPick(art.save, L.stage, L.token.id, examCount(L.stage, L.token.id), Math.random);
  if (!qs.length) { closeAll(); return; }
  ensureShop().catch(function () {});   // 得证奖语法卡时用来核对卡 id（没加载到也照发：奖池 id 来自课程数据）
  art.lesson = { who: 'exam', npc: L.npc, stage: L.stage, v2: true, token: L.token, qs: qs, i: 0, correct: 0, fb: null, grid: gridInit(), str: '' };
  examRender();
}

function examRender() {
  const L = art.lesson;
  const w = L.qs[L.i];
  if (isGrammarQ(w)) {
    showModal(examGrammarHtml({ title: { k: 'exam.title', v: { name: L.token.name } }, i: L.i, total: L.qs.length, q: w, fb: L.fb }), { bare: true, cls: 'is-exam' });
    art.panelOpen = 'lesson';
    art.navIdx = null;
    return;
  }
  showModal(examQuizHtml({ title: { k: 'exam.title', v: { name: L.token.name } }, i: L.i, total: L.qs.length, word: w.word, zh: w.zh,
    slots: syllSplit(w.reading).length, grid: L.grid, fb: L.fb }, syllSplit(L.str)), { bare: true, cls: 'is-exam' });
  art.panelOpen = 'lesson';
  art.navIdx = null;
}

function examGrid(btn) {
  const L = art.lesson;
  const r = gridPress(L.grid, { kind: btn.getAttribute('data-kgrid'), ch: btn.getAttribute('data-ch') });
  L.grid = r.state;
  if (r.out === 'back') { const parts = syllSplit(L.str); parts.pop(); L.str = parts.join(''); }
  else if (r.out) {
    // 上限 = 题目音节数（原来写死 5：2 音节的 じしょ 拼满后再按 ょ 还会收下 → 'じしょょ' 判错）；
    // 拗音小字并进前一格不算新音节（じし + ょ = じ|しょ），拼满后再多按一个就不收
    const slots = syllSplit(L.qs[L.i].reading).length;
    const next = gridAppend(L.str, r.out);
    if (syllSplit(next).length <= slots) L.str = next;
  }
  examRender();
}

export function examSubmit() {
  const L = art.lesson;
  if (!L || L.who !== 'exam' || !L.str) return false;
  const w = L.qs[L.i];
  if (isGrammarQ(w)) return false;
  const ok = L.str === w.reading;
  lessonSave(recordAnswer(art.save, L.stage, w.id, ok));   // mastery：对 c+1 / 错 w+1
  return examNext(ok, { ok: ok, reading: w.word + '（' + w.reading + '）', said: ok ? '' : L.str });
}

// P46-1：语法题选第 i 项 —— 对 → correct +1；错 → 不加（要全对，这场就过不了）。语法题不记 mastery（那是词的）
export function examOption(i) {
  const L = art.lesson;
  const q = L && L.who === 'exam' ? L.qs[L.i] : null;
  if (!isGrammarQ(q) || !(i >= 0 && i < q.options.length)) return false;
  const ok = i === q.answer;
  return examNext(ok, { ok: ok, reading: q.prompt.replace(/_{2,}/, q.answerText), said: ok ? '' : q.options[i] });
}

function examNext(ok, fb) {
  const L = art.lesson;
  if (ok) L.correct += 1;
  L.fb = fb;
  L.str = '';
  L.grid = gridInit();
  L.i += 1;
  if (L.i < L.qs.length) { examRender(); return true; }
  const pass = examPassed(L.stage, L.correct, L.qs.length, L.token.id);   // P7：武器要全对；P46-3：课程证 passRate 1.0 也要全对
  // P46-4：没过 → 记下这场的题，下次重抽不能完全一样（拿证时 grantToken 清掉）
  if (!pass) lessonSave(examRecordFail(art.save, L.stage, L.token.id, L.qs.map(function (q) { return q.id; })));
  let gift = [];
  if (pass) {
    const had = !!(lessonOf(art.save, L.stage).tokens || {})[L.token.id];
    const g = grantToken(art.save, L.stage, L.token.id);
    if (g.ok) {
      let next = g.save;
      if (L.token.weapon) next = Object.assign({}, next, { weapon: L.token.id });   // P7：拿到武器 = 立刻装备（不发语法卡）
      else if (!had) {   // 每拿到 1 张（新）证 → 奖 2 张语法卡（P4-7 收尾 一；语法卡不再卖）
        const rw = tokenGrammarReward(next, L.stage, art.shop ? shopData(art.shop).grammarById : null);
        next = rw.save; gift = rw.ids;
      }
      lessonSave(next);
    }
  }
  art.lessonLast = { who: 'exam', token: L.token.id, correct: L.correct, total: L.qs.length, pass: pass, grammar: gift };
  const showDone = function () {
    const byId = art.shop ? shopData(art.shop).grammarById : null;
    const giftNames = gift.map(function (id) { const c = byId && byId.get(id); return c ? c.pattern : id; });
    showModal(examDoneHtml({ title: { k: 'exam.title', v: { name: L.token.name } }, total: L.qs.length, correct: L.correct, pass: pass, tokenName: L.token.name, grammar: giftNames, weapon: !!L.token.weapon }), { bare: true });
  };
  showDone();
  // 黑市数据还没到 → 先显示 id，到了再换成卡名（只在结算页还开着时）
  if (gift.length && !art.shop) ensureShop().then(function () { if (art.lesson && art.lesson.who === 'exam-done' && art.modalOpen) showDone(); }).catch(function () {});
  art.lesson = { who: 'exam-done', stage: L.stage, v2: true };
  art.panelOpen = 'lesson';
  art.navIdx = null;
  return true;
}

// 空格键：考官拼词时 = こたえる（与背包拼词一致，A9）
export function lessonSpaceSubmit() {
  return !!(art.lesson && art.lesson.who === 'exam' && art.lesson.str) && examSubmit();
}

function lessonClickV2(act) {
  const L = art.lesson;
  if (!L || !L.v2) return false;
  if (act === 'board') { boardOpen(L.stage, L.npc); return true; }
  if (act === 'review') { reviewOpen(L.stage, L.npc); return true; }
  if (act === 'deliver') {
    const r = deliverTokens(art.save, L.stage);
    if (r.ok) { lessonSave(r.save); showNote('lesson.layerClear', { phase: r.phase }); }
    priestV2(L.npc, L.stage);
    return true;
  }
  if (act === 'got') { boardGot(); return true; }
  if (act === 'later') { boardAdvance(); return true; }
  if (act === 'speak' || act === 'speak-word') { const w = boardCurrentWord(); if (w) lessonSpeak(speakTextOf(w, 'word'), SPEAK_RATE.word); return true; }
  if (act === 'speak-ex') { const w = boardCurrentWord(); if (w && w.example) lessonSpeak(speakTextOf(w, 'sentence'), SPEAK_RATE.sentence); return true; }
  if (act === 'rev-prev' || act === 'rev-next') {
    L.rev.i = Math.max(0, Math.min(L.rev.list.length - 1, L.rev.i + (act === 'rev-next' ? 1 : -1)));
    boardRender();
    return true;
  }
  if (act === 'sec-next') {
    const pos = nextTeachPos(art.save, L.stage, L.pid);
    if (!pos) { L.view = 'done'; boardRender(); return true; }
    L.secIdx = pos.secIdx; L.wordIdx = pos.wordIdx; L.view = 'word';
    boardRender();
    return true;
  }
  if (act === 'to-priest') { priestV2(L.npc, L.stage); return true; }
  if (act === 'exam-start') { examStart(); return true; }
  if (act === 'exam-del') { const parts = syllSplit(L.str || ''); parts.pop(); L.str = parts.join(''); examRender(); return true; }
  if (act === 'exam-submit') { examSubmit(); return true; }
  return false;   // leave / chat 走下面的通用处理
}
