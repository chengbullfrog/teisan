// teisan · app/shop（P4-3 → P4-7 收尾 A5）：黒市 = 卡片收集馆。打开 + 点击处理（货架买卡 / 刷新 / 详情；P15-5 起无筛选 / 翻页）。
// 词图 / 语法卡 / 假名 的买卖入口已删（core 函数保留，UI 不暴露）。
import { cardState, markDirty, shelfBuy, shelfFill, shelfRefresh } from '../core.js';
import { showNote } from '../view/panels/hud.js';
import { renderShop } from '../view/panels/shop.js';
import { ensureCards, ensureShop, ensureWords, ensureWordsN4 } from './data.js';
import { art } from './state.js';
import { syncCoins, touch } from './store.js';
import { closeAll } from './ui.js';
import { handleItemShopClick } from './item-shop.js';
import { showCardGet } from './card-get.js';
import { cue } from './sound.js';

// 参数只为兼容旧调用（openShop('blueprint') / openShop('kana')）：现在黑市只有卡片
export async function openShop() {
  await ensureShop();
  await ensureCards(); await ensureWords(); await ensureWordsN4();   // 卡上的词按关卡查 N5 / N4
  const el = document.getElementById('shop-panel');
  if (!el) return;
  art.panelOpen = 'shop';
  cue('menuOpen');   // P22-4：开黑市
  art.shopKind = 'cards';   // P11-7：同一个 #shop-panel 也给道具屋用（shopKind = 'items'）
  art.shopTab = 'cards';
  art.cardDetail = null;
  // P14-4：货架空位免费补（第一次进店 = 摆 12 张；之后新解锁的卡补进空位）
  const f = art.cards ? shelfFill(art.save, art.cards, Math.random) : null;
  if (f && f.changed) { art.save = markDirty(f.save); touch(); }
  el.hidden = false;
  renderShop();
}

export function handleShopClick(ev) {
  const t = ev.target;
  if (!t || !t.closest) return;
  if (t.closest('[data-shop-close]')) { closeAll(); return; }
  if (art.shopKind === 'items') { handleItemShopClick(t); return; }   // P11-7：道具屋
  handleCardClick(t);
}

// ---- P4-6：カード页签 ----
const CARD_FLY_MS = 900;
export function handleCardClick(t) {
  // P15-5：黑市图鉴网格（筛选 关 / 星级 / 状态 + 翻页）已拿掉 —— 对应的点击处理一并删除；全部卡片看 背包 → カード
  if (t.closest('[data-card-detail-close]')) { art.cardDetail = null; renderShop(); return true; }
  const det = t.closest('[data-card-detail]');
  if (det) {
    const c = art.cards && art.cards.byId[det.getAttribute('data-card-detail')];
    if (c && cardState(art.save, c) !== 'locked') { art.cardDetail = c.id; renderShop(); }   // 未解锁不可点
    return true;
  }
  if (t.closest('[data-shelf-refresh]')) {   // P14-4：刷新货架（第一次免费，之后收费）
    const rf = shelfRefresh(art.save, art.cards, Math.random);
    if (!rf.ok) { showNote(rf.reason === 'coins' ? { k: 'shop.noCoins', v: { cost: rf.cost } } : 'shop.shelfEmpty'); return true; }
    art.save = markDirty(rf.save); touch(); syncCoins();
    art.cardDetail = null;
    renderShop();
    showNote(rf.cost ? { k: 'shop.shelfRefreshedCost', v: { cost: rf.cost } } : 'shop.shelfRefreshedFree');
    return true;
  }
  const buy = t.closest('[data-card-buy]');
  if (!buy) return false;
  const r = shelfBuy(art.save, art.cards, buy.getAttribute('data-card-buy'));   // P14-4：只能买架上的
  if (!r.ok) {
    showNote(r.reason === 'coins' ? { k: 'shop.noCoins', v: { cost: r.cost } } : r.reason === 'locked' ? 'shop.locked' : r.reason === 'owned' ? 'shop.owned' : r.reason === 'rainbow' ? 'shop.notForSale' : r.reason === 'shelf' ? 'shop.notOnShelf' : 'shop.cannotBuy');   // P12-10
    return true;
  }
  art.save = markDirty(r.save); touch(); syncCoins();
  renderShop();
  cardFly(r.card.id);
  showNote('shop.gotCard', { name: r.card.name, cost: r.cost });
  showCardGet(r.card, { collected: true });   // P14-2：得卡动画（收下后回到黑市）；P17-a A：翻面后盖「収集済み」章
  return true;
}

// 收入动画：rotateY 一圈 → 放大 → 飞入图鉴计数 → 原位打勾（CSS 动画；prefers-reduced-motion 时直接打勾）
function cardFly(id) {
  art.cardFlies = (art.cardFlies || 0) + 1;
  try {
    const el = document.querySelector('#shop-panel [data-card-id="' + id + '"]');
    const dex = document.querySelector('#shop-panel [data-card-dex]');
    if (!el || !dex || !el.getBoundingClientRect || !document.body) return;
    const a = el.getBoundingClientRect();
    const b = dex.getBoundingClientRect();
    const fly = el.cloneNode(true);
    fly.removeAttribute('data-card-id');
    fly.classList.add('card-fly');
    fly.style.left = a.left + 'px'; fly.style.top = a.top + 'px'; fly.style.width = a.width + 'px'; fly.style.height = a.height + 'px';
    fly.style.setProperty('--dx', Math.round(b.left + b.width / 2 - (a.left + a.width / 2)) + 'px');
    fly.style.setProperty('--dy', Math.round(b.top + b.height / 2 - (a.top + a.height / 2)) + 'px');
    document.body.appendChild(fly);
    el.classList.add('is-just-owned');
    setTimeout(function () { try { fly.remove(); } catch (err) {} }, CARD_FLY_MS + 60);
  } catch (err) { /* 动画失败不影响购买 */ }
}
