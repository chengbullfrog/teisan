// teisan · view/panels/learn（P4-3）：学習センター / 覚えた一覧 / 練習 的渲染。只读 art，点击处理在 app/learn.js。
// 分层：view 不 import core（E4）。用到的 core 纯函数由 app/main.js 启动时 install 注入（下方 var 槽位）。
import { art } from '../../app/state.js';
import { esc, escHtml } from './modal.js';
import { tx, zhAttr } from '../../app/texts.js';

// —— core 注入槽位（var：允许多个面板声明同名槽位；自测 vm 把各文件拼成一个脚本跑）——
var learnProgress, learnableGrammar, learnableWords, learnedGrammar, learnedWords, learnedStatsOf;
export function installLearnPanel(k) {
  const need = ['learnProgress', 'learnableGrammar', 'learnableWords', 'learnedGrammar', 'learnedWords', 'learnedStatsOf'];
  for (const n of need) if (!k || k[n] === undefined) throw new Error('view/panels/learn.js 缺少注入：' + n);
  ({ learnProgress, learnableGrammar, learnableWords, learnedGrammar, learnedWords, learnedStatsOf } = k);
}

export function learnWordsAll() {
  return art.words ? Array.from(art.words.values()) : [];
}

export function learnGrammarAll() {
  return (art.grammar && Array.isArray(art.grammar.points)) ? art.grammar.points : [];
}

export function renderLearned() {
  const el = document.getElementById('train-panel');
  if (!el) return;
  const kind = art.learnedKind || 'word';
  // P19 裁决（33.1）：列表和标题页数字同一口径 —— learnedStatsOf：単語 = 课程教过 ∪ 掌握；文法 = 得证语法卡（原：旧字段 learned.words / .grammar）
  const st = learnedStatsOf(art.learnedSave || art.save);   // P20 验收：首屏列表读 openLearned 传来的存档
  const pool = kind === 'grammar' ? learnGrammarAll() : learnWordsAll();
  const byId = {};
  pool.forEach(function (x) { if (x && x.id) byId[x.id] = x; });
  const list = (kind === 'grammar' ? st.grammarIds : st.wordIds).map(function (id) { return byId[id]; }).filter(Boolean);
  el.innerHTML = '<div class="shop-box">' +
    '<div class="shop-head"><span class="shop-title"' + zhAttr(kind === 'grammar' ? 'learned.grammar' : 'learned.words') + '>' + tx(kind === 'grammar' ? 'learned.grammar' : 'learned.words') + '</span>' +
      '<span class="shop-coins">' + tx('learned.count', { n: list.length }) + '</span>' +
      '<button type="button" class="btn shop-close" data-train-close="1">×</button></div>' +
    '<div class="shop-body"><ul class="learn-list">' + (list.length ? list.map(function (x) {
      const jp = kind === 'grammar' ? x.pattern : x.word;
      const sub = kind === 'grammar' ? (x.meaning_zh || '') : ((x.meanings || []).join('、') + '（' + (x.reading || '') + '）');
      return '<li class="learn-row"><span class="learn-main" lang="ja">' + esc(jp) + '</span>' +
        '<span class="learn-sub">' + esc(sub) + '</span></li>';   // P19 裁决：「忘れる」去掉（新系统没有忘记功能）
    }).join('') : '<li class="empty"' + zhAttr('learned.empty') + '>' + tx('learned.empty') + '</li>') + '</ul></div></div>';
}

export function renderLearn() {
  const el = document.getElementById('train-panel');
  if (!el) return;
  const tab = art.learnTab || 'word';
  const wordsAll = learnWordsAll();
  const gramAll = learnGrammarAll();
  const pw = learnProgress(art.save, wordsAll.length, 'word');
  const pg = learnProgress(art.save, gramAll.length, 'grammar');
  const tabs = [['word', '単語'], ['grammar', '文法'], ['practice', '練習']];
  let body = '';
  if (tab === 'word') {
    const list = learnableWords(art.save, wordsAll).slice(0, 40);
    body = '<p class="practice-tip">覚えた ' + pw.learned + ' / ' + pw.total + '</p>' +
      '<ul class="learn-list">' + list.map(function (w) {
        return '<li class="learn-row"><span class="learn-main" lang="ja">' + esc(w.word) +
          '<i>（' + esc(w.reading) + '）</i></span>' +
          '<span class="learn-sub">' + esc((w.meanings || []).join('、')) + '</span>' +
          '<button type="button" class="btn mini" data-learn="word" data-id="' + esc(w.id) + '">覚えた</button></li>';
      }).join('') + '</ul>';
  } else if (tab === 'grammar') {
    const list = learnableGrammar(art.save, gramAll).slice(0, 40);
    body = '<p class="practice-tip">覚えた ' + pg.learned + ' / ' + pg.total + '</p>' +
      '<ul class="learn-list">' + list.map(function (g) {
        const ex = (g.examples || []).slice(0, 2).map(function (e) {
          return '<li lang="ja">' + esc(e.ja || '') + (e.zh ? '<b>' + esc(e.zh) + '</b>' : '') + '</li>';
        }).join('');
        return '<li class="learn-row is-col"><span class="learn-main" lang="ja">' + esc(g.pattern) + '</span>' +
          '<span class="learn-sub">' + esc(g.meaning_zh || g.meaning || '') + '</span>' +
          (ex ? '<ul class="learn-ex">' + ex + '</ul>' : '') +
          '<button type="button" class="btn mini" data-learn="grammar" data-id="' + esc(g.id) + '">覚えた</button></li>';
      }).join('') + '</ul>';
  } else {
    body = renderPracticeBody();
  }
  el.innerHTML = '<div class="shop-box">' +
    '<div class="shop-head"><span class="shop-title">学習センター</span>' +
      '<span class="shop-coins">' + (art.save ? art.save.coins : 0) + ' 币</span>' +
      '<button type="button" class="btn shop-close" data-train-close="1">×</button></div>' +
    '<div class="shop-tabs">' + tabs.map(function (t) {
      return '<button type="button" class="shop-tab' + (t[0] === tab ? ' is-on' : '') +
        '" data-learn-tab="' + t[0] + '">' + t[1] + '</button>';
    }).join('') + '</div>' +
    '<div class="shop-body">' + body + '</div></div>';
}

export function renderPracticeBody() {
  const p = art.practice || { right: 0, wrong: 0 };
  const lw = learnedWords(art.save, learnWordsAll());
  const lg = learnedGrammar(art.save, learnGrammarAll());
  const total = (Number(p.right) || 0) + (Number(p.wrong) || 0);
  const head = '<p class="practice-tip">正解 ' + (p.right || 0) + ' / ' + total + '</p>';
  if (!lw.length && !lg.length) {
    return head + '<p class="empty">まだ なにも おぼえていない（単語/文法タブで「覚えた」）</p>';
  }
  if (!p.q) return head + '<div class="toolbar"><button type="button" class="btn btn-primary" data-learn-quiz="1">練習する</button></div>';
  const q = p.q;
  return head + '<div class="battle-question"><p class="q-word" lang="ja">' + esc(q.prompt) + '</p>' +
    '<p class="q-ask">' + esc(q.ask || '中文意思是？') + '</p></div>' +
    '<div class="options">' + (q.options || []).map(function (t, i) {
      return '<button type="button" class="option" data-learn-opt="' + i + '">' +
        '<span class="opt-idx">' + (i + 1) + '</span><span class="opt-text">' + esc(t) + '</span></button>';
    }).join('') + '</div>';
}

export function renderPractice() {
  const el = document.getElementById('train-panel');
  const p = art.practice;
  if (!el || !p || !p.q) return;
  const total = p.right + p.wrong;
  const rate = total ? Math.round((p.right / total) * 100) : 0;
  const q = p.q;
  const head = (q.type === 'example' || q.type === 'pattern-fill')
    ? '<p class="q-example" lang="ja">' + escHtml(q.prompt) + '</p><p class="q-ask">空格里应填什么？</p>'
    : q.type === 'reading'
      ? '<p class="q-word" lang="ja">' + escHtml(q.prompt) + '</p><p class="q-ask">读音是？</p>'
      : '<p class="q-word" lang="ja">' + escHtml(q.prompt) + '</p><p class="q-ask">中文意思是？</p>';
  el.innerHTML = '<div class="shop-box">' +
    '<div class="shop-head"><span class="shop-title">訓練室 · 自由練習</span>' +
      '<span class="shop-coins">答对 ' + p.right + ' / 答错 ' + p.wrong + '（' + rate + '%）</span>' +
      '<button type="button" class="btn shop-close" data-train-close="1">×</button></div>' +
    '<div class="shop-body">' +
      '<div class="battle-question">' + head + '</div>' +
      '<div class="options">' + q.options.map(function (t, i) {
        return '<button type="button" class="option" data-train-opt="' + i + '">' +
          '<span class="opt-idx">' + (i + 1) + '</span><span class="opt-text">' + escHtml(t) + '</span></button>';
      }).join('') + '</div>' +
      '<p class="practice-tip">练习不计血量、不掉资源、不给奖励。</p>' +
      '<div class="toolbar"><button type="button" class="btn" data-train-close="1">结束练习</button></div>' +
    '</div>' +
  '</div>';
}
