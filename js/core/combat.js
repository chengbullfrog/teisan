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
export function armorReduce(roll, save) {
  return Math.max(1, Math.round(Number(roll) || 0) - armorTotal(save));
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

// 敌人一次出手（kind = 'counter' 拼对后还击 | 'timeout' 超时（P19-1）| 'miss' 拼错惩罚）：{ kind, roll, armor, dmg, range }
export function enemyStrike(kind, star, save, rng) {
  const k = kind === 'miss' || kind === 'timeout' ? kind : 'counter';
  const range = k === 'miss' ? missRange(star) : k === 'timeout' ? timeoutRange(star) : counterRange(star);
  const roll = triRoll(range[0], range[1], rng);
  return { kind: k, roll: roll, armor: armorTotal(save), dmg: armorReduce(roll, save), range: range };
}
// 八节 ⑧：HP 低于该星还击上限 → 血条闪红（「あぶない」）
export function hpDanger(hp, star) { return Number(hp) > 0 && Number(hp) < counterRange(star)[1]; }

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
export const STAGE_BGS = { L1: ['L1-1', 'L1-2', 'L1-3', 'L1-4'], L2: ['L2'] };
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
