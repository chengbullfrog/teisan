// teisan · battle（P4-3：只剩接线 —— 选模式、画立绘、结算收尾、把模式的「改存档」指令转给 app）
// 规则：mode/spell.js（野怪拼词 + P4-3b 记忆翻面）/ mode/card.js（Boss 本体 + 点词卡回退）。
// 耐久（rule/durability）P4-3b 起退出流程（X-17 = C）：模块实现保留，战斗不再调用。
import { playerStats, battleSubOf, tMain, tAttr, allStageBgSrcs, pickBgKey, BOSS_PHASES } from './core.js';
import { drawPortrait } from './portrait.js';
import { drawMonster, MONSTERS } from './monsters.js';
import { drawBoss, BOSS_ART } from './boss-art.js';
import { createBattle, modeOf } from './mode/index.js';
import { createBattleFx } from './battle-fx.js';
import { createHeroStandee, HERO_SWING_AT } from './battle-hero.js';
import { hit as sfxHit } from './audio/sfx.js';

const END_DELAY_MS = 900;
const ENEMY_ART_PX = 144;            // P13-6：小怪全身图画布（与 Boss 立绘同尺寸）
const ENEMY_IMG_CACHE = new Map();
// P15-3：主角在战斗里用「立绘」（384×384 透明底），不是 48px 像素小人；加载失败 → 回退 drawPortrait
// P16-3（用户：带翅膀那个）：原 hero_battle_full.png（战姿）→ hero_ult_full.png（大招·光翼拿斧）
// P22-1 起战斗里画的是背影帧（HERO_BACK）；这张仍是对话立绘「battle」形态的同源图（talk-portrait 对它）
export const HERO_STANDEE_SRC = 'assets/portraits/hero_ult_full.png';
// P22-1 / P28 主角背影帧（待机半身 + 出招三帧）的常量与画法在 battle-hero.js（battle.js < 300 行）；这里照旧导出，老断言 / 调用方不用改
export { HERO_BACK, HERO_BACK_W, HERO_BACK_H, HERO_IDLE_CROP, HERO_SWING_AT, HERO_RECOVER_AT, HERO_STRIKE_MS } from './battle-hero.js';
// P15-3「立绘方向翻正」：主角在左、怪在右 → 怪要面朝左。这几张原图面朝右（逐张看过 32 张：其余朝左或正面）→ 画时水平翻转
// P30（用户 12-20 两批名单，甜心查证）：再加 19 个 → 共 23 个
export const ENEMY_FACES_RIGHT = ['m04', 'm09', 'm12', 'm13', 'm14', 'm17', 'm20', 'm22', 'm23', 'm24', 'm26',
  'm32', 'm36', 'm37', 'm43', 'm47', 'm69', 'm75', 'm79', 'm80', 'm87', 'm90', 'm91'];

export function createBattleUI(opts) {
  const root = opts.root;
  const rng = opts.rng || Math.random;
  const onFinish = opts.onFinish || function () {};
  let battle = null;
  let mode = null;           // 当前战斗模式实例（mode/index.createBattle 的返回值）
  // P22-1 / P28：主角背影（半身待机 + 三帧出招）—— battle-hero.js；图和敌人立绘共用一个缓存
  const hero = createHeroStandee({ root: root, getBattle: function () { return battle; }, img: heroImg, fallback: function (cv) { drawPortrait(cv, 3); } });
  // P22-1：背景（每张 ~800KB）和背影两帧开局后稍等就预载 —— 第一场战斗不再先出空框 / 像素小人
  if (typeof Image !== 'undefined' && typeof document !== 'undefined') {
    setTimeout(function () {
      if (typeof Image === 'undefined') return;   // node 自测：假 Image 在测完就撤掉了
      hero.srcs().concat(allStageBgSrcs()).forEach(heroImg);   // P31：每关的全部背景都预载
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
  // P45-7b ④：暴走 → 在 Boss 像素上盖一层红（source-atop，只染有像素的地方；像素风不用 CSS filter / 模糊阴影）
  function rageTint(cv) {
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    ctx.save();
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillStyle = 'rgba(255, 40, 50, .32)';
    ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.restore();
  }
  function paintPortraits() {
    const p = root && root.querySelector ? root.querySelector('#portrait') : null;
    if (p && typeof p.getContext === 'function') {
      if (typeof Image !== 'undefined') hero.draw(p, battle);
      else drawPortrait(p, 3);
    }
    const cv = root && root.querySelector ? root.querySelector('#enemy') : null;
    if (cv && typeof cv.getContext === 'function') {
      if (battle.kind === 'boss' && battle.bossSprite) { drawBoss(cv, battle.bossSprite, 3); if (battle.boss && battle.boss.phase >= BOSS_PHASES) rageTint(cv); }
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
    if (type === 'hit' && hero.strike()) {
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
    bossFx: function (type, data) { emit('battle.bossFx', { type: type, data: data }); return bfx.boss(type, data); },   // P45-7b / P45-8：Boss 开场 / 破盾 / 阶段升级（battle-fx.js 画）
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
    // P45-7b / P45-9：打赢 Boss → 慢一拍：闪白 → 缩小淡出 →「…を たおした！」横幅 + sfx bossDown（不走小怪的碎裂 kill）
    const bossWin = result === 'win' && battle.kind === 'boss';
    const down = bossWin ? function () { sfxHit('bossDown'); bfx.boss('win', { name: enemyName() }); } : function () { bfx.kill(); };
    if (result === 'win') { const wait = strikeUntil - Date.now(); if (wait > 0) setTimeout(down, wait); else down(); }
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
    if (!battle.bgKey) battle.bgKey = pickBgKey(battle.subId, rng);   // P31：背景开战时随机定一次（之后每回合重画都用它，不闪）
    hero.reset(); strikeUntil = 0;   // P28：开战 = 半身待机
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
