// teisan · mode/spell（P4-3：野怪拼词战，从 battle.js 抽出；P3-2 的固定 8 选托盘在这里一次做对）
// 规则全在 core（spellPool / newSpellState / resolveSpellAttack / spellMonsterHit / nextSpellRound，X-06 保留 core 版）；
// 托盘生成在 input/eight-tray.js。限时：桌面 12 秒 / 触屏 15 秒（P19-1，原 8 / 10）、拼错显示正解、小怪轻攻击半伤。
// 契约：createSpellMode(host, pools) → { open, render, onInput, isOpen, close, stop, result, spellKey, spellType, spellSubmit, spell }
//   本模式不 import app/ 与 view/，不改 save。
// P4-3b 契约变更（定稿 3.3 小怪发怒·记忆翻面）：
//   battle.spell.phase ∈ 'attack' | 'rage' | 'memorize' | 'flip' | 'recall'（打死后 core 置 'result'）
//   render/onInput 处理这 5 个阶段；限时计时器只在 'attack' / 'recall' 启动（记忆期不计时）
//   模式仍然不改 save：发怒档位 → host.commit({type:'rage'})；教学已看 → host.commit({type:'tutorial-seen'})
//   规则在 rule/memory-flip.js（纯函数）；开关 save.settings.memoryFlip（缺省开）。Boss / card 模式不适用。
import {
  spellPool, spellMasteryIds, newSpellState, resolveSpellAttack, nextSpellRound, monsterHpForTier, monsterHpForStar, enemyStrike, wordsForStar, battleSubOf, hpDanger, dmgOf,
  stageBgSrc, foePctOf, HERO_FRAME_PCT,
  shieldInit, kanaPool, SPELL_TUTORIAL_TITLE_KEY, SPELL_TUTORIAL_KEYS, wordPowerText, tMain, tAttr, spellCueOf, spellCueLang,
  buildShieldQuestion, bossFightInit, bossShieldUp, bossShieldAnswer, bossPhaseCheck, bossStrikeMul, BOSS_PHASES, BOSS_SHIELD_MS
} from '../core.js';
import { makeTray as makeTrayCells, trayHtml, memoryTrayHtml, isLongKana } from '../input/eight-tray.js';
import * as memory from '../rule/memory-flip.js';
import { weaponBattleState, weaponOnHit, weaponOnMonsterTurn } from '../rule/weapons.js';
import { esc } from './html.js';

const TURN_DELAY_MS = 600;
// P45-8（P44 §8，已裁决）：战斗面板里的 Boss 开场 —— 只在这次没播出场对话时演（重打 / 二周目；app 设 battle.bossIntroPanel）：
//   降下 + 落地震框 + 名字横幅 + sfx bossIntro；这 0.9s 下层不可点（busy + .is-boss-intro）、破盾题不计时，演完标 battle.bossIntroDone
export const BOSS_PANEL_INTRO_MS = 900;
// P27-3（= P25-3，用户「出场先半身，前移时出全身」）：开战主角入场 —— 近景半身（放大、下半身被框底裁掉）→ 往前走 → 全身背影。
//   CSS 动画 hero-enter（index.html）；面板每次重画都会新建画布 → 带负 animation-delay 接上；玩家一提交就收掉（不和 hero-strike 打架）。
//   只在真浏览器里演（没有 Image / document 的 node 自测不加 class）
export const HERO_ENTER_MS = 800;

// 本场出题词池（已学词 → 已有词卡；都空时 mode/index 会改走点词卡）
// P15 六节：star 给了（野怪战的星级）→ 高星出更难的词（1~2★ 2 音节 / 3★ 2~3 / 4~5★ 3+）；过滤后空了退回全池
export function spellPoolFor(save, pools, star) {
  const sp = spellPool(save, (pools && pools.wordsById) || new Map());
  // P41-3：池里错过的词另记一份；P47 §3b：再记考过的词 —— pickSpellTarget 按 没考过 > 错 > 对 抽
  const withWrong = function (p) {
    const ms = spellMasteryIds(save);
    const inPool = function (ids) { return p.words.filter(function (w) { return ids.indexOf(w.id) !== -1; }).map(function (w) { return w.id; }); };
    const wrong = inPool(ms.wrong), tested = inPool(ms.tested);
    return wrong.length || tested.length ? Object.assign({}, p, { wrong: wrong, tested: tested }) : p;
  };
  // P6 P4b：守节小怪只考本节的词（pools.spellOnly = stampMob.pool）；过滤后为空则退回原池，不至于开不了战
  const only = pools && Array.isArray(pools.spellOnly) && pools.spellOnly.length ? pools.spellOnly : null;
  if (!only) return withWrong(star ? { source: sp.source, words: wordsForStar(sp.words, star) } : sp);
  const words = sp.words.filter(function (w) { return only.indexOf(w.id) !== -1; });
  return withWrong(words.length ? { source: sp.source, words: words } : sp);
}

export function createSpellMode(host, poolsInit) {
  let root = host.root;
  const rng = host.rng || Math.random;
  let battle = null;
  let busy = false;
  let turn = 1;
  let spellPoolRef = null;   // P3：小怪战拼词词池
  const SPELL_WARN_MS = 2000;   // 倒计时剩这么多变红
  let spellTimerId = null;   // P3：拼词倒计时
  let spellDeadline = 0;
  let phaseTimerId = null;   // P4-3b：发怒 / 记忆 / 翻面 的阶段切换
  let phaseNext = null;
  let peekTimerId = null;    // P4-3b：点一张揭示 0.3 秒
  let tutorialOpen = false;  // P4-3b：首次教学提示（不阻塞，点任意处关闭）
  let shieldPoolRef = [];    // P43-B：BOSS 破盾题词池（{id,word,reading}，app 给）

  let enterT0 = 0;           // P27-3：主角入场动画开始的时刻（0 = 没在演）
  let barPrev = { player: null, monster: null };   // P15-4 ④：上一帧血条百分比（重画时从旧宽度平滑过渡到新宽度）
  function save() { return host.save(); }
  // P15-4 打击感：表现层钩子 host.impact(type, data) —— 'hit' 拼对命中 / 'counter' 还击 / 'miss' 拼错惩罚（battle.js 画闪白、抖动、飘字、红闪、音效）
  //   一定在 render() 之后调（render 会重建 DOM，先加的动画 class 会被冲掉）；测试桩没有 impact 时静默
  function impact(type, data) { if (typeof host.impact === 'function') host.impact(type, data || {}); }
  // P22-4：交卷那一刻的音效 —— 拼对 spell-ok / 超时 timeout / 拼错 spell-ng（命中 / 受击的打击音照旧在 impact 里）
  function cue(name) { if (typeof host.cue === 'function') host.cue(name); }
  function cueResult(res) { cue(res && res.ok ? 'spellOk' : res && res.timeout ? 'timeout' : 'spellNg'); }
  // P45-7b / P45-8：Boss 演出钩子（battle-fx.js 画）；测试桩没有 bossFx 时静默
  function bossFx(type, data) { if (typeof host.bossFx === 'function') host.bossFx(type, data || {}); }
  let bossIntroOn = false;   // P45-8：面板开场演出中（下层指针屏蔽）
  // P7：武器效果一律经 host.fx 报给表现层（动画钩子，约定见 rule/weapons.js / battle.js）；测试桩没有 fx 时静默
  function fx(type, payload) { if (typeof host.fx === 'function') host.fx(type, payload); }
  // P7：拼对后结算武器（木刀连击 / 铁扇击晕 / 火枪点燃）；武器补的那一下打死了也要进结算
  function weaponAfterHit(res, sylls) {
    if (!battle.weapon || !res) return;
    weaponOnHit(battle, Object.assign({}, res, { sylls: sylls }), rng, fx);
    if (battle.monsterHp <= 0) { battle.spell.phase = 'result'; battle.spell.result = 'win'; }
  }
  function stats() { return host.stats(); }
  // P45-1（P44 §1）：还击公式的上下文 —— 主角 HP 上限、怪开战时的 HP、本档 2 音节一击
  function strikeCtx() {
    if (!battle) return null;
    return { hpMax: stats().hpMax, monsterHp: battle.monsterMaxHp, dmg2: dmgOf(save(), 2, battleSubOf(battle)) };
  }
  function enemyName() { return host.enemyName(); }
  function paintPortraits() { host.paintPortraits(); }
  function finishBattle(result) { host.finish(result); }

  function render() {
    if (!root || !battle) return;
    renderSpell();
  }

  // P3-2：固定 8 选托盘 —— 格数 max(8, 音节数)、干扰 ∉ 目标、先词池后假名池、rng 注入（见 input/eight-tray.js）
  function makeTray(sp) {
    sp.tray = makeTrayCells(sp.target ? sp.target.sylls.slice() : [], {
      poolWords: spellPoolRef ? spellPoolRef.words : [],
      kanaPool: kanaPool(),
      rng: rng
    });
    sp.used = [];
  }

  function isMobile() {
    return typeof matchMedia === 'function' && !!matchMedia('(pointer: coarse)').matches;
  }

  function nowMs() {
    return (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
  }
  // P22-1 云 / 浮尘：纯 CSS 动画（不另起 rAF）；面板每回合整块重画 → 用负的 animation-delay 接上当前时刻，云不会跳回起点
  //   [种类, 位置 %（云 = 离顶高度 / 尘 = 横向）, 一圈秒数]
  const SKY = [['cloud', 7, 64], ['cloud', 22, 90], ['cloud', 13, 120],
    ['dust', 12, 9], ['dust', 31, 12], ['dust', 48, 10], ['dust', 66, 13], ['dust', 83, 11], ['dust', 92, 14]];
  function skyHtml() {
    const t = nowMs() / 1000;
    return SKY.map(function (s, i) {
      const pos = s[0] === 'cloud' ? '--y:' + s[1] + '%' : '--x:' + s[1] + '%';
      return '<i class="sky-' + s[0] + '" style="' + pos + ';--d:' + s[2] + 's;animation-delay:-' + ((t + i * 7.3) % s[2]).toFixed(2) + 's"></i>';
    }).join('');
  }

  // P27-3：入场还在演 → ' hero-enter" style="animation-delay:-Nms"'（重画也接着演）；演完 / 已提交 → 只收尾引号
  function heroEnterAttr() {
    const dt = enterT0 ? Date.now() - enterT0 : HERO_ENTER_MS;
    if (dt >= HERO_ENTER_MS) { enterT0 = 0; return '"'; }
    return ' hero-enter" style="animation-delay:-' + Math.max(0, Math.round(dt)) + 'ms"';
  }

  function renderSpell() {
    const st = stats();
    const sp = battle.spell;
    const hpPct = Math.max(0, Math.min(100, (battle.playerHp / st.hpMax) * 100));
    const ePct = Math.max(0, Math.min(100, (battle.monsterHp / battle.monsterMaxHp) * 100));
    const danger = hpDanger(battle.playerHp, battle.star, strikeCtx());
    const t = sp.target || { word: '', reading: '' };
    const cue = spellCueOf(sp.target);
    const typed = sp.input.join('');
    const last = sp.last;
    // 补 2：拼错/超时 → 显示正确读音 + 中文 + 你拼的
    const mem = sp.phase !== 'attack' && sp.phase !== 'result' && sp.phase !== 'shield';
    const shielding = sp.phase === 'shield';   // P43-B：BOSS 破盾回合（下层换成读音选择题）
    const rc = sp.recall;
    const reveal = (last && !mem) ? (last.ok
      ? '<p class="spell-ok">○ 【' + esc(last.word) + '】' + esc(last.reading) + '</p>'   // UX-3：伤害照常计算扣血，只是不显示点数
      : '<p class="spell-ng">× <b lang="ja">' + esc(last.reading) + '</b>（' + esc(last.zh || last.word) + '）</p>' +
        // P10-4：主行日文 / 中文副行（data-zh）；拼的内容本身不翻
        '<p class="spell-ng-typed"' + tAttr('battle.typed', { typed: last.typed || tMain('battle.typedNone') }) + '>' +
          tMain('battle.typed', { typed: '<span lang="ja">' + esc(last.typed || tMain('battle.typedNone')) + '</span>' }) +
        (last.timeout ? tMain('battle.timeout') : '') + (last.memory && !last.timeout ? tMain('battle.misses', { n: last.misses }) : '') + '</p>') : '';
    // P15-3 版式（用户定）：上下两层 —— 上 = 打斗区（主角立绘 + 怪物立绘 + 各自血条），下 = 拼词区（题面 + 托盘 + 攻击/退回/逃）
    //   原来：题面挂在怪物头顶（side-monster 里），立绘区 + 题面 + 托盘一路往下堆，矮屏挤出屏幕
    root.innerHTML = '<section class="battle-panel is-spell is-layered' + (mem ? ' is-memory-round' : '') +
      (sp.phase === 'rage' ? ' is-rage' : '') + (bossIntroOn ? ' is-boss-intro' : '') + '" aria-label="' + esc(tMain('battle.aria')) + '">' +
      '<div class="battle-stage" data-layer="stage">' +
      // P22-1：打斗区里放一个永远 16:9 的「动画框」（按打斗区大小 contain，上 40% / 下 60% 不变）——
      //   背景图（按关）+ 云 / 浮尘 + 主角左下（背影帧）+ 敌人右上（按星级定大小）+ 两边名字 / 血条 / 飘字都在框内
      //   原来：battle-top 两栏（左主角立绘 / 右敌人，各自下面血条），word-power / weapon-line 在两栏上面
      '<div class="battle-frame" style="--hero-h:' + HERO_FRAME_PCT + '%;--foe-h:' + foePctOf(battle) + '%">' +
      '<img class="stage-bg" src="' + esc(stageBgSrc(battle)) + '" alt="" aria-hidden="true" draggable="false">' +
      '<div class="stage-sky" aria-hidden="true">' + skyHtml() + '</div>' +
      '<canvas id="portrait" class="portrait is-standee is-back' + heroEnterAttr() + ' width="192" height="312" aria-label="' + esc(tMain('battle.heroPortrait')) + '"></canvas>' +
      '<canvas id="enemy" class="enemy' + (battle.boss && battle.boss.phase >= BOSS_PHASES ? ' is-boss-rage' : '') + '" width="64" height="64" aria-label="' + esc(tMain('battle.enemyPortrait')) + '"></canvas>' +   // P45-7b：暴走常驻红描边 + 呼吸
      '<div class="battle-side side-monster">' +
        '<div class="who"><span class="bname" id="enemy-name">' + esc(enemyName()) + '</span></div>' +   // P41-9 ④：怪 HP 数字去掉（血条留着）
        '<div class="bar"><i class="fill monster-fill" id="monster-bar" style="width:' + ePct + '%"></i></div>' +
        (battle.boss ? bossPhaseHtml() : '') +   // P43-B：阶段条放在 BOSS 名字框血条下面（放下层会把托盘挤出滚动条）
      '</div>' +
      '<div class="battle-side side-player">' +
      '<p class="word-power" id="word-power" lang="ja">' + esc(wordPowerText(save())) + '</p>' +   // P5-2 P2-4
      (battle.weapon ? '<p class="weapon-line" id="weapon-line" lang="ja">⚔ ' + esc(battle.weapon.name) +
        (battle.weapon.guard > 0 ? '　🛡' : '') + (battle.weapon.stun > 0 ? '　' + tMain('battle.stunTag') : '') + (battle.weapon.dot > 0 ? '　' + tMain('battle.dotTag', { n: battle.weapon.dot }) : '') +
        (battle.weapon.note ? '　<span class="weapon-note"' + (battle.weapon.noteZh ? ' data-zh="' + esc(battle.weapon.noteZh) + '"' : '') + '>' + esc(battle.weapon.note) + '</span>' : '') + '</p>' : '') +   // P7；P10-4 中文副行
          '<div class="who"><span class="bname">' + tMain('battle.you') + '</span>' +
            (danger ? '<span class="hp-danger" id="hp-danger"' + tAttr('battle.danger') + '>' + tMain('battle.danger') + '</span>' : '') +
            '</div>' +   // P41-9 ⑤：玩家 HP 数字去掉（血条留着）
          // P15-4 ⑧：HP 低于该星还击上限（下一下还击就可能死）→ 血条闪红
          '<div class="bar' + (danger ? ' is-danger' : '') + '"><i class="fill player-fill" id="player-bar" style="width:' + hpPct + '%"></i></div>' +
      '</div>' +
      '</div>' +
      '</div>' +
      '<div class="battle-desk" data-layer="desk">' +
      (shielding ? bossShieldHtml() : (
      // P12-3：题面 = 副行语言的释义（中文 / English），玩家拼的是日文读音；守节小怪走同一套。P15-3：从怪物头顶挪到下层最上面
      '<p class="spell-target is-cue' + (cue.length > 8 ? ' is-long' : '') + '" id="spell-target" lang="' + spellCueLang() + '">' + esc(cue) + '</p>' +
      '<div class="spell-panel" data-phase="' + esc(sp.phase) + '">' +
        '<p class="spell-ask"' + askAttr(sp, t) + '>' + askHtml(sp, t) + '</p>' +
        (tutorialOpen ? tutorialHtml() : '') +
        '<div class="spell-timer"><i id="spell-timer-fill" style="width:100%"></i></div>' +
        '<p class="spell-input" id="spell-input" lang="ja" aria-label="' + esc(typed || tMain('battle.noInput')) + '">' +
          (rc && sp.phase === 'recall' ? spellCells(rc.need.slice(0, rc.step), rc.need.length)
            : spellCells(mem ? [] : sp.input, (t.sylls || []).length)) + '</p>' +
        // P3-2：固定 8 选托盘（4×2），用过的格子变灰；⌫ 挪到下方按钮行，托盘只放假名
        // P4-3b：记忆回合用同一个托盘、同一个顺序，只翻正反面（memoryTrayHtml 不重排）
        '<div class="spell-keys' + (mem ? ' is-memory' : '') + '">' + (mem
          ? memoryTrayHtml(sp.tray, { phase: sp.phase, solved: rc ? rc.solved : [], clues: rc ? rc.clues : [],
            peek: rc ? rc.peek : -1, staggerMs: memory.MEMORY_FLIP_STAGGER_MS }, esc)
          : trayHtml(sp.tray, sp.used, busy, esc)) + '</div>' +
        '<div class="spell-reveal" id="spell-reveal" aria-live="polite">' + reveal + '</div>' +
      '</div>' +
      '<div class="toolbar battle-actions">' +
        (mem ? '' :
          '<button type="button" class="btn btn-primary" id="btn-spell"' + tAttr('battle.attack') + (busy || !typed ? ' disabled' : '') + '>' + tMain('battle.attack') + '</button>' +
          '<button type="button" class="btn is-del" id="btn-spell-del"' + tAttr('battle.erase') + (busy || !typed ? ' disabled' : '') + '>' + tMain('battle.erase') + '</button>') +
        '<button type="button" class="btn" id="btn-flee"' + tAttr('battle.flee') + (busy || battle.kind === 'boss' ? ' disabled' : '') + '>' + tMain('battle.flee') + '</button>' +
      '</div>')) +
      '<div class="feedback" id="feedback" aria-live="polite"></div>' +
      '</div>' +
    '</section>';
    paintPortraits();
    // P27-3：入场演完就摘掉 class（它的选择器比 hero-strike 具体，留着会压住出招动画）
    const hp0 = enterT0 && root.querySelector ? root.querySelector('#portrait.hero-enter') : null;
    if (hp0 && hp0.addEventListener) hp0.addEventListener('animationend', function () { hp0.classList.remove('hero-enter'); hp0.style.animationDelay = ''; }, { once: true });
    paintSpellTimer();
    smoothBar('#player-bar', 'player', hpPct);
    smoothBar('#monster-bar', 'monster', ePct);
  }

  // P15-4 ④：血条平滑 —— 新画出来的血条先摆回上一帧的宽度，强制回流后再设新宽度，CSS transition 才有起点（不再瞬间跳）
  // ---- P43-B：BOSS 三阶段（阶段条 + 破盾题） ----
  function bossPhaseHtml() {
    const b = battle.boss;
    const rage = b.phase >= BOSS_PHASES;
    return '<p class="boss-phase' + (rage ? ' is-rage' : '') + '" id="boss-phase"' + tAttr(rage ? 'battle.bossPhaseRage' : 'battle.bossPhase', { p: b.phase, n: BOSS_PHASES }) + '>' +
      esc(tMain(rage ? 'battle.bossPhaseRage' : 'battle.bossPhase', { p: b.phase, n: BOSS_PHASES })) + '</p>';
  }
  function bossShieldHtml() {
    const sh = battle.boss.shield;
    const q = sh.question || { word: '', options: [] };
    const last = battle.spell.shieldLast;
    const up = battle.spell.phaseUp;
    const note = up ? '<p class="spell-ng"' + tAttr('battle.bossShieldAgain', { p: up.phase }) + '>' + esc(tMain('battle.bossShieldAgain', { p: up.phase })) + '</p>'
      : last && !last.ok ? '<p class="spell-ng">× <b lang="ja">' + esc(last.word) + '</b> ＝ <b lang="ja">' + esc(last.answer) + '</b></p>'
      : last && last.ok ? '<p class="spell-ok">○ <b lang="ja">' + esc(last.word) + '</b> ＝ ' + esc(last.answer) + '</p>' : '';
    return '<div class="shield-panel spell-shield" id="boss-shield">' +
      '<p class="shield-head"' + tAttr('battle.bossShield', { c: sh.correct, n: sh.need }) + '>' + esc(tMain('battle.bossShield', { c: sh.correct, n: sh.need })) + '</p>' +
      '<p class="shield-word" lang="ja">' + esc(q.word) + '</p>' +
      '<p class="shield-ask"' + tAttr('battle.bossShieldAsk') + '>' + esc(tMain('battle.bossShieldAsk')) + '</p>' +
      '<div class="spell-timer"><i id="spell-timer-fill" style="width:100%"></i></div>' +
      '<div class="shield-options">' + (q.options || []).map(function (op, i) {
        return '<button type="button" class="shield-opt" data-shield="' + i + '"' + (busy ? ' disabled' : '') + '>' +
          '<span class="opt-idx">' + (i + 1) + '</span><span class="opt-text" lang="ja">' + esc(op) + '</span></button>';
      }).join('') + '</div>' +
      '<div class="spell-reveal" id="spell-reveal" aria-live="polite">' + note + '</div>' +
    '</div>';
  }
  // 出一道破盾题（没有可出的词 → 盾直接算破，进本体）
  function startShieldTurn() {
    const sh = battle.boss.shield;
    sh.question = buildShieldQuestion(shieldPoolRef, rng);
    if (!sh.question) { sh.up = false; battle.spell.phase = 'attack'; nextSpellRound(battle, spellPoolRef, rng); startSpellTurn(); return; }
    battle.spell.phase = 'shield';
    render();
    armShieldTimer();
  }
  // P45-8：破盾题计时单独拆出来（面板开场演完再起表）
  function armShieldTimer() {
    clearSpellTimer();
    spellDeadline = nowMs() + BOSS_SHIELD_MS;
    const tick = function () {
      spellTimerId = null;
      if (!battle || busy || battle.spell.phase !== 'shield') return;
      if (nowMs() >= spellDeadline) { shieldPick(-1, true); return; }
      spellTimerId = armTimer(tick, 100);
      paintSpellTimer();
    };
    spellTimerId = armTimer(tick, 100);
  }
  // 答破盾题：对 → 下一题 / 盾破进本体；错 / 超时 → 敌人出手（拼错 / 超时那一档），再出下一题
  function shieldPick(i, timeout) {
    if (!battle || busy || battle.done || battle.spell.phase !== 'shield' || !battle.boss.shield.question) return;
    clearSpellTimer();
    const q = battle.boss.shield.question;
    const res = bossShieldAnswer(battle, timeout ? null : q.options[i], { timeout: !!timeout });
    battle.spell.shieldLast = res;
    battle.spell.phaseUp = null;
    cueResult(res);
    if (res.ok) {
      if (res.broken) {
        battle.spell.phase = 'attack';
        battle.spell.last = null;
        nextSpellRound(battle, spellPoolRef, rng);
        startSpellTurn();
        feedbackKey('good', 'battle.bossShieldBroken');
        cue('shieldBreak');      // P45-9（P44 §9-1）：破盾音（原来全工程没人叫）
        bossFx('shield');        // P45-7b ②：闪白 + 碎盾 +「護盾を 破った！」
      } else startShieldTurn();
      return;
    }
    spellMonsterTurn(res.timeout ? 'timeout' : 'miss', null);
  }
  function feedbackKey(kind, k, v) {
    if (typeof host.feedback === 'function') host.feedback(kind, '<p class="verdict"' + tAttr(k, v) + '>' + esc(tMain(k, v)) + '</p>');
  }

  function smoothBar(sel, key, pct) {
    const prev = barPrev[key];
    barPrev[key] = pct;
    const el = root && root.querySelector ? root.querySelector(sel) : null;
    if (!el || !el.style || prev === null || prev === pct) return;
    el.style.width = prev + '%';
    void el.offsetWidth;
    el.style.width = pct + '%';
  }

  // 题干：普通回合 / 发怒 / 记忆（只给汉字题面，不给读音、不给中文）/ 翻牌
  // P10-4：题干走文案表 —— 主行 HTML（词用 <span lang="ja"> 包），中文副行纯文字（spell-ask 的 data-zh）
  function askKey(sp) {
    return { rage: 'battle.askRage', memorize: 'battle.askMemorize', flip: 'battle.askFlip', recall: 'battle.askRecall' }[sp.phase] || 'battle.askAttack';
  }
  // P12-3：提问行里的 {w} 也换成释义（原来是日文词面 —— 纯假名词等于直接给答案）
  function askHtml(sp, t) {
    const w = '「<span lang="' + spellCueLang() + '">' + esc(spellCueOf(t)) + '</span>」';
    const k = askKey(sp);
    let h = tMain(k, { w: w, s: memory.MEMORY_SHOW_MS / 1000 });
    if (sp.phase === 'rage') h = h.replace(/^(おこった！|Enraged!)/, '<b class="rage-tag">$1</b>');
    if (sp.phase === 'recall') {
      const rc = sp.recall || { misses: 0 };
      h += '<span class="memory-miss">' + tMain('battle.missCount', { n: rc.misses, max: memory.MEMORY_MISS_MAX }) + '</span>';
    }
    return h;
  }
  function askAttr(sp, t) { return tAttr(askKey(sp), { w: '「' + spellCueOf(t) + '」', s: memory.MEMORY_SHOW_MS / 1000 }); }

  function tutorialHtml() {
    return '<div class="spell-tutorial" id="spell-tutorial" role="note">' +
      '<p class="tut-title" lang="ja"' + tAttr(SPELL_TUTORIAL_TITLE_KEY) + '>' + esc(tMain(SPELL_TUTORIAL_TITLE_KEY)) + '</p>' +
      SPELL_TUTORIAL_KEYS.map(function (k) { return '<p class="tut-line"' + tAttr(k) + '>' + esc(tMain(k)) + '</p>'; }).join('') +
      '<p class="tut-close"' + tAttr('battle.tutClose') + '>' + tMain('battle.tutClose') + '</p></div>';
  }

  // 已输入区：每个音节一格，剩余空位画虚线框（空位数 = 目标音节数）
  function spellCells(input, need) {
    const n = Math.max(input.length, need, 1);
    let html = '';
    for (let i = 0; i < n; i++) {
      html += i < input.length
        ? '<span class="spell-cell' + (isLongKana(input[i]) ? ' is-long' : '') + '">' + esc(input[i]) + '</span>'   // P19-2：拗音格缩字号
        : '<span class="spell-cell is-empty"></span>';
    }
    return html;
  }

  function paintSpellTimer() {
    const el = root && root.querySelector ? root.querySelector('#spell-timer-fill') : null;
    if (!el || !battle || !battle.spell) return;
    const left = Math.max(0, spellDeadline - nowMs());
    const running = spellTimerId !== null;
    const limit = battle.spell.phase === 'shield' ? BOSS_SHIELD_MS : battle.spell.limitMs;   // P43-B：破盾题 10 秒
    const pct = running ? Math.max(0, Math.min(100, left / limit * 100)) : 100;
    el.style.width = pct + '%';
    // 剩 2 秒变红（样式任务书 验收 2）
    if (el.parentNode && el.parentNode.classList) el.parentNode.classList.toggle('is-warn', running && left <= SPELL_WARN_MS);
  }

  function clearSpellTimer() {
    if (spellTimerId !== null) { clearTimeout(spellTimerId); spellTimerId = null; }
  }

  function armTimer(fn, ms) {
    const id = setTimeout(fn, ms);
    if (id && typeof id.unref === 'function') id.unref();   // node 自测里不拖住进程
    return id;
  }

  function startSpellTimer() {
    clearSpellTimer();
    spellDeadline = nowMs() + battle.spell.limitMs;
    const tick = function () {
      spellTimerId = null;
      if (!battle || !battle.spellMode || busy) return;
      const ph = battle.spell.phase;
      if (ph !== 'attack' && ph !== 'recall') return;       // 记忆期（rage/memorize/flip）不计时
      if (nowMs() >= spellDeadline) { if (ph === 'recall') recallFinish(true); else spellSubmit(true); return; }
      spellTimerId = armTimer(tick, 100);
      paintSpellTimer();
    };
    spellTimerId = armTimer(tick, 100);
  }

  function startSpellTurn() {
    makeTray(battle.spell);
    render();
    startSpellTimer();
  }

  // ---- P4-3b：小怪发怒·记忆翻面（定稿 3.3） ----
  function clearPhaseTimer() {
    if (phaseTimerId !== null) { clearTimeout(phaseTimerId); phaseTimerId = null; }
    phaseNext = null;
  }
  function clearPeekTimer() {
    if (peekTimerId !== null) { clearTimeout(peekTimerId); peekTimerId = null; }
  }
  function schedulePhase(fn, ms) {
    clearPhaseTimer();
    phaseNext = fn;
    phaseTimerId = armTimer(function () { phaseTimerId = null; const f = phaseNext; phaseNext = null; if (f) f(); }, ms);
  }
  function setPhase(ph) {
    battle.spell.phase = ph;
    if (host.emit) host.emit('battle.memory', { phase: ph });   // 表现层（anim / audio）可订阅；没接总线时不发
    render();
  }

  // 发怒 → 记忆 3 秒 → 翻面 → 翻牌（限时只在翻牌期启动）
  function startMemoryTurn(tier) {
    const sp = battle.spell;
    sp.rageDone = (sp.rageDone || []).concat([tier]);
    cue('enrage');   // P22-4：小怪发怒（进记忆翻面回合）
    host.commit({ type: 'rage', tier: tier, threshold: memory.MEMORY_TIERS[tier] });
    clearSpellTimer();
    makeTray(sp);                                   // 出题时排一次序，之后整回合不再打乱
    sp.recall = memory.newRecall(sp.target);
    setPhase('rage');
    schedulePhase(function () {
      if (!battle) return;
      setPhase('memorize');
      schedulePhase(function () {
        if (!battle) return;
        setPhase('flip');
        schedulePhase(function () {
          if (!battle) return;
          setPhase('recall');
          startSpellTimer();
        }, memory.flipDuration(sp.tray.length));
      }, memory.MEMORY_SHOW_MS);
    }, memory.MEMORY_RAGE_MS);
  }

  function recallKey(i) {
    const sp = battle.spell;
    const r = memory.recallPick(sp.recall, sp.tray, i);
    if (r === 'ignored') return;
    if (r === 'done') { recallFinish(false); return; }
    if (r === 'fail') { recallFinish(false); return; }
    render();
    clearPeekTimer();
    peekTimerId = armTimer(function () {
      peekTimerId = null;
      if (!battle || battle.spell.phase !== 'recall' || !battle.spell.recall) return;
      battle.spell.recall.peek = -1;                // 判错的格仍留在 clues 里，保持揭示
      render();
    }, memory.MEMORY_REVEAL_MS);
  }

  function recallFinish(timeout) {
    if (!battle || battle.spell.phase !== 'recall') return;
    clearSpellTimer();
    clearPeekTimer();
    const sylls = battle.spell.target ? battle.spell.target.sylls.length : 0;
    const res = memory.resolveRecall(battle, save(), { timeout: !!timeout });
    cueResult(res);
    weaponAfterHit(res, sylls);
    battle.spell.used = [];
    render();
    const hitFx = res && res.ok ? { dmg: res.damage } : null;
    if (battle.monsterHp <= 0) { if (hitFx) impact('hit', hitFx); finishBattle('win'); return; }
    spellMonsterTurn(strikeKindOf(res), hitFx);
  }

  function nextTurn() {
    // P43-B：BOSS —— 血量跨过本阶段下限 → 进下一阶段（盾重新展开）；盾在 → 出破盾题；不走小怪发怒·记忆翻面
    if (battle.boss) {
      const pc = bossPhaseCheck(battle);
      // P45-9：阶段升级的音 —— 进暴走（最后一阶段）用 bossRage，其余照旧 enrage
      if (pc.advanced) { battle.spell.phaseUp = pc; battle.spell.shieldLast = null; cue(pc.rage ? 'bossRage' : 'enrage'); }
      if (bossShieldUp(battle)) startShieldTurn();
      else { nextSpellRound(battle, spellPoolRef, rng); startSpellTurn(); }
      return pc.advanced ? pc : null;   // P45-7b ③④：演出由 spellMonsterTurn 在受击动画之后放（render 会冲掉先加的 class）
    }
    nextSpellRound(battle, spellPoolRef, rng);
    const tier = memory.isOn(save()) ? memory.rageTier(battle.monsterHp, battle.monsterMaxHp, battle.spell.rageDone) : -1;
    if (tier >= 0) startMemoryTurn(tier);
    else startSpellTurn();
  }

  function spellSubmit(timeout) {
    if (!battle || !battle.spellMode || busy || battle.spell.phase !== 'attack') return;
    enterT0 = 0;   // P27-3：一提交入场就收掉（出招 hero-strike 接手）
    clearSpellTimer();
    const tid = battle.spell.target ? battle.spell.target.id : null;
    const sylls = battle.spell.target ? battle.spell.target.sylls.length : 0;
    const res = resolveSpellAttack(battle, battle.spell.input, save(), { timeout: !!timeout });
    cueResult(res);
    weaponAfterHit(res, sylls);
    // P4-7（第七节 22）：拼对 / 拼错交给 app 记进课程 mastery（验证链优先考拼错过的词）；模式本身不改存档
    if (tid) host.commit({ type: 'spell-result', wordId: tid, ok: !!(res && res.ok) });
    battle.spell.used = [];
    render();
    const hitFx = res && res.ok ? { dmg: res.damage } : null;
    if (battle.monsterHp <= 0) { if (hitFx) impact('hit', hitFx); finishBattle('win'); return; }
    spellMonsterTurn(strikeKindOf(res), hitFx);
  }

  // P19-1（用户 12-16）：拼对 → 'counter'；超时 → 'timeout'（单独一档，比拼错轻）；拼错 → 'miss'。记忆翻面超时同样算超时
  //   原文：spellMonsterTurn(res && res.ok ? 'counter' : 'miss', hitFx) —— 超时按拼错罚
  function strikeKindOf(res) { return res && res.ok ? 'counter' : res && res.timeout ? 'timeout' : 'miss'; }

  // P15 三节：拼对 → 怪物「还击」（1★ 2–5，每星 +1）；拼错 / 超时 → 「拼错惩罚」（1★ 5–15，每星 +5）
  //   三角分布（掷两次取平均）、走注入的 rng；防具每件减它的等级，至少 1（core.enemyStrike）；不要保命，扣到 0 就 0
  //   原文：每回合不论对错都挨同一下固定攻击 enemyAtkFor（= ceil(HP上限/12)，再过 incomingDamage）
  function spellMonsterTurn(kind, hitFx) {
    busy = true;
    render();
    if (hitFx) impact('hit', hitFx);   // P15-4 ①：拼对 → 敌人闪白 + 抖动 + 击退 + 飘伤害数字
    setTimeout(function () {
      if (!battle || battle.done) return;   // P27-4：排着的敌人回合到点时战斗已结束（怪已死 / 已逃）→ 不再出手（面板还要留 900ms，battle 仍在）
      const strike = enemyStrike(kind, battle.star, save(), rng, strikeCtx());   // P45-1：按 HP 上限 × 星级比例 ÷ 本场拼对次数，±20%
      const mul = bossStrikeMul(battle);   // P43-B：BOSS 第 3 阶段暴走 ×1.5
      if (mul !== 1) strike.dmg = Math.max(1, Math.round(strike.dmg * mul));
      // P7：敌人回合先过武器（火枪持续伤 → 铁扇定身 → 护符挡伤害）；持续伤打死 → 直接赢，敌人不出手
      const wt = weaponOnMonsterTurn(battle, strike.dmg, fx);
      if (wt.dead) { busy = false; render(); finishBattle('win'); return; }
      const dmg = wt.dmg;
      battle.lastStrike = Object.assign({}, strike, { dmg: dmg });
      battle.playerHp = Math.max(0, Math.round((battle.playerHp - dmg) * 10) / 10);
      turn += 1;
      // P15-4 ②③：还击 = 主角抖动 + 轻红闪；拼错 = 大数字 + 强红闪（被武器挡掉 / 定住 = 0 伤害，不演）
      const hurt = dmg > 0 ? { dmg: dmg, roll: strike.roll, armor: strike.armor } : null;
      if (battle.playerHp <= 0) { render(); if (hurt) impact(strike.kind, hurt); finishBattle('lose'); return; }
      busy = false;
      const up = nextTurn();
      if (hurt) impact(strike.kind, hurt);
      if (up) bossFx('phase', { phase: up.phase, rage: !!up.rage });   // P45-7b ③④：阶段升级 / 暴走
    }, TURN_DELAY_MS);
  }

  function spellKey(i) {
    if (!battle || !battle.spellMode || busy) return;
    if (battle.spell.phase === 'recall') { recallKey(i); return; }
    if (battle.spell.phase !== 'attack') return;
    const k = (battle.spell.tray || [])[i];
    if (!k) return;
    const used = battle.spell.used || (battle.spell.used = []);
    if (used.indexOf(i) !== -1) return;          // P3-2：每格只能用一次（重复音节本来就给两格）
    battle.spell.input.push(k);
    used.push(i);
    render();
  }

  function spellDelete() {
    if (!battle || !battle.spellMode || busy || battle.spell.phase !== 'attack') return;
    battle.spell.input.pop();
    if (battle.spell.used) battle.spell.used.pop();
    render();
  }

  function flee() {
    if (!battle || battle.kind === 'boss') return;
    finishBattle('flee');
  }

  function onClick(ev) {
    // 教学提示不阻塞：点任意处先关掉提示，这一下点击照常生效
    if (tutorialOpen) { tutorialOpen = false; if (battle) render(); }
    const t = ev.target;
    if (!t || !t.closest) return;
    const sk = t.closest('[data-sk]');
    if (sk) { spellKey(Number(sk.getAttribute('data-sk'))); return; }
    const so = t.closest('[data-shield]');   // P43-B：破盾题选项
    if (so) { shieldPick(Number(so.getAttribute('data-shield')), false); return; }
    if (t.closest('#btn-spell-del')) { spellDelete(); return; }
    if (t.closest('#btn-spell')) { spellSubmit(false); return; }
    if (t.closest('#btn-flee')) { flee(); return; }
  }

  function open(nextBattle, pools) {
    pools = pools || poolsInit;
    battle = nextBattle;
    busy = false; turn = 1;
    barPrev = { player: null, monster: null };
    enterT0 = typeof document !== 'undefined' && typeof Image !== 'undefined' ? Date.now() : 0;   // P27-3：主角入场
    // 与原 open() 相同的公共字段（battle 对象形状不变）
    battle.wordMode = true;
    battle.battleUsed = {};
    battle.shield = shieldInit(1);
    battle.shield.timer = !!(pools && pools.timer);
    // P15：野怪战带星级（battle.star，开战时按 HP 上限掷）；守节小怪只考本节词，不按星级过滤
    const sp = spellPoolFor(save(), pools, battle.stampMob ? 0 : battle.star);
    spellPoolRef = sp;
    battle.spellMode = true;
    battle.spell = newSpellState(sp, rng, { mobile: isMobile() });
    battle.spell.rageDone = [];                         // P4-3b：已触发的发怒档位（0 = 66%，1 = 33%）
    battle.spell.recall = null;
    // P15 二节：杂兵 HP = K(星级) × dmg(2)（K = 3/3/4/4/5）；没星级的战斗（旧调用）仍按档位
    //   原文：开局怪血一律按档位 monsterHpForTier（tierK × dmg(2) × SPELL_HITS = 普通 9 次）
    const givenHp = battle.monsterHp;
    battle.monsterHp = battle.star ? monsterHpForStar(save(), battleSubOf(battle), battle.star) : monsterHpForTier(save(), battleSubOf(battle), battle.tier || 'normal');
    // P43-B：BOSS 的本体 HP 由 app 按 core.bossHpFor 算好放在 battle.bossHp（8 次拼对）；没给 → 用开战给的 monsterHp
    if (battle.kind === 'boss') battle.monsterHp = battle.bossHp > 0 ? battle.bossHp : givenHp > 0 ? givenHp : monsterHpForTier(save(), battleSubOf(battle), 'boss');
    battle.monsterMaxHp = battle.monsterHp;
    // P7：装备的武器（pools.weapon = weapons.json 的一条；没装备 = null）。护符在这里就挂上盾并触发 fx
    battle.weapon = weaponBattleState(pools && pools.weapon, battle, fx);
    // P4-7 A10（用户 2026-12-04 定）：战斗内不再弹教学（打断节奏、第一句直接给答案）——
    //   教学移交开场动画的游戏介绍 + 大祭司黑板；菜单「遊び方」仍可重看；save.seenSpellTutorial 字段保留兼容旧档
    tutorialOpen = false;
    // P43-B：BOSS 三阶段 —— 开场先破盾
    if (battle.kind === 'boss') {
      shieldPoolRef = pools && Array.isArray(pools.shieldPool) ? pools.shieldPool : [];
      bossFightInit(battle);
      battle.spell.phaseUp = null;
      battle.spell.shieldLast = null;
      startShieldTurn();
      if (battle.bossIntroPanel && !battle.bossIntroDone) panelIntro();
      return battle;
    }
    battle.boss = null;
    startSpellTurn();
    return battle;
  }

  // P45-8：面板开场 —— 破盾题先摆出来但不计时、不可点；0.9s 后放开、起表、标 bossIntroDone
  function panelIntro() {
    clearSpellTimer();
    busy = true;
    bossIntroOn = true;
    render();
    cue('bossIntro');
    bossFx('enter', { name: enemyName() });
    const b0 = battle;
    armTimer(function () {
      bossIntroOn = false;
      if (!battle || battle !== b0 || battle.done) return;
      busy = false;
      battle.bossIntroDone = true;
      render();
      if (battle.spell.phase === 'shield') armShieldTimer();
    }, BOSS_PANEL_INTRO_MS);
  }

  function stop() { clearSpellTimer(); clearPhaseTimer(); clearPeekTimer(); }

  function close() {
    barPrev = { player: null, monster: null };
    clearSpellTimer();
    clearPhaseTimer();
    clearPeekTimer();
    tutorialOpen = false;
    bossIntroOn = false;
    battle = null;
  }

  return {
    kind: 'spell',
    open: open,
    render: function (r) { if (r) root = r; render(); },
    onInput: onClick,
    isOpen: function () { return !!battle; },
    stop: stop,
    close: close,
    get result() { return battle ? (battle.result || null) : null; },
    flee: flee,
    // P3：拼词调试/自测钩子
    spellKey: function (i) { spellKey(i); },
    spellType: function (syll) {
      if (!battle || !battle.spellMode || busy || battle.spell.phase !== 'attack') return false;
      battle.spell.input.push(String(syll));
      (battle.spell.used || (battle.spell.used = [])).push(-1);   // 不占托盘格
      render(); return true;
    },
    spellSubmit: function () { spellSubmit(false); },
    get spell() { return battle && battle.spell ? battle.spell : null; },
    // P4-3b：自测 / 调试钩子 —— 立刻走完当前阶段（发怒 → 记忆 → 翻面 → 翻牌）；计时器是否在跑；教学是否显示
    memorySkip: function () {
      if (phaseTimerId === null || !phaseNext) return false;
      const f = phaseNext; clearPhaseTimer(); f(); return true;
    },
    get timerRunning() { return spellTimerId !== null; },
    get tutorialOpen() { return tutorialOpen; }
  };
}
