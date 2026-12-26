// teisan · core/boss-fight（P43-B：BOSS 战重做 —— 没武器打不了 / 打完武器碎裂 / 三阶段破盾）。纯逻辑，零 DOM。
//   用户 12-22「战斗方法有点崩溃，得大改」；规则（P43 任务书三-B）：
//   ① 门槛：身上没装备武器 → 不开战（提示去考官那里拿 / 去背包装备）
//   ② 打法：本体战 = 拼词战（和野怪同一套：限时、8 选托盘、武器效果、防具减伤），不再点词卡 / 填句型
//      三阶段：每阶段先破盾（3 道「汉字读音」选择题，盾在时打不动）→ 再拼词打本体，
//      血量掉到 2/3 → 第 2 阶段（盾重新展开）、掉到 1/3 → 第 3 阶段（盾 + 暴走：攻击 ×1.5）
//   ③ 第一次打赢 → 装备的那把武器碎裂（save.weapon 清掉、记进 save.weaponsBroken，再也装不回来）；二周目重打不碎、不要武器
import { dmgOf, progressionOf, isBossDefeated } from '../core.js';

export const BOSS_PHASES = 3;
export const BOSS_SHIELD_QS = 3;          // 每阶段破盾题数（同旧 SHIELD_LAYERS）
export const BOSS_SHIELD_MS = 10000;      // 破盾题限时（同旧 10 秒）
export const BOSS_RAGE_MUL = 1.5;         // 第 3 阶段暴走：敌人攻击 ×1.5（同旧 PHASE3_ATK）
export const BOSS_KILL_HITS = 8;          // 本体 HP = 8 次拼对 2 音节词（同 progression.tierK.boss 的缺省值）

// 第 N 个 BOSS 按几星打（还击 / 拼错 / 超时 的伤害区间走 P15 星级表）：boss1 = 3★ … boss3 起 5★
export function bossStarOf(index) {
  const i = Math.max(1, Math.trunc(Number(index)) || 1);
  return Math.min(5, i + 2);
}

// 本体 HP = tierK.boss × dmg(2)：拼对 8 次 2 音节词打死（词多 → 单击伤害涨，HP 跟着涨，次数不变）
//   不乘等级系数 monsterLvMul —— 实测 Lv4 乘了以后要拼对 ~16 次，每次都吃还击，全对也打不过（P43 回执）
export function bossHpFor(save, sub) {
  const cfg = progressionOf(sub);
  const k = Number(cfg.tierK && cfg.tierK.boss) || BOSS_KILL_HITS;
  return Math.max(1, Math.round(k * dmgOf(save, cfg.dmgBaseSylls, sub)));
}

// 阶段 p 的血量下限：1 → 2/3、2 → 1/3、3 → 0
export function bossPhaseFloor(maxHp, phase) {
  const p = Math.max(1, Math.min(BOSS_PHASES, Math.trunc(Number(phase)) || 1));
  return Math.round((Number(maxHp) || 0) * (BOSS_PHASES - p) / BOSS_PHASES);
}

// 开战：battle.boss = { phase, shield }（模式层只读写这一块）
export function bossFightInit(battle) {
  if (!battle) return null;
  battle.boss = { phase: 1, shield: bossShieldInit() };
  return battle.boss;
}
export function bossShieldInit() { return { correct: 0, need: BOSS_SHIELD_QS, question: null, up: true }; }

// 盾在不在（在 = 本体打不动，要先答题）
export function bossShieldUp(battle) {
  return !!(battle && battle.boss && battle.boss.shield && battle.boss.shield.up);
}

// 破盾题判定：答对 +1（不清零）；够数 → 盾破。答错 / 超时只判错（敌人出手由模式层做）
export function bossShieldAnswer(battle, chosen, opts) {
  const sh = battle && battle.boss && battle.boss.shield;
  if (!sh || !sh.up || !sh.question) return { ok: false, reason: 'no-question' };
  const timeout = !!(opts && opts.timeout);
  const ok = !timeout && chosen === sh.question.answer;
  const q = sh.question;
  sh.question = null;
  if (!ok) return { ok: false, timeout: timeout, answer: q.answer, word: q.word, correct: sh.correct, need: sh.need };
  sh.correct += 1;
  if (sh.correct >= sh.need) sh.up = false;
  return { ok: true, broken: !sh.up, answer: q.answer, word: q.word, correct: sh.correct, need: sh.need };
}

// 打中本体之后：血量跨过本阶段下限 → 进下一阶段（盾重新展开）。最后一阶段不再推进
export function bossPhaseCheck(battle) {
  const b = battle && battle.boss;
  if (!b || b.phase >= BOSS_PHASES || battle.monsterHp <= 0) return { advanced: false };
  if (battle.monsterHp > bossPhaseFloor(battle.monsterMaxHp, b.phase)) return { advanced: false };
  b.phase += 1;
  b.shield = bossShieldInit();
  return { advanced: true, phase: b.phase, rage: b.phase === BOSS_PHASES };
}

// 敌人一击的倍率（第 3 阶段暴走）
export function bossStrikeMul(battle) {
  return battle && battle.boss && battle.boss.phase >= BOSS_PHASES ? BOSS_RAGE_MUL : 1;
}

// 破盾题词池：学过的、带汉字的词（読み ≠ 表記）；不够 4 个 → 补本关全部带汉字的 tier ≤ 2 词
const KANJI_RE = /[一-鿿々]/;
export function bossShieldPool(wordsById, learnedIds) {
  const all = wordsById && typeof wordsById.values === 'function' ? Array.from(wordsById.values()) : [];
  const ok = function (w) { return w && typeof w.word === 'string' && typeof w.reading === 'string' && w.reading && w.word !== w.reading && KANJI_RE.test(w.word); };
  const ids = Array.isArray(learnedIds) ? learnedIds : [];
  const mine = ids.map(function (id) { return wordsById && wordsById.get ? wordsById.get(id) : null; }).filter(ok);
  const pick = mine.length >= 4 ? mine : mine.concat(all.filter(function (w) { return ok(w) && (w.tier || 1) <= 2 && mine.indexOf(w) === -1; }));
  return pick.map(function (w) { return { id: w.id, word: w.word, reading: w.reading }; });
}

// 门槛：第一次打（没打赢过）必须装着武器；二周目重打不要；武器数据没装上（weapons.json 缺 / 坏，defined = 0）→ 不拦（不卡死）
//   返回 { ok, reason: 'none'（一把都没有）| 'unequipped'（有但没装）| null, weapon }
export function bossWeaponGate(save, boss, owned, equipped, defined) {
  if (boss && isBossDefeated(save, boss.id)) return { ok: true, reason: null, weapon: equipped || null };
  if (defined !== undefined && !(Number(defined) > 0)) return { ok: true, reason: null, weapon: null };
  if (equipped) return { ok: true, reason: null, weapon: equipped };
  return { ok: false, reason: Array.isArray(owned) && owned.length ? 'unequipped' : 'none', weapon: null };
}

// 武器碎裂：save.weapon 清掉、id 记进 weaponsBroken（不改入参）
export function weaponBreak(save, id) {
  const s = Object.assign({}, save || {});
  if (!id) return s;
  const broken = Array.isArray(s.weaponsBroken) ? s.weaponsBroken.slice() : [];
  if (broken.indexOf(id) === -1) broken.push(id);
  s.weaponsBroken = broken;
  if (s.weapon === id) delete s.weapon;
  return s;
}
export function weaponBroken(save, id) {
  return !!(save && Array.isArray(save.weaponsBroken) && save.weaponsBroken.indexOf(id) !== -1);
}

// P44 §10：Boss 出场对话（levels/n5/cutscene-<id>.json）—— 第一次走到 Boss 跟前、门槛全过、开战前播一次
//   只播一次：播完（或跳过）记 save.playedScenes；打赢过 / 二周目（cycle.bosses 里有它）重打都不播
//   返回要播的场景 id（= cutscene 文件名里的 id），不用播 → null
export const BOSS_INTRO_SCENES = Object.freeze({ boss1: 'boss1-intro' });
export function bossIntroScene(save, boss) {
  const id = boss && boss.id;
  const scene = id && Object.prototype.hasOwnProperty.call(BOSS_INTRO_SCENES, id) ? BOSS_INTRO_SCENES[id] : null;
  if (!scene) return null;
  if (isBossDefeated(save, id)) return null;
  const cyc = save && save.cycle && Array.isArray(save.cycle.bosses) ? save.cycle.bosses : [];
  if (cyc.indexOf(id) !== -1) return null;
  const played = save && Array.isArray(save.playedScenes) ? save.playedScenes : [];
  return played.indexOf(scene) === -1 ? scene : null;
}

// ---------- P47（用户 12-25/26：L1 收尾）----------
// §1-3：打赢 boss1（第一次）→ Boss 嘲笑「おまえは 山へは 入れない…ハハハハ！」（文案 key；不掉登山靴 —— level.json boss1.dropKey 已删）
//   返回要说的 key，不用说 → null。二周目重打（不是第一次打赢）不说
export const BOSS_DOWN_LINES = Object.freeze({ boss1: 'boss1.down' });
export function bossDownLine(boss, firstWin) {
  const id = boss && boss.id;
  return firstWin && id && Object.prototype.hasOwnProperty.call(BOSS_DOWN_LINES, id) ? BOSS_DOWN_LINES[id] : null;
}
// §1-4：K7 情報屋 带路 → K4 旅の道具屋 给登山靴（演出 levels/n5/cutscene-climb-shoes.json；没有就用内置占位）
//   条件：打赢过 boss1 ∧ 身上没有登山靴 ∧ 没播过 climb-shoes；跟 guide（n-vinyl-1）说话才触发
export const CLIMB_SHOES = Object.freeze({ scene: 'climb-shoes', key: 'climb_shoes', boss: 'boss1', guide: 'n-vinyl-1', giver: 'n-wrench-3',
  sub: 'K4', at: Object.freeze({ x: 9, y: 5, dir: 'up' }) });
export function climbShoesDue(save, npcId) {
  if (npcId !== CLIMB_SHOES.guide) return false;
  if (!isBossDefeated(save, CLIMB_SHOES.boss)) return false;
  const keys = save && Array.isArray(save.keys) ? save.keys : [];
  if (keys.indexOf(CLIMB_SHOES.key) !== -1) return false;
  const played = save && Array.isArray(save.playedScenes) ? save.playedScenes : [];
  return played.indexOf(CLIMB_SHOES.scene) === -1;
}
// 给登山靴 + 记 playedScenes（幂等，不改入参）
export function grantClimbShoes(save) {
  const s = Object.assign({}, save || {});
  const keys = Array.isArray(s.keys) ? s.keys.slice() : [];
  if (keys.indexOf(CLIMB_SHOES.key) === -1) keys.push(CLIMB_SHOES.key);
  s.keys = keys;
  const played = Array.isArray(s.playedScenes) ? s.playedScenes.slice() : [];
  if (played.indexOf(CLIMB_SHOES.scene) === -1) played.push(CLIMB_SHOES.scene);
  s.playedScenes = played;
  return s;
}
// §1-5：进守阁前强制存档 —— 出口通往的图里有 Boss（守阁 G1）→ 点「入る」那一刻先存档
export function exitForcesSave(exit, level) {
  const to = exit && exit.to && exit.to.sub;
  const subs = level && Array.isArray(level.subLevels) ? level.subLevels : [];
  const sub = to ? subs.filter(function (s) { return s.id === to; })[0] : null;
  return !!(sub && Array.isArray(sub.bosses) && sub.bosses.length);
}
