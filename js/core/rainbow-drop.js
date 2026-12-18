// teisan · core/rainbow-drop（P13-3）：炫彩卡掉落 —— 只有打败 BOSS 和「特定敌人」才拿得到，可以反复刷；黑市永远买不到（P12-10）。
// 纯逻辑。掉落表读 cards.json 的 rainbowDrops（甜心的数据）：
//   "rainbowDrops": [ { "from": "boss1", "card": "b001", "rate": 1 }, { "from": "m07", "card": "m07-rb", "rate": 0.02 } ]
//   from = BOSS id 或 小怪立绘 id（战斗里的 cardMonster）；rate = 0~1（每次打赢掷一次）
// 数据没给表时的默认：每只 BOSS 打赢必掉它自己的 BOSS 卡（rate 1）；「特定敌人」没有默认，等数据。
import { bossIdOfCard, cardIsRainbow, cardIsWide, cardSaveOf } from './cards.js';

// 数据 → 规范化掉落表（坏条目丢掉；card 必须是数据里的炫彩卡）
export function rainbowDropTable(data, raw) {
  const byId = data && data.byId ? data.byId : {};
  const src = Array.isArray(raw) ? raw : null;
  const out = [];
  if (src) {
    for (const e of src) {
      if (!e || typeof e.from !== 'string' || !e.from || typeof e.card !== 'string') continue;
      const card = byId[e.card];
      if (!card || !cardIsRainbow(card)) continue;
      const rate = Number(e.rate);
      if (!(rate > 0)) continue;
      out.push({ from: e.from, card: e.card, rate: Math.min(1, rate) });
    }
    return out;
  }
  const list = data && Array.isArray(data.list) ? data.list : [];
  for (const c of list) {
    if (!c.boss) continue;
    const from = bossIdOfCard(c);   // 数据 bossId 优先，旧 id 兜底
    if (from) out.push({ from: from, card: c.id, rate: 1 });
  }
  return out;
}

// 打赢 fromId（BOSS id / 小怪立绘 id）→ 按表掷骰；中了就收进 cards.owned（+ seen）。不改入参
//   → { save, card, dup }：card = 掉到的卡（没掉 → null）；dup = 早就有了（照样算掉落，可反复刷）
export function rollRainbowDrop(save, data, fromId, rng) {
  const s = Object.assign({}, save || {});
  const table = data && Array.isArray(data.drops) ? data.drops : rainbowDropTable(data, null);
  const r = typeof rng === 'function' ? rng : Math.random;
  if (!fromId) return { save: s, card: null, dup: false };
  for (const e of table) {
    if (e.from !== fromId) continue;
    if (!(Number(r()) < e.rate)) continue;
    const card = data.byId[e.card];
    const cs = cardSaveOf(s);
    const dup = cs.owned.indexOf(card.id) !== -1;
    s.cards = {
      owned: dup ? cs.owned.slice() : cs.owned.concat([card.id]),
      seen: cs.seen.indexOf(card.id) !== -1 ? cs.seen.slice() : cs.seen.concat([card.id])
    };
    return { save: s, card: card, dup: dup };
  }
  return { save: s, card: null, dup: false };
}

// P14-1（甜心定、用户 12-15 修订）：BOSS 掉落 = 第一次打赢必掉它的 BOSS 卡；之后再打（只有二周目起能重打）→ 概率掉一张横版炫彩卡
//   概率：cards.json 的 bossWideRate（0~1），没给 = 5%（BOSS_WIDE_RATE）；小怪的 2% 照旧走 rainbowDrops 表
//   横版炫彩卡 = 不是 BOSS、横版、炫彩（mXX-rb）；先从还没有的里挑，全有了 → 从全部里挑（算重复）
export const BOSS_WIDE_RATE = 0.05;
export function bossWideRate(data) {
  const n = Number(data && data.bossWideRate);
  return n > 0 && n <= 1 ? n : BOSS_WIDE_RATE;
}
export function wideRainbowPool(data) {
  const list = data && Array.isArray(data.list) ? data.list : [];
  return list.filter(function (c) { return !c.boss && cardIsWide(c) && cardIsRainbow(c); });
}
//   → { save, card, dup, rematch }：rematch = 这次是重打（BOSS 卡早就有了）
export function rollBossDrop(save, data, bossId, rng) {
  const r = typeof rng === 'function' ? rng : Math.random;
  const s = Object.assign({}, save || {});
  const table = data && Array.isArray(data.drops) ? data.drops : rainbowDropTable(data, null);
  const own = cardSaveOf(s).owned;
  const first = table.some(function (e) { return e.from === bossId && own.indexOf(e.card) === -1; });
  if (first) return Object.assign(rollRainbowDrop(s, data, bossId, r), { rematch: false });
  const miss = { save: s, card: null, dup: false, rematch: true };
  if (!bossId || !(Number(r()) < bossWideRate(data))) return miss;
  const all = wideRainbowPool(data);
  const fresh = all.filter(function (c) { return own.indexOf(c.id) === -1; });
  const pool = fresh.length ? fresh : all;
  if (!pool.length) return miss;
  const card = pool[Math.min(pool.length - 1, Math.floor(Number(r()) * pool.length))];
  const cs = cardSaveOf(s);
  const dup = cs.owned.indexOf(card.id) !== -1;
  s.cards = {
    owned: dup ? cs.owned.slice() : cs.owned.concat([card.id]),
    seen: cs.seen.indexOf(card.id) !== -1 ? cs.seen.slice() : cs.seen.concat([card.id])
  };
  return { save: s, card: card, dup: dup, rematch: true };
}
