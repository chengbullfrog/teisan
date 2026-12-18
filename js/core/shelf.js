// teisan · core/shelf（P14-4）：黑市货架 —— 每次只摆 12 张卡，不是每次都能看到全部可买的卡（用户 12-15）。纯逻辑，零 DOM。
//   货架池 = 已解锁（打倒过）、还没买、能买（不是 BOSS / 炫彩）的普通卡
//   存档 cardShelf = { ids: [≤12 张卡 id], freeUsed: 第一次免费刷新用掉了没, n: 刷新了几次 }（没开过店就不写字段）
//   空位自动补：货架不满 12 张（池子小 / 新解锁了卡）→ 进店时免费补上空位；已买的卡留在架上打勾，占着位子
//   刷新：重摆 12 张（优先摆这次架上没有的）；第一次免费，之后每次收 shelfRefreshCost 币（cards.json 可改，默认 10）
import { cardBuyable, cardState, buyCard } from './cards.js';

export const SHELF_SIZE = 12;
export const SHELF_REFRESH_COST = 10;

export function shelfRefreshCost(data) {
  const n = Number(data && data.shelfRefreshCost);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : SHELF_REFRESH_COST;
}

export function shelfHas(raw) {
  return !!raw && typeof raw === 'object' && Array.isArray(raw.ids);
}

export function normalizeShelf(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const ids = Array.isArray(r.ids) ? Array.from(new Set(r.ids.filter(function (t) { return typeof t === 'string' && t; }))).slice(0, SHELF_SIZE) : [];
  const n = Math.floor(Number(r.n));
  return { ids: ids, freeUsed: r.freeUsed === true, n: n > 0 ? n : 0 };
}

export function shelfOf(save) {
  return normalizeShelf(save && save.cardShelf);
}

// 货架池：已解锁、没买、能买
export function shelfPool(save, data) {
  const list = data && Array.isArray(data.list) ? data.list : [];
  return list.filter(function (c) { return !c.boss && cardBuyable(c) && cardState(save, c) === 'open'; });
}

// 从 arr 里随机挑 n 个（不重复、不改 arr）
function pickN(arr, n, rng) {
  const a = arr.slice();
  const out = [];
  while (a.length && out.length < n) {
    const i = Math.min(a.length - 1, Math.floor(Number(rng()) * a.length));
    out.push(a.splice(i, 1)[0]);
  }
  return out;
}

// 架上还能留的卡：数据里有、能买（数据改了 / 卡变成炫彩 → 下架）
function keepable(data, id) {
  const c = data && data.byId ? data.byId[id] : null;
  return !!c && !c.boss && cardBuyable(c);
}

// 补空位（进店时调）→ { save, changed, added }；不改入参
export function shelfFill(save, data, rng) {
  const r = typeof rng === 'function' ? rng : Math.random;
  const had = shelfHas(save && save.cardShelf);
  const sh = shelfOf(save);
  const kept = sh.ids.filter(function (id) { return keepable(data, id); });
  const room = SHELF_SIZE - kept.length;
  const cand = shelfPool(save, data).filter(function (c) { return kept.indexOf(c.id) === -1; });
  const added = room > 0 ? pickN(cand, room, r).map(function (c) { return c.id; }) : [];
  const changed = !had || added.length > 0 || kept.length !== sh.ids.length;
  if (!changed) return { save: save, changed: false, added: [] };
  const next = Object.assign({}, save || {}, { cardShelf: { ids: kept.concat(added), freeUsed: sh.freeUsed, n: sh.n } });
  return { save: next, changed: true, added: added };
}

// 刷新 → { ok, reason, cost, save }；reason：'coins' = 钱不够、'empty' = 池子是空的（没有能摆的卡）
export function shelfRefresh(save, data, rng) {
  const r = typeof rng === 'function' ? rng : Math.random;
  const sh = shelfOf(save);
  const cost = sh.freeUsed ? shelfRefreshCost(data) : 0;
  const pool = shelfPool(save, data);
  if (!pool.length) return { ok: false, reason: 'empty', cost: cost, save: save };
  const coins = Math.max(0, Number(save && save.coins) || 0);
  if (coins < cost) return { ok: false, reason: 'coins', cost: cost, save: save };
  const fresh = pool.filter(function (c) { return sh.ids.indexOf(c.id) === -1; });
  const first = pickN(fresh, SHELF_SIZE, r);
  const rest = first.length < SHELF_SIZE ? pickN(pool.filter(function (c) { return first.indexOf(c) === -1; }), SHELF_SIZE - first.length, r) : [];
  const ids = first.concat(rest).map(function (c) { return c.id; });
  const next = Object.assign({}, save || {}, { coins: coins - cost, cardShelf: { ids: ids, freeUsed: true, n: sh.n + 1 } });
  return { ok: true, reason: '', cost: cost, save: next };
}

// 只能买架上的卡；架上的照 buyCard 的规则（钱 / 已买 / 没解锁 / 炫彩）
//   原因先后：没这张 / 已买 / 没解锁 / 炫彩（同 buyCard）→ 不在架上（'shelf'）→ 钱不够
export function shelfBuy(save, data, id) {
  if (shelfOf(save).ids.indexOf(id) === -1) {
    const pre = buyCard(Object.assign({}, save || {}, { coins: Infinity }), data, id);
    if (!pre.ok) return Object.assign({}, pre, { save: save });
    return { ok: false, reason: 'shelf', save: save, card: pre.card, cost: 0 };
  }
  return buyCard(save, data, id);
}

export function onShelf(save, id) {
  return shelfOf(save).ids.indexOf(id) !== -1;
}
