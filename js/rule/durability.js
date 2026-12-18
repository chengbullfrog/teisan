// teisan · rule/durability（P4-3：耐久做成可选模块，默认关闭 —— X-17）
// 开关：save.settings.durability === true 才生效；关掉时 beforeUse 永远 ok、afterUse 原样返回。
// 打开后按原规则跑：每词耐久 3（DURABILITY_MAX）/ 单场同一词最多用 2 次（BATTLE_USE_MAX）。
// 纯函数：不碰 DOM、不改入参；只 import core 的耐久原语（实现保留在 core，见 玩法逻辑定稿 五）。
import {
  durabilityOf, spendDurability, markBattleUsed, durabilityHearts, pickPlayableCards, BATTLE_USE_MAX, DURABILITY_MAX
} from '../core.js';

export const REASON_REVIEW = '復習が必要です';
export const REASON_BATTLE_MAX = 'この たんごは もう つかえない';

export function isOn(save) {
  return !!(save && save.settings && save.settings.durability === true);
}

// 用卡前检查：耐久 0 → 要复习；本场已用满 BATTLE_USE_MAX 次 → 不能再用（battle 可省略）
export function beforeUse(save, card, battle) {
  if (!isOn(save)) return { ok: true, reason: '' };
  const id = card && card.id;
  if (durabilityOf(save, id) <= 0) return { ok: false, reason: REASON_REVIEW };
  const used = battle && battle.battleUsed ? (Number(battle.battleUsed[id]) || 0) : 0;
  if (used >= BATTLE_USE_MAX) return { ok: false, reason: REASON_BATTLE_MAX };
  return { ok: true, reason: '' };
}

// 用卡后结算：耐久 -1，返回新存档（不改入参）；关闭时原样返回同一个对象
export function afterUse(save, card) {
  if (!isOn(save)) return save;
  const r = spendDurability(save, card && card.id);
  return r.ok ? r.save : save;
}

// 界面显示用：关闭时返回空串（不显示心）
export function hearts(save, cardId) {
  return isOn(save) ? durabilityHearts(durabilityOf(save, cardId)) : '';
}

// 这张词卡现在能不能用（关闭时永远能用）
export function usable(save, cardId) {
  return !isOn(save) || durabilityOf(save, cardId) > 0;
}

// 战斗里显示用的耐久值：关闭时视为满耐久（不会被判「要复习」）
export function valueOf(save, cardId) {
  return isOn(save) ? durabilityOf(save, cardId) : DURABILITY_MAX;
}

// 本场计数（单场上限 2，原 markBattleUsed）：关闭时不计数、永远 ok
export function countUse(battle, card, save) {
  if (!isOn(save)) return { ok: true, reason: '', used: 0 };
  return markBattleUsed(battle, card && card.id);
}

// 抽牌保底：开着时优先耐久 > 0 的词（原 pickPlayableCards）；关闭时按原顺序取前 n 张
export function pickPlayable(cards, save, n, rng) {
  if (isOn(save)) return pickPlayableCards(cards, save, n, rng);
  return { cards: (Array.isArray(cards) ? cards : []).slice(0, Math.max(0, n)), allDead: false };
}
