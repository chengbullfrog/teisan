// teisan · app/battle-flow（P4-3）：遇敌 / Boss 门槛 / 开战 / 结算 / 死亡。战斗模式的选择不在这里（mode/index.js），这里只决定「打不打」和「打完怎么记账」。
import { addKana, bossDownLine, tIn, bossHpFor, bossIntroScene, bossShieldPool, bossStarOf, bossWeaponGate, weaponBreak, isBossDefeated, deathPenalty, rosterPick, unlockOnKill, applyBattleResult, applyBossResult, applyDeath, bossGateOf, bossWordGate, bossesOf, canChallengeBoss, createBattle, createBossBattle, dropKanaCount, grantKey, heroLevel, hutAt, hutRestable, infirmaryOf, inVillage, isBossTriggered, bossRematchAt, rollBossDrop, rollRainbowDrop, cardArtSrc, cardIsRainbow, isWildTriggered, stampMobTriggered, stampSteleNear, keyGateOf, killDrop, lessonGateOf, lessonStageOf, markDirty, monsterHpForTier, monsterHpForStar, heroHpMax, encounterStar, stampArmorDrop, armorEquip, rosterPickByStar, rosterStarOf, markSeenArt, seenArtOf, pickMonster, shouldEncounter, timerOn } from '../core.js';
import { playBossIntro, weaponBreakFx } from './boss-intro.js';
import { cycleCheck } from './cycle.js';
import { rainOpen } from './kana-rain.js';
import { showRematch } from './boss-again.js';
import { showCardGet } from './card-get.js';
import { save as saveSave } from '../save.js';
import { deathHtml, gateHtml, grammarGateHtml, wordGateHtml } from '../view/panels/battle.js';
import { NOTE_LONG_MS, maxPlayerHp, renderHearts, showNote, updateHud } from '../view/panels/hud.js';
import { openBag } from './bag.js';
import { battlePools, equippedWeapon, ownedWeapons, ensureCards, ensureGrammar, ensureTemplates, ensureWords, poolsFor } from './data.js';
import { openTrainer } from './learn.js';
import { showLessonGate } from './lesson.js';
import { art, deathRoot } from './state.js';
import { persist, syncCoins, touch } from './store.js';
import { maybeAutoStory } from './story.js';

// opts.art（P13-6 实验页 / 调试）：指定这场打哪只小怪（立绘 id mXX），不走本关名单抽
export async function startEncounterBattle(opts) {
  await ensureWords();
  const enc = art.sub.encounter || {};
  const monsters = Array.isArray(enc.monsters) && enc.monsters.length ? enc.monsters : null;
  const pools = poolsFor(art.sub, enc.words);
  if (!pools.askPool.length) { showNote('err.noWordsEncounter'); return; }
  const battle = createBattle(art.sub, art.save);
  if (battle) battle.wordMode = true;   // P10a：小怪战用已拥有的词卡
  if (!battle) return;
  const monster = pickMonster(enc, Math.random);
  if (monster) {
    battle.monsterId = monster.id || battle.monsterId;
    battle.monsterName = monster.name || battle.monsterName;   // 日文名，不显示 id
    if (monster.hp) { battle.monsterHp = monster.hp; battle.monsterMaxHp = monster.hp; }
  }
  tierBattle(battle, 'normal');   // P10-1：HP / 攻击 / 玩家 HP 上限 走数值连动（monsterHpByLevel 旧口径保留导出，不再调用）
  // P4-6：卡关卡（L1~L7）从本关出场名单抽一只怪 ID（m001…），打赢后解锁同 ID 的卡；造型仍用 zako / hover / cannon
  const cards = await ensureCards();
  const want = opts && typeof opts.art === 'string' && opts.art ? opts.art : null;
  // P15 四节：先按 HP 上限掷星级（第一关表：<60 85/15 …），再从本关名单抽这一星的怪；调试指定了怪 → 用它自己的星级
  //   原文：const cardMonster = want || (cards ? rosterPick(cards, art.sub.id, Math.random) : null);
  const star = encounterStar(heroHpMax(art.save, art.sub), Math.random, art.sub);
  // P23-2：同星里先抽没遇到过的（save.seenArt）；遇到就记（不用打赢）
  const cardMonster = want || (cards ? rosterPickByStar(cards, art.sub.id, star, Math.random, seenArtOf(art.save)) : null);
  if (cardMonster && !want) art.save = markDirty(markSeenArt(art.save, cardMonster));   // 调试指定的怪（opts.art）不记（甜心 12-18 裁决）
  battle.star = (cards && cardMonster && rosterStarOf(cards, art.sub.id, cardMonster)) || (opts && Number(opts.star)) || star;
  battle.monsterHp = monsterHpForStar(art.save, art.sub, battle.star);   // P15 二节：K(星级) × dmg(2)（点卡回退模式也同一口径）
  battle.monsterMaxHp = battle.monsterHp;
  if (cardMonster && cards) {
    battle.cardMonster = cardMonster;
    // P13-6：小怪 ID = 卡片立绘 id（cards.json 的 art）—— 名字 + 全身图都取这只的卡（本关的普通卡优先，没有就任一张同 art 的）
    const c0 = encounterCardOf(cards, cardMonster);
    if (c0) { battle.cardName = c0.name; battle.enemyImg = cardArtSrc(c0) || ''; }
  }
  art.battleUI.open(battle, battlePools(null));
}

// 立绘 id → 用哪张卡的名字 / 全身图（P16.5-1 守节小怪也用）
function encounterCardOf(cards, artId) {
  const same = cards.list.filter(function (c) { return !c.boss && c.art === artId; });
  return same.filter(function (c) { return c.stage === art.sub.id && !cardIsRainbow(c); })[0] || same.filter(function (c) { return !cardIsRainbow(c); })[0] || same[0] || null;
}

// P10-1：开战时把档位与本关 progression 挂到战斗上（模式层按 battle 现算，不碰 art）；玩家 HP 上限 = heroHpMax
function tierBattle(battle, tier) {
  battle.tier = tier;
  battle.progression = (art.sub && art.sub.progression) || null;
  battle.monsterHp = monsterHpForTier(art.save, art.sub, tier);
  battle.monsterMaxHp = battle.monsterHp;
  const max = heroHpMax(art.save, art.sub);
  const saved = art.save && typeof art.save.hp === 'number' && Number.isFinite(art.save.hp) ? art.save.hp : null;
  battle.playerMaxHp = max;
  battle.playerHp = saved === null ? max : Math.max(0, Math.min(max, saved));
}

// P6 P4b：守节小怪战 —— 先用小怪战（拼词）打，题只从该节词池（mob.pool）出；结算与普通小怪相同。
//   3 词全对发印 / 错 1 容错 / 连错 2 轮放行 是 P4 验证链，本批不做。
export async function startStampBattle(mob) {
  await ensureWords();
  const battle = createBattle(art.sub, art.save);
  if (!battle) return;
  battle.wordMode = true;
  battle.stampMob = mob.id;
  battle.monsterName = mob.name || battle.monsterName;
  tierBattle(battle, 'normal');   // P10-1：守节小怪按普通档（任务书没给守节小怪的档位，见回执待定）
  battle.star = 1;                // P15：守节小怪按 1★（K = 3 次 = 该节抽 3 词；任务书没给守节小怪星级，见回执待定）
  battle.monsterHp = monsterHpForStar(art.save, art.sub, 1);
  battle.monsterMaxHp = battle.monsterHp;
  // P16.5-1：守节小怪也画卡片立绘（原来没设 enemyImg → 回退旧 MONSTERS 像素小图）。按 1★ 从本关名单抽一只；
  //   只设 enemyArt（翻面用）不设 cardMonster —— 打赢不解锁卡、不掷炫彩，结算与原来一致；名字仍用守节小怪自己的 mob.name
  const cards = await ensureCards();
  // P18-4：甜心 fb7d621 给每只守节小怪固定了立绘 mob.art（m01..m15，用户：不要随机）→ 有这张卡就用它；没有 / 旧数据 → 仍按 1★ 抽
  const fixed = cards && typeof mob.art === 'string' && cards.list.some(function (c) { return !c.boss && c.art === mob.art; }) ? mob.art : null;
  const artId = fixed || (cards ? rosterPickByStar(cards, art.sub.id, 1, Math.random) : null);
  const c0 = artId ? encounterCardOf(cards, artId) : null;
  if (c0) { battle.enemyArt = artId; battle.enemyImg = cardArtSrc(c0) || ''; }
  const pools = battlePools(null);
  pools.spellOnly = Array.isArray(mob.pool) ? mob.pool.slice() : [];
  art.battleUI.open(battle, pools);
}

// P45-8：opts.introPlayed = 刚播过出场对话（里面已经降下过一次）→ 面板里不再演开场；否则（重打 / 二周目 / 脚本坏了）面板演一次
export async function startBossBattle(boss, opts) {
  await ensureGrammar();
  await ensureCards();   // P13-3：打赢要按掉落表掷炫彩卡
  const cfg = art.sub && art.sub.battle ? art.sub.battle : {};
  const battle = createBossBattle(boss, art.save, art.grammar, {
    playerHp: maxPlayerHp(),
    optionCount: cfg.question && cfg.question.options
  });
  if (!battle) {
    showNote('err.bossGrammar', { name: boss.name || boss.id });
    return;
  }
  battle.subId = art.sub && art.sub.id;
  battle.bossIntroPanel = !(opts && opts.introPlayed);   // P45-8（P44 §8 裁决）：只在没播出场对话时演面板开场
  battle.bossIntroDone = false;   // P44 §7a：背景按所在图挑（守阁 G1 → G1.jpg；STAGE_BGS 没有的图 → L1 那组）
  battle.bossSprite = boss.sprite || boss.id;   // 战斗面板右栏画 144×144 立绘
  const cfgTypes = (cfg.questionTypes && cfg.questionTypes.length)
    ? cfg.questionTypes
    : (cfg.question && cfg.question.type ? [cfg.question.type, 'grammar'] : ['grammar']);
  // Boss 六种题型：数据配置 ∪ 新增三种（P3k）
  const merged = cfgTypes.concat(['sentence-zh', 'pattern-fill', 'conjugation']);
  battle.questionTypes = merged.filter(function (t, i) {
    return merged.indexOf(t) === i && (t !== 'word-zh' || cfgTypes.length === 1);
  });
  if (!battle.questionTypes.length) battle.questionTypes = ['grammar'];
  await ensureWords();
  const pools = poolsFor(art.sub, (art.sub.encounter && art.sub.encounter.words) || null);
  // P22a：Boss HP = 150 + 50×序号；三段式
  const bidx = bossesOf(art.sub).findIndex(function (x) { return x.id === boss.id; }) + 1;
  battle.bossIndex = bidx || 1;
  // P43-B：本体战改拼词（spell 模式）—— 星级（还击 / 拼错 / 超时伤害区间）按第几个 BOSS 定，HP = 8 次拼对 × 等级系数，玩家 HP 同野怪口径
  //   原文：battle.monsterHp = monsterHpForTier(art.save, art.sub, 'boss')（tierK 8 × dmg(2) × tierHitMul 3 ≈ 216，点词卡一张 15 → 要打 15 张；
  //   敌人每回合 monsterTurn 11+ 固定打，Lv1 HP 30 三回合就死）
  tierBattle(battle, 'boss');
  battle.star = bossStarOf(battle.bossIndex);
  battle.bossHp = bossHpFor(art.save, art.sub);
  battle.monsterHp = battle.bossHp;
  battle.monsterMaxHp = battle.monsterHp;
  battle.phase = 1;
  // 破盾词池 —— P43-B 改：原文 = 本库 tier ≤ 2 的全部词（没学过的也考；纯假名词题面就是答案）
  //   新文 = 学过的、带汉字的词（不够 4 个补本库带汉字的 tier ≤ 2 词）；理由：P43 实测「なぜ この漢字の読みは？」答案就在题面上
  const bp = battlePools(boss);
  const famIds = bp.familyIds || [];
  const learnedIds = ((art.save.learned && Array.isArray(art.save.learned.words)) ? art.save.learned.words : []).concat(Array.isArray(art.save.words) ? art.save.words : []);
  const shieldPool = bossShieldPool(art.words, learnedIds);
  await ensureTemplates();
  const allWordCards = (Array.isArray(art.save.words) ? art.save.words : []).map(function (id) {
    const w = art.words ? art.words.get(id) : null;
    if (!w) return null;
    return { id: w.id, word: w.word, reading: w.reading, pos: Array.isArray(w.pos) ? w.pos.slice() : [] };
  }).filter(Boolean);
  // P43-B：拼词战要的词池 / 武器（battlePools：wordsById / weapon …）+ 破盾题词池；templates 等是回退点词卡时用的
  art.battleUI.open(battle, Object.assign(bp, {
    templates: art.templates,
    wordCardsAll: function () { return allWordCards; },
    timer: timerOn(art.save),
    shieldPool: shieldPool,
    semantics: art.semantics || null,
    kanaIndex: art.kanaIndex || null,
    familyIds: famIds
  }));
  void pools;
}

// P19a：小屋门口 → 提示可以休息（P13-5：室内不走 maybeBattle，main 单独调它 —— H1 医者跟前也提示）
export function hutNoteCheck() {
  const hut = hutAt(art.sub, { x: art.player.x, y: art.player.y });
  if (hut) art.lastHut = hut;
  if (hut && (!art.hutPrompt || art.hutPrompt !== hut.id)) {
    art.hutPrompt = hut.id;
    // P16.5-2：医疗屋不再提示休息（原：医疗屋提示 hut.restAskFull）；普通小屋照旧提示 hut.restAsk
    if (hutRestable(hut)) showNote('hut.restAsk', { heal: hut.heal });
  } else if (!hut) {
    art.hutPrompt = null;
  }
}

export async function maybeBattle() {
  if (!art.sub || !art.battleUI || art.battleUI.isOpen()) return;
  if (art.stopped || art.intro) return;   // P44 §10：开场 / Boss 出场对话演出中不遇敌、不重复触发
  // P24：对话 / 考试 / 面板 / 门槛 / 死亡 / 假名雨开着 → 不遇敌（原来只挡了战斗界面：起步后立刻按 E，那一步走完照样掷骰，战斗叠在对话上）
  if (art.storyUI && art.storyUI.isOpen()) return;
  if (art.modalOpen || art.panelOpen || art.gateOpen || art.deathOpen || rainOpen()) return;
  const boss = isBossTriggered(art.sub, art.save, { x: art.player.x, y: art.player.y });
  if (boss) {
    // P4-4e：Boss 门槛改版 —— 有课程的图只看三段课程 phase === 3 && 大祭司 gate；
    // 语法卡数量（P4b 旧门槛）降级为提示，任何图都不再拦（用户 2026-12-03 定）
    const stage = lessonStageOf(art.sub);
    if (stage) {
      const lg = lessonGateOf(art.save, stage);
      if (!lg.ok) { showLessonGate(boss, lg); return; }
    }
    const g = bossGateOf(art.save, boss);
    if (!g.ok) showNote('boss.needCards', { have: g.have, need: g.need }, NOTE_LONG_MS);
    const kg = keyGateOf(art.save, boss, bossesOf(art.sub));
    if (!kg.ok) { showNote('boss.needKey', { name: kg.name, from: kg.from }, NOTE_LONG_MS); return; }   // P16a：缺钥匙不放行
    // P4-6（P4-4e 待确认 1 拍板）：有课程的图删掉小怪数门槛（定稿只有三段 + gate）；钥匙 / 词卡 ≥6 保留。没有课程的旧图照旧
    const gate = canChallengeBoss(art.save, boss);
    if (!stage && !gate.ok) { showGate(boss, gate.missing); return; }   // 旧的小怪数门槛（只剩无课程的图）
    const wg = bossWordGate(art.save, stage || (art.sub && art.sub.id));   // P4-7 A3：门槛逐关 6/8/…/18
    if (!wg.ok) { showWordGate(boss, wg); return; }            // P4-3（A-02 方案 A）：词卡不够不让进 Boss 战
    // P43-B：没装备武器 → 不开战（用户「没有武器打不了 Boss」）；有但没装 → 提示去背包装备
    const wpg = bossWeaponGate(art.save, boss, ownedWeapons(), equippedWeapon(), (art.weapons || []).length);
    if (!wpg.ok) { showNote(wpg.reason === 'unequipped' ? 'boss.equipWeapon' : 'boss.needWeapon', null, NOTE_LONG_MS); return; }
    // P44 §10：门槛全过、第一次开打 → 先播出场对话（只播一次；打赢过 / 二周目不播），播完 / 跳过再开战
    const introScene = bossIntroScene(art.save, boss);
    let introRes = null;
    if (introScene) {
      introRes = await playBossIntro(boss, introScene);
      if (art.stopped || !art.battleUI || art.battleUI.isOpen()) return;
    }
    await startBossBattle(boss, { introPlayed: !!(introRes && introRes.played) });
    return;
  }
  // P13-3：打赢过的 BOSS 可以再打 —— 走到旁边问一次（离开再靠近才再问）
  const again = bossRematchAt(art.sub, art.save, { x: art.player.x, y: art.player.y });
  if (again) {
    if (art.rematchNear !== again.id && !art.modalOpen) { art.rematchNear = again.id; showRematch(again); }
    return;
  }
  art.rematchNear = null;
  // P6 P4b：守节小怪（学完该节才在，村里也能打）/ 未解锁的灰石碑（只提示）。站在旁边不连打：离开再靠近才再触发
  const here = { x: art.player.x, y: art.player.y };
  const mob = stampMobTriggered(art.sub, art.save, here);
  if (mob) {
    if (art.stampNear !== mob.id) { art.stampNear = mob.id; await startStampBattle(mob); }
    return;
  }
  const stele = stampSteleNear(art.sub, art.save, here);
  if (stele) {
    // 刚走近才提示；这一步就停在这里，免得被下面「村の中は 安全だ」立刻盖掉（遇敌本来在石碑旁也不该打断提示）
    if (art.stampNear !== 'stele:' + stele.id) { art.stampNear = 'stele:' + stele.id; showNote('stele.notLearned'); return; }
  } else {
    art.stampNear = null;
  }
  // P17a：村内安全（不触发遇敌），进村给一次提示
  if (inVillage(art.sub, { x: art.player.x, y: art.player.y })) {
    if (!art.inVillage) { art.inVillage = true; showNote('village.safe'); }
    return;
  }
  art.inVillage = false;
  hutNoteCheck();
  // P17a：进村提示安全
  if (inVillage(art.sub, { x: art.player.x, y: art.player.y })) {
    if (!art.inVillageNow) { art.inVillageNow = true; showNote('village.safe'); }
  } else if (art.inVillageNow) {
    art.inVillageNow = false;
  }
  // 随机遇敌（新版）：每走一格掷骰
  if (art.sub.encounter) {
    if (shouldEncounter(art.sub, art.save, { x: art.player.x, y: art.player.y }, Math.random)) {
      await startEncounterBattle();
    }
    return;
  }
  // 兼容老数据：没有 encounter 时仍用 fixed wild.at
  if (!isWildTriggered(art.sub, art.save)) return;
  await ensureWords();
  const pools = poolsFor(art.sub);
  if (!pools.askPool.length) {
    showNote('err.noWordsWild');
    return;
  }
  const battle = createBattle(art.sub, art.save);
  if (!battle) return;
  tierBattle(battle, 'normal');   // P10-1：HP / 攻击 / 玩家 HP 上限 走数值连动（monsterHpByLevel 旧口径保留导出，不再调用）
  art.battleUI.open(battle, battlePools(null));
}

// 小怪击败掉落假名
export function grantKillDrop(monsterName) {
  // P9b：10 金币 + 1 假名，10% 再 +1
  const drop = killDrop(Math.random, art.save, dropKanaCount(art.save, art.sub));   // P9b：10 金币 + 1 假名，10% 再 +1
  let next = Object.assign({}, art.save, {
    coins: (Number(art.save.coins) || 0) + drop.coins,
    kanaDropped: drop.save ? drop.save.kanaDropped : art.save.kanaDropped
  });
  for (const ch of drop.kana) next = addKana(next, ch, 1).save;
  art.save = markDirty(next);
  try { saveSave(art.save); } catch (e) {}   // 假名立即落盘，不受存档点限制
  art.save = Object.assign({}, art.save, { dirty: art.save.dirty });
  syncCoins();
  // P10-4：返回一组「段」（showNote 逐段走文案表，主行 = 原来的日文一字不差）
  const parts = [];
  if (monsterName) parts.push({ k: 'drop.defeated', v: { name: monsterName } });
  parts.push({ k: 'drop.coins', v: { n: drop.coins } });
  if (drop.kana.length) parts.push({ k: 'drop.kana', v: { list: drop.kana.join('」「') } });
  if (drop.extra) parts.push('drop.lucky');
  return { parts: parts, sep: '' };
}

export function onBattleFinish(finished) {
  // 逃跑代价：扣 8% 最大 HP（至少 1 点）
  if (finished && finished.result === 'flee') {
    const _max = Math.max(1, Number(finished.playerMaxHp) || maxPlayerHp() || 100);
    const _cost = Math.max(1, Math.round(_max * 0.01));   // 逃跑只扣 1%
    const _cur = typeof art.save.hp === 'number' ? art.save.hp : _max;
    art.save = Object.assign({}, art.save, { hp: Math.max(0, _cur - _cost) });
    art.save = markDirty(art.save);
    try { saveSave(art.save); } catch (e) {}
    renderHearts();
    showNote('battle.fled', { cost: _cost });
  }
  if (finished.kind === 'boss' && finished.result === 'win') {
    // P43-B：第一次打赢 → 装备的武器碎裂（二周目重打不碎）
    const firstWin = !isBossDefeated(art.save, finished.bossId);
    art.save = applyBossResult(finished, art.save);
    if (firstWin && art.save.weapon) { art.lastBroken = equippedWeapon(); art.save = weaponBreak(art.save, art.save.weapon); }
    // P16a：胜利掉钥匙
    const bossObj = bossesOf(art.sub).filter(function (x) { return x.id === finished.bossId; })[0];
    const kg = grantKey(art.save, bossObj || { dropKey: finished.dropKey });
    if (kg.ok) { art.save = kg.save; art.lastKey = kg.key; }
    // P47 §1-3：第一次打赢 boss1 → Boss 嘲笑「おまえは 山へは 入れない…」（boss1 不再掉登山靴 → 上面 grantKey 不给、不出「てにいれた」）
    const downKey = bossDownLine(bossObj || { id: finished.bossId }, firstWin);
    art.lastBossDown = downKey ? { key: downKey, boss: bossObj || { id: finished.bossId, name: finished.monsterName } } : null;
    // P13-3：炫彩卡掉落（掉落表 cards.json rainbowDrops；没给 → 打赢 BOSS 必掉它的 BOSS 卡）
    // P14-1：第一次 = BOSS 卡；重打（二周目起）= 金币照给 + 5% 掉横版炫彩卡（rollBossDrop）
    const rb = art.cards ? rollBossDrop(art.save, art.cards, finished.bossId, Math.random) : null;
    if (rb && rb.card) { art.save = rb.save; art.lastRainbow = rb; }
  } else {
    // P15 五节：守节小怪掉防具（按打赢之前的存档算：本节第几只）
    const armorDrop = finished.result === 'win' && finished.stampMob ? stampArmorDrop(art.sub, art.save, finished.stampMob) : null;
    art.save = applyBattleResult(finished, art.save, art.sub);
    if (armorDrop) { art.save = armorEquip(art.save, armorDrop.slot, armorDrop.level); art.lastArmor = armorDrop; }
  }
  art.save = Object.assign({}, art.save, { stepsSinceBattle: 0 });   // 战后重置冷却
  art.coins = art.save.coins;
  if (finished.kind === 'boss' && finished.result === 'win') {
    persist();                        // 唯一的例外：Boss 胜利自动存档
    const unlockedKey = art.save && art.save.justUnlocked;
    // P43-B：武器碎裂那一行跟在每条胜利提示后面（后一条会盖掉前一条，所以每条都带上）
    const brk = art.lastBroken ? [{ k: 'weapon.broken', v: { name: art.lastBroken.name } }] : [];
    if (art.lastBroken) weaponBreakFx(art.lastBroken.name);   // P45-7b ⑥：震屏 + sfx kill + 金色横幅（note 照旧）
    art.lastBroken = null;
    if (unlockedKey === 'sentence') {
      showNote(['boss.unlockSentence'].concat(brk, ['boss.autosaved']));
      art.save = Object.assign({}, art.save, { justUnlocked: null });
    } else {
      showNote(art.lastKey ? [{ k: 'boss.gotKey', v: { name: art.lastKey.name } }].concat(brk, ['boss.autosaved']) : (brk.length ? brk.concat(['boss.autosaved']) : 'boss.autosaved'), null, brk.length ? NOTE_LONG_MS : undefined);
    }
    art.lastKey = null;
    if (art.lastRainbow) {
      showNote([{ k: art.lastRainbow.dup ? 'card.rainbowAgain' : 'card.rainbowGot', v: { name: art.lastRainbow.card.name } }].concat(brk, ['boss.autosaved']), null, brk.length ? NOTE_LONG_MS : undefined);
      if (!art.lastRainbow.dup) showCardGet(art.lastRainbow.card);   // P14-2：得卡动画（重复掉的不播）
      art.lastRainbow = null;
    }
    if (art.lastBossDown && art.storyUI) {
      const d = art.lastBossDown;
      art.storyUI.open({ id: 'boss-down:' + d.boss.id, portrait: d.boss.sprite || '', lines: [{ who: d.boss.name || '', key: d.key, ja: tIn('ja', d.key), zh: tIn('zh', d.key) }] });
    }
    art.lastBossDown = null;
    cycleCheck();                     // P13-4：打赢第 7 关 BOSS = 一周目 → 通关画面
  } else {
    touch();
    if (finished.result === 'win') {
      let msg = grantKillDrop(finished.cardName || finished.monsterName || '');
      // P4-6：卡关卡的小怪 → 记 defeated（关卡:怪 ID）+ 随机开一张同 ID 的卡
      if (finished.cardMonster && art.cards) {
        const u = unlockOnKill(art.save, art.cards, art.sub.id, finished.cardMonster, Math.random);
        art.save = markDirty(u.save);
        art.lastCardUnlock = u.card ? u.card.id : null;
        if (u.card) msg = { parts: (msg ? [msg] : []).concat([{ k: 'card.restocked', v: { name: u.card.name } }]), sep: ' / ' };
        // P13-3：「特定敌人」极小概率掉炫彩卡（只有掉落表里列了的立绘 id 才掷）
        const rb = rollRainbowDrop(art.save, art.cards, finished.cardMonster, Math.random);
        if (rb.card) {
          art.save = markDirty(rb.save);
          msg = { parts: (msg ? [msg] : []).concat([{ k: rb.dup ? 'card.rainbowAgain' : 'card.rainbowGot', v: { name: rb.card.name } }]), sep: ' / ' };
          if (!rb.dup) showCardGet(rb.card);   // P14-2：得卡动画
        }
      }
      if (art.lastArmor) {
        msg = { parts: (msg ? [msg] : []).concat([{ k: 'armor.got.' + art.lastArmor.slot, v: { lv: art.lastArmor.level } }]), sep: ' / ' };
        art.lastArmor = null;
      }
      if (msg) showNote(msg);
      // P11-4：守节小怪打赢 = 该格永久留空 —— 和 Boss 胜利一样立刻落盘，没存档就关页面也不会回来重打
      if (finished.stampMob) persist();
    }
  }
  // P17a：升级提示
  const lvNow = art.sub ? heroLevel(art.save, art.sub) : 1;
  if (art.lastHeroLv && lvNow > art.lastHeroLv) {
    art.save = Object.assign({}, art.save, { hp: maxPlayerHp() });
    showNote('note.levelUp', { lv: lvNow });
    touch();
  }
  art.lastHeroLv = lvNow;
  updateHud();
  if (finished.result === 'lose') {
    if (finished.kind === 'boss') {
      // P22a：Boss 战失败不掉金币/卡，回满血重打
      art.save = Object.assign({}, art.save, { hp: maxPlayerHp() });
      art.deathLoss = { coins: 0, words: 0, kind: 'boss' };
      touch(); updateHud();
      showDeath();
      return;
    }
    // 12-14 用户裁决：战斗里 HP 归零 = 战死 →「黑屏 → 医疗屋 → 满血」（finishDeath / applyDeath）。
    //   以前这里先走 penaltyOf + applyBattleLoss（扣 5% 金币 + 丢 1 个词）；已删，core 的那两个函数保留不调（不丢词）。
    // P12-7（12-14 用户二批：死亡惩罚 A+B）：掉 10% 金币 + 随机丢 1 件道具（core.deathPenalty，只碰 coins / items）；
    //   学过的词 / 掌握度 / 词库 / 图鉴 / 印 / 钥匙一律不动。死亡画面上写清丢了什么
    const pen = deathPenalty(art.save, Math.random);
    art.save = Object.assign({}, pen.save, { hp: art.hpMax ? art.hpMax : null });
    art.deathLoss = { coins: pen.coins, words: 0, kind: 'normal', item: pen.item,
      itemName: pen.item && art.items && art.items.byId && art.items.byId[pen.item] ? art.items.byId[pen.item].ja : '' };
    syncCoins();
    touch();
    updateHud();
    showDeath();
    return;
  }
  maybeAutoStory('close');
}

export function showGate(boss, missing) {
  const root = document.getElementById('gate-root');
  if (!root) return;
  art.gateOpen = true;
  root.hidden = false;
  root.innerHTML = gateHtml(boss, missing);
  const close = function () {
    art.gateOpen = false;
    root.removeEventListener('click', close);
    root.hidden = true;
    root.innerHTML = '';
  };
  root.addEventListener('click', close);
}

// Boss 语法门槛面板：門番の拒絶
export function showGrammarGate(boss, g) {
  const root = document.getElementById('gate-root');
  if (!root) return;
  art.gateOpen = true;
  root.hidden = false;
  root.innerHTML = grammarGateHtml(boss, g);
  const close = function () {
    art.gateOpen = false;
    root.removeEventListener('click', close);
    root.hidden = true;
    root.innerHTML = '';
  };
  root.addEventListener('click', close);
}

// P4-3（A-02 方案 A）：词卡不足 → 拦在 Boss 战前，指路「持ち物」（かな合成）/「学習センター」
export function showWordGate(boss, g) {
  const root = document.getElementById('gate-root');
  if (!root) return;
  art.gateOpen = true;
  root.hidden = false;
  root.innerHTML = wordGateHtml(boss, g);
  const close = function (ev) {
    art.gateOpen = false;
    root.removeEventListener('click', close);
    root.hidden = true;
    root.innerHTML = '';
    const go = ev && ev.target && ev.target.closest ? ev.target.closest('[data-gate-go]') : null;
    if (go && go.getAttribute('data-gate-go') === 'bag') openBag();
    else if (go && go.getAttribute('data-gate-go') === 'learn') openTrainer();
  };
  root.addEventListener('click', close);
}

/* ---------- 死亡：主角渐渐失去知觉 → 回村 ---------- */
// P22-3（甜心 35.1 裁决）：黑屏最短停留 0.8 秒 —— 前 800ms 点击 / 手柄 A·B 都无效（打输时连按 A 不会直接跳掉）；2 秒自动结束不变
export const DEATH_MIN_MS = 800;
export const DEATH_AUTO_MS = 2000;
function deathClick() {
  if (Date.now() - (art.deathAt || 0) < DEATH_MIN_MS) return;   // 手柄 A / B 也走这里（padDismiss / navActivate 点的是 death-root 本身）
  finishDeath();
}

export function showDeath() {
  if (!deathRoot || art.deathOpen) return;
  art.deathOpen = true;
  art.deathAt = Date.now();
  deathRoot.hidden = false;
  deathRoot.innerHTML = deathHtml();
  deathRoot.addEventListener('click', deathClick);
  art.deathTimer = setTimeout(finishDeath, DEATH_AUTO_MS);
}

export function finishDeath() {
  if (!art.deathOpen) return;
  art.deathOpen = false;
  if (art.deathTimer) { clearTimeout(art.deathTimer); art.deathTimer = null; }
  if (deathRoot) {
    deathRoot.removeEventListener('click', deathClick);
    deathRoot.hidden = true;
    deathRoot.innerHTML = '';
  }
  // P11-5：黑屏之后送到医疗屋门口、回满血（上限 heroHpMax）；本图没有医疗屋 → 回出生点
  const hut = infirmaryOf(art.sub);
  art.save = applyDeath(art.save, art.sub, { hut: hut });
  art.player.x = art.save.x;
  art.player.y = art.save.y;
  art.player.dir = art.save.dir || art.player.dir;
  art.steps = [];
  art.anim = null;
  art.coins = art.save.coins;
  touch();
  updateHud();
  renderHearts();
  if (hut) showNote('death.woke');   // 固定文案（hut3 数据名字现在还是「小屋」，不拿它拼句）
}
