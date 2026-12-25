// teisan · core/combat（P15：战斗细节定稿 —— docs/tasks/P15-战斗细节-打击感-星级分级.md，数值全部照表，别发挥）。纯逻辑，零 DOM。
//   星级 → 拼对几次打死 K（二节）/ 还击·拼错的随机伤害（三节，三角分布）/ 遇敌按 HP 上限出星（四节）/
//   防具 4 件减伤（五节）/ 高星出长词（六节）。
//   骰子一律走注入的 rng（缺省 Math.random），可测。不要保命：HP 该扣到 0 就 0（由调用方 max(0, …)）。

export const STAR_MIN = 1;
export const STAR_MAX = 5;
export function starOf(n) {
  const s = Math.trunc(Number(n));
  return s >= STAR_MIN && s <= STAR_MAX ? s : STAR_MIN;
}

// 二节：星级 → 击杀所需拼对次数 K（杂兵 HP = K × dmg(2)，在 core.js monsterHpForStar）
export const STAR_KILL_HITS = { 1: 3, 2: 3, 3: 4, 4: 4, 5: 5 };
export function starKillHits(star) { return STAR_KILL_HITS[starOf(star)]; }

// 三节：还击（拼对时）1★ 2–5，上下限每星 +1；拼错 1★ 5–15，上下限每星 +5
export const COUNTER_RANGE_1 = [2, 5];
export const MISS_RANGE_1 = [5, 15];
export function counterRange(star) { const d = starOf(star) - 1; return [COUNTER_RANGE_1[0] + d, COUNTER_RANGE_1[1] + d]; }
export function missRange(star) { const d = (starOf(star) - 1) * 5; return [MISS_RANGE_1[0] + d, MISS_RANGE_1[1] + d]; }
// P19-1（用户 12-16）：超时单独一档 —— 1★ 5–8，上下限每星 +1（5–8 / 6–9 / 7–10 / 8–11 / 9–12）：比还击重、比拼错轻
export const TIMEOUT_RANGE_1 = [5, 8];
export function timeoutRange(star) { const d = starOf(star) - 1; return [TIMEOUT_RANGE_1[0] + d, TIMEOUT_RANGE_1[1] + d]; }

function unit(rng) {
  const r = Number(rng ? rng() : Math.random());
  return r >= 0 && r < 1 ? r : 0;
}
// 三角分布：掷两次均匀随机取平均，再四舍五入（中间值常见、极端值罕见）
export function triRoll(lo, hi, rng) {
  const a = unit(rng), b = unit(rng);
  return Math.round(lo + (hi - lo) * (a + b) / 2);
}

// 五节：防具 4 件（头 / 身 / 腿 / 手持），每件减伤 = 该件等级；总伤害 = max(1, roll - 4 件合计)
export const ARMOR_SLOTS = ['head', 'body', 'legs', 'hand'];
// 每关：第 2 节掉 头 + 腿；第 3 节掉 身 + 手持（用户 12-15 确认）。该节第 1 只打赢的守节小怪掉前一件，第 2 只掉后一件
export const ARMOR_DROPS = { 2: ['head', 'legs'], 3: ['body', 'hand'] };
export function normalizeArmor(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const k of ARMOR_SLOTS) {
    const lv = Math.trunc(Number(raw[k]));
    if (lv > 0) out[k] = lv;
  }
  return out;
}
export function armorHas(raw) { return Object.keys(normalizeArmor(raw)).length > 0; }
export function armorOf(save) { return normalizeArmor(save && save.armor); }
export function armorTotal(save) {
  const a = armorOf(save);
  return ARMOR_SLOTS.reduce(function (s, k) { return s + (a[k] || 0); }, 0);
}
// P44 §1（P45-1）防具改百分比：减伤% = min(40%, 4% × 4 件合计)；伤害 = max(1, round(roll × (1 − 减伤%)))
//   原文：max(1, round(roll) − 4 件合计)（还击改按 HP 上限算后，固定减 4 会把 1★ 还击减成 1）
export const ARMOR_PCT_PER = 0.04;
export const ARMOR_PCT_MAX = 0.4;
export function armorPct(save) { return Math.min(ARMOR_PCT_MAX, ARMOR_PCT_PER * armorTotal(save)); }
export function armorReduce(roll, save) {
  return Math.max(1, Math.round((Number(roll) || 0) * (1 - armorPct(save))));
}
// 本关防具等级：每一关 +1 档（L1 → 1，L2 → 2 …；认不出关号 → 1）
export function armorLevelOf(subOrId) {
  const id = typeof subOrId === 'string' ? subOrId : (subOrId && (subOrId.stage || subOrId.id)) || '';
  const m = /L(\d+)/.exec(String(id));
  return m ? Math.max(1, Number(m[1])) : 1;
}
// 打赢守节小怪 → 该掉哪件：phase = 该小怪那一节的序号（1/2/3），beatenInPhase = 本节此前已打赢几只（不含这只）
//   返回 { slot, level } 或 null（这一节不掉 / 两件已经掉完 / 身上已有同级或更高的）
export function armorDropFor(save, phase, beatenInPhase, level) {
  const slots = ARMOR_DROPS[Math.trunc(Number(phase))];
  if (!slots) return null;
  const slot = slots[Math.trunc(Number(beatenInPhase))];
  if (!slot) return null;
  const lv = Math.max(1, Math.trunc(Number(level)) || 1);
  if ((armorOf(save)[slot] || 0) >= lv) return null;
  return { slot: slot, level: lv };
}
export function armorEquip(save, slot, level) {
  const next = Object.assign({}, save || {});
  if (ARMOR_SLOTS.indexOf(slot) === -1) return next;
  const a = armorOf(save);
  a[slot] = Math.max(a[slot] || 0, Math.max(1, Math.trunc(Number(level)) || 1));
  next.armor = a;
  return next;
}

// P44 §1（P45-1，用户 12-22「要加减20%」）：还击按 HP 上限 × 星级比例 摊到「本场拼对次数」上 —— 越练 HP 越高，还击跟着涨
//   每次还击基数 = ceil(HP 上限 × COUNTER_RATIO[星] ÷ 本场拼对次数)；本场拼对次数 = ceil(怪 HP ÷ dmgOf(save, 2, sub))
//   实际 = max(1, round(基数 × 倍率 × (0.8 + 0.4 × rng())))；倍率：还击 1 / 超时 1.5 / 拼错 2.5（拼错 / 超时倍率甜心提案，待确认）
export const COUNTER_RATIO = Object.freeze({ 1: 0.50, 2: 0.65, 3: 0.80, 4: 0.95, 5: 1.10 });
export const STRIKE_MUL = Object.freeze({ counter: 1, timeout: 1.5, miss: 2.5 });
export const STRIKE_SPREAD = 0.2;   // ±20%
export function battleHitsOf(monsterHp, dmg2) {
  return Math.max(1, Math.ceil((Number(monsterHp) || 0) / Math.max(1, Number(dmg2) || 1)));
}
export function counterBase(hpMax, star, hits) {
  return Math.max(1, Math.ceil((Number(hpMax) || 0) * COUNTER_RATIO[starOf(star)] / Math.max(1, Math.trunc(Number(hits)) || 1)));
}
// 一场战斗的出手上下文：{ hpMax（主角 HP 上限）, monsterHp（怪开战时的 HP）, dmg2（本档 2 音节一击）} → { base, hits }
export function strikeCtxOf(ctx) {
  if (!ctx || !(Number(ctx.hpMax) > 0) || !(Number(ctx.monsterHp) > 0)) return null;
  const hits = battleHitsOf(ctx.monsterHp, ctx.dmg2);
  return { hits: hits, hpMax: Number(ctx.hpMax), base: counterBase(ctx.hpMax, ctx.star, hits) };
}
// 某一种出手的区间（±20% 的两端，四舍五入；至少 1）
export function strikeRange(kind, star, ctx) {
  const c = strikeCtxOf(Object.assign({}, ctx, { star: star }));
  if (!c) return kind === 'miss' ? missRange(star) : kind === 'timeout' ? timeoutRange(star) : counterRange(star);
  const m = c.base * (STRIKE_MUL[kind] || 1);
  return [Math.max(1, Math.round(m * (1 - STRIKE_SPREAD))), Math.max(1, Math.round(m * (1 + STRIKE_SPREAD)))];
}

// 敌人一次出手（kind = 'counter' 拼对后还击 | 'timeout' 超时（P19-1）| 'miss' 拼错惩罚）：{ kind, roll, armor, dmg, range, base }
//   ctx = { hpMax, monsterHp, dmg2 }（P45-1 新公式）；不给 ctx → 旧的固定区间 + 三角分布（老调用 / 测试夹具不变）
export function enemyStrike(kind, star, save, rng, ctx) {
  const k = kind === 'miss' || kind === 'timeout' ? kind : 'counter';
  const c = strikeCtxOf(Object.assign({}, ctx, { star: star }));
  if (!c) {
    const range = k === 'miss' ? missRange(star) : k === 'timeout' ? timeoutRange(star) : counterRange(star);
    const roll = triRoll(range[0], range[1], rng);
    return { kind: k, roll: roll, armor: armorTotal(save), dmg: armorReduce(roll, save), range: range };
  }
  const m = c.base * STRIKE_MUL[k];
  const roll = Math.max(1, Math.round(m * (1 - STRIKE_SPREAD + 2 * STRIKE_SPREAD * unit(rng))));
  return { kind: k, roll: roll, armor: armorTotal(save), dmg: armorReduce(roll, save), range: strikeRange(k, star, ctx), base: c.base };
}
// 八节 ⑧：HP 低于该星还击上限 → 血条闪红（「あぶない」）；P45-1：给了 ctx → 上限按新公式
export function hpDanger(hp, star, ctx) { return Number(hp) > 0 && Number(hp) < strikeRange('counter', star, ctx)[1]; }

// 四节：遇敌（第一关，用户 12-15 定）—— HP 上限越高越容易出高星。按 min 从高到低匹配第一档
// P41-1 B（用户 12-21 定）：等级越高越容易出 4~5★。HP 上限 = 30 + (Lv-1)×20，所以 min 就是等级门槛：
//   L1~2（<60）85/15 · L3~4（60~）65/35 · L5~6（100~）35/35/20/10 · L7~8（150~）出 5★ · L9+（190~）4~5★ 占一半
export const ENCOUNTER_STARS = [
  { min: 190, w: { 1: 10, 2: 15, 3: 25, 4: 30, 5: 20 } },
  { min: 150, w: { 1: 20, 2: 25, 3: 25, 4: 20, 5: 10 } },
  { min: 100, w: { 1: 35, 2: 35, 3: 20, 4: 10 } },
  { min: 60, w: { 1: 65, 2: 35 } },
  { min: 0, w: { 1: 85, 2: 15 } }
];
// 数据可覆盖（sub.progression.encounterStars，同结构）；2~7 关的表以后另给，现在都用第一关这张
export function encounterStarTable(sub) {
  const t = sub && sub.progression && Array.isArray(sub.progression.encounterStars) ? sub.progression.encounterStars : null;
  return t && t.length ? t : ENCOUNTER_STARS;
}
export function encounterStarWeights(hpMax, sub) {
  const t = encounterStarTable(sub).slice().sort(function (a, b) { return (Number(b.min) || 0) - (Number(a.min) || 0); });
  const hp = Number(hpMax) || 0;
  for (const row of t) if (hp >= (Number(row.min) || 0)) return row.w;
  return t[t.length - 1].w;
}
export function encounterStar(hpMax, rng, sub) {
  const w = encounterStarWeights(hpMax, sub);
  const stars = Object.keys(w).map(Number).filter(function (s) { return s >= STAR_MIN && s <= STAR_MAX && Number(w[s]) > 0; }).sort();
  if (!stars.length) return STAR_MIN;
  const total = stars.reduce(function (s, k) { return s + Number(w[k]); }, 0);
  let x = unit(rng) * total;
  for (const s of stars) { if (x < Number(w[s])) return s; x -= Number(w[s]); }
  return stars[stars.length - 1];
}

// 六节：高星出更难的词 —— 1~2★ 2 音节；3★ 2~3；4~5★ 3 音节以上
export function starSyllRange(star) {
  const s = starOf(star);
  if (s <= 2) return [2, 2];
  if (s === 3) return [2, 3];
  return [3, Infinity];
}
// 词池按星级过滤（w.sylls = 音节数组）；过滤后空了 → 退回全池
export function wordsForStar(words, star) {
  const list = Array.isArray(words) ? words : [];
  const r = starSyllRange(star);
  const out = list.filter(function (w) { const n = w && Array.isArray(w.sylls) ? w.sylls.length : 0; return n >= r[0] && n <= r[1]; });
  return out.length ? out : list;
}

// ---------- P22-1 打斗动画框（16:9）：背景图按关选、敌人按星级 / Boss 定大小 ----------
// 背景素材 assets/bg/*.jpg（1344×756）；P31（用户 12-20「背景随机、要分关」）：每关一个列表，开战时随机挑一张存进 battle.bgKey，
//   整场不换（spell 每回合重画 innerHTML，在 stageBgSrc 里随手随机会闪）；没配置的图（室内 / 以后的关）用 L1 的列表
export const STAGE_BGS = { L1: ['L1-1', 'L1-2', 'L1-3', 'L1-4'], L2: ['L2'], G1: ['G1'] };   // P44 §7a：守阁 Boss 战用 assets/bg/G1.jpg（startBossBattle 设 battle.subId）
export function stageBgList(subId) {
  return Object.prototype.hasOwnProperty.call(STAGE_BGS, subId) ? STAGE_BGS[subId] : STAGE_BGS.L1;
}
export function stageBgSrc(battle) {
  const list = stageBgList(battle && battle.subId);
  const key = battle && battle.bgKey;
  return 'assets/bg/' + (list.indexOf(key) !== -1 ? key : list[0]) + '.jpg';   // 没 bgKey（或不是这关的）→ 列表第 0 张
}
// 等概率、允许和上一场重复（用户：随机就行）
export function pickBgKey(subId, rng) {
  const list = stageBgList(subId);
  const r = Number(typeof rng === 'function' ? rng() : Math.random()) || 0;
  return list[Math.min(list.length - 1, Math.max(0, Math.floor(r * list.length)))];
}
export function allStageBgSrcs() {
  const out = [];
  Object.keys(STAGE_BGS).forEach(function (id) { STAGE_BGS[id].forEach(function (k) { out.push('assets/bg/' + k + '.jpg'); }); });
  return out;
}
// 敌人高度占框高的百分比：普通 56 / 精英（4★ 以上）64 / Boss 76；主角固定 62（用户 12-16 定）
//   P27-5（用户 12-19「敌人可以放大一些」）：原 44 / 52 / 68；敌人改为脚踩地面 bottom: 20%，Boss 20 + 76 = 96% 不出框
export const HERO_FRAME_PCT = 62;
export function foePctOf(battle) {
  if (battle && battle.kind === 'boss') return 76;
  return battle && Number(battle.star) >= 4 ? 64 : 56;
}
