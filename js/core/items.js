// teisan · core/items（P11-7：道具屋の盲買い —— 纯逻辑，零 DOM，不 import 别的 core 模块）
// 用户 2026-12-14：卡片 = 收集（黑市）；回血靠道具屋的「盲买」道具。任务书 docs/tasks/P11-用户9条实测问题.md 第 7 节。
//   货架一次 4 件；每件只给 日文名 + 注音 + 1~2 个随机关键词（中文），不给效果；买下才揭晓
//   效果只有三种（第一版不扩）：heal_small 回 30 / heal_full 回满 / cure 清异常（没有异常系统 → 先当回 15）
//   价格 15~40；卖回七折（向下取整）；钱不够买不了；惩罚只是亏钱 —— 道具没有坏效果，不会一买就死
// 数据：levels/n5/items.json（甜心出）。读不到 / 形状不对 / 一件能用的都没有 → 用下面的内置兜底目录（不白屏、不空货架）
//   items.json 形状：{ version, items: { "item.herb": { ja, reading, zhKey | keys[], keysEn?[], effect, price } } }

export const ITEM_EFFECTS = Object.freeze(['heal_small', 'heal_full', 'cure']);
export const ITEM_HEAL = Object.freeze({ heal_small: 30, cure: 15 });   // heal_full = 回满（按上限算）
export const ITEM_PRICE_MIN = 15;
export const ITEM_PRICE_MAX = 40;
export const ITEM_SHELF_SIZE = 4;
export const ITEM_SELL_RATE = 0.7;

// 内置兜底（items.json 到位后不再用）。名字都是 N5 能读的词；keys = 给不会读的人的一点点线索（不直说效果）
export const ITEM_FALLBACK = Object.freeze({
  version: 1,
  items: {
    'item.herb':     { ja: '薬草',   reading: 'やくそう',   keys: ['草', '药'],     keysEn: ['grass', 'medicine'], effect: 'heal_small', price: 15 },
    'item.potion':   { ja: '傷薬',   reading: 'きずぐすり', keys: ['伤口', '药'],   keysEn: ['wound', 'medicine'], effect: 'heal_full',  price: 40 },
    'item.antidote': { ja: '毒消し', reading: 'どくけし',   keys: ['毒', '消'],     keysEn: ['poison', 'erase'],   effect: 'cure',       price: 20 },
    'item.bandage':  { ja: '包帯',   reading: 'ほうたい',   keys: ['布', '缠'],     keysEn: ['cloth', 'wrap'],     effect: 'heal_small', price: 18 },
    'item.candy':    { ja: '飴玉',   reading: 'あめだま',   keys: ['甜', '圆'],     keysEn: ['sweet', 'round'],    effect: 'cure',       price: 15 },
    'item.elixir':   { ja: '元気水', reading: 'げんきみず', keys: ['水', '精神'],   keysEn: ['water', 'spirit'],   effect: 'heal_full',  price: 36 }
  }
});

function itNum(v, d) { const n = Number(v); return Number.isFinite(n) ? n : d; }
function itKeys(v) {
  if (Array.isArray(v)) return v.map(function (x) { return String(x || '').trim(); }).filter(Boolean);
  if (typeof v === 'string') return v.split(/[、,，\s／/]+/).map(function (x) { return x.trim(); }).filter(Boolean);
  return [];
}

// items.json → { list:[…], byId:{…}, fallback:boolean }。坏条目丢掉；价格夹到 15~40；没有能用的 → 兜底目录
export function normalizeItems(json) {
  const src = json && typeof json === 'object' && json.items && typeof json.items === 'object' && !Array.isArray(json.items) ? json.items : null;
  const list = [];
  if (src) {
    for (const id of Object.keys(src)) {
      const x = src[id];
      if (!x || typeof x !== 'object') continue;
      const ja = String(x.ja || '').trim();
      if (!ja || ITEM_EFFECTS.indexOf(x.effect) < 0) continue;
      const keys = itKeys(x.keys).length ? itKeys(x.keys) : itKeys(x.zhKey);
      list.push({
        id: id, ja: ja, reading: String(x.reading || '').trim(), effect: x.effect,
        keys: keys, keysEn: itKeys(x.keysEn),
        price: Math.max(ITEM_PRICE_MIN, Math.min(ITEM_PRICE_MAX, Math.round(itNum(x.price, ITEM_PRICE_MIN))))
      });
    }
  }
  if (!list.length) {
    if (json === ITEM_FALLBACK) return { list: [], byId: {}, fallback: true };
    const fb = normalizeItems(ITEM_FALLBACK);
    return { list: fb.list, byId: fb.byId, fallback: true };
  }
  const byId = {};
  for (const it of list) byId[it.id] = it;
  return { list: list, byId: byId, fallback: false };
}

function itRand(rng) {
  const r = typeof rng === 'function' ? Number(rng()) : Math.random();
  return Math.max(0, Math.min(0.999999, Number.isFinite(r) ? r : 0));
}

// 货架：不重复抽 n 件（不够就全上）；每件随机露 1~2 个关键词（en 时有英文关键词用英文）
export function itemShelf(catalog, rng, n, lang) {
  const pool = catalog && Array.isArray(catalog.list) ? catalog.list.slice() : [];
  const want = Math.min(pool.length, Math.max(0, Math.trunc(itNum(n, ITEM_SHELF_SIZE))));
  const out = [];
  while (out.length < want) {
    const it = pool.splice(Math.floor(itRand(rng) * pool.length), 1)[0];
    const keys = (lang === 'en' && it.keysEn.length ? it.keysEn : it.keys).slice();
    const k = Math.min(keys.length, keys.length >= 2 && itRand(rng) < 0.5 ? 2 : 1);
    const hints = [];
    while (hints.length < k) hints.push(keys.splice(Math.floor(itRand(rng) * keys.length), 1)[0]);
    out.push({ id: it.id, hints: hints });
  }
  return out;
}

// 背包里的道具 { id: 个数 }（只留正整数）
export function itemBagOf(save) {
  const src = save && save.items && typeof save.items === 'object' && !Array.isArray(save.items) ? save.items : {};
  const out = {};
  for (const id of Object.keys(src)) {
    const v = Math.trunc(itNum(src[id], 0));
    if (id && v > 0) out[id] = v;
  }
  return out;
}
export function itemCount(save, id) { return itemBagOf(save)[id] || 0; }
export function itemSellPrice(item) { return item ? Math.floor(itNum(item.price, 0) * ITEM_SELL_RATE) : 0; }

// 效果揭晓（数据形态，文案由 app 按 key 取）：{ effect, heal }；heal_full 的 heal = 'full'
export function itemEffectOf(item) {
  if (!item) return null;
  return { effect: item.effect, heal: item.effect === 'heal_full' ? 'full' : (ITEM_HEAL[item.effect] || 0) };
}

function itWithBag(save, bag) {
  const next = Object.assign({}, save);
  if (Object.keys(bag).length) next.items = bag; else delete next.items;
  return next;
}

// 买：→ { ok, save, item, cost } | { ok:false, reason:'unknown'|'coins', cost? }。不改入参
export function buyItem(save, catalog, id) {
  const it = catalog && catalog.byId ? catalog.byId[id] : null;
  if (!it) return { ok: false, reason: 'unknown' };
  const coins = Math.max(0, Math.trunc(itNum(save && save.coins, 0)));
  if (coins < it.price) return { ok: false, reason: 'coins', cost: it.price };
  const bag = itemBagOf(save);
  bag[id] = (bag[id] || 0) + 1;
  const next = itWithBag(save, bag);
  next.coins = coins - it.price;
  return { ok: true, save: next, item: it, cost: it.price };
}

// 卖：七折 → { ok, save, item, gain } | { ok:false, reason:'unknown'|'none' }
export function sellItem(save, catalog, id) {
  const it = catalog && catalog.byId ? catalog.byId[id] : null;
  if (!it) return { ok: false, reason: 'unknown' };
  const bag = itemBagOf(save);
  if (!bag[id]) return { ok: false, reason: 'none' };
  bag[id] -= 1;
  if (!bag[id]) delete bag[id];
  const gain = itemSellPrice(it);
  const next = itWithBag(save, bag);
  next.coins = Math.max(0, Math.trunc(itNum(save && save.coins, 0))) + gain;
  return { ok: true, save: next, item: it, gain: gain };
}

// 用：hpMax 由调用方给（heroHpMax）。HP 已满 → 不消耗（reason:'full'）；回血不超过上限
//   → { ok, save, item, healed } | { ok:false, reason:'unknown'|'none'|'full' }
export function useItem(save, catalog, id, hpMax) {
  const it = catalog && catalog.byId ? catalog.byId[id] : null;
  if (!it) return { ok: false, reason: 'unknown' };
  const bag = itemBagOf(save);
  if (!bag[id]) return { ok: false, reason: 'none' };
  const max = Math.max(1, Math.trunc(itNum(hpMax, 1)));
  const hp0 = save && typeof save.hp === 'number' && Number.isFinite(save.hp) ? Math.max(0, Math.trunc(save.hp)) : max;
  if (hp0 >= max) return { ok: false, reason: 'full' };
  const eff = itemEffectOf(it);
  const hp1 = eff.heal === 'full' ? max : Math.min(max, hp0 + eff.heal);
  bag[id] -= 1;
  if (!bag[id]) delete bag[id];
  const next = itWithBag(save, bag);
  next.hp = hp1;
  return { ok: true, save: next, item: it, healed: hp1 - hp0 };
}

// 道具屋老板是谁：role:'itemshop'（甜心以后在地图数据里标）> 12-14 默认 n-wrench-1（(6,32) 道具屋の親方）
//   不按名字认：build_map.py 生成的 L1 里 n-wrench-3 还顶着复制来的「道具屋の親方」名字（d10ccf2 只改了 L1.json 没改生成脚本）
export const ITEMSHOP_DEFAULT = Object.freeze(['n-wrench-1']);
export function isItemShopkeeper(npc) {
  if (!npc || typeof npc !== 'object') return false;
  if (npc.role === 'itemshop') return true;
  if (npc.role) return false;
  return ITEMSHOP_DEFAULT.indexOf(npc.id) >= 0;
}
