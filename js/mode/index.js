// teisan · mode/index（P4-3：战斗模式统一入口）
// 野怪 / Boss = spell（拼假名；P43-B 起 Boss 也拼词）；没有可出题的词 → 回退 card（定稿 3.1）。
// 换模式只改这里（或改 MODES 表），app/main.js 一行不改。
import { createSpellMode, spellPoolFor } from './spell.js';
import { createCardMode } from './card.js';

export const MODES = { spell: createSpellMode, card: createCardMode };

// P43-B 改 —— 原文：if (!battle || battle.kind === 'boss') return 'card';（Boss 本体战永远点词卡 + 填句型）
//   新文：Boss 也走拼词战（三阶段破盾在 spell 模式里）；没有可出题的词才回退点词卡
//   理由：用户 12-22「战斗方法有点崩溃，得大改」—— 点词卡 Boss 战 Phase 1 能绕过护盾、Phase 2 没动词就卡死（P43 回执）
export function modeOf(battle, save, pools) {
  if (!battle) return 'card';
  return spellPoolFor(save, pools).words.length ? 'spell' : 'card';
}

// createBattle(kind, pools[, host]) → { open, render(root), onInput(evt), isOpen(), close(), result, … }
export function createBattle(kind, pools, host) {
  const make = MODES[kind];
  if (!make) throw new Error('未知的战斗模式：' + kind);
  return make(host || { rules: {} }, pools || null);
}
