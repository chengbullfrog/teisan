// teisan · view/panels/bag（P4-3）：背包面板渲染（かな ポーチ / 单词 / 词图）。只读 art，点击处理在 app/bag.js。
// P4-4d：背包样式 —— 皮革外框 + 缝线；词卡 8 格（4×2）分页「1/N」；九宫格在「拼词」页。
// P4-4e（用户 2026-12-03 定）：只留两页签 词卡 / 拼词 —— 删「复习」页签（耐久已退出流程）、删零散假名卡列表（与九宫格重复）；
//   外观：深棕皮革 + 内描边 + 金色缝线 + 翻盖 + 金属扣 + 4×2 内凹格 + 右下皮革页码 + 皮扣箭头
// 对外接口（P4-5 Boss 本体战选词要用，别写死）：renderBag({ mode: 'view' | 'pick', filter, onPick, page })
//   mode:'view'（默认）点格只看详情；mode:'pick' 每格可点选，选中后回调 onPick(wordId)
//   filter：函数 (entry) => bool，或 wordId 数组；page：从 0 起
//   这些选项连同页签 / 选中态存在本模块的 bagView（纯界面状态，不进存档）；不带参数调用 = 按当前状态重画
// 分层：view 不 import core（E4）。用到的 core 纯函数由 app/main.js 启动时 install 注入（下方 var 槽位）。
import { art } from '../../app/state.js';
import { esc } from './modal.js';
import { tx, zhAttr } from '../../app/texts.js';
import { itemsTabHtml } from './item-shop.js';
import { collectTabHtml } from './shop.js';
import { equippedWeapon, ownedWeapons } from '../../app/data.js';

// —— core 注入槽位（var：允许多个面板声明同名槽位；自测 vm 把各文件拼成一个脚本跑）——
var kanaSummary, syllSplit, wordCardDamage, wordsBag, WORD_CATS, wordCatOf, shopData;
export function installBagPanel(k) {
  const need = ['kanaSummary', 'syllSplit', 'wordCardDamage', 'wordsBag', 'WORD_CATS', 'wordCatOf', 'shopData'];
  for (const n of need) if (!k || k[n] === undefined) throw new Error('view/panels/bag.js 缺少注入：' + n);
  ({ kanaSummary, syllSplit, wordCardDamage, wordsBag, WORD_CATS, wordCatOf, shopData } = k);
}

export const BAG_PAGE_SIZE = 8;     // 4×2
// P4-7 A4：三页签 词卡 / 拼词 / 语法（拼词页删「単語」「文」区；A5：删「詞図（未拼）/ 去黑市买」两行）
// P9-2（用户 2026-12-13）：拼词页删除 → 两页签 词卡 / 语法（拼假名由假名雨承担；词卡唯一来源 = 学习中心）
// P11-7：加「道具」页（道具屋买的道具，[使う] 消耗）
// P14-2（用户 12-15）：再加一栏「カード」= 怪物卡收藏（collect；词卡页的 id 'cards' 已被占用）
// P16-4 C-1（P7 时记下的遗留）：再加「武器」页 —— 拿到过的武器列表 + 装備する / はずす（原来只能在考试过关时自动装上）
export const BAG_TABS = [['cards', '词卡'], ['grammar', '语法'], ['items', '道具'], ['collect', '卡片'], ['weapons', '武器']];

function bagDefaults() {
  return { mode: 'view', filter: null, onPick: null, page: 0, tab: 'cards', picked: null, detail: null, from: null, cat: 'all' };
}
let bagView = bagDefaults();

// 读当前背包界面状态（app/bag.js 的点击处理用）
export function bagState() { return bagView; }

// 打开时重置（openBag 调）：回到默认，再盖上 opts
export function resetBag(opts) {
  bagView = Object.assign(bagDefaults(), opts || {});
  if (bagView.mode !== 'pick') bagView.mode = 'view';
  if (bagView.mode === 'pick') bagView.tab = 'cards';   // 选择模式只有词卡页
  return bagView;
}

// 词的分类（A6）：查 art.words（words.json 索引）的 pos；查不到 → その他
export function bagCatOf(id) {
  const dict = art.words;
  const w = dict ? (typeof dict.get === 'function' ? dict.get(id) : dict[id]) : null;
  return wordCatOf(w ? w.pos : null);
}

// 背包里的词（已按 filter 过滤；词卡页再按分类 cat 过滤）
export function bagWords() {
  let list = wordsBag(art.save, art.kanaIndex);
  const f = bagView.filter;
  if (typeof f === 'function') list = list.filter(function (x) { try { return !!f(x); } catch (err) { return false; } });
  else if (Array.isArray(f)) list = list.filter(function (x) { return f.indexOf(x.id) !== -1; });
  const cat = bagView.cat || 'all';
  if (cat !== 'all') list = list.filter(function (x) { return bagCatOf(x.id) === cat; });
  return list;
}

// A6：分类筛选条（词卡多到 1000+ 也能找）
function catBarHtml() {
  const cur = bagView.cat || 'all';
  return '<div class="bag-cats" role="group" aria-label="' + esc(tx('bag.cats')) + '">' + WORD_CATS.map(function (c) {
    return '<button type="button" class="bag-cat' + (c[0] === cur ? ' is-on' : '') + '"' + zhAttr('cat.' + c[0]) + ' data-bag-cat="' + c[0] + '"' +
      (c[0] === cur ? ' aria-pressed="true"' : '') + '>' + tx('cat.' + c[0]) + '</button>';
  }).join('') + '</div>';
}

export function bagPages(n) {
  return Math.max(1, Math.ceil((Number(n) || 0) / BAG_PAGE_SIZE));
}

// 8 格：耐久已退出流程（X-17 = C），格子里不显示心
function slotsHtml(list, clickable) {
  const pages = bagPages(list.length);
  const page = Math.min(Math.max(0, Number(bagView.page) || 0), pages - 1);
  bagView.page = page;
  const onPage = list.slice(page * BAG_PAGE_SIZE, page * BAG_PAGE_SIZE + BAG_PAGE_SIZE);
  const pick = bagView.mode === 'pick';
  let out = '<div class="bag-grid">';
  for (let i = 0; i < BAG_PAGE_SIZE; i += 1) {
    const x = onPage[i];
    if (!x) { out += '<span class="bag-slot is-empty"></span>'; continue; }
    const on = pick ? bagView.picked === x.id : bagView.detail === x.id;
    const attr = !clickable ? '' : (pick ? ' data-bag-pick="' + esc(x.id) + '"' : ' data-bag-word="' + esc(x.id) + '"');
    out += '<' + (clickable ? 'button type="button"' : 'span') + ' class="bag-slot word-cell' + (on ? (pick ? ' is-picked' : ' is-on') : '') + '"' + attr + '>' +
      '<b lang="ja">' + esc(x.word) + '</b>' +
      '<i class="bag-reading" lang="ja">' + esc(x.reading) + '</i>' +
      '</' + (clickable ? 'button' : 'span') + '>';
  }
  out += '</div>';
  // 右下：皮扣箭头 ◀ ▶ 夹着皮革页码「1/N」
  // A6：页多时加 ≪ ≫（一次跳 10 页），翻到底不越界
  const far = pages > 10;
  out += '<div class="bag-pager">' +
    (far ? '<button type="button" class="btn bag-flip bag-jump" data-bag-page="-10"' + (page <= 0 ? ' disabled' : '') + ' aria-label="' + esc(tx('bag.prev10')) + '">≪</button>' : '') +
    '<button type="button" class="btn bag-flip" data-bag-page="-1"' + (page <= 0 ? ' disabled' : '') + ' aria-label="' + esc(tx('bag.prev')) + '">◀</button>' +
    '<span class="bag-pageno">' + (page + 1) + '/' + pages + '</span>' +
    '<button type="button" class="btn bag-flip" data-bag-page="1"' + (page >= pages - 1 ? ' disabled' : '') + ' aria-label="' + esc(tx('bag.next')) + '">▶</button>' +
    (far ? '<button type="button" class="btn bag-flip bag-jump" data-bag-page="10"' + (page >= pages - 1 ? ' disabled' : '') + ' aria-label="' + esc(tx('bag.next10')) + '">≫</button>' : '') +
  '</div>';
  return out;
}

function detailHtml(list) {
  const x = list.filter(function (w) { return w.id === bagView.detail; })[0];
  if (!x) { const hk = bagView.mode === 'pick' ? 'bag.pickHint' : 'bag.tapHint'; return '<p class="bag-detail is-empty"' + zhAttr(hk) + '>' + tx(hk) + '</p>'; }
  return '<p class="bag-detail"><b lang="ja">' + esc(x.word) + '</b><i lang="ja">（' + esc(x.reading) + '）</i>' +
    esc((x.meanings || []).join('、')) + '</p>';   // UX-2：词卡是收集品 / 拼词素材，不再显示攻击力
}

function cardsTab() {
  const list = bagWords();
  const bar = catBarHtml();
  const ek = (bagView.cat || 'all') === 'all' ? 'bag.empty' : 'bag.emptyCat';
  if (!list.length) return bar + '<p class="empty"' + zhAttr(ek) + '>' + tx(ek) + '</p>';
  return bar + slotsHtml(list, true) + (bagView.mode === 'view' ? detailHtml(list) : '');
}

// P4-7 A4：语法页 —— 已买的文法卡（黑市「文法」页签买）
function grammarTab() {
  const data = shopData(art.shop);
  const owned = (Array.isArray(art.save.grammarOwned) ? art.save.grammarOwned : [])
    .map(function (id) { return data.grammarById.get(id); }).filter(Boolean);
  if (!owned.length) return '<p class="empty"' + zhAttr('bag.noGrammar') + '>' + tx('bag.noGrammar') + '</p>';
  return '<ul class="shop-list bag-grammar">' + owned.map(function (c) {
    return '<li class="shop-item is-owned"><span class="shop-name" lang="ja">' + esc(c.pattern) + '</span>' +
      '<span class="shop-meaning">' + esc(c.meaning || '') + '</span></li>';
  }).join('') + '</ul>';
}

// P16-4 C-1：武器页 —— 名字 + 效果说明（日文主行 = weapons.json 的 desc，中 / 英副行走文案表 weapon.desc.<effect>）+ 装备 / 卸下
function weaponsTab() {
  const list = ownedWeapons();
  if (!list.length) return '<p class="empty"' + zhAttr('bag.noWeapon') + '>' + tx('bag.noWeapon') + '</p>';
  const on = equippedWeapon();
  return '<p class="bag-weapon-now"' + zhAttr(on ? { k: 'bag.weaponNow', v: { name: on.name } } : 'bag.weaponNone') + '>' +
      tx(on ? { k: 'bag.weaponNow', v: { name: on.name } } : 'bag.weaponNone') + '</p>' +
    '<ul class="shop-list bag-weapons">' + list.map(function (w) {
      const me = !!on && on.id === w.id;
      return '<li class="shop-item bag-weapon' + (me ? ' is-on' : '') + '" data-weapon-id="' + esc(w.id) + '">' +
        '<span class="shop-name" lang="ja">' + esc(w.name) + '</span>' +
        '<span class="shop-meaning" lang="ja"' + zhAttr('weapon.desc.' + w.effect) + '>' + esc(w.desc) + '</span>' +
        (me
          ? '<button type="button" class="btn mini" data-weapon-equip=""' + zhAttr('bag.weaponOff') + '>' + tx('bag.weaponOff') + '</button>'
          : '<button type="button" class="btn mini btn-primary" data-weapon-equip="' + esc(w.id) + '"' + zhAttr('bag.weaponOn') + '>' + tx('bag.weaponOn') + '</button>') +
      '</li>';
    }).join('') + '</ul>' +
    '<p class="craft-hint"' + zhAttr('bag.weaponHint') + '>' + tx('bag.weaponHint') + '</p>';
}

export function renderBag(opts) {
  if (opts) {
    Object.assign(bagView, opts);
    if (bagView.mode !== 'pick') bagView.mode = 'view';
    if (bagView.mode === 'pick') bagView.tab = 'cards';
  }
  const el = document.getElementById('bag-panel');
  if (!el || el.hidden) return;
  const pick = bagView.mode === 'pick';
  const tabs = pick ? [BAG_TABS[0]] : BAG_TABS;
  const tab = tabs.some(function (t) { return t[0] === bagView.tab; }) ? bagView.tab : 'cards';
  bagView.tab = tab;
  el.innerHTML = '<div class="shop-box bag-leather" data-bag-mode="' + bagView.mode + '">' +
    '<div class="bag-flap" aria-hidden="true"><span class="bag-buckle"></span></div>' +
    '<div class="bag-stitch">' +
    '<div class="shop-head"><span class="shop-title"' + zhAttr(pick ? 'bag.pickTitle' : 'bag.title') + '>' + tx(pick ? 'bag.pickTitle' : 'bag.title') + '</span>' +
      '<span class="shop-coins">' + tx('bag.coinsKeys', { coins: art.save.coins, keys: (art.save.keys || []).length }) + '</span>' +
      '<button type="button" class="btn bag-back"' + zhAttr('bag.back') + ' data-bag-back="1">' + tx('bag.back') + '</button>' +
      '<button type="button" class="btn shop-close" data-bag-close="1" aria-label="' + esc(tx('bag.close')) + '">×</button></div>' +
    '<div class="bag-tabs" role="tablist">' + tabs.map(function (t) {
      return '<button type="button" role="tab" class="bag-tab' + (t[0] === tab ? ' is-on' : '') + '" data-bag-tab="' + t[0] + '"' +
        (t[0] === tab ? ' aria-selected="true"' : '') + zhAttr('bag.tab.' + t[0]) + '>' + tx('bag.tab.' + t[0]) + '</button>';
    }).join('') + '</div>' +
    '<div class="shop-body bag-body" data-bag-tab-body="' + tab + '">' +
      (tab === 'grammar' ? grammarTab() : tab === 'items' ? itemsTabHtml() : tab === 'collect' ? collectTabHtml() : tab === 'weapons' ? weaponsTab() : cardsTab()) +
    '</div>' +
    '</div>' +
  '</div>';
}
