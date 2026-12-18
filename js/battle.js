// teisan · battle（P4-3：只剩接线 —— 选模式、画立绘、结算收尾、把模式的「改存档」指令转给 app）
// 规则：mode/spell.js（野怪拼词 + P4-3b 记忆翻面）/ mode/card.js（Boss 本体 + 点词卡回退）。
// 耐久（rule/durability）P4-3b 起退出流程（X-17 = C）：模块实现保留，战斗不再调用。
import { playerStats, battleSubOf, tMain, tAttr, STAGE_BGS, stageBgSrc } from './core.js';
import { drawPortrait } from './portrait.js';
import { drawMonster, MONSTERS } from './monsters.js';
import { drawBoss, BOSS_ART } from './boss-art.js';
import { createBattle, modeOf } from './mode/index.js';
import { createBattleFx, replay } from './battle-fx.js';
import { hit as sfxHit } from './audio/sfx.js';

const END_DELAY_MS = 900;
const ENEMY_ART_PX = 144;            // P13-6：小怪全身图画布（与 Boss 立绘同尺寸）
const ENEMY_IMG_CACHE = new Map();
// P15-3：主角在战斗里用「立绘」（384×384 透明底），不是 48px 像素小人；加载失败 → 回退 drawPortrait
// P16-3（用户：带翅膀那个）：原 hero_battle_full.png（战姿）→ hero_ult_full.png（大招·光翼拿斧）
// P22-1 起战斗里画的是背影帧（HERO_BACK）；这张仍是对话立绘「battle」形态的同源图（talk-portrait 对它）
export const HERO_STANDEE_SRC = 'assets/portraits/hero_ult_full.png';
// P22-1 打斗动画：主角背影 —— 用户只给了举斧 / 挥斧两张，没有静止帧 → 平时站姿也用举斧（任务书「先按现有 2 张做」）
export const HERO_BACK = { raise: 'assets/portraits/hero_back_raise.png', swing: 'assets/portraits/hero_back_swing.png' };
export const HERO_BACK_W = 192, HERO_BACK_H = 312;   // 画布 = 原图 465×756 的比例（高 312 时举斧正好 192 宽）
// 出招时序（ms）：举斧 → 冲（CSS hero-strike 位移）→ HERO_SWING_AT 换挥斧 + 刀气波 + 敌人这时才受击 → HERO_STRIKE_MS 闪回原位换回举斧
//   整段要在还击（mode/spell TURN_DELAY_MS 600）重画面板之前演完
export const HERO_SWING_AT = 230;
export const HERO_STRIKE_MS = 520;
// P15-3「立绘方向翻正」：主角在左、怪在右 → 怪要面朝左。这几张原图面朝右（逐张看过 32 张：其余朝左或正面）→ 画时水平翻转
export const ENEMY_FACES_RIGHT = ['m09', 'm12', 'm14', 'm24'];

export function createBattleUI(opts) {
  const root = opts.root;
  const rng = opts.rng || Math.random;
  const onFinish = opts.onFinish || function () {};
  let battle = null;
  let mode = null;           // 当前战斗模式实例（mode/index.createBattle 的返回值）
  let heroFrame = 'raise';   // P22-1：当前主角帧（面板重画时按它画）
  // P22-1：背景（每张 ~800KB）和背影两帧开局后稍等就预载 —— 第一场战斗不再先出空框 / 像素小人
  if (typeof Image !== 'undefined' && typeof document !== 'undefined') {
    setTimeout(function () {
      [HERO_BACK.raise, HERO_BACK.swing].concat(STAGE_BGS.map(function (id) { return stageBgSrc({ subId: id }); })).forEach(heroImg);
    }, 1500);
  }
  let strikeUntil = 0;       // P22-1：这个时刻之前敌人的受击 / 死亡要等挥斧落下

  function isOpen() { return !!battle; }
  function save() { return opts.getSave ? opts.getSave() : null; }
  // P15 九节：血条上限与 heroHpMax 同源（原文 playerStats(save()) = 100 + 词数×2 …，和战斗实际 HP 上限两套并存）
  function stats() { return playerStats(save(), battle ? battleSubOf(battle) : null); }

  function enemyName() {
    if (battle.kind === 'boss') {
      const art = BOSS_ART[battle.bossSprite];
      const jp = (art && art.name) || '';
      return battle.monsterName ? (jp ? jp + '（' + battle.monsterName + '）' : battle.monsterName) : jp;
    }
    if (battle.cardName) return battle.cardName;   // P4-6：卡关卡的小怪显示卡名（ザコ機-01 …）
    const m = MONSTERS[battle.monsterId];
    if (m && m.nameJp) return m.nameJp + '（' + m.nameZh + '）';
    return battle.monsterName || '';
  }
  function paintPortraits() {
    const p = root && root.querySelector ? root.querySelector('#portrait') : null;
    if (p && typeof p.getContext === 'function') {
      if (typeof Image !== 'undefined') drawHeroStandee(p, battle);
      else drawPortrait(p, 3);
    }
    const cv = root && root.querySelector ? root.querySelector('#enemy') : null;
    if (cv && typeof cv.getContext === 'function') {
      if (battle.kind === 'boss' && battle.bossSprite) drawBoss(cv, battle.bossSprite, 3);
      else if (battle.enemyImg && typeof Image !== 'undefined') drawEnemyArt(cv, battle);   // P13-6：小怪 = 卡片立绘 mXX 的全身图
      else drawMonster(cv, battle.monsterId, 4);
    }
  }
  // P13-6：卡片 ID ↔ 小怪 ID 对齐 —— 野怪战画它那张卡的全身图（assets/enemies/…png，按比例放进 144×144、底对齐）；
  //   图加载失败 → 回退程序化造型（drawMonster），不白屏。同一张图只建一次 Image
  // P22-1：主角 = 背影帧（举斧 / 挥斧），按比例放进 192×312、底边对齐；原 hero_ult_full 正面立绘画进 192×192
  function heroImg(src) {
    let img = ENEMY_IMG_CACHE.get(src);
    if (!img) { img = new Image(); img.decoding = 'async'; img.src = src; ENEMY_IMG_CACHE.set(src, img); }
    return img;
  }
  function drawHeroStandee(cv, b) {
    const img = heroImg(HERO_BACK[heroFrame] || HERO_BACK.raise);
    if (heroFrame === 'raise') heroImg(HERO_BACK.swing);   // 预载挥斧帧（出招时不闪白）
    const paint = function () {
      if (battle !== b) return;
      if (!img.naturalWidth) { drawPortrait(cv, 3); return; }
      cv.width = HERO_BACK_W; cv.height = HERO_BACK_H;
      const ctx = cv.getContext('2d');
      ctx.clearRect(0, 0, cv.width, cv.height);
      ctx.imageSmoothingEnabled = true;
      const k = Math.min(cv.width / img.naturalWidth, cv.height / img.naturalHeight);
      const w = img.naturalWidth * k, h = img.naturalHeight * k;
      ctx.drawImage(img, (cv.width - w) / 2, cv.height - h, w, h);
    };
    if (img.complete) paint();
    else { drawPortrait(cv, 3); if (typeof img.addEventListener === 'function') img.addEventListener('load', paint, { once: true }); }
  }
  // P22-1 出招：举斧 → 冲 → 挥斧 + 刀气波 → 闪回。没有真 DOM（node 自测）→ 返回 false，命中效果照旧立刻演
  function heroStrike() {
    const cv = root && root.querySelector ? root.querySelector('#portrait') : null;
    const frame = root && root.querySelector ? root.querySelector('.battle-frame') : null;
    if (!cv || !frame || typeof Image === 'undefined' || typeof document === 'undefined' || !cv.classList) return false;
    const b = battle;
    replay(cv, 'hero-strike');
    setTimeout(function () {
      if (battle !== b) return;
      heroFrame = 'swing';
      const now = root.querySelector('#portrait');
      if (now) drawHeroStandee(now, b);
      const f = root.querySelector('.battle-frame');
      if (f) { const wave = document.createElement('i'); wave.className = 'slash-wave'; f.appendChild(wave); setTimeout(function () { wave.remove(); }, 360); }
    }, HERO_SWING_AT);
    setTimeout(function () {
      heroFrame = 'raise';
      if (battle !== b) return;
      const now = root.querySelector('#portrait');
      if (now) drawHeroStandee(now, b);
    }, HERO_STRIKE_MS);
    return true;
  }
  function drawEnemyArt(cv, b) {
    const src = b.enemyImg;
    let img = ENEMY_IMG_CACHE.get(src);
    if (!img) { img = new Image(); img.decoding = 'async'; img.src = src; ENEMY_IMG_CACHE.set(src, img); }
    const paint = function () {
      if (battle !== b) return;                         // 战斗已换 / 已关
      if (!img.naturalWidth) { drawMonster(cv, b.monsterId, 4); return; }
      cv.width = ENEMY_ART_PX; cv.height = ENEMY_ART_PX;
      if (cv.classList) cv.classList.add('is-art');
      const ctx = cv.getContext('2d');
      ctx.clearRect(0, 0, cv.width, cv.height);
      ctx.imageSmoothingEnabled = true;
      const k = Math.min(cv.width / img.naturalWidth, cv.height / img.naturalHeight);
      const w = img.naturalWidth * k, h = img.naturalHeight * k;
      const flip = ENEMY_FACES_RIGHT.indexOf(b.cardMonster || b.enemyArt) !== -1;   // P15-3：面朝右的原图翻过来面朝主角（P16.5-1 守节小怪用 enemyArt）
      ctx.save();
      if (flip) { ctx.translate(cv.width, 0); ctx.scale(-1, 1); }
      ctx.drawImage(img, (cv.width - w) / 2, cv.height - h, w, h);
      ctx.restore();
    };
    if (img.complete) paint();
    else if (typeof img.addEventListener === 'function') { img.addEventListener('load', paint, { once: true }); img.addEventListener('error', function () { if (battle === b) drawMonster(cv, b.monsterId, 4); }, { once: true }); }
  }

  function feedback(kind, html) {
    const el = root && root.querySelector ? root.querySelector('#feedback') : null;
    if (!el) return;
    el.className = 'feedback ' + kind;
    el.innerHTML = html;
  }

  // 模式只发指令、不碰存档：这里转给 app 层（opts.onWord / onTutorialSeen / onRage）执行
  function commit(cmd) {
    if (!cmd) return;
    if (cmd.type === 'word' && opts.onWord) opts.onWord(cmd.wordId);
    if (cmd.type === 'tutorial-seen' && opts.onTutorialSeen) opts.onTutorialSeen();
    if (cmd.type === 'rage' && opts.onRage) opts.onRage(cmd.tier, cmd.threshold);
    if (cmd.type === 'spell-result' && opts.onSpellResult) opts.onSpellResult(cmd.wordId, cmd.ok);   // P4-7：mastery
  }

  // 表现层事件（anim / audio 订阅）：app 传入 bus 才发
  function emit(type, payload) {
    if (opts.bus && typeof opts.bus.emit === 'function') opts.bus.emit(type, payload);
  }

  // ★ P7 战斗动画钩子 host.fx(type, payload) —— 所有武器效果【触发时】都调用这一个函数（约定见 rule/weapons.js 头注释）：
  //   type = 'combo' | 'stun' | 'forgive' | 'dot'；payload 一定带 weapon（武器 id）与 at（时机）。
  //   P5-3 做战斗动画时只填这里（或由 app 传 opts.fx），战斗逻辑（rule/weapons.js、mode/spell.js）一行都不用改。
  //   现在：没传 opts.fx → 只 console 一次（同时照常发 bus 事件 battle.fx，没接总线就不发）。
  // P15-4 ⑦：host.fx 不再是空实现 —— 默认交给 battle-fx.js 画（飘字「れんげき！/ スタン！/ ガード！/ もえる！」+ 击退 / 护盾闪）；
  //   app 传了 opts.fx 就用 app 的（测试 / 实验页可替换）
  const bfx = createBattleFx(function () { return root; }, function () { if (battle) paintPortraits(); });
  function fx(type, payload) {
    emit('battle.fx', { type: type, payload: payload });
    if (typeof opts.fx === 'function') { opts.fx(type, payload); return; }
    bfx.weapon(type, payload);
  }
  // P15-4 ①②③⑥：拼词战的命中 / 还击 / 拼错 —— 模式层在 render 之后调 host.impact（battle-fx.js 画 + 出声），同时发 bus 事件
  // P22-1：拼对（hit）先演主角出招，挥斧落下（HERO_SWING_AT）时敌人才闪白 / 击退 / 飘字
  function impact(type, data) {
    emit('battle.impact', { type: type, data: data });
    if (type === 'hit' && heroStrike()) {
      strikeUntil = Date.now() + HERO_SWING_AT;
      setTimeout(function () { bfx.impact(type, data); }, HERO_SWING_AT);
      return;
    }
    bfx.impact(type, data);
  }

  const host = {
    root: root, rng: rng, save: save, stats: stats, enemyName: enemyName,
    paintPortraits: paintPortraits, feedback: feedback, commit: commit, emit: emit, fx: fx, impact: impact,
    cue: function (name) { return sfxHit(name); },   // P22-4：模式层报「拼对 / 拼错 / 超时 / 发怒」的那一刻出声（音色在 audio/sfx.js）
    finish: function (result) { finishBattle(result); },
    rules: {}
  };

  function finishBattle(result) {
    if (mode) mode.stop();
    battle.battleUsed = {};
    battle.result = result;
    battle.done = true;
    // P15-4 ⑤⑥：敌人淡出碎裂 + 击杀音效（面板 900ms 后才收，动画看得完）；P22-1：最后一刀还在挥 → 等挥斧落下再碎
    if (result === 'win' || result === 'lose') sfxHit(result === 'win' ? 'victory' : 'defeat');   // P22-4：胜利 / 失败
    if (result === 'win') { const wait = strikeUntil - Date.now(); if (wait > 0) setTimeout(function () { bfx.kill(); }, wait); else bfx.kill(); }
    const vk = result === 'win' ? 'battle.win' : result === 'lose' ? 'battle.lose' : 'battle.fledShort';   // P10-4
    feedback(result === 'win' ? 'good' : 'bad', '<p class="verdict"' + tAttr(vk) + '>' + tMain(vk) + '</p>');
    if (result === 'win' || result === 'lose') {
      try {
        const box = document.createElement('div');
        box.className = 'battle-result';
        const dk = result === 'win' ? 'battle.winDetail' : 'battle.loseDetail';
        const dv = { coins: battle.rewardCoins || 0 };
        box.innerHTML = '<p class="end-title"' + tAttr(vk) + '>' + tMain(vk) + '</p>' +
          '<p class="detail"' + tAttr(dk, dv) + '>' + tMain(dk, dv) + '</p>' +
          '<button type="button" class="btn btn-primary"' + tAttr('battle.continue') + '>' + tMain('battle.continue') + '</button>';
        document.body.appendChild(box);
        box.querySelector('button').addEventListener('click', function () { box.remove(); });
        setTimeout(function () { try { box.remove(); } catch (e) {} }, 6000);
      } catch (e) {}
    }
    setTimeout(function () {
      const done = battle;
      battle = null;
      if (mode) { mode.close(); mode = null; }
      if (root) {
        root.innerHTML = '';
        root.hidden = true;
        if (root.removeEventListener) root.removeEventListener('click', onClick);
      }
      onFinish(done);
    }, END_DELAY_MS);
  }

  function onClick(ev) {
    if (mode) mode.onInput(ev);
  }

  function open(nextBattle, pools) {
    battle = nextBattle;
    heroFrame = 'raise'; strikeUntil = 0;
    if (mode) mode.close();
    // 模式由 mode/index 决定（野怪 → spell；Boss / 无已学词 → card）—— 接线层与 app 都不再分支
    mode = createBattle(modeOf(battle, save(), pools), pools, host);
    battle.battleUsed = {};
    if (root) { root.hidden = false; if (root.addEventListener) root.addEventListener('click', onClick); }
    return mode.open(battle, pools);
  }

  function close() {
    if (mode) { mode.close(); mode = null; }
    battle = null;
    if (root) {
      root.innerHTML = '';
      root.hidden = true;
      if (root.removeEventListener) root.removeEventListener('click', onClick);
    }
  }

  function call(name) {
    return function () { if (mode && typeof mode[name] === 'function') return mode[name].apply(null, arguments); };
  }

  return {
    open: open,
    close: close,
    isOpen: isOpen,
    attack: call('attack'),
    defend: call('defend'),
    swap: call('swap'),
    flee: call('flee'),
    choose: call('choose'),
    get battle() { return battle; },
    get mode() { return mode ? mode.kind : null; },
    get hand() { return mode && mode.hand ? mode.hand : []; },
    refresh: function () { if (mode) mode.render(); },
    renderPattern: function (idOrTpl) { return mode && mode.renderPattern ? mode.renderPattern(idOrTpl) : ''; },
    debugTpl: function () { return mode && mode.debugTpl ? mode.debugTpl() : null; },
    get picked() { return mode && mode.picked ? mode.picked : []; },
    // P3：拼词调试/自测钩子（转发给 spell 模式）
    spellKey: call('spellKey'),
    spellType: function (syll) { return mode && mode.spellType ? mode.spellType(syll) : false; },
    spellSubmit: call('spellSubmit'),
    get spell() { return mode && mode.kind === 'spell' ? mode.spell : null; },
    // P4-3b：记忆翻面 / 教学提示的自测钩子（转发给 spell 模式）
    memorySkip: function () { return mode && mode.memorySkip ? mode.memorySkip() : false; },
    get timerRunning() { return !!(mode && mode.timerRunning); },
    get tutorialOpen() { return !!(mode && mode.tutorialOpen); }
  };
}
