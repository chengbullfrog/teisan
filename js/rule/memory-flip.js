// teisan · rule/memory-flip（P4-3b：小怪发怒·记忆翻面 —— 玩法逻辑定稿 3.3，用户拍板 1A/2B/3B/4A）
// 纯函数：不碰 DOM、不改 save；状态挂在 battle.spell 上（与 core 的拼词原语同一风格）。由 mode/spell.js 调用。
//   触发：小怪 HP 首次 ≤66%、≤33% 各一次（每场 ≤2 次，同档不重复，不回退）
//   记忆 3 秒（只显示假名）→ 全部翻背面（位置不变，禁止 shuffle）→ 按目标序列顺序点格
//   全对 = kanaDamage 满伤（无半伤）；失误 3 次 / 超时 = 本回合失败
//   开关：save.settings.memoryFlip，缺省 = 开（只有 === false 才关）
import { battleSubOf, spellHitDamage, toHiragana } from '../core.js';

export const MEMORY_TIERS = [0.66, 0.33];     // 血量阈值（按顺序各触发一次）
export const MEMORY_RAGE_MS = 600;            // 发怒动画
export const MEMORY_SHOW_MS = 3000;           // 记忆期（不计入翻牌限时）
export const MEMORY_FLIP_MS = 180;            // 单张翻面
export const MEMORY_FLIP_STAGGER_MS = 20;     // 错峰
export const MEMORY_REVEAL_MS = 300;          // 点一张揭示多久
export const MEMORY_MISS_MAX = 3;             // 失误上限
export const MEMORY_PHASES = ['rage', 'memorize', 'flip', 'recall'];
export const MEMORY_FAIL_REASON = 'ミス 3 かい';

export function isOn(save) {
  return !(save && save.settings && save.settings.memoryFlip === false);
}

// 现在该触发哪一档：返回档位下标（0 = 66%，1 = 33%），不触发返回 -1。
// done：已触发过的档位下标数组。一次掉血跨过两档时先触发 66%，下一回合再触发 33%（每档各一次）。
export function rageTier(hp, maxHp, done) {
  const max = Number(maxHp) || 0;
  if (!(max > 0)) return -1;
  const ratio = Math.max(0, Number(hp) || 0) / max;
  if (ratio <= 0) return -1;                    // 已经打死，不发怒
  const fired = Array.isArray(done) ? done : [];
  for (let i = 0; i < MEMORY_TIERS.length; i += 1) {
    if (fired.indexOf(i) !== -1) continue;
    if (ratio <= MEMORY_TIERS[i] + 1e-9) return i;
  }
  return -1;
}

// 全部翻面所需时间（最后一张开始翻 + 单张时长）
export function flipDuration(n) {
  const k = Math.max(1, Number(n) || 0);
  return MEMORY_FLIP_MS + MEMORY_FLIP_STAGGER_MS * (k - 1);
}

// 翻牌期状态：need = 目标音节（平假名），step = 下一个要点第几个
export function newRecall(target) {
  const need = target && Array.isArray(target.sylls) ? target.sylls.map(toHiragana) : [];
  return { need: need, step: 0, misses: 0, seq: [], solved: [], clues: [], peek: -1 };
}

// 点第 i 格：'ok'（顺序对）/ 'done'（全部按对）/ 'miss'（错，保持揭示作线索）/ 'fail'（失误满 3 次）/ 'ignored'
// 只认「目标序列第 step 个」：牌对但顺序错 = 失误。已按对的格不能再点；判错的格可以再点（后面可能用得上）。
export function recallPick(rc, tray, i) {
  if (!rc || !Array.isArray(tray) || i < 0 || i >= tray.length) return 'ignored';
  if (rc.step >= rc.need.length || rc.misses >= MEMORY_MISS_MAX) return 'ignored';
  if (rc.solved.indexOf(i) !== -1) return 'ignored';
  const k = toHiragana(tray[i]);
  rc.peek = i;
  rc.seq.push(k);
  if (k === rc.need[rc.step]) {
    rc.solved.push(i);
    rc.step += 1;
    return rc.step >= rc.need.length ? 'done' : 'ok';
  }
  rc.misses += 1;
  if (rc.clues.indexOf(i) === -1) rc.clues.push(i);
  return rc.misses >= MEMORY_MISS_MAX ? 'fail' : 'miss';
}

// 本回合结算：全对 → kanaDamage 满伤；失败（失误满 / 超时）→ 不扣血，照常给出「× 正解（中文）／你拼的是」
export function resolveRecall(battle, save, outcome) {
  const sp = battle.spell;
  const t = sp.target;
  const rc = sp.recall || newRecall(t);
  const o = outcome || {};
  const timeout = !!o.timeout;
  const ok = !timeout && rc.step >= rc.need.length && rc.need.length > 0;
  const damage = ok ? spellHitDamage(t.reading, save, battleSubOf(battle)) : 0;   // P10-1：与普通拼对同一伤害
  if (ok) battle.monsterHp = Math.max(0, Math.round((battle.monsterHp - damage) * 10) / 10);
  sp.last = { ok: ok, timeout: timeout, damage: damage, word: t.word, reading: t.reading, zh: t.zh,
    typed: rc.seq.join(''), reason: timeout ? 'じかんぎれ' : (ok ? '' : MEMORY_FAIL_REASON),
    memory: true, misses: rc.misses };
  sp.input = []; sp.row = null;
  sp.recall = null;
  sp.phase = 'attack';
  if (battle.monsterHp <= 0) { sp.phase = 'result'; sp.result = 'win'; }
  return sp.last;
}
