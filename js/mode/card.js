// teisan · mode/card（P4-3：点词卡战 —— Boss 本体战（三轮破盾 + 句型填槽）与无已学词时的野怪回退）
// 从 battle.js 原样搬出（函数体不改，只把改存档换成 host.commit）。
// P4-3b：耐久退出流程（X-17 = C）—— 不再校验耐久 / 单场次数、不扣耐久、卡面不显示心；实现保留在 core 与 rule/。
// 契约：createCardMode(host, pools) → { open, render, onInput, isOpen, close, stop, result, ... }
//   host = { root, rng, save(), stats(), enemyName(), paintPortraits(), feedback(), finish(result), commit(cmd), rules }
//   本模式不 import app/ 与 view/，不直接改 save（耐久扣减 / 新词入库都通过 host.commit 交给 app 层）。
import {
  judgeCombo, comboSignature, damageOf, monsterTurn, incomingDamage,
  buildDeck, drawCards, buildDecks, drawThree, ensureSolvable,
  drawKana, kanaDamage, tryCraft, wordCardDamage,
  templatesForSave, slotsOf, slotLabel, canPlace, composeFromTemplate,
  judgeSentence, isUnlocked, phase3Attack, buildShieldQuestion, shieldAnswer, advanceRound, shieldInit, SHIELD_LAYERS
} from '../core.js';
import { esc } from './html.js';

const TURN_DELAY_MS = 600;

function comboLabel(j) {
  return j.type === 'word' ? '词' : j.type === 'simple' ? '简单句' : '复杂句';
}

function cardRoleLabel(card) {
  if (card.kind === 'word') return card.reading || '';
  return card.role === 'particle' ? '助詞' : card.role === 'aux' ? '助動詞' : '文法';
}

export function createCardMode(host, poolsInit) {
  let root = host.root;
  const rng = host.rng || Math.random;
  // 命中的新词进 save.words：同样交给接线层执行（模式不改存档）
  const opts = { onWord: function (wordId) { host.commit({ type: 'word', wordId: wordId }); } };
  let battle = null;
  let pile = [];
  let discard = [];
  let hand = [];
  let picked = [];
  let history = {};
  let turn = 1;
  let swapped = false;
  let busy = false;
  let familyIds = [];
  let particlePile = [];
  let bossTplId = null;      // P24a：Phase2 选中的模板
  let bossFill = [];         // 每个槽位填的词卡 id
  let bossSlotSel = 0;       // 当前选中槽位
  let bossMisses = 0;        // 连错/空转次数
  let shieldTimerId = null;  // P24a：破盾真超时
  let semanticsData = null;
  let semPiles = null;     // P6b：三牌堆（保留，后续组句用）
  let semantics = null;
  let kanaIndex = null;    // P7c：假名拼词
  let kanaUid = 0;

  function save() { return host.save(); }
  function stats() { return host.stats(); }
  function enemyName() { return host.enemyName(); }
  function paintPortraits() { host.paintPortraits(); }
  function feedback(kind, html) { host.feedback(kind, html); }
  function finishBattle(result) { host.finish(result); }

  function currentCombo() {
    const cards = picked.map(function (i) { return hand[i]; }).filter(Boolean);
    // 唯一真源：界面文案与结算都用 judgeCombo 的同一个返回值
    return { cards: cards, judge: judgeCombo(cards, semantics), sig: comboSignature(cards) };
  }

  function renderShieldUI() {
    const sh = battle.shield;
    if (!sh) return '';
    if (!sh.question) {
      return '<div class="shield-panel"><p class="shield-head">PHASE 1 / 護盾 ' + sh.left + '/' + SHIELD_LAYERS + '</p>' +
        '<p class="shield-ask">読みの もんだいを つくっています…</p></div>';
    }
    const left = sh.left;
    const timerBar = sh.timer ? '<div class="shield-timer"><i style="width:' + Math.max(0, Math.min(100, sh.remainPct || 100)) + '%"></i></div>' : '';
    return '<div class="shield-panel">' +
      '<p class="shield-head">PHASE 1 / 第 ' + (sh.round || 1) + ' 輪 / 護盾 ' + left + '/' + SHIELD_LAYERS + ' 題</p>' +
      '<p class="shield-word" lang="ja">' + esc(sh.question.word) + '</p>' +
      '<p class="shield-ask">この 漢字の 読みは？</p>' +
      timerBar +
      '<div class="shield-options">' + (sh.question.options || []).map(function (op, i) {
        return '<button type="button" class="shield-opt" data-shield="' + i + '">' +
          '<span class="opt-idx">' + (i + 1) + '</span><span class="opt-text" lang="ja">' + esc(op) + '</span></button>';
      }).join('') + '</div>' +
    '</div>';
  }
  function render() {
    if (!root || !battle) return;
    const st = stats();
    const c = currentCombo();
    const pickedCards = picked.map(function (i) { return hand[i]; }).filter(Boolean);
    const pickedWord = pickedCards.filter(function (c) { return c.kind === 'word'; })[0] || null;
    const kanaStr = battle.wordMode ? pickedCards.map(function (c) { return c.ch || ''; }).join('') : '';
    const kanaRes = null; // P10a：不再用假名拼词判定
    const canAttack = battle.wordMode ? !!pickedWord && !busy : (c.judge.ok && !busy);
    const reason = battle.wordMode
      ? (hand.length ? 'ことばの カードを 1 まい えらぶ' : 'まず ことばを つくろう')
      : !picked.length ? 'カードを 3 枚えらんでください（0 枚選択中）'
      : !c.judge.ok ? (c.judge.reason || (picked.length + ' 枚では 文に ならない')) : '';
    const hpPct = Math.max(0, Math.min(100, (battle.playerHp / st.hpMax) * 100));
    const ePct = Math.max(0, Math.min(100, (battle.monsterHp / battle.monsterMaxHp) * 100));
    // 惰性出题：Boss 战进入 Phase 1 时若还没有题目，立即生成（避免分支遗漏）
    if (battle && battle.kind === 'boss' && battle.phase === 1 && battle.shield && !battle.shield.question) {
      nextShieldQuestion();
    }
    let shieldHtml = '';
    try {
      if (battle.kind === 'boss' && battle.phase === 1 && battle.shield) {
        shieldHtml = renderShieldUI();
      }
    } catch (e) {
      shieldHtml = '<div class="shield-panel"><p class="shield-head">PHASE 1</p><p>読みの もんだいを つくっています…</p></div>';
    }
    const boss = battle.kind === 'boss';
    // P5-2 P2-4b（甜心裁决 a）：点词卡战不挂词力面板 —— 词卡伤害走 wordCardDamage，不吃 libraryBonus，显示会误导；伤害公式留 P7-b
    root.innerHTML = '<section class="battle-panel" aria-label="战斗">' +
      (boss ? '<div class="boss-head"><span class="boss-tag" style="background:' + esc(battle.bossColor) + '">BOSS</span>' +
        '<span class="boss-name" style="color:' + esc(battle.bossColor) + '">' + esc(battle.monsterName) + '</span></div>' : '') +
      '<div class="battle-top">' +
        '<div class="battle-side side-player">' +
          '<canvas id="portrait" class="portrait" width="144" height="144" aria-label="主角立绘"></canvas>' +
          '<div class="who"><span class="bname">你</span>' +   // P41 裁决 4（TODO 47.2）：Boss 战玩家 HP 数字也去掉（血条留着，同拼词战 P41-9 ⑤）
            '<span class="bcoins">防 ' + st.defense.toFixed(1) + '</span></div>' +
          '<div class="bar"><i class="fill player-fill" id="player-bar" style="width:' + hpPct + '%"></i></div>' +
        '</div>' +
        '<div class="battle-side side-monster">' +
          '<canvas id="enemy" class="enemy' + (boss ? ' boss-enemy' : '') + '" width="' + (boss ? 144 : 64) +
            '" height="' + (boss ? 144 : 64) + '" aria-label="敌人立绘"></canvas>' +
          '<div class="who"><span class="bname" id="enemy-name">' + esc(enemyName()) + '</span></div>' +   // P41 裁决 4：Boss 血量数字去掉（血条留着）
          '<div class="bar"><i class="fill monster-fill" id="monster-bar" style="width:' + ePct + '%"></i></div>' +
        '</div>' +
      '</div>' +
      shieldHtml +
      (boss && battle.phase === 2 ? renderBossSentencePanel() : '') +
      '<div class="phase-banner" id="banner"></div>' +
      '<p class="combo-line" id="combo-line">' +
        (battle.wordMode
          ? (pickedWord ? '【' + esc(pickedWord.word) + '】' + esc(pickedWord.reading) : reason)   // P5-2 C3：不显示「・N 点」（伤害照常算）
          : ('当前组合：' + (c.judge.ok ? comboLabel(c.judge)
            : (picked.length ? (picked.length + ' 枚選択中：' + reason) : reason)))) + '</p>' +
      (boss && battle.phase === 2 ? '' : '<div class="card-hand" id="card-hand">' + hand.map(function (card, i) {
        const on = picked.indexOf(i) !== -1;
        const isKana = card.kind === 'kana';
        const label = isKana ? card.ch : card.kind === 'sentence' ? card.text
          : card.kind === 'word' ? card.word : card.pattern;
        return '<button type="button" class="card' + (on ? ' is-on' : '') +
          (card.kind === 'grammar' ? ' is-grammar' : '') + (isKana ? ' is-kana' : '') +
          (card.kind === 'sentence' ? ' is-sentence' : '') +
          '" data-card="' + i + '">' +
          '<span class="card-main" lang="ja">' + esc(label) + '</span>' +
          // P5-2 P2-6：卡面不标伤害 —— 词卡显示读音，句卡显示「文」，文法卡显示卡种
          '<span class="card-sub">' + esc(isKana ? '' : card.kind === 'sentence' ? '文' : cardRoleLabel(card)) +
          '</span></button>';
      }).join('') + '</div>') +
      (boss && battle.phase === 2 ? '' : '<div class="toolbar battle-actions">' +
        '<button type="button" class="btn btn-primary" id="btn-attack"' + (canAttack ? '' : ' disabled') + '>攻撃</button>' +
        '<button type="button" class="btn" id="btn-defend"' + (busy ? ' disabled' : '') + '>防御</button>' +
        '<button type="button" class="btn" id="btn-swap"' + (busy || swapped ? ' disabled' : '') + '>換牌</button>' +
        '<button type="button" class="btn" id="btn-flee"' + (boss || busy ? ' disabled' : '') + '>逃げる</button>' +
      '</div>') +
      '<div class="feedback" id="feedback" aria-live="polite"></div>' +
    '</section>';
    paintPortraits();
  }

  // P24a：Boss Phase 2 —— 选模板 → 填槽 → 攻击
  function bossCards() {
    return (poolsRef && poolsRef.wordCardsAll && poolsRef.wordCardsAll()) || [];
  }

  function bossTemplates() {
    return templatesForSave((poolsRef && poolsRef.templates) || null, save());
  }

  function currentTpl() {
    const list = bossTemplates();
    return list.filter(function (t) { return t.id === bossTplId; })[0] || null;
  }

  // P25a：把 pattern 的 {n} 换成槽位标签，供列表/提示共用
  function renderPattern(tpl) {
    if (!tpl) return '';
    const slots = slotsOf(tpl);
    return String(tpl.pattern || '').replace(/\{(\d)\}/g, function (_, d) {
      const sl = slots[Number(d)];
      return sl ? '［' + slotLabel(sl) + '］' : '［?］';
    });
  }

  function renderBossSentencePanel() {
    const tpls = bossTemplates();
    if (!tpls.length) {
      return '<div class="sentence-panel"><p class="sentence-hint">文法カードが ない（黒市で 買おう）</p></div>';
    }
    if (!bossTplId && tpls.length) bossTplId = tpls[0].id;   // 默认选中第一个可用模板
    const tpl = currentTpl();
    const slots = tpl ? slotsOf(tpl) : [];
    if (tpl && bossFill.length !== slots.length) {
      bossFill = slots.map(function (_, i) { return bossFill[i] || null; });
      bossSlotSel = Math.min(bossSlotSel || 0, Math.max(0, slots.length - 1));
    }
    const cards = bossCards();
    const filled = tpl ? slots.map(function (sl, i) { return bossFill[i] || null; }) : [];
    const allFilled = slots.length > 0 && filled.every(Boolean);
    const tplHtml = '<div class="tpl-list">' + tpls.map(function (t) {
      return '<button type="button" class="tpl-item' + (t.id === bossTplId ? ' is-on' : '') +
        '" data-tpl="' + esc(t.id) + '"><span class="tpl-pattern" lang="ja">' + esc(renderPattern(t)) + '</span>' +
        '</button>';   // P5-2 P2-6：句型按钮不再标伤害数字
    }).join('') + '</div>';
    const slotHtml = tpl ? '<div class="slot-row">' + slots.map(function (sl, i) {
      const card = filled[i];
      return '<button type="button" class="slot' + (i === bossSlotSel ? ' is-sel' : '') + (card ? ' is-filled' : '') +
        '" data-slot="' + i + '">' +
        '<span class="slot-label">' + esc(slotLabel(sl)) + '</span>' +
        '<span class="slot-word" lang="ja">' + (card ? esc(card.word) : '空') + '</span></button>';
    }).join('') + '</div>' : '';
    const sent = tpl ? String(tpl.pattern).split(/(\{\d\})/).map(function (seg) {
      const m = seg.match(/^\{(\d)\}$/);
      if (!m) return esc(seg);
      const i = Number(m[1]);
      const card = filled[i];
      return '<b class="slot-fill">' + (card ? esc(card.word) : '＿＿') + '</b>';
    }).join('') : '';
    const handHtml = '<div class="boss-hand">' + cards.map(function (c, i) {
      const okNow = tpl ? canPlace(c, slots[bossSlotSel]) : false;
      return '<button type="button" class="word-chip' + (okNow ? '' : ' is-dim') +
        '" data-fill="' + esc(c.id) + '"' + (okNow ? '' : ' disabled') + '>' + esc(c.word) + '</button>';
    }).join('') + '</div>';
    const hint = bossMisses >= 2 && tpl
      ? '<p class="sentence-hint">ヒント：' + esc(tpl.zh || '') + '（' + esc(renderPattern(tpl)) + '）</p>' : '';
    return '<div class="sentence-panel">' +
      '<p class="sentence-head">PHASE 2 / 第 ' + (battle.shield ? battle.shield.round : 1) + ' 輪 —— 本体戦</p>' +
      '<p class="sentence-ask">句型を えらぶ</p>' + tplHtml +
      (tpl ? '<p class="sentence-zh">' + esc(tpl.zh || '') + '</p>' + slotHtml +
        '<p class="sentence-preview" lang="ja">' + sent + '</p>' : '') +
      '<p class="sentence-ask">手持ち（耐久は へらない）</p>' + handHtml + hint +
      '<div class="toolbar"><button type="button" class="btn btn-primary" id="btn-sentence-attack"' +
        (allFilled ? '' : ' disabled') + '>攻撃</button></div>' +
    '</div>';
  }

  // 按卡种抽牌：词堆 / 语法堆互不串味，牌不够就从弃牌堆洗回
  function drawKind(kind, n) {
    if (!n) return;
    const mine = pile.filter(function (c) { return c.kind === kind; });
    const others = pile.filter(function (c) { return c.kind !== kind; });
    const discK = discard.filter(function (c) { return c.kind === kind; });
    const discOther = discard.filter(function (c) { return c.kind !== kind; });
    const res = drawCards(mine, hand, n, rng, discK);
    pile = res.pile.concat(others);
    hand = res.hand;
    discard = res.discard.concat(discOther);
  }

  let poolProvider = null;   // P22a fix: open() 传入的 shieldPool 提供者
  let poolsRef = null;       // P24a：open() 的第 2 参数（templates / wordCardsAll 都在这里）

  function clearShieldTimer() {
    if (shieldTimerId !== null) {
      clearTimeout(shieldTimerId);
      shieldTimerId = null;
    }
  }

  function nextShieldQuestion() {
    clearShieldTimer();
    if (!battle || battle.phase !== 1) return;
    const pool = (poolProvider && poolProvider()) || [];
    const q = buildShieldQuestion(pool, rng);
    if (!q) { battle.shield.question = null; return; }
    battle.shield.question = q;
    battle.shield.deadline = shTimerNow() + 10000;
    // P24a：真超时 —— 到点自动判错
    if (battle.shield.timer !== false) {
      shieldTimerId = setTimeout(function () {
        shieldTimerId = null;
        if (!battle || battle.phase !== 1 || !battle.shield || !battle.shield.question) return;
        const res = shieldAnswer(battle, null, { timeout: true });
        feedback('bad', '<p class="verdict">' + esc(res.reason) + '</p>');
        nextShieldQuestion();
        afterPlayerAction(false);
      }, 10000);
    }
  }

  function shTimerNow() {
    return (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
  }

  function startTurn() {
    swapped = false;
    if (battle.wordMode) {
      // P21a：已解锁组句时，本回合至少抽 1 张助词卡
      if (particlePile.length) {
        const pi = Math.min(particlePile.length - 1, Math.floor(Math.min(0.999999, Math.max(0, rng())) * particlePile.length));
        hand = hand.concat([particlePile[pi]]);
      }
      // P12a：先补牌堆（P4-3b：耐久退出流程，按抽到的顺序取，不再挑「耐久 > 0」）
      let guard = 0;
      while (hand.length < 5 && guard < 10) {
        const r = drawKana(pile, [], discard, 5 - hand.length, rng);
        pile = r.deck; discard = r.discard;
        hand = hand.concat(r.hand.slice(0, Math.max(0, 5 - hand.length)));
        guard += 1;
        if (!r.deck.length && !discard.length) break;
      }
      picked = [];
      render();
      if (!hand.length) feedback('bad', '<p class="detail">まず ことばを つくろう</p>');
      return;
    }
    if (semPiles) {
      const r = drawThree(semPiles, hand, rng);
      const fixed = ensureSolvable(r.hand, r.piles, semantics, rng);   // P7b：保证每回合有解
      semPiles = fixed.piles;
      hand = fixed.hand;
      while (hand.length > 10) { discard.push(hand.pop()); }   // 回合结束弃到上限内
      picked = [];
      render();
      return;
    }
    const plan = battle.drawPlan || { w: 2, g: 1 };
    drawKind('word', plan.w);
    drawKind('grammar', plan.g);
    picked = [];
    render();
  }

  function attack() {
    if (busy || !battle || battle.done) return;   // P27-4：赢了以后面板还留 900ms，这时再点攻击无效（否则拼错分支会再排一次敌人回合）
    if (battle.wordMode) { attackWord(); return; }
    const c = currentCombo();
    const j = c.judge;
    if (!j.ok) {
      feedback('bad', '<p class="verdict">' + esc(j.reason || '組み合わせが違います') + '</p>');
      render();
      return;
    }
    const res = damageOf(
      { ok: true, type: j.type, base: j.damage, cards: c.cards },
      save(), battle.kind === 'boss' ? battle : null, history, familyIds
    );
    history[c.sig] = (history[c.sig] || 0) + 1;
    battle.monsterHp = Math.max(0, Math.round((battle.monsterHp - res.damage) * 10) / 10);
    picked.forEach(function (i) { discard.push(hand[i]); hand[i] = null; });
    hand = hand.filter(Boolean);
    picked = [];
    let msg = '<p class="verdict">命中！</p>';   // P5-2 P2-6：定性反馈，不报点数
    if (res.armored) msg += '<p class="detail">効かない！</p>';
    if (res.decay === 0) msg += '<p class="detail">同じ手は 効かない</p>';
    else if (res.decay < 1) msg += '<p class="detail">同じ手は 効きにくい（×' + res.decay + '）</p>';
    feedback('good', msg);
    render();
    if (battle.monsterHp <= 0) { finishBattle('win'); return; }
    afterPlayerAction(false);
  }

  function attackWord() {
    const picks = picked.map(function (i) { return hand[i]; }).filter(Boolean);
    // P21a：已解锁组句且选了助词卡 → 组句判定
    if (isUnlocked(save(), 'sentence') && picks.some(function (c) { return c.kind === 'grammar'; })) {
      const r = judgeSentence(picks, semanticsData);
      if (!r.ok) {
        feedback('bad', '<p class="verdict">' + esc(r.reason) + '</p>');
        render();
        afterPlayerAction(false);            // 失败：怪物反击一回合
        return;
      }
      battle.monsterHp = Math.max(0, Math.round((battle.monsterHp - r.damage) * 10) / 10);
      picked.forEach(function (i) { if (hand[i]) discard.push(hand[i]); hand[i] = null; });
      hand = hand.filter(Boolean);
      picked = [];
      feedback('good', '<p class="verdict">【' + esc(r.text) + '】を 撃ち抜いた</p>');
      render();
      if (battle.monsterHp <= 0) { finishBattle('win'); return; }
      afterPlayerAction(false);
      return;
    }
    const wordPicks = picks.filter(function (c) { return c.kind === 'word'; });
    if (wordPicks.length > 1) {
      feedback('bad', '<p class="detail">ことばは 1 まいだけ えらぶ（複数は つかえない）</p>');
      render();
      return;
    }
    const card = wordPicks[0] || null;
    if (!card) { feedback('bad', '<p class="detail">ことばの カードを えらぶ</p>'); render(); return; }
    // P4-3b（X-17 = C）：耐久退出流程 —— 不校验耐久 / 单场次数、不扣耐久
    const dmg = card.damage;
    battle.monsterHp = Math.max(0, Math.round((battle.monsterHp - dmg) * 10) / 10);
    picked.forEach(function (i) { if (hand[i]) discard.push(hand[i]); hand[i] = null; });
    hand = hand.filter(Boolean);
    picked = [];
    feedback('good', '<p class="verdict">【' + esc(card.word) + '】を 撃ち抜いた</p>');
    render();
    if (battle.monsterHp <= 0) { finishBattle('win'); return; }
    if (checkRound()) return;            // P23a：跨阈值 → 护盾再展开
    afterPlayerAction(false);
  }

  function attackKana() {
    const sel = picked.map(function (i) { return hand[i]; }).filter(Boolean);
    // 词卡 / 句子卡：单张直接攻击
    const wordCard = sel.filter(function (c) { return c.kind === 'word'; })[0] || null;
    const sentCard = sel.filter(function (c) { return c.kind === 'sentence'; })[0] || null;
    if (wordCard || sentCard) {
      const card = sentCard || wordCard;
      const dmg = card.damage;
      battle.monsterHp = Math.max(0, Math.round((battle.monsterHp - dmg) * 10) / 10);
      picked.forEach(function (i) { if (hand[i]) discard.push(hand[i]); hand[i] = null; });
      hand = hand.filter(Boolean);
      picked = [];
      feedback('good', '<p class="verdict">【' + esc(sentCard ? card.text : card.word) + '】を 撃ち抜いた</p>');
      render();
      if (battle.monsterHp <= 0) { finishBattle('win'); return; }
      if (checkRound()) return;          // P23a
      afterPlayerAction(false);
      return;
    }
    const chars = sel;
    const str = chars.map(function (c) { return c.ch; }).join('');
    const r = tryCraft(save(), kanaIndex, str, { ignoreStock: true });   // 战斗用手牌，不查背包库存
    if (!r.ok) { feedback('bad', '<p class="verdict">' + esc(r.reason) + '</p>'); render(); return; }
    const dmg = kanaDamage(str, save());
    battle.monsterHp = Math.max(0, Math.round((battle.monsterHp - dmg) * 10) / 10);
    picked.forEach(function (i) { if (hand[i]) discard.push(hand[i]); hand[i] = null; });
    hand = hand.filter(Boolean);
    picked = [];
    if (opts.onWord) opts.onWord(r.entry.id);
    feedback('good', '<p class="verdict">【' + esc(r.entry.word) + '】を 撃ち抜いた</p>' +
      '<p class="detail">' + esc((r.entry.meanings || []).join('、')) + '</p>');
    render();
    if (battle.monsterHp <= 0) { finishBattle('win'); return; }
    if (checkRound()) return;             // P23a：进入下一轮（护盾再展开）
    afterPlayerAction(false);
  }

  function defend() {
    if (busy || !battle) return;
    feedback('good', '<p class="verdict">防御</p><p class="detail">本回合受击减半</p>');
    afterPlayerAction(true);
  }

  function swap() {
    if (busy || swapped || !battle || !hand.length) return;
    const idx = picked.length ? picked[0] : 0;
    const out = hand.splice(idx, 1)[0];
    discard.push(out);
    drawKind(out.kind, 1);
    swapped = true;
    picked = [];
    render();
  }

  function flee() {
    if (!battle || battle.kind === 'boss') return;
    finishBattle('flee');
  }

  function checkRound() {
    if (!battle || battle.kind !== 'boss') return false;
    const r = advanceRound(battle);
    if (!r.advanced) return false;
    const tlist = bossTemplates();
    bossTplId = tlist.length ? tlist[0].id : null;
    const t0 = currentTpl();
    bossFill = t0 ? slotsOf(t0).map(function () { return null; }) : [];
    bossSlotSel = 0;
    bossMisses = 0;
    showBanner('【護盾 再展開】');
    nextShieldQuestion();
    startTurn();
    return true;
  }

  function attackBySentence() {
    if (busy || !battle || battle.done) return;
    const tpl = currentTpl();
    if (!tpl) return;
    const slots = slotsOf(tpl);
    const cards = bossFill.map(function (id) {
      return bossCards().filter(function (c) { return c.id === id; })[0] || null;
    });
    const r = composeFromTemplate(tpl, cards);
    if (!r.ok) {
      bossMisses += 1;
      feedback('bad', '<p class="verdict">' + esc(r.reason) + '</p>');
      render();
      return;
    }
    bossMisses = 0;
    battle.monsterHp = Math.max(0, Math.round((battle.monsterHp - r.damage) * 10) / 10);
    bossFill = slots.map(function () { return null; });
    bossSlotSel = 0;
    feedback('good', '<p class="verdict">【' + esc(r.sentence) + '】を 撃ち抜いた</p>' +
      '<p class="detail">' + esc(r.zh) + '</p>');
    render();
    if (battle.monsterHp <= 0) { finishBattle('win'); return; }
    if (checkRound()) return;
    afterPlayerAction(false);
  }

  function showBannerOnce(text) {
    const el = root && root.querySelector ? root.querySelector('#banner') : null;
    if (!el) return;
    el.textContent = text;
    el.classList.add('is-on');
    setTimeout(function () { el.classList.remove('is-on'); }, 1200);
  }

  function showBanner(text) {
    const el = root && root.querySelector ? root.querySelector('#banner') : null;
    if (el) { el.textContent = text; el.classList.add('is-on'); setTimeout(function () { el.classList.remove('is-on'); }, 1200); }
  }

  function afterPlayerAction(defending, punish) {
    busy = true;
    setTimeout(function () {
      if (!battle || battle.done) return;   // P27-4：战斗已结束（怪已死）→ 排着的敌人回合不再出手
      const raw = phase3Attack(battle, monsterTurn(turn, battle.kind === 'boss') * (punish || 1));
      const dmg = incomingDamage(raw, save(), !!defending);
      battle.playerHp = Math.max(0, Math.round((battle.playerHp - dmg) * 10) / 10);
      turn += 1;
      render();
      if (battle.playerHp <= 0) { finishBattle('lose'); return; }
      busy = false;
      startTurn();
    }, TURN_DELAY_MS);
  }
  function onClick(ev) {
    const t = ev.target;
    if (!t || !t.closest) return;
    const cardBtn = t.closest('[data-card]');
    if (cardBtn && !busy) {
      const i = Number(cardBtn.getAttribute('data-card'));
      const at = picked.indexOf(i);
      if (at === -1) picked.push(i); else picked.splice(at, 1);
      render();
      return;
    }
    const tplBtn = t.closest('[data-tpl]');
    if (tplBtn) {
      bossTplId = tplBtn.getAttribute('data-tpl');
      const tpl = currentTpl();
      bossFill = tpl ? slotsOf(tpl).map(function () { return null; }) : [];
      bossSlotSel = 0;
      render();
      return;
    }
    const slotBtn = t.closest('[data-slot]');
    if (slotBtn) {
      const i = Number(slotBtn.getAttribute('data-slot'));
      const tpl = currentTpl();
      if (!tpl) return;
      const cur = bossFill[i];
      if (cur) {
        bossFill[i] = null;           // 再点一次清空
        bossSlotSel = i;
      } else {
        bossSlotSel = i;
      }
      render();
      return;
    }
    const fillBtn = t.closest('[data-fill]');
    if (fillBtn) {
      const id = fillBtn.getAttribute('data-fill');
      const tpl = currentTpl();
      if (!tpl) return;
      const slots = slotsOf(tpl);
      const card = bossCards().filter(function (c) { return c.id === id; })[0];
      let target = bossSlotSel;
      if (!slots[target] || bossFill[target] || !canPlace(card, slots[target])) {
        target = -1;
        for (let i = 0; i < slots.length; i += 1) {
          if (!bossFill[i] && canPlace(card, slots[i])) { target = i; break; }
        }
      }
      if (target < 0) { bossMisses += 1; showBannerOnce('その たんごは ここに は いらない'); render(); return; }
      bossFill[target] = id;
      const nextEmpty = bossFill.findIndex(function (v) { return !v; });
      bossSlotSel = nextEmpty >= 0 ? nextEmpty : target;
      render();
      return;
    }
    if (t.closest('#btn-sentence-attack')) { attackBySentence(); return; }
    const shOpt = t.closest('[data-shield]');
    if (shOpt) {
      if (battle.done) return;   // P27-4：结束后答错破盾题不再排敌人回合
      const i = Number(shOpt.getAttribute('data-shield'));
      if (battle.shield && battle.shield.question) {
        const chosen = battle.shield.question.options[i];
        const res = shieldAnswer(battle, chosen, {});
        if (res.ok) {
          clearShieldTimer();
          if (res.phaseDone) {
            battle.phase = 2;
            const tlist = bossTemplates();
            bossTplId = tlist.length ? tlist[0].id : null;
            const t0 = currentTpl();
            bossFill = t0 ? slotsOf(t0).map(function () { return null; }) : [];
            bossSlotSel = 0;
            bossMisses = 0;
            battle.shield.question = null;
            feedback('good', '<p class="verdict">【護盾破壊】' + SHIELD_LAYERS + '/' + SHIELD_LAYERS + '</p>' +
              '<p class="detail">PHASE 2 / 第 ' + battle.shield.round + ' 輪 —— 本体戦</p>');
            render();
            startTurn();
            return;
          }
          feedback('good', '<p class="verdict">【護盾破壊】' + res.correct + '/' + SHIELD_LAYERS + '</p>');
          nextShieldQuestion();
        } else {
          feedback('bad', '<p class="verdict">' + esc(res.reason) + '</p>');
          afterPlayerAction(false);
          nextShieldQuestion();
          return;
        }
        render();
      }
      return;
    }
    if (t.closest('#btn-attack')) { attack(); return; }
    if (t.closest('#btn-defend')) { defend(); return; }
    if (t.closest('#btn-swap')) { swap(); return; }
    if (t.closest('#btn-flee')) flee();
  }

  function open(nextBattle, pools) {
    pools = pools || poolsInit;
    battle = nextBattle;
    pile = []; discard = []; hand = []; picked = []; history = {}; turn = 1; busy = false; swapped = false;
    const deck = buildDeck(save(), {
      wordsById: (pools && pools.wordsById) || new Map(),
      grammarById: (pools && pools.grammarById) || new Map()
    });
    kanaIndex = (pools && pools.kanaIndex) || null;
    // P10a：牌堆 = save.words 里的词，每词一张卡（不再抽假名/句子）
    const owned = (pools && pools.wordCards) || [];
    pile = owned.map(function (w) {
      return { kind: 'word', id: w.id, word: w.word, reading: w.reading, lv: w.lv,
        damage: wordCardDamage(w) + (w.bonus || 0), uid: 'w' + (kanaUid += 1) };
    });
    // P21a：解锁组句后，助词卡进入牌堆（每回合至少 1 张）
    particlePile = [];
    semanticsData = (pools && pools.semantics) || null;
    if (isUnlocked(save(), 'sentence') && semanticsData) {
      const parts = semanticsData.particles || {};
      for (const gid of (Array.isArray(save().grammarOwned) ? save().grammarOwned : [])) {
        const p = parts[gid];
        if (!p) continue;
        particlePile.push({ kind: 'grammar', id: gid, pattern: p.jp, role: 'particle',
          need: p.need || null, uid: 'g' + (kanaUid += 1) });
      }
    }
    discard = [];
    hand = [];
    picked = [];
    semPiles = null;
    semantics = null;
    battle.wordMode = true;
    battle.battleUsed = {};
    if (battle.kind === 'boss' && !battle.phase) battle.phase = 1;   // 兜底：Boss 战必须从 Phase 1 开始
    const spIn = pools && pools.shieldPool;   // P22a fix；P43-B：app 现在给数组（拼词战用），这里两种都认
    poolProvider = typeof spIn === 'function' ? spIn : Array.isArray(spIn) ? function () { return spIn; } : null;
    poolsRef = pools || null;
    battle.shield = shieldInit(1);            // P23a：3 轮 × 3 题
    battle.shield.timer = !!(pools && pools.timer);
    if (battle.kind === 'boss' && battle.phase === 1) nextShieldQuestion();
    battle.spellMode = false;
    startTurn();
    return battle;
    semantics = (pools && pools.semantics) || null;
    if (semantics) {
      semPiles = buildDecks(save(), {
        wordsById: (pools && pools.wordsById) || new Map(),
        grammarById: (pools && pools.grammarById) || new Map()
      }, semantics);
    } else {
      semPiles = null;
    }
    pile = deck.word.concat(deck.grammar);
    if (!pile.length) pile = [];
    familyIds = (pools && pools.familyIds) || [];
    battle.playerHp = stats().hpMax;
    battle.monsterMaxHp = battle.monsterMaxHp || battle.monsterHp || 60;
    battle.drawPlan = (pools && pools.drawPlan) || { w: 2, g: 1 };
    startTurn();
    return battle;
  }

  function stop() { clearShieldTimer(); }

  function close() {
    clearShieldTimer();
    battle = null;
  }

  return {
    kind: 'card',
    open: open,
    render: function (r) { if (r) root = r; render(); },
    onInput: onClick,
    isOpen: function () { return !!battle; },
    stop: stop,
    close: close,
    get result() { return battle ? (battle.result || null) : null; },
    attack: attack,
    defend: defend,
    swap: swap,
    flee: flee,
    choose: function (i) {
      if (typeof i === 'number' && hand[i] && picked.indexOf(i) === -1) { picked.push(i); render(); }
    },
    get hand() { return hand.slice(); },
    get picked() { return picked.slice(); },
    renderPattern: function (idOrTpl) {
      const t = idOrTpl && idOrTpl.pattern ? idOrTpl
        : bossTemplates().filter(function (x) { return x.id === idOrTpl; })[0];
      return renderPattern(t);
    },
    debugTpl: function () {
      return { hasTemplates: !!(poolsRef && poolsRef.templates),
        total: (poolsRef && poolsRef.templates && poolsRef.templates.templates || []).length,
        usable: bossTemplates().length,
        grammar: (save() && save().grammarOwned || []).length };
    }
  };
}
