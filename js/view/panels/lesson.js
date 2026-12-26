// teisan · view/panels/lesson（P4-4e：大祭司课程 / 先生验收 / gate 的弹窗 HTML）。只拼字符串，不 import core（E4）。
// 按钮统一 data-lesson="…"，点击在 app/lesson.js；键盘 ↑↓ / 手柄十字键 + A 走通用面板光标（app/input-pad）
import { esc } from './modal.js';
import { gridHtml } from '../../input/kana-grid.js';
import { tx, zhAttr } from '../../app/texts.js';

// P10-4：一个带中文副行的元素 —— lessonEl('p', 'card-line', 'key', vars, ' lang="ja"') → <p class="card-line" data-zh="…" lang="ja">主行</p>
function lessonEl(tag, cls, item, vars, rest) {
  return '<' + tag + ' class="' + cls + '"' + zhAttr(item, vars) + (rest || '') + '>' + tx(item, vars) + '</' + tag + '>';
}

const LESSON_LAYER_JA = { 1: '名まえ', 2: 'つなぎ方', 3: '使い分け' };   // P10-4：显示走 lesson.layer1~3（这里留作数据对照）

// 进度条：第1層 ✓ / 第2層 ▶ / 第3層 ・
export function lessonProgressHtml(rec) {
  const r = rec || { phase: 0, cleared: [], gate: false };
  const cells = [1, 2, 3].map(function (n) {
    const done = (r.cleared || []).indexOf(n) !== -1;
    const now = !done && r.phase === n;
    return '<span class="lesson-step' + (done ? ' is-done' : now ? ' is-now' : '') + '" data-layer="' + n + '">' +
      tx('lesson.layerStep', { n: n, name: tx('lesson.layer' + n) }) + (done ? ' ✓' : now ? ' ▶' : '') + '</span>';
  }).join('');
  return '<p class="lesson-progress" lang="ja">' + cells +
    '<span class="lesson-step' + (r.gate ? ' is-done' : '') + '" data-layer="gate">' + tx('lesson.examStep') + (r.gate ? ' ✓' : '') + '</span></p>';
}

// 大祭司菜单：授業を受ける（只在有下一层可讲时出现）/ 試験を受ける（三段全过才出现）/ 雑談 / 出る
export function priestMenuHtml(rec, nextLayer, gateReady) {
  return lessonEl('p', 'card-pattern', 'lesson.priest', null, ' lang="ja"') + lessonProgressHtml(rec) +
    '<div class="toolbar lesson-menu">' +
      (nextLayer ? lessonEl('button', 'btn btn-primary', 'lesson.lecture', { n: nextLayer }, ' type="button" data-lesson="lecture" lang="ja"') : '') +
      (gateReady ? lessonEl('button', 'btn btn-primary', 'lesson.takeExam', null, ' type="button" data-lesson="gate" lang="ja"') : '') +
      lessonEl('button', 'btn', 'lesson.chat', null, ' type="button" data-lesson="chat" lang="ja"') +
      lessonEl('button', 'btn', 'lesson.leave', null, ' type="button" data-lesson="leave" lang="ja"') +
    '</div>';
}

// 先生：可以验收时的菜单
export function teacherMenuHtml(name, layer) {
  return '<p class="card-pattern" lang="ja">【' + esc(name) + '】</p>' +
    lessonEl('p', 'card-line', 'lesson.teacherExam', { n: layer, name: tx('lesson.layer' + layer) }, ' lang="ja"') +
    '<div class="toolbar lesson-menu">' +
      lessonEl('button', 'btn btn-primary', 'lesson.takeExam', null, ' type="button" data-lesson="exam" lang="ja"') +
      lessonEl('button', 'btn', 'lesson.leave', null, ' type="button" data-lesson="leave" lang="ja"') +
    '</div>';
}

// 一道题：题干 + 3 个选项；fb = 'miss'（答错，可重试）| ''
export function quizHtml(title, item, i, total, fb) {
  return '<p class="card-pattern" lang="ja"' + zhAttr(title) + '>' + esc(tx(title)) + '　' + (i + 1) + ' / ' + total + '</p>' +
    '<p class="quiz-q" lang="ja">' + esc(item.q) + '</p>' +
    '<p class="card-meaning">' + esc(item.zh) + '</p>' +
    (fb === 'miss' ? lessonEl('p', 'quiz-fb is-miss', 'lesson.miss', null, ' lang="ja"') : '') +
    '<div class="toolbar quiz-choices">' + item.choices.map(function (c, k) {
      return '<button type="button" class="btn quiz-choice" data-lesson="answer" data-choice="' + k + '" lang="ja">' + esc(c) + '</button>';
    }).join('') + '</div>' +
    '<div class="toolbar">' + lessonEl('button', 'btn', 'lesson.quit', null, ' type="button" data-lesson="leave" lang="ja"') + '</div>';
}

// P10-4：title / lines 每一项 = 文案（'key' / { k, v } / 日文原句），各配中文副行
export function quizDoneHtml(title, lines) {
  return '<p class="card-pattern" lang="ja"' + zhAttr(title) + '>' + esc(tx(title)) + '</p>' +
    lines.map(function (l) { return '<p class="card-line"' + zhAttr(l) + ' lang="ja">' + esc(tx(l)) + '</p>'; }).join('') +
    '<div class="toolbar">' + lessonEl('button', 'btn btn-primary', 'lesson.ok', null, ' type="button" data-lesson="leave" lang="ja"') + '</div>';
}

// Boss 门槛（课程版）：三段 + gate 没完成 → 拦住；语法卡数量不再拦（只提示）
export function lessonGateHtml(boss, g) {
  return '<div class="gate-box">' +
      lessonEl('p', 'gate-title', 'lesson.gateTitle', null, ' lang="ja"') +
      '<p class="gate-sub"' + zhAttr('lesson.gateSub', { name: (boss && (boss.name || boss.id)) || 'Boss' }) + '>' + esc(tx('lesson.gateSub', { name: (boss && (boss.name || boss.id)) || 'Boss' })) + '</p>' +
      lessonProgressHtml(g) +
      lessonEl('p', 'gate-hint', 'lesson.gateHint', null, ' lang="ja"') +
      lessonEl('p', 'gate-hint', 'gate.close') +
    '</div>';
}


// =====================================================================
// P4-7 B：黑板式教学面板（全屏，#card-modal.is-board）+ 大祭司 v2 菜单 + 考官拼词（验证链）
// 只拼字符串；数据由 app/lesson.js 算好传进来（view 不 import core —— E4）
// =====================================================================

// 进度点：●●●○○（marks[i] = 这一格的词教过没有；cur = 当前格）
function dotsHtml(marks, cur) {
  return '<span class="board-dots" aria-hidden="true">' + (marks || []).map(function (m, i) {
    return '<i class="board-dot' + (m ? ' is-done' : '') + (i === cur ? ' is-cur' : '') + '">' + (m ? '●' : '○') + '</i>';
  }).join('') + '</span>';
}

// b = { title, word:{word,reading,romaji,zh,example,exampleZh}, taught, review, marks, cur, done, total, voice, revPos, revTotal }
export function boardHtml(b) {
  const w = b.word || {};
  // P4-7 收尾 七：两个独立按钮 —— 🔊 词（读 reading）/ 🔊 句（读 example 去空格）；没有日语语音时都置灰
  const off = b.voice ? '' : ' disabled aria-disabled="true"';
  const wordBtn = '<button type="button" class="btn board-speak board-speak-word"' + zhAttr('board.speakWord') + ' data-lesson="speak-word"' + off + ' aria-label="' + esc(tx('board.readWord')) + '">' + tx('board.speakWord') + '</button>';
  const exBtn = w.example ? '<button type="button" class="btn board-speak board-speak-ex"' + zhAttr('board.speakEx') + ' data-lesson="speak-ex"' + off + ' aria-label="' + esc(tx('board.readEx')) + '">' + tx('board.speakEx') + '</button>' : '';
  const noVoice = b.voice ? '' : lessonEl('span', 'board-novoice', 'board.noVoice');
  let actions;
  if (b.review) {
    actions = lessonEl('button', 'btn', 'board.prev', null, ' type="button" data-lesson="rev-prev"' + (b.revPos <= 0 ? ' disabled' : '')) +
      lessonEl('button', 'btn', 'board.next', null, ' type="button" data-lesson="rev-next"' + (b.revPos >= b.revTotal - 1 ? ' disabled' : ''));
  } else if (b.taught) {
    actions = lessonEl('button', 'btn btn-primary', 'board.nextWord', null, ' type="button" data-lesson="later"');
  } else {
    actions = lessonEl('button', 'btn btn-primary board-got', 'board.got', null, ' type="button" data-lesson="got" lang="ja"') +
      lessonEl('button', 'btn board-later', 'board.later', null, ' type="button" data-lesson="later" lang="ja"');
  }
  return '<div class="board" data-board-mode="' + (b.review ? 'review' : 'learn') + '">' +
    '<div class="board-head"><span class="board-title" lang="ja"' + zhAttr(b.title) + '>' + esc(tx(b.title)) + '</span>' +
      (b.review ? lessonEl('span', 'board-badge', 'board.review', null, ' lang="ja"') : '') +
      '<button type="button" class="btn board-close" data-lesson="leave" aria-label="' + esc(tx('board.close')) + '">×</button></div>' +
    '<div class="board-slate">' +
      '<p class="board-word" lang="ja">' + esc(w.word) + '</p>' +
      '<p class="board-kana" lang="ja">' + esc(w.reading) + ' ' + wordBtn + '</p>' +
      '<p class="board-romaji">' + esc(w.romaji) + '</p>' +
      '<p class="board-zh">' + esc(w.zh) + '</p>' +
      // 例句：exHtml = app 用 core.rubyHtml(example, exampleRuby) 渲染好的注音 HTML（已转义）；没有就退回纯文本
      '<p class="board-ex" lang="ja">' + (typeof b.exHtml === 'string' && b.exHtml ? b.exHtml : esc(w.example)) + '</p>' +
      '<p class="board-exzh">' + esc(w.exampleZh) + ' ' + exBtn + '</p>' +
      (noVoice ? '<div class="board-voice">' + noVoice + '</div>' : '') +
    '</div>' +
    '<div class="toolbar board-actions">' + actions + '</div>' +
    '<p class="board-progress">' + (b.review
      ? tx('board.reviewPos', { i: b.revPos + 1, n: b.revTotal })
      : dotsHtml(b.marks, b.cur) + ' ' + tx('board.secPos', { done: b.done, total: b.total })) + '</p>' +
  '</div>';
}

// 一节教完 / 一阶段教完：s = { title, phaseDone, phaseId, nextSection, guide:[{name, who, have}] }
export function boardDoneHtml(s) {
  const guide = (s.guide || []).map(function (g) {
    return '<li class="board-guide' + (g.have ? ' is-done' : '') + '" lang="ja">「' + esc(g.name) + '」→ ' + esc(g.who) + (g.have ? ' ✓' : '') + '</li>';
  }).join('');
  return '<div class="board" data-board-mode="done">' +
    '<div class="board-head"><span class="board-title" lang="ja"' + zhAttr(s.title) + '>' + esc(tx(s.title)) + '</span>' +
      '<button type="button" class="btn board-close" data-lesson="leave" aria-label="' + esc(tx('board.close')) + '">×</button></div>' +
    '<div class="board-slate">' +
      (s.phaseDone
        ? lessonEl('p', 'board-word board-done', 'board.phaseDone', { n: s.phaseId }, ' lang="ja"') +
          lessonEl('p', 'board-ex', 'board.phaseDoneHint', null, ' lang="ja"') +
          (guide ? '<ul class="board-guides">' + guide + '</ul>' : '')
        : lessonEl('p', 'board-word board-done', 'board.secDone', null, ' lang="ja"')) +
    '</div>' +
    '<div class="toolbar board-actions">' +
      (s.nextSection ? lessonEl('button', 'btn btn-primary', 'board.nextSec', null, ' type="button" data-lesson="sec-next" lang="ja"') : '') +
      lessonEl('button', 'btn' + (s.nextSection ? '' : ' btn-primary'), 'board.toPriest', null, ' type="button" data-lesson="to-priest" lang="ja"') +
    '</div>' +
  '</div>';
}

// 大祭司（v2）：m = { phases:[{id,title,state:'done'|'now'|'lock'}], phaseId, title, done, total, all, guide:[…], canDeliver, anyTaught, finished }
export function priestMenuV2Html(m) {
  const steps = (m.phases || []).map(function (p) {
    return '<span class="lesson-step' + (p.state === 'done' ? ' is-done' : p.state === 'now' ? ' is-now' : '') + '" data-layer="' + p.id + '">' +
      tx('lesson.layerStep', { n: p.id, name: esc(p.title) }) + (p.state === 'done' ? ' ✓' : p.state === 'now' ? ' ▶' : '') + '</span>';
  }).join('');
  let status = '';
  // P47 §1-2：finishedLine = { k, v }（指路去拿武器）；没给 → 原来那句
  if (m.finished) status = m.finishedLine ? lessonEl('p', 'card-line', m.finishedLine.k, m.finishedLine.v, ' lang="ja"') : lessonEl('p', 'card-line', 'priest.finished', null, ' lang="ja"');
  else if (m.canDeliver) status = lessonEl('p', 'card-line', 'priest.deliver', null, ' lang="ja"');
  else if (m.all) {
    status = lessonEl('p', 'card-line priest-exam', 'priest.examReady', null, ' lang="ja"') +
      '<ul class="board-guides">' + (m.guide || []).map(function (g) {
        return '<li class="board-guide' + (g.have ? ' is-done' : '') + '" lang="ja">「' + esc(g.name) + '」→ ' + esc(g.who) + (g.have ? ' ✓' : '') + '</li>';
      }).join('') + '</ul>';
  } else status = lessonEl('p', 'card-line', 'priest.progress', { n: m.phaseId, title: esc(m.title), done: m.done, total: m.total }, ' lang="ja"');
  return lessonEl('p', 'card-pattern', 'lesson.priest', null, ' lang="ja"') + '<p class="lesson-progress" lang="ja">' + steps + '</p>' + status +
    '<div class="toolbar lesson-menu">' +
      (!m.finished && !m.all ? lessonEl('button', 'btn btn-primary', 'priest.board', { n: m.phaseId }, ' type="button" data-lesson="board" lang="ja"') : '') +
      (m.canDeliver ? lessonEl('button', 'btn btn-primary', 'priest.deliverBtn', null, ' type="button" data-lesson="deliver" lang="ja"') : '') +
      (m.anyTaught ? lessonEl('button', 'btn', 'priest.review', null, ' type="button" data-lesson="review" lang="ja"') : '') +
      lessonEl('button', 'btn', 'lesson.chat', null, ' type="button" data-lesson="chat" lang="ja"') +
      lessonEl('button', 'btn', 'lesson.leave', null, ' type="button" data-lesson="leave" lang="ja"') +
    '</div>';
}

// 考官：可以考时的菜单
// weaponDesc（P7）：武器考试才传 —— 多一行武器说明 +「ぜんぶ 正解で 合格」
// P46：第 5 参 mix = { grammar, words, allRight }（可不传 = 老样子）—— 有语法题 → exam.introMix「ことば W 問 + 文法 G 問」；allRight / 武器 → 加「ぜんぶ 正解で 合格」
export function examMenuHtml(name, tokenName, n, weaponDesc, mix) {
  const m = mix || {};
  const intro = m.grammar > 0 ? { k: 'exam.introMix', v: { token: tokenName, n: n, w: m.words, g: m.grammar } } : { k: 'exam.intro', v: { token: tokenName, n: n } };
  const all = !!(weaponDesc || m.allRight);
  return '<p class="card-pattern" lang="ja">【' + esc(name) + '】</p>' +
    '<p class="card-line"' + zhAttr(all ? [intro, 'exam.allRight'] : intro) + ' lang="ja">' +
      tx(intro.k, Object.assign({}, intro.v, { token: esc(tokenName) })) + (all ? tx('exam.allRight') : '') + '</p>' +
    (weaponDesc ? '<p class="card-line" lang="ja">⚔ ' + esc(weaponDesc) + '</p>' : '') +
    '<div class="toolbar lesson-menu">' +
      lessonEl('button', 'btn btn-primary', 'lesson.takeExam', null, ' type="button" data-lesson="exam-start" lang="ja"') +
      lessonEl('button', 'btn', 'lesson.leave', null, ' type="button" data-lesson="leave" lang="ja"') +
    '</div>';
}

// P29：词形里没有汉字（全是假名）→ 考试题干不能出词形（那就是答案）
export function examKanaOnly(word) {
  return !/[\u3400-\u9fff\uf900-\ufaff々〆]/.test(String(word || ''));
}

// 考官拼词一题：e = { title, i, total, word, zh, str, slots, grid, fb:{ok, reading, said}|null }
export function examQuizHtml(e, syll) {
  const parts = syll || [];
  const cells = [];
  for (let k = 0; k < Math.max(1, e.slots); k += 1) {
    const ch = parts[k];
    cells.push('<span class="craft-slot' + (ch ? ' is-full' : '') + (ch && ch.length > 1 ? ' is-youon' : '') + '" lang="ja">' + (ch ? esc(ch) : '□') + '</span>');
  }
  const fb = e.fb ? '<p class="quiz-fb ' + (e.fb.ok ? 'is-ok' : 'is-miss') + '" lang="ja">' +
    (e.fb.ok ? '○ ' + esc(e.fb.reading) : '× ' + esc(e.fb.reading) + (e.fb.said ? tx('exam.you', { said: esc(e.fb.said) }) : '')) + '</p>' : '';
  return '<p class="card-pattern" lang="ja"' + zhAttr(e.title) + '>' + esc(tx(e.title)) + '　' + (e.i + 1) + ' / ' + e.total + '</p>' + fb +
    // P29：没有汉字的词（そこ / ここ / カメラ …）词形 = 读音 = 答案 → 题干改出中文（同拼词战 spellCueOf），不再显示中文副行；有汉字的照旧（汉字 + 中文副行）
    (examKanaOnly(e.word) && e.zh   // 没中文释义（数据缺）→ 只能照旧出词形，不出空题干
      ? '<p class="quiz-q exam-word is-zh" lang="zh">' + esc(e.zh) + '</p>'
      : '<p class="quiz-q exam-word" lang="ja">' + esc(e.word) + '</p>' +
        '<p class="card-meaning">' + esc(e.zh) + '</p>') +
    '<div class="craft-slots exam-slots">' + cells.join('') + '</div>' +
    gridHtml(e.grid, null, esc) +
    '<div class="toolbar">' +
      lessonEl('button', 'btn', 'exam.erase', null, ' type="button" data-lesson="exam-del"') +
      lessonEl('button', 'btn btn-primary', 'exam.answer', null, ' type="button" data-lesson="exam-submit"') +
      lessonEl('button', 'btn', 'lesson.quit', null, ' type="button" data-lesson="leave" lang="ja"') +
    '</div>';
}

// P46-1：考官语法题（4 选 1）—— 题干日文 + 中文副行；4 个选项（样式同破盾题 .shield-options）；data-exam-opt = 下标
export function examGrammarHtml(e) {
  const q = e.q;
  const fb = e.fb ? '<p class="quiz-fb ' + (e.fb.ok ? 'is-ok' : 'is-miss') + '" lang="ja">' +
    (e.fb.ok ? '○ ' + esc(e.fb.reading) : '× ' + esc(e.fb.reading) + (e.fb.said ? tx('exam.you', { said: esc(e.fb.said) }) : '')) + '</p>' : '';
  return '<p class="card-pattern" lang="ja"' + zhAttr(e.title) + '>' + esc(tx(e.title)) + '　' + (e.i + 1) + ' / ' + e.total + '</p>' + fb +
    lessonEl('p', 'card-line exam-gq-ask', 'exam.grammarAsk', null, ' lang="ja"') +
    '<p class="quiz-q exam-gq" lang="ja">' + esc(q.prompt) + '</p>' +
    (q.zh ? '<p class="card-meaning">' + esc(q.zh) + '</p>' : '') +
    '<div class="shield-options exam-gq-options">' + q.options.map(function (op, i) {
      return '<button type="button" class="shield-opt" data-exam-opt="' + i + '" lang="ja">' + esc(op) + '</button>';
    }).join('') + '</div>' +
    '<div class="toolbar">' + lessonEl('button', 'btn', 'lesson.quit', null, ' type="button" data-lesson="leave" lang="ja"') + '</div>';
}

export function examDoneHtml(r) {
  const gl = (r.grammar || []).map(function (g) { return '「' + esc(g) + '」'; }).join('');
  return '<p class="card-pattern" lang="ja"' + zhAttr(r.title) + '>' + esc(tx(r.title)) + '</p>' +
    lessonEl('p', 'card-line', 'exam.score', { total: r.total, correct: r.correct }, ' lang="ja"') +
    (r.pass && r.weapon
      ? lessonEl('p', 'card-line exam-pass', 'exam.passWeapon', { name: esc(r.tokenName) }, ' lang="ja"')   // P7
      : r.pass
      ? lessonEl('p', 'card-line exam-pass', 'exam.pass', { name: esc(r.tokenName) }, ' lang="ja"') +
        (gl ? lessonEl('p', 'card-line exam-gift', 'exam.gift', { list: gl }, ' lang="ja"') : '')
      : lessonEl('p', 'card-line exam-fail', 'exam.fail', null, ' lang="ja"')) +
    '<div class="toolbar">' + lessonEl('button', 'btn btn-primary', 'lesson.ok', null, ' type="button" data-lesson="leave" lang="ja"') + '</div>';
}
