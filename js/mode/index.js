// teisan · mode/index（P4-3：战斗模式统一入口）
// 野怪 = spell（拼假名）；Boss 本体 = card（点词卡）；野怪但没有可出题的词 → 回退 card（定稿 3.1）。
// 换模式只改这里（或改 MODES 表），app/main.js 一行不改。
import { createSpellMode, spellPoolFor } from './spell.js';
import { createCardMode } from './card.js';

export const MODES = { spell: createSpellMode, card: createCardMode };

export function modeOf(battle, save, pools) {
  if (!battle || battle.kind === 'boss') return 'card';
  return spellPoolFor(save, pools).words.length ? 'spell' : 'card';
}

// createBattle(kind, pools[, host]) → { open, render(root), onInput(evt), isOpen(), close(), result, … }
export function createBattle(kind, pools, host) {
  const make = MODES[kind];
  if (!make) throw new Error('未知的战斗模式：' + kind);
  return make(host || { rules: {} }, pools || null);
}
