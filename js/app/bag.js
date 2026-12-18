// teisan · app/bag（P4-3）：背包打开与点击处理（かな合成 / 领取开局假名 / 旧词图合成）+ 飞船菜单。
// P4-3b（X-17 = C）：复习功能整体下线（耐久退出流程；core 的 reviewWordPaid 等实现保留）。
// P4-4d：背包是菜单「背包」的二级界面（返回 → 一级菜单）；页签 / 翻页 / 九宫格 / 选择模式（pick）的点击都在这里。
// P4-4e：两页签（词卡 / 拼词）；零散假名卡入口删除，拼词只走九宫格。
// P9-2：拼词页删除 → 两页签 词卡 / 语法；背包里不再有九宫格 / 拼写位 / 合成。
import { markDirty, starterKanaPack } from '../core.js';
import { bagState, bagWords, bagPages, renderBag, resetBag } from '../view/panels/bag.js';
import { maxPlayerHp, showNote, updateHud } from '../view/panels/hud.js';
import { ensureCards, ensureKanaIndex, ensureKanaPool, ensureShop, ensureWords, ensureWordsN4 } from './data.js';
import { COLL_PAGE_SIZE, collListNow } from '../view/panels/shop.js';
import { openTrainer } from './learn.js';
import { art } from './state.js';
import { doSave, syncCoins, touch } from './store.js';
import { confirmExit } from './travel.js';
import { closeAll, showModal } from './ui.js';
import { tx, zhAttr } from './texts.js';
import { ensureItems, refreshItemBag, useItemNow } from './item-shop.js';
import { weaponEquip } from '../rule/weapons.js';
import { cue } from './sound.js';

// ---- 背包 ----
// opts = renderBag 的选项（{ mode:'view'|'pick', filter, onPick, page }）+ from:'menu'（从菜单进 → 「返回」回菜单）
export async function openBag(opts) {
  cue('menuOpen');   // P22-4：开背包
  resetBag(opts);
  await ensureShop();                 // 背包要靠 shop.json 解析词图（kana/meaning）
  // P8a：背包拼词要查 kana-index（开战前也要能加载）
  await ensureKanaIndex();
  await ensureKanaPool();
  await ensureWords();                // P4-7 A6：词卡分类筛选要查 words.json 的 pos
  await ensureItems(); refreshItemBag();   // P11-7：「道具」页
  await ensureCards(); await ensureWordsN4();   // P14-2：「カード」页（怪物卡收藏；卡上的词按关查 N5 / N4）
  art.collPage = 0;
  art.collInfo = null;   // P17-a B：看卡页每次打开背包都回到列表
  const el = document.getElementById('bag-panel');
  if (!el) return;
  art.panelOpen = 'bag';
  el.hidden = false;
  renderBag();
}

// 返回上一级：从菜单进的 → 回一级菜单；其他入口（门槛面板 / Boss 选词）→ 关掉
let bagBackHook = null;   // main 启动时登记「回一级菜单」（避免 bag ↔ menu 循环依赖）
export function setBagBack(fn) { bagBackHook = fn; }
export function bagBack() {
  const st = bagState();
  const toMenu = st.from === 'menu';
  closeAll();
  if (toMenu && typeof bagBackHook === 'function') bagBackHook();
}

export function handleBagClick(ev) {
  const t = ev.target;
  if (!t || !t.closest) return;
  if (t.closest('[data-bag-close]')) { closeAll(); return; }
  if (t.closest('[data-bag-back]')) { bagBack(); return; }
  const st = bagState();
  // P14-2：「カード」页 —— 翻页；点已拥有的卡 = 重看得卡动画（带介绍）
  const collPg = t.closest('[data-coll-page]');
  if (collPg) {
    const pages = Math.max(1, Math.ceil(collListNow().length / COLL_PAGE_SIZE));
    art.collPage = Math.min(pages - 1, Math.max(0, (Number(art.collPage) || 0) + Number(collPg.getAttribute('data-coll-page'))));
    renderBag(); return;
  }
  // P17-a B 改：点已拥有的卡 = 看卡（小怪介绍 + 词），不再重播得卡动画（原：showCardGet(c, { replay: true })，会出「受け取る」）
  const collOpen = t.closest('[data-coll-open]');
  if (collOpen) { const c = art.cards && art.cards.byId[collOpen.getAttribute('data-coll-open')]; if (c) { art.collInfo = c.id; renderBag(); } return; }
  if (t.closest('[data-coll-info-close]')) { art.collInfo = null; renderBag(); return; }
  const tabB = t.closest('[data-bag-tab]');
  if (tabB) { cue('typewriter'); art.collInfo = null; st.tab = tabB.getAttribute('data-bag-tab'); st.page = 0; st.detail = null; renderBag(); return; }
  // P4-7 A6：分类筛选 → 回第 1 页
  const catB = t.closest('[data-bag-cat]');
  if (catB) { st.cat = catB.getAttribute('data-bag-cat') || 'all'; st.page = 0; st.detail = null; renderBag(); return; }
  const pageB = t.closest('[data-bag-page]');
  if (pageB) {
    const pages = bagPages(bagWords().length);
    st.page = Math.min(pages - 1, Math.max(0, (Number(st.page) || 0) + Number(pageB.getAttribute('data-bag-page'))));
    renderBag();
    return;
  }
  // 选择模式（P4-5 Boss 本体战选词）：点格 → 选中 + 回调 onPick(wordId)
  const pickB = t.closest('[data-bag-pick]');
  if (pickB) {
    if (st.mode !== 'pick') return;
    const id = pickB.getAttribute('data-bag-pick');
    st.picked = id;
    renderBag();
    if (typeof st.onPick === 'function') st.onPick(id);
    return;
  }
  const eqB = t.closest('[data-weapon-equip]');   // P16-4 C-1：武器页 装備する / はずす
  if (eqB) {
    const id = eqB.getAttribute('data-weapon-equip') || null;
    const r = weaponEquip(art.save, art.weapons || [], id);
    if (!r.ok) { showNote('bag.weaponNotOwned'); return; }
    art.save = markDirty(r.save); touch(); renderBag();
    showNote(r.weapon ? { k: 'bag.weaponEquipped', v: { name: r.weapon.name } } : 'bag.weaponRemoved');
    return;
  }
  const useB = t.closest('[data-item-use]');   // P11-7：道具页 [使う]
  if (useB) { useItemNow(useB.getAttribute('data-item-use')); return; }
  // 查看模式：点格只看详情（不选中、不回调）
  const wordB = t.closest('[data-bag-word]');
  if (wordB) { st.detail = wordB.getAttribute('data-bag-word'); renderBag(); return; }
  // P9-2：背包「拼词」页删除（用户 2026-12-13：拼假名由假名雨承担）—— 九宫格 / 拼写位 / 合成 的点击分支一并删掉；
  //   core 的 craftBlind / spellCraft / craftWord 纯函数保留。词卡唯一来源 = 学习中心「覚えた」（teachWord 同步写 save.words）
  const shipBtn = t.closest('[data-ship]');
  if (shipBtn) {
    const act = shipBtn.getAttribute('data-ship');
    if (act === 'cancel') { closeAll(); return; }
    if (act === 'save') {
      art.save = Object.assign({}, art.save, { hp: maxPlayerHp() });
      art.coins = art.save.coins;
      closeAll();
      doSave();
      return;
    }
    if (act === 'learn') { closeAll(); openTrainer(); return; }
  }
  const exitGo = t.closest('[data-exit-go]');
  if (exitGo) { confirmExit(); return; }
  const exitCancel = t.closest('[data-exit-cancel]');
  if (exitCancel) { art.pendingExit = null; closeAll(); return; }
  if (t.closest('[data-grant-kana]')) {
    const deck = starterKanaPack();   // X-16：不再有牌堆，开局假名包直接进 save.kana
    const next = Object.assign({}, art.save, { kana: Object.assign({}, art.save.kana) });
    for (const ch of deck) next.kana[ch] = (Number(next.kana[ch]) || 0) + 1;
    art.save = markDirty(next);
    touch(); updateHud(); renderBag();
    showNote('bag.gotKana');
    return;
  }
  // P16.5-5：旧蓝图（词图）合成弹窗已删 —— 没有任何地方渲染 data-craft 按钮（P16-4 回执记下，甜心 12-16 裁决删）
}

export function openShipMenu() {
  art.panelOpen = 'shipmenu';
  const b = function (act, primary) { return '<button type="button" class="btn' + (primary ? ' btn-primary' : '') + '"' + zhAttr('ship.' + act) + ' data-ship="' + act + '">' + tx('ship.' + act) + '</button>'; };
  showModal('<p class="card-pattern" lang="ja"' + zhAttr('ship.title') + '>' + tx('ship.title') + '</p>' +
    '<div class="toolbar ship-menu">' + b('save', true) + b('learn') + b('cancel') + '</div>');
}
