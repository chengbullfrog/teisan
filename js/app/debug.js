// teisan · app/debug（P4-3）：只读调试钩子（window.__dbg / window.__teisan），给 E2E 与自测用，不改变任何行为。
import { SHIELD_LAYERS, bossesOf, findPath, heartsOf, isWalkable, learnedOf, stampOccupants, templatesForSave } from '../core.js';
import { maxPlayerHp, showNote } from '../view/panels/hud.js';
import { bagState } from '../view/panels/bag.js';
import { startBossBattle, startEncounterBattle } from './battle-flow.js';
import { SUB_COLS, SUB_ROWS, art } from './state.js';

// P26-3（2026-12-18 公开发布）：调试钩子只在本地（localhost / 127.0.0.1）或网址带 ?dev=1 时装 —— 线上玩家 F12 拿不到 __teisan.fightBoss 等
//   loc 缺省（node 沙箱 / 没有 location）→ 装（selftest 直接读钩子）
export function devHookOn(loc) {
  if (!loc) return true;
  return /^(localhost|127\.0\.0\.1)$/.test(String(loc.hostname || '')) || /[?&]dev=1\b/.test(String(loc.search || ''));
}

export function installHook() {
  // 只读调试钩子（给 SRE 的 E2E 用），不改变任何行为、不含测试分支
  window.__dbg = function () {
    return {
      sub: art.sub && art.sub.id,
      x: art.player && art.player.x,
      y: art.player && art.player.y,
      intro: art.intro === true,                     // P8 T2：开场演出正在播（E2E 读）
      rain: !!art.rain,                              // P11-3 T10：假名雨开着没有
      rainHearts: art.rain ? art.rain.hearts : null,                   // P12-1 T16：漏接要接的假名 → 心 -1
      rainNeed: art.rain && art.rain.target ? (art.rain.target.sylls[art.rain.filled.length] || '') : '',   // A-1：画面上不再写假名，T10 从这里读「现在要接哪个」
      panel: art.panelOpen || null,                  // P11-3 T10：关掉后必须是 null
      shopKind: art.panelOpen === 'shop' ? (art.shopKind || 'cards') : null,   // P11-7：同一个面板是黑市（cards）还是道具屋（items）
      items: art.save && art.save.items ? Object.assign({}, art.save.items) : {},   // P11-7：背包道具 { id: 个数 }
      clues: art.save && art.save.clues ? JSON.parse(JSON.stringify(art.save.clues)) : null,   // P12-8：听过的线索 / 见过的先生
      coins: art.save ? art.save.coins : null,       // P13-4：存档里的金币（周目清零后 = 0）
      cards: art.save && art.save.cards ? JSON.parse(JSON.stringify(art.save.cards)) : null,   // P13-4：卡片 / 图鉴（周目后不动）
      shelf: art.save && art.save.cardShelf ? JSON.parse(JSON.stringify(art.save.cardShelf)) : null,   // P14-4：黑市货架
      cycle: art.save && art.save.cycle ? JSON.parse(JSON.stringify(art.save.cycle)) : null,   // P13-4：周目记录 { n, bosses }
      battle: art.battleUI && art.battleUI.isOpen() ? { cardMonster: (art.battleUI.battle && art.battleUI.battle.cardMonster) || null } : null,   // P13-6
      hint: art.hint ? { kind: art.hint.kind || 'vending', x: art.hint.x, y: art.hint.y } : null,   // P8 T4：贩卖机「E」提示（相邻才有）
      // P9-1：学习贯通（E2E T5 读）—— 背包词卡数 / 已学词数 / 守节位上是小怪还是石碑
      words: art.save && Array.isArray(art.save.words) ? art.save.words.length : 0,
      learned: art.save ? learnedOf(art.save).words.length : 0,
      stamps: art.sub && art.save ? stampOccupants(art.sub, art.save).map(function (o) { return { id: o.mob.id, kind: o.kind, x: o.x, y: o.y }; }) : [],
      moving: !!art.anim || (Array.isArray(art.steps) && art.steps.length > 0),
      exits: (art.sub && art.sub.exits) ? art.sub.exits.length : -1,
      exitList: (art.sub && art.sub.exits) ? art.sub.exits.map(function(e){ return e.at.x + ',' + e.at.y + '->' + e.to.sub; }) : []
    };
  };
  window.__teisan = {
    // P3 调试入口：直接开一场小怪战（跳过遇敌掷骰），供 E2E 验收拼词攻击
    //   P13-6：fightWild('m07') = 指定打立绘 m07 这只（battle-lab.html 用）
    fightWild: function (artId) {
      if (!art.sub || !art.sub.encounter || !art.battleUI || art.battleUI.isOpen()) return false;
      Promise.resolve(startEncounterBattle(typeof artId === 'string' && artId ? { art: artId } : null)).catch(function (e) { console.error(e); });
      return true;
    },
    // P3：读拼词状态 / 输入音节 / 提交（只转发给 battle.js，不改规则）
    get spell() { return art.battleUI ? art.battleUI.spell : null; },
    spellType: function (syll) { return art.battleUI ? art.battleUI.spellType(syll) : false; },
    spellSubmit: function () { if (art.battleUI) art.battleUI.spellSubmit(); },
    // 调试入口：直接打第 n 个 Boss（跳过行走与门槛），不影响存档与资源
    fightBoss: function (indexOrId) {
      if (!art.sub) return false;
      const list = bossesOf(art.sub);
      let boss = null;
      if (typeof indexOrId === 'string') boss = list.filter(function (b) { return b.id === indexOrId; })[0] || null;
      else {
        const i = Math.max(1, Math.floor(Number(indexOrId) || 1));
        boss = list[i - 1] || null;
      }
      if (!boss) { showNote('debug.noBoss'); return false; }
      Promise.resolve(startBossBattle(boss)).catch(function (e) { console.error(e); });
      return true;
    },
    // 调试：读取当前破盾题答案（仅验收用）
    get shieldAnswer() {
      const bt = art.battleUI && art.battleUI.battle;
      return bt && bt.shield && bt.shield.question ? bt.shield.question.answer : null;
    },
    // 调试钩子：直接设置 Boss 血量/阶段（供 E2E 与自测使用）
    debugBoss: function (hp, phase) {
      const bt = art.battleUI && art.battleUI.battle;
      if (!bt) return false;
      if (typeof hp === 'number') { bt.monsterHp = hp; bt.monsterMaxHp = bt.monsterMaxHp || hp; }
      // P43-B：拼词 BOSS（bt.boss）—— phase = 第几阶段（1~3），盾直接算破、进本体拼词（测试跳过破盾题）
      if (bt.boss && typeof phase === 'number') {
        bt.boss.phase = Math.max(1, Math.min(3, phase));
        bt.boss.shield = { correct: 3, need: 3, question: null, up: false };
        if (bt.spell) bt.spell.phase = 'attack';
        if (art.battleUI.refresh) art.battleUI.refresh();
        return true;
      }
      if (typeof phase === 'number') {
        bt.phase = phase;
        bt.shield = { left: phase === 1 ? SHIELD_LAYERS : 0, correct: phase === 1 ? 0 : 3,
          round: bt.shield ? bt.shield.round : 1, question: null, timer: false };
        if (phase === 2) {
          const tl = templatesForSave(art.templates, art.save);
          bt.__tpl = tl.length ? tl[0].id : null;
        }
      }
      if (art.battleUI.refresh) art.battleUI.refresh();
      return true;
    },
    debugTpl: function () {
      return (art.battleUI && art.battleUI.debugTpl) ? art.battleUI.debugTpl() : null;
    },
    play: function (idxList) {
      if (!art.battleUI || !art.battleUI.isOpen()) return false;
      // P43-B：BOSS 也走拼词 —— 拼词模式下 play() = 把当前目标拼对并攻击（idxList 只对点词卡有用）
      if (art.battleUI.mode === 'spell') {
        const sp = art.battleUI.spell;
        if (!sp || !sp.target) return false;
        sp.target.sylls.forEach(function (k) { art.battleUI.spellType(k); });
        art.battleUI.spellSubmit();
        return true;
      }
      (idxList || []).forEach(function (i) { art.battleUI.choose(i); });
      art.battleUI.attack();
      return true;
    },
    get state() {
      return {
        levelId: art.level ? art.level.id : null,
        subId: art.sub ? art.sub.id : null,
        x: art.player.x,
        y: art.player.y,
        dir: art.player.dir,
        coins: art.coins,
        hp: art.save ? art.save.hp : null,
        hearts: heartsOf(art.save ? art.save.hp : null, maxPlayerHp()),
        defeated: art.save ? art.save.defeated.slice() : [],
        words: art.save ? art.save.words.slice() : [],
        keys: art.save && Array.isArray(art.save.keys) ? art.save.keys.slice() : [],
        templates: art.templates && Array.isArray(art.templates.templates) ? art.templates.templates.length : -1,
        learned: art.save && art.save.learned ? { words: art.save.learned.words.slice(), grammar: art.save.learned.grammar.slice() } : { words: [], grammar: [] },
        wordDurability: art.save && art.save.wordDurability ? Object.assign({}, art.save.wordDurability) : {},
        wordReviewCount: art.save && art.save.wordReviewCount ? Object.assign({}, art.save.wordReviewCount) : {},
        kills: art.save && typeof art.save.kills === 'number' ? art.save.kills : 0,
        seenSpellTutorial: !!(art.save && art.save.seenSpellTutorial),   // P4-3b：首次拼词战教学是否看过
        bossesBeaten: art.save ? art.save.bossesBeaten.slice() : [],
        playedScenes: art.save ? art.save.playedScenes.slice() : [],
        story: art.storyUI && art.storyUI.isOpen()
          ? { open: true, id: art.storyUI.scene && art.storyUI.scene.id, index: art.storyUI.index }
          : { open: false },
        death: !!art.deathOpen,
        started: !!art.started,
        dirty: !!(art.save && art.save.dirty),
        kana: art.save ? Object.assign({}, art.save.kana) : {},
        blueprints: art.save ? art.save.blueprints.slice() : [],
        wordsOwned: art.save ? art.save.wordsOwned.slice() : [],
        grammarOwned: art.save ? art.save.grammarOwned.slice() : [],
        panel: art.panelOpen,
        moving: !!art.anim || art.steps.length > 0,
        held: Array.isArray(art.held) ? art.held.slice() : [],   // P9-3：按住的方向（按下顺序）
        cols: art.view ? art.view.cols : SUB_COLS,   // P41-8：当前视口（按屏幕比例）
        rows: art.view ? art.view.rows : SUB_ROWS,
        cam: { x: art.cam ? art.cam.x : 0, y: art.cam ? art.cam.y : 0 },   // P41-8：相机（可带小数 / 小图居中为负）—— E2E 点地图换算用
        // P4-4：当前地图尺寸 / 对象数（cols/rows 是视口 25×14（P25-0，原 20×14），不随地图变）
        mapCols: art.map ? art.map.width : 0,
        mapRows: art.map ? art.map.height : 0,
        objects: art.sub && Array.isArray(art.sub.objects) ? art.sub.objects.length : 0,
        // P4-4d：分级菜单 / 背包界面 / 手柄 / B-08
        menuLevel: art.menuLevel || null,
        menuPortrait: art.menuPortrait || null,
        bag: (function () { const b = bagState(); return { mode: b.mode, tab: b.tab, page: b.page, picked: b.picked, detail: b.detail, from: b.from }; })(),
        padConnected: !!art.padConnected,
        navIdx: art.navIdx == null ? null : art.navIdx,
        bootCalls: art.bootCalls || 0,
        menuOpens: art.menuOpens || 0,
        // P4-4e：触屏菜单按钮 / 三段课程
        touchSeen: !!art.touchSeen,
        menuGhosts: art.menuGhosts || 0,
        modalClass: (function () { const m = document.getElementById('card-modal'); return m ? String(m.className || '') : ''; })(),
        touchIdle: !!art.touchIdle,
        lessons: art.save && art.save.lessons ? JSON.parse(JSON.stringify(art.save.lessons)) : null,
        weapon: art.save && art.save.weapon ? art.save.weapon : null,   // P7：当前装备的武器（只读）
        lesson: art.lesson ? { who: art.lesson.who, layer: art.lesson.layer || 0, quiz: art.lesson.quiz ? { kind: art.lesson.quiz.kind, i: art.lesson.quiz.i, misses: art.lesson.quiz.misses } : null,
          // P4-7：黑板 / 考官
          view: art.lesson.view || null, pid: art.lesson.pid || 0, secIdx: art.lesson.secIdx == null ? null : art.lesson.secIdx, wordIdx: art.lesson.wordIdx == null ? null : art.lesson.wordIdx,
          rev: art.lesson.rev ? { i: art.lesson.rev.i, n: art.lesson.rev.list.length } : null,
          exam: art.lesson.who === 'exam' ? { token: art.lesson.token.id, i: art.lesson.i, correct: art.lesson.correct, qs: art.lesson.qs.map(function (w) { return w.id; }), str: art.lesson.str } : null } : null,
        lastSpeech: art.lastSpeech || null,
        lessonLast: art.lessonLast || null,
        // P4-6：黑市 / 卡收集 / 课程来源 / 手柄日志（BUG-1）
        shopTab: art.shopTab || null,
        cardPage: Number(art.cardPage) || 0, cardFilter: art.cardFilter || 'all', cardStage: art.cardStage || 'all', cardRarity: art.cardRarity || 'all',
        shopTalked: !!art.shopTalked,
        cards: art.save && art.save.cards ? JSON.parse(JSON.stringify(art.save.cards)) : null,
        seenArt: art.save && Array.isArray(art.save.seenArt) ? art.save.seenArt.slice() : [],   // P23-2：遇到过的小怪立绘 id（只读）
        cardFlies: art.cardFlies || 0,
        lastCardUnlock: art.lastCardUnlock || null,
        lessonSource: art.lessonSource || null,
        padLog: Array.isArray(art.padLog) ? art.padLog.slice() : []
      };
    },
    get battle() {
      const ui = art.battleUI;
      const b = ui && ui.battle;
      if (!b) return { open: false };
      return {
        open: true,
        done: b.done,
        result: b.result,
        monsterId: b.monsterId,
        stampMob: b.stampMob || null,         // P6 P4b：守节小怪战（mob id）
        cardMonster: b.cardMonster || null,   // P4-6：本关出场名单抽到的怪 ID（m001…）
        cardName: b.cardName || null,
        enemyImg: b.enemyImg || null,         // P13-6：画哪张卡的全身图
        enemyArt: b.enemyArt || null,         // P16.5-1：守节小怪画的立绘 id（不设 cardMonster → 不解锁卡）
        monsterHp: b.monsterHp,
        monsterMaxHp: b.monsterMaxHp,
        playerHp: b.playerHp,
        playerMaxHp: b.playerMaxHp,
        star: b.star || 0,                    // P15：这场的星级（遇敌按 HP 上限掷）
        mode: ui.mode || null,                // P43-B：spell / card
        boss: b.boss ? { phase: b.boss.phase, shieldUp: !!(b.boss.shield && b.boss.shield.up), shieldCorrect: b.boss.shield ? b.boss.shield.correct : 0 } : null,   // P43-B：BOSS 三阶段
        lastStrike: b.lastStrike ? Object.assign({}, b.lastStrike) : null,   // P15：敌人上一下（counter / miss、骰点、防具、实扣）
        word: b.current ? { id: b.current.id, word: b.current.word, reading: b.current.reading } : null,
        questionType: b.question ? b.question.type : null,
        prompt: b.question ? b.question.prompt : null,
        options: b.options.slice(),
        answerIndex: b.correctIndex
      };
    },
    answer(index) {
      if (art.battleUI && art.battleUI.isOpen()) art.battleUI.choose(index);
    },
    tileAt(x, y) {
      if (!art.map || !Number.isInteger(x) || !Number.isInteger(y)) return null;
      if (x < 0 || y < 0 || x >= art.map.width || y >= art.map.height) return null;
      return { x: x, y: y, char: art.map.rows[y][x], walkable: isWalkable(art.map, x, y) };
    },
    pathTo(x, y) {
      if (!art.map) return null;
      return findPath(art.map, art.player, { x: x, y: y });
    }
  };

}
