// teisan · app/learn（P4-3）：学習センター的打开与点击处理（练习出题、覚えた）。P19 裁决：「忘れる」已去掉。
import { buildQuestionWithFallback, learnedGrammar, learnedWords, markLearned, pickQuestion, practiceResult } from '../core.js';
import { showNote, updateHud } from '../view/panels/hud.js';
import { learnGrammarAll, learnMeaningOf, learnWordsAll, renderLearn, renderLearned, renderPractice } from '../view/panels/learn.js';
import { ensureGrammarRaw, ensureWords } from './data.js';
import { art } from './state.js';
import { touch } from './store.js';
import { closeAll } from './ui.js';

/* ---------- 训练室（P4b）：纯练习，不写存档 ---------- */
export function practiceTypes() {
  const enc = art.sub && art.sub.encounter;
  return (enc && Array.isArray(enc.questionTypes) && enc.questionTypes.length)
    ? enc.questionTypes : ['word-zh', 'zh-word', 'reading'];
}

export async function openTrainer() {
  await ensureWords();
  await ensureGrammarRaw();
  art.panelOpen = 'learn';
  art.learnTab = art.learnTab || 'word';
  art.practice = { right: 0, wrong: 0, asked: [], lastType: null, q: null };
  const el = document.getElementById('train-panel');
  if (el) el.hidden = false;
  renderLearn();
}

export async function openLearned(kind, src) {
  await ensureWords();
  await ensureGrammarRaw();
  art.learnedKind = kind || 'word';
  art.learnedSave = src || art.save || null;   // P20 验收：首屏没进游戏 → 读存档（列表只读，不写回）
  const el = document.getElementById('train-panel');
  if (!el) return;
  art.panelOpen = 'learned';
  el.classList.toggle('over-title', !art.started);   // P20 验收：首屏打开 → 盖在标题层（z 60）上面
  el.hidden = false;
  renderLearned();
}

export function nextPractice() {
  const p = art.practice;
  if (!p) return;
  const lw = learnedWords(art.save, learnWordsAll());
  const lg = learnedGrammar(art.save, learnGrammarAll());
  if (!lw.length && !lg.length) { renderLearn(); return; }
  const fromGrammar = lg.length && (!lw.length || Math.random() < 0.5);
  const item = fromGrammar ? lg[Math.floor(Math.random() * lg.length)] : lw[Math.floor(Math.random() * lw.length)];
  p.quizKind = fromGrammar ? 'grammar' : 'word';
  p.quizId = item.id;
  const others = (fromGrammar ? lg : lw).filter(function (x) { return x.id !== item.id; });
  // P44 §5：选项跟信息语言走（English → 英文释义；其余中文），同列表副行
  const kindOf = fromGrammar ? 'grammar' : 'word';
  const ask = learnMeaningOf(item, kindOf);
  const prompt = fromGrammar ? item.pattern : item.word;
  const pool = others.map(function (x) { return learnMeaningOf(x, kindOf); });
  const options = [ask].concat(pool.slice(0, 3));
  while (options.length < 2) options.push('—');
  for (let i = options.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const t = options[i]; options[i] = options[j]; options[j] = t;
  }
  p.q = { prompt: prompt, ask: 'learncenter.askZh', options: options, answer: options.indexOf(ask) };   // P44 §5：问句走文案 key（原：硬写中文「中文意思是？」/「这个语法的意思是？」）
  renderLearn();
  return;
  // eslint-disable-next-line no-unreachable
  const pools = p.pools;
  const w = pickQuestion({ asked: p.asked, lastType: p.lastType }, pools.askPool, Math.random);
  if (!w) { closeAll(); return; }
  const q = buildQuestionWithFallback(practiceTypes(), w, pools.optionPool, 4, Math.random, {});
  if (!q) { closeAll(); return; }
  p.q = q;
  p.lastType = q.type;
  renderPractice();
}

export function handleTrainClick(ev) {
  const tt = ev.target;
  if (tt && tt.closest) {
    const tabBtn = tt.closest('[data-learn-tab]');
    if (tabBtn) {
      art.learnTab = tabBtn.getAttribute('data-learn-tab');
      renderLearn();
      return;
    }
    const learnBtn = tt.closest('[data-learn]');
    if (learnBtn) {
      const kind = learnBtn.getAttribute('data-learn');
      const id = learnBtn.getAttribute('data-id');
      art.save = markLearned(art.save, kind, id).save;
      touch(); updateHud(); renderLearn();
      showNote('learn.memorized');
      return;
    }
  }
  return handleTrainClickInner(ev);
}

export function handleTrainClickInner(ev) {
  const t = ev.target;
  if (!t || !t.closest) return;
  if (t.closest('[data-train-close]')) { closeAll(); return; }
  if (t.closest('[data-learn-quiz]')) { nextPractice(); return; }
  const lbtn = t.closest('[data-learn-opt]');
  if (lbtn) {
    const p2 = art.practice;
    if (!p2 || !p2.q) return;
    const i2 = Number(lbtn.getAttribute('data-learn-opt'));
    const correct = i2 === p2.q.answer;
    const r = practiceResult(art.save, p2, correct, p2.quizKind, p2.quizId);
    art.save = r.save;
    art.practice = r.state;
    art.practice.q = null;
    touch(); updateHud();
    if (r.forgotten) showNote(r.reason);
    else showNote('learn.correct');
    renderLearn();
    return;
  }
  const btn = t.closest('[data-train-opt]');
  if (!btn) return;
  const p = art.practice;
  if (!p || !p.q) return;
  const idx = Number(btn.getAttribute('data-train-opt'));
  if (idx === p.q.correctIndex) p.right += 1;
  else p.wrong += 1;
  nextPractice();
}
