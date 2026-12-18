// teisan · view/panels/shop（P4-3 → P4-7 收尾 A5）：黒市 = 怪物卡片收集馆。只有卡片列表（无页签），只读 art，点击处理在 app/shop.js。
// 詞図 / 文法 / かな屋 / 売却 的入口已删（用户 12-05 裁决）；core 的 buyBlueprint / buyGrammar / buyKana 等函数保留，UI 不再暴露。
// 分层：view 不 import core（E4）。用到的 core 纯函数由 app/main.js 启动时 install 注入（下方 var 槽位）。
import { art } from '../../app/state.js';
import { esc } from './modal.js';
import { infoLang, tx, zhAttr } from '../../app/texts.js';
import { renderItemShop } from './item-shop.js';

// —— core 注入槽位（var：允许多个面板声明同名槽位；自测 vm 把各文件拼成一个脚本跑）——
var cardPrice, cardState, cardStages, cardWords, cardsFiltered, dexOf, CARD_RARITY_LABEL, CARD_FILTER_STATES, cardArtSrc, cardIsWide, cardIsRainbow, cardBuyable, cardRarities, shelfOf, shelfRefreshCost, SHELF_SIZE, rubyHtml;
export function installShopPanel(k) {
  const need = ['cardPrice', 'cardState', 'cardStages', 'cardWords', 'cardsFiltered', 'dexOf', 'CARD_RARITY_LABEL', 'CARD_FILTER_STATES', 'cardArtSrc', 'cardIsWide', 'cardIsRainbow', 'cardBuyable', 'cardRarities', 'shelfOf', 'shelfRefreshCost', 'SHELF_SIZE', 'rubyHtml'];
  for (const n of need) if (!k || k[n] === undefined) throw new Error('view/panels/shop.js 缺少注入：' + n);
  ({ cardPrice, cardState, cardStages, cardWords, cardsFiltered, dexOf, CARD_RARITY_LABEL, CARD_FILTER_STATES, cardArtSrc, cardIsWide, cardIsRainbow, cardBuyable, cardRarities, shelfOf, shelfRefreshCost, SHELF_SIZE, rubyHtml } = k);
}

// ---- P4-6：カード页签（小怪卡收集）----
// 每张：底图位（BOSS 用立绘；小怪底图由用户出，未到前显示编号）+ 色档底 + 名字 + 2 个词 + 价格
// 状态：locked = 剪影 + ？？？、不可买；open = 可买；owned = 打勾。图鉴进度 図鑑 N / 680
// 每张：底图位（BOSS 用立绘；小怪底图由用户出，未到前显示编号）+ 色档底 + 名字 + 2 个词 + 价格
// 三态：locked = ？？？剪影，不显示名字 / 价格，不可点；open = 卡面 + 名字 + 价格 + [買う]；owned = 卡面 + ✓，按钮置灰
// 甜心 4203d01：星级徽章 = 固定高亮彩虹色的六芒星（两个三角）+ 星数；渐变只定义一次（CARD_HEX_DEFS 放在网格前）
const CARD_HEX_SVG = '<svg class="card-hex" viewBox="0 0 24 24" width="11" height="11" aria-hidden="true"><polygon points="12,1 22,18.5 2,18.5" fill="url(#card-hex-rb)"/><polygon points="12,23 22,5.5 2,5.5" fill="url(#card-hex-rb)"/></svg>';
const CARD_HEX_DEFS = '<svg class="card-hex-defs" width="0" height="0" aria-hidden="true" focusable="false"><defs><linearGradient id="card-hex-rb" x1="0" y1="0" x2="1" y2="1">' +
  '<stop offset="0" stop-color="#ff5a6e"/><stop offset=".2" stop-color="#ffd45e"/><stop offset=".4" stop-color="#7bd45a"/><stop offset=".6" stop-color="#45e8ff"/><stop offset=".8" stop-color="#7a8cff"/><stop offset="1" stop-color="#d96bff"/>' +
  '</linearGradient></defs></svg>';
// P15-5：黑市图鉴网格（筛选 / 翻页：cardFilterNow / cardListNow / chipRow / STATE_LABEL / CARD_PAGE_SIZE）已删 —— 黑市只留货架

function cardDictsView() {
  return { n5: art.words || new Map(), n4: art.wordsN4 || new Map() };
}

// P11-8：图区 112px、全身 contain；图加载失败 → 换回编号（不留裂图）
function cardImgHtml(src, fallback) {
  return '<img class="card-art-img" src="' + esc(src) + '" alt="" loading="lazy" draggable="false"' +
    ' onerror="this.replaceWith(Object.assign(document.createElement(\'span\'),{className:\'card-art-id\',textContent:' + esc(JSON.stringify(fallback)) + '}))">';
}

// P14-4：where = 'shelf'（货架格：id 属性换成 data-shelf-id，不跟图鉴网格的 data-card-id 混）/ 'grid'（图鉴网格：只有架上的卡有「買う」）
function cardCellHtml(c, where, navFirst) {
  const shelf = where === 'shelf';
  const idAttr = shelf ? 'data-shelf-id' : 'data-card-id';
  const st = cardState(art.save, c);
  const wide = cardIsWide(c);
  const src = cardArtSrc(c);
  if (st === 'locked') {
    // 没打过：有图就出全身剪影（.is-locked .card-art 已是 brightness(0)），横版卡照样占 2 格 —— 先勾起好奇
    return '<div class="card-cell is-locked' + (wide ? ' is-wide' : '') + '" ' + idAttr + '="' + esc(c.id) + '" style="--tier:' + esc(c.color) + '" aria-disabled="true">' +
        '<span class="card-art" aria-label="？？？">' + (src ? cardImgHtml(src, '？') : '<span class="card-art-id">？</span>') + '</span>' +
        '<span class="card-name" lang="ja">？？？</span>' +
        '<span class="card-words" lang="ja">・・・</span>' +
      '</div>';
  }
  const price = cardPrice(c);
  const coins = art.save.coins || 0;
  const words = cardWords(c, cardDictsView());
  const artHtml = src ? cardImgHtml(src, c.art) : '<span class="card-art-id">' + esc(c.art) + '</span>';
  const rarN = Number(c.rarity) || 0;
  const rar = CARD_RARITY_LABEL[rarN] ? rarN : 0;   // 星级徽章：彩虹六芒星 + 星数（同 cards-preview.html）
  const rainbow = cardIsRainbow(c);   // P12-10：炫彩（BOSS / 横版 / 数据 rainbow）—— 彩虹扫光边框，不能买
  return '<div class="card-cell is-' + st + (c.boss ? ' is-boss' : '') + (wide ? ' is-wide' : '') + (rainbow ? ' is-rainbow' : '') + ' is-rar' + (Number(c.rarity) || 1) + '" ' + idAttr + '="' + esc(c.id) + '" style="--tier:' + esc(c.color) + '">' +
      '<button type="button" class="card-art" data-card-detail="' + esc(c.id) + '"' + (navFirst ? ' data-nav-first' : '') + ' aria-label="' + esc(c.name) + '">' + artHtml +   // P20-5：手柄光标先落货架第一张（不落「入れ替える」：第二次起要花钱）
        (rar ? '<span class="card-rar" title="' + rar + '★">' + CARD_HEX_SVG + '<b>' + rar + '</b></span>' : '') + '</button>' +
      '<span class="card-name" lang="ja">' + esc(c.name) + '</span>' +
      '<span class="card-words" lang="ja">' + (words.length
        ? words.map(function (w) { return '<i>' + esc(w.word) + '<small>' + esc(w.reading) + '</small></i>'; }).join('')
        : (c.boss ? 'BOSS' : '')) + '</span>' +
      // P17-a A（用户 12-16：买过的卡不能再买）：已拥有 = 不显示价格 / 按钮，只显示「収集済み」（原：置灰按钮 shop.ownedPrice「✓ 30 币」）
      (st === 'owned'
        ? '<span class="card-tag is-owned" lang="ja" data-card-collected="1"' + zhAttr('shop.collected') + '>' + tx('shop.collected') + '</span>'
        : !cardBuyable(c)
          ? '<span class="card-tag is-rainbow" lang="ja"' + zhAttr('shop.notForSale') + '>' + tx('shop.notForSale') + '</span>'
          : !onShelfNow(c.id)
            ? '<span class="card-tag is-offshelf" lang="ja"' + zhAttr('shop.offShelf') + '>' + tx('shop.offShelf') + '</span>'
            : '<button type="button" class="btn card-buy" data-card-buy="' + esc(c.id) + '"' + (coins < price ? ' disabled aria-disabled="true"' : '') + '>' +
          tx('shop.buy', { price: price }) + '</button>') +
    '</div>';
}

function onShelfNow(id) {
  return shelfOf(art.save).ids.indexOf(id) !== -1;
}
// P14-4：货架 —— 12 个格子（不够 12 张 = 空格）+ 刷新钮（第一次免费，之后收费）
function shelfHtml() {
  const data = art.cards;
  const sh = shelfOf(art.save);
  const cards = sh.ids.map(function (id) { return data.byId[id]; }).filter(Boolean);
  const cost = sh.freeUsed ? shelfRefreshCost(data) : 0;
  const rk = cost ? { k: 'shop.shelfRefreshCost', v: { cost: cost } } : 'shop.shelfRefreshFree';
  const empty = Math.max(0, SHELF_SIZE - cards.length);
  return '<div class="card-shelf" data-shelf="1">' +
    '<div class="card-shelf-head"><b' + zhAttr({ k: 'shop.shelf', v: { n: cards.length, size: SHELF_SIZE } }) + '>' + tx({ k: 'shop.shelf', v: { n: cards.length, size: SHELF_SIZE } }) + '</b>' +
      '<button type="button" class="btn card-shelf-refresh" data-shelf-refresh="1"' + ((art.save.coins || 0) < cost ? ' disabled aria-disabled="true"' : '') + zhAttr(rk) + '>' + tx(rk) + '</button></div>' +
    '<div class="card-grid shelf-grid">' + cards.map(function (c, i) { return cardCellHtml(c, 'shelf', i === 0); }).join('') +
      new Array(empty + 1).join('<div class="card-cell is-empty" aria-hidden="true"><span class="card-art"></span></div>') + '</div>' +
    (cards.length ? '' : '<p class="empty"' + zhAttr('shop.shelfEmpty') + '>' + tx('shop.shelfEmpty') + '</p>') +
  '</div>';
}

export function cardsTabHtml() {
  const data = art.cards;
  if (!data || !data.list || !data.list.length) return '<p class="empty"' + zhAttr('shop.noData') + '>' + tx('shop.noData') + '</p>';
  const dex = dexOf(art.save, data);
  const dexHtml = '<p class="card-dex"><b data-card-dex="1">' + tx('shop.dex', { owned: dex.owned, total: dex.total }) + '</b>' +
      '<span>' + tx('shop.unlocked', { n: dex.open }) + '</span><span class="craft-hint"' + zhAttr('shop.onlyBeaten') + '>' + tx('shop.onlyBeaten') + '</span></p>';
  // 卡片详情就地显示在商店面板里（不弹 card-modal：Esc / 关闭不会连商店一起关）
  const det = art.cardDetail && data.byId[art.cardDetail];
  if (det && cardState(art.save, det) !== 'locked') {
    const st = cardState(art.save, det);
    const price = cardPrice(det);
    return '<div class="card-shop">' + dexHtml + cardDetailHtml(det) +
      '<div class="toolbar card-detail-bar">' +
        (st === 'open' && !cardBuyable(det) ? '<span class="card-tag is-rainbow" lang="ja"' + zhAttr('shop.notForSale') + '>' + tx('shop.notForSale') + '</span>' : '') +
        (st === 'open' && cardBuyable(det) && !onShelfNow(det.id) ? '<span class="card-tag is-offshelf" lang="ja"' + zhAttr('shop.offShelf') + '>' + tx('shop.offShelf') + '</span>' : '') +
        (st === 'open' && cardBuyable(det) && onShelfNow(det.id) ? '<button type="button" class="btn btn-primary card-buy" data-card-buy="' + esc(det.id) + '"' + ((art.save.coins || 0) < price ? ' disabled aria-disabled="true"' : '') + '>' + tx('shop.buyFor', { price: price }) + '</button>' : '') +
        '<button type="button" class="btn"' + zhAttr('shop.back') + ' data-card-detail-close="1">' + tx('shop.back') + '</button>' +
      '</div></div>';
  }
  // P15-5（任务书九节，用户：背包里已经有卡片了）：黑市只留货架 12 张 + 刷新 —— 图鉴网格（筛选 / 翻页）拿掉，全部卡片去 持ち物 → カード 看
  //   原来：货架下面还有「図鑑」标题 + 状态 / 关卡 / 星级三排筛选 + 一页卡片网格 + 翻页
  return '<div class="card-shop">' + dexHtml + CARD_HEX_DEFS + shelfHtml() +
    '<p class="card-see-bag"' + zhAttr('shop.seeBag') + '>' + tx('shop.seeBag') + '</p>' +
  '</div>';
}

// ---- P14-2：背包「カード」页（收藏）+ 得卡动画 —— 都用这里的卡面零件（星级徽章 / 全身图），别另写一份 ----
export const COLL_PAGE_SIZE = 24;
function cardBadgeHtml(c) {
  const n = Number(c.rarity) || 0;
  return CARD_RARITY_LABEL[n] ? '<span class="card-rar" title="' + n + '★">' + CARD_HEX_SVG + '<b>' + n + '</b></span>' : '';
}
export function collListNow() {
  return art.cards ? cardsFiltered(art.save, art.cards, {}) : [];
}
// 收藏格：图区 112px 全身、底色 = 卡色、边框同色、星级、名字、色名；没拥有 = 剪影（名字 ？？？）；已拥有可点（重看得卡动画 + 介绍）
function collCellHtml(c) {
  const owned = cardState(art.save, c) === 'owned';
  const src = cardArtSrc(c);
  const wide = cardIsWide(c);
  const artHtml = src ? cardImgHtml(src, owned ? c.art : '？') : '<span class="card-art-id">' + esc(owned ? c.art : '？') + '</span>';
  return '<div class="coll-cell ' + (owned ? 'is-owned' : 'is-locked') + (wide ? ' is-wide' : '') + (cardIsRainbow(c) ? ' is-rainbow' : '') + '" data-coll-id="' + esc(c.id) + '" style="--tier:' + esc(c.color) + '">' +
      (owned ? '<button type="button" class="card-art" data-coll-open="' + esc(c.id) + '" aria-label="' + esc(c.name) + '">' : '<span class="card-art" aria-label="？？？">') +
        artHtml + (owned ? cardBadgeHtml(c) : '') + (owned ? '</button>' : '</span>') +
      '<span class="card-name" lang="ja">' + (owned ? esc(c.name) : '？？？') + '</span>' +
      '<span class="coll-color" lang="ja">' + (owned ? esc(c.colorName || '') : '') + '</span>' +
    '</div>';
}
export function collectTabHtml() {
  const data = art.cards;
  if (!data || !data.list || !data.list.length) return '<p class="empty"' + zhAttr('shop.noData') + '>' + tx('shop.noData') + '</p>';
  const info = art.collInfo && data.byId[art.collInfo];   // P17-a B：点开一张已拥有的卡 = 看卡（就地显示在背包里）
  if (info && cardState(art.save, info) === 'owned') return '<div class="coll-tab">' + CARD_HEX_DEFS + collInfoHtml(info) + '</div>';
  const dex = dexOf(art.save, data);
  const all = collListNow();
  const pages = Math.max(1, Math.ceil(all.length / COLL_PAGE_SIZE));
  const page = Math.min(Math.max(0, Number(art.collPage) || 0), pages - 1);
  const list = all.slice(page * COLL_PAGE_SIZE, page * COLL_PAGE_SIZE + COLL_PAGE_SIZE);
  return '<div class="coll-tab">' +
    '<p class="card-dex"><b data-coll-dex="1">' + tx('shop.dex', { owned: dex.owned, total: dex.total }) + '</b><span class="craft-hint"' + zhAttr('bag.collHint') + '>' + tx('bag.collHint') + '</span></p>' +
    CARD_HEX_DEFS +
    '<div class="card-grid coll-grid">' + list.map(collCellHtml).join('') + '</div>' +
    '<div class="bag-pager coll-pager">' +
      '<button type="button" class="btn bag-flip" data-coll-page="-1"' + (page <= 0 ? ' disabled' : '') + ' aria-label="' + esc(tx('bag.prev')) + '">◀</button>' +
      '<span class="bag-pageno">' + (page + 1) + '/' + pages + '</span>' +
      '<button type="button" class="btn bag-flip" data-coll-page="1"' + (page >= pages - 1 ? ' disabled' : '') + ' aria-label="' + esc(tx('bag.next')) + '">▶</button>' +
    '</div></div>';
}
// P17-a B（用户 12-16：背包点卡片不要弹「收取」，改成小怪介绍）：图鉴式看卡 —— 全身图 + 星级 + 名字 / 色名 + 介绍（有 intro 才写）+ 出没关 + 卡上的词
//   词：日文主行（汉字 + 读音），副行 = 玩家副行语言的释义（中文 → meanings；English → en）；只有「もどる」，没有 受け取る / 买钮
function wordGloss(w) {
  const zh = (w.meanings || []).map(function (m) { return String(m).split('|').pop(); }).filter(Boolean).join('、');
  const en = (w.en || []).slice(0, 2).join(', ');
  return infoLang() === 'en' ? (en || zh) : (zh || en);
}
// P18-1（用户 12-16）：卡片挪到左边（全身图 + 星级 + 名字 / 出没关 / 色名），右边单独一页 = 小怪介绍（intro 日文主行 + introZh 副行）+ 卡上 2 个词
//   原（P17-a B）：图在上 / 文字在下（窄屏一栏，看着像居中弹窗）。现在任何宽度都是左卡右页
function introSub(c) {
  return infoLang() === 'zh' && c.introZh ? ' data-zh="' + esc(c.introZh) + '"' : '';   // 副行 English 时没有英文介绍数据 → 不挂副行
}
export function collInfoHtml(c) {
  const src = cardArtSrc(c);
  const words = cardWords(c, cardDictsView());
  const sn = Number(String(c.stage || '').replace(/\D+/g, '')) || 1;
  return '<div class="coll-info' + (cardIsWide(c) ? ' is-wide' : '') + (cardIsRainbow(c) ? ' is-rainbow' : '') + '" data-coll-info="' + esc(c.id) + '" style="--tier:' + esc(c.color) + '">' +
    '<div class="ci-card">' +
      '<div class="ci-art">' + (src ? cardImgHtml(src, c.art) : '<span class="card-art-id">' + esc(c.art) + '</span>') + cardBadgeHtml(c) + '</div>' +
      '<p class="ci-name" lang="ja">' + esc(c.name) + '</p>' +
      '<p class="ci-meta" lang="ja"><span' + zhAttr({ k: 'coll.info.stage', v: { n: sn } }) + '>' + tx({ k: 'coll.info.stage', v: { n: sn } }) + '</span>' +
        '<span class="ci-color">' + esc(c.colorName || '') + (c.boss ? ' · BOSS' : '') + '</span></p>' +
    '</div>' +
    '<div class="ci-page" data-ci-page="1">' +
      (c.intro ? '<p class="ci-page-head"' + zhAttr('coll.info.intro') + '>' + tx('coll.info.intro') + '</p>' +
        '<p class="ci-intro" lang="ja"' + introSub(c) + '>' + rubyHtml(c.intro, c.introRuby) + '</p>' : '') +
      (words.length ? '<p class="ci-words-head"' + zhAttr('coll.info.words') + '>' + tx('coll.info.words') + '</p>' +
        '<ul class="ci-words">' + words.map(function (w) {
          const g = wordGloss(w);
          return '<li data-ci-word="' + esc(w.id) + '"><span lang="ja"' + (g ? ' data-zh="' + esc(g) + '"' : '') + '><b>' + esc(w.word) + '</b><small>' + esc(w.reading) + '</small></span></li>';
        }).join('') + '</ul>' : '') +
    '</div>' +
    '<div class="toolbar ci-bar"><button type="button" class="btn"' + zhAttr('shop.back') + ' data-coll-info-close="1">' + tx('shop.back') + '</button></div>' +
  '</div>';
}

// 得卡动画：卡背 → 翻面（rotateY）→ 放大 → 星级 / 名字 / 色名浮现 → 介绍（BOSS 卡 = cards.json 的 intro；普通卡 = 卡上的词）→ [受け取る]
//   动画全在 CSS（.card-get 的 keyframes；prefers-reduced-motion 时直接显示结束态）
export function cardGetHtml(c, opts) {
  const o = opts || {};
  const src = cardArtSrc(c);
  const words = c.boss ? [] : cardWords(c, cardDictsView()).slice(0, 3);
  const intro = c.boss && c.intro ? '<p class="cg-intro" lang="ja">' + rubyHtml(c.intro, c.introRuby) + '</p>'
    : words.length ? '<p class="cg-intro cg-words" lang="ja">' + words.map(function (w) { return '<i>' + esc(w.word) + '<small>' + esc(w.reading) + '</small></i>'; }).join('') + '</p>' : '';
  const head = o.replay ? 'cardGet.replay' : cardIsRainbow(c) ? 'cardGet.rainbow' : 'cardGet.got';
  return '<div class="card-get-box' + (cardIsWide(c) ? ' is-wide' : '') + (cardIsRainbow(c) ? ' is-rainbow' : '') + '" data-card-get-id="' + esc(c.id) + '" style="--tier:' + esc(c.color) + '">' +
    CARD_HEX_DEFS +
    '<p class="cg-head"' + zhAttr(head) + '>' + tx(head) + '</p>' +
    '<div class="cg-card"><div class="cg-face cg-back" aria-hidden="true"></div>' +
      '<div class="cg-face cg-front">' + (src ? cardImgHtml(src, c.art) : '<span class="card-art-id">' + esc(c.art) + '</span>') + '</div></div>' +
    '<div class="cg-info">' +
      '<p class="cg-stars">' + cardBadgeHtml(c) + '</p>' +
      '<p class="cg-name" lang="ja">' + esc(c.name) + '</p>' +
      '<p class="cg-color" lang="ja">' + esc(c.colorName || '') + (c.boss ? ' · BOSS' : '') + '</p>' +
      intro +
    '</div>' +
    // P17-a A（用户：一单击、卡片翻转、然后出现已收藏）：买卡时翻面之后盖「収集済み」章（CSS cg-stamp 在翻面 1.1s 后弹出）
    (o.collected ? '<p class="cg-stamp" lang="ja" data-cg-stamp="1"' + zhAttr('shop.collected') + '>' + tx('shop.collected') + '</p>' : '') +
    '<button type="button" class="btn btn-primary cg-ok"' + zhAttr('cardGet.ok') + ' data-card-get-ok="1">' + tx('cardGet.ok') + '</button>' +
  '</div>';
}

// 卡片详情（BOSS 卡带介绍 3~4 句）
export function cardDetailHtml(c) {
  const st = cardState(art.save, c);
  const locked = st === 'locked';
  const words = locked ? [] : cardWords(c, cardDictsView());
  return '<div class="card-detail" style="--tier:' + esc(c.color) + '">' +
    '<p class="card-pattern" lang="ja">' + (locked ? '？？？' : esc(c.name)) + '　<small>' + esc(c.stage) + (c.boss ? ' · BOSS' : '') + '</small></p>' +
    (c.boss && !locked ? '<img class="card-detail-img" src="assets/portraits/' + esc(c.portrait || c.art) + '.png" alt="">' : '') +
    (locked ? '<p class="card-line"' + zhAttr('shop.notBeaten') + '>' + tx('shop.notBeaten') + '</p>' : '') +
    (c.boss && !locked && c.intro ? '<p class="card-intro" lang="ja">' + rubyHtml(c.intro, c.introRuby) + '</p>' : '') +
    (words.length ? '<ul class="card-detail-words">' + words.map(function (w) {
      return '<li lang="ja"><b>' + esc(w.word) + '</b>（' + esc(w.reading) + '）' + esc(w.meanings.join('、')) + '</li>';
    }).join('') + '</ul>' : '') +
    // P17-a A：已拥有 → 只写「収集済み」，不写价格（原：价格 + shop.have「✓ 持っている」）
    (st === 'owned' ? '<p class="card-line card-tag is-owned" lang="ja"' + zhAttr('shop.collected') + '>' + tx('shop.collected') + '</p>'
      : '<p class="card-line">' + tx('shop.price', { price: cardPrice(c) }) + '</p>') +
  '</div>';
}

// ---- 黑市：进店直接是货架（无页签栏；P15-5 起无图鉴网格）----
export function renderShop() {
  if (art.shopKind === 'items') { renderItemShop(); return; }   // P11-7：道具屋借用同一个面板（换语言等重画时别画成黑市）
  const el = document.getElementById('shop-panel');
  if (!el || el.hidden) return;
  const prevBody = el.querySelector ? el.querySelector('.shop-body') : null;
  const prevScroll = prevBody ? prevBody.scrollTop : 0;
  el.innerHTML = '<div class="shop-box">' +
    '<div class="shop-head"><span class="shop-title"' + zhAttr('shop.title') + '>' + tx('shop.title') + '</span>' +
      '<span class="shop-coins">' + tx('shop.coins', { n: art.save.coins }) + '</span>' +
      '<button type="button" class="btn shop-close" data-shop-close="1" aria-label="' + esc(tx('shop.close')) + '">×</button></div>' +
    '<div class="shop-body">' + cardsTabHtml() + '</div>' +
  '</div>';
  const body2 = el.querySelector ? el.querySelector('.shop-body') : null;
  if (body2 && prevScroll) body2.scrollTop = prevScroll;
}
