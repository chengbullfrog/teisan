// teisan · core/death-penalty（P12-7：战死惩罚 A+B —— 纯逻辑，零 DOM）
// 12-14 用户拍板（docs/tasks/P12-…md P12-7）：HP 归零战死 →
//   A：掉 10% 金币（向下取整，最少 0）
//   B：随机丢 1 件道具（背包 itemBagOf 里按「件」等概率抽 1 件，个数 -1；不丢卡）
//   学习成果永远不丢：学过的词 / 掌握度 / 词库 / 图鉴（cards）/ 印（stamps）/ 钥匙 / 击杀数 —— 本函数只碰 coins 与 items
//   没有道具 → 只掉金币；没有金币也没有道具 → 无损失
import { itemBagOf } from './items.js';

export const DEATH_COIN_RATE = 0.1;

function dpNum(v) { const n = Number(v); return Number.isFinite(n) ? n : 0; }

// → { save, coins: 掉了几枚, item: 丢掉的道具 id | null }。不改入参；rng 注入可复现
export function deathPenalty(save, rng) {
  const s = save && typeof save === 'object' ? save : {};
  const have = Math.max(0, Math.trunc(dpNum(s.coins)));
  const lost = Math.floor(have * DEATH_COIN_RATE);
  const next = Object.assign({}, s, { coins: have - lost });
  const bag = itemBagOf(s);
  const ids = Object.keys(bag).sort();
  let item = null;
  const total = ids.reduce(function (a, id) { return a + bag[id]; }, 0);
  if (total > 0) {
    const r = typeof rng === 'function' ? dpNum(rng()) : Math.random();
    let k = Math.floor(Math.max(0, Math.min(0.999999, r)) * total);
    for (const id of ids) { if (k < bag[id]) { item = id; break; } k -= bag[id]; }
    bag[item] -= 1;
    if (bag[item] <= 0) delete bag[item];
    if (Object.keys(bag).length) next.items = bag; else delete next.items;
  }
  return { save: next, coins: lost, item: item };
}
