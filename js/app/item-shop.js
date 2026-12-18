// teisan · app/item-shop（P11-7：道具屋の盲買い —— 打开 / 买 / 卖 / 用 的胶水层）
// 规则全在 core/items.js（纯逻辑）；画面在 view/panels/item-shop.js。复用 #shop-panel（art.panelOpen = 'shop'，art.shopKind = 'items'），
//   所以 Esc / 手柄 B / 键盘光标 / closeAll 全部沿用黑市那一套，不另起面板。
// 入口：道具屋の親方（core.isItemShopkeeper）按しらべる / 点他 → 直接开店（不是普通对话）。
import { buyItem, examTokenOfNpc, getLang, isItemShopkeeper, itemBagOf, lessonStageOf, itemEffectOf, itemSellPrice, itemShelf, markDirty, normalizeItems, sellItem, useItem } from '../core.js';
import { maxPlayerHp, renderHearts, showNote, updateHud } from '../view/panels/hud.js';
import { renderItemShop } from '../view/panels/item-shop.js';
import { renderBag } from '../view/panels/bag.js';
import { loadJson } from './data.js';
import { art } from './state.js';
import { syncCoins, touch } from './store.js';
import { cue } from './sound.js';

let itemsPromise = null;
// items.json（甜心出）→ 读不到 / 坏了 → core 的内置兜底目录（art.items.fallback = true）
export async function ensureItems() {
  if (art.items) return art.items;
  if (!itemsPromise) itemsPromise = loadJson('levels/n5/items.json');
  art.items = normalizeItems(await itemsPromise);
  if (art.items.fallback) console.warn('[teisan] levels/n5/items.json 读不到或没有可用道具：道具屋用内置兜底目录');
  return art.items;
}

// 效果 → 文案 key + 数（视图模型用；heal_full 不带数）
function itemEffKey(it) {
  const e = itemEffectOf(it);
  return e ? { key: 'item.eff.' + e.effect, n: e.heal === 'full' ? '' : e.heal } : null;
}
function itemRow(it, n) {
  return { id: it.id, ja: it.ja, reading: it.reading, n: n, gain: itemSellPrice(it), eff: itemEffKey(it) };
}
function ownedRows() {
  const cat = art.items;
  const bag = itemBagOf(art.save);
  return Object.keys(bag).filter(function (id) { return cat && cat.byId[id]; }).map(function (id) { return itemRow(cat.byId[id], bag[id]); });
}

// 背包「道具」页的视图模型（renderBag 前刷新）
export function refreshItemBag() {
  art.itemBagVM = art.items ? ownedRows() : [];
  return art.itemBagVM;
}

// 货架视图模型：效果只在本次开店里买过的那几件上揭晓（art.itemReveal）
function refreshItemShop() {
  const cat = art.items;
  const coins = (art.save && art.save.coins) || 0;
  const reveal = art.itemReveal || {};
  art.itemShop = {
    coins: coins,
    shelf: (art.itemShelf || []).map(function (s) {
      const it = cat.byId[s.id];
      return { id: it.id, ja: it.ja, reading: it.reading, hints: s.hints, price: it.price, canBuy: coins >= it.price, reveal: reveal[it.id] ? itemEffKey(it) : null };
    }),
    bag: ownedRows(),
    clue: art.itemClue ? { who: art.itemClue.who, key: art.itemClue.key } : null   // P12-8：親方的方位线索（app/clues.js）
  };
  return art.itemShop;
}

export async function openItemShop() {
  await ensureItems();
  const el = document.getElementById('shop-panel');
  if (!el) return false;
  art.panelOpen = 'shop';
  cue('menuOpen');   // P22-4：开道具屋
  art.shopKind = 'items';
  art.itemShelf = itemShelf(art.items, Math.random, 4, getLang());   // 每次开店重新上货（4 件）
  art.itemReveal = {};
  el.hidden = false;
  refreshItemShop();
  renderItemShop();
  return true;
}

// 道具屋の親方 若名下挂着证（lessons.json tokens.*.npc = 他的 id）就先让考试走：
//   考试现在能考（state 'ok'）→ 让课程流程先走（返回 false）；还早 / 已拿到 / 没开放 / 名下没证 → 开店。返回 true = 开了店
//   P23-4 起「かずの あかし」改由 かずの先生（n-wrench-2）当考官，親方名下暂时没有证 → 总是直接开店
export function itemShopTalk(npc) {
  if (!isItemShopkeeper(npc)) return false;
  const stage = art.sub ? lessonStageOf(art.sub) : null;
  const ex = stage && art.save ? examTokenOfNpc(art.save, stage, npc.id || npc.npcId) : null;
  if (ex && ex.state === 'ok') return false;
  openItemShop();
  return true;
}

function itemNoteName(it) { return it.ja; }

// 点击（app/shop.js 的 handleShopClick 在 shopKind === 'items' 时转到这里）。返回 true = 处理了
export function handleItemShopClick(t) {
  const buyB = t.closest('[data-item-buy]');
  if (buyB) {
    const r = buyItem(art.save, art.items, buyB.getAttribute('data-item-buy'));
    if (!r.ok) { showNote(r.reason === 'coins' ? { k: 'item.noCoins', v: { cost: r.cost } } : 'item.none'); return true; }
    art.save = markDirty(r.save); touch(); syncCoins();
    cue('spellOk');   // P22-4：买到（借「拼对」的清脆两声）
    art.itemReveal = Object.assign({}, art.itemReveal, { [r.item.id]: true });
    const e = itemEffKey(r.item);
    showNote({ parts: [{ k: 'item.bought', v: { name: itemNoteName(r.item) } }, { k: e.key, v: { n: e.n } }], sep: '' });
    refreshItemShop(); renderItemShop();
    return true;
  }
  const sellB = t.closest('[data-item-sell]');
  if (sellB) {
    const r = sellItem(art.save, art.items, sellB.getAttribute('data-item-sell'));
    if (!r.ok) { showNote('item.none'); return true; }
    art.save = markDirty(r.save); touch(); syncCoins();
    cue('spellOk');   // P22-4：卖掉
    showNote('item.sold', { name: itemNoteName(r.item), gain: r.gain });
    refreshItemShop(); renderItemShop();
    return true;
  }
  return false;
}

// 背包「道具」页 [使う]：HP 满了不消耗；回血不超过上限（heroHpMax）
export function useItemNow(id) {
  if (!art.items) return false;
  const r = useItem(art.save, art.items, id, maxPlayerHp());
  if (!r.ok) { showNote(r.reason === 'full' ? 'item.full' : 'item.none'); return false; }
  art.save = markDirty(r.save); touch();
  renderHearts(); updateHud();
  showNote('item.used', { name: itemNoteName(r.item), n: r.healed });
  refreshItemBag(); renderBag();
  return true;
}
