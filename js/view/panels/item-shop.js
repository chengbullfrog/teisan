// teisan · view/panels/item-shop（P11-7：道具屋の盲買い —— 只读 art.itemShop 视图模型画 #shop-panel；点击处理在 app/item-shop.js）
// 分层：view 不 import core。视图模型由 app 层算好（名字 / 注音 / 关键词 / 价格 / 揭晓的效果 key），这里只拼 HTML。
//   货架卡片：名字（有汉字就带注音）+「ヒント」1~2 个关键词 + [N で 買う]；效果一律不写 —— 买下（reveal）才显示
//   下方「持ち物」：已有的道具（效果已知）+ [N で 売る]（七折）
import { art } from '../../app/state.js';
import { esc } from './modal.js';
import { tx, zhAttr } from '../../app/texts.js';

function itemNameHtml(it) {
  const hasKanji = /[㐀-鿿々]/.test(it.ja);
  const ruby = hasKanji && it.reading && it.reading !== it.ja ? '<rt>' + esc(it.reading) + '</rt>' : '';
  return '<b class="item-name" lang="ja">' + (ruby ? '<ruby>' + esc(it.ja) + ruby + '</ruby>' : esc(it.ja)) + '</b>';
}
function itemEffHtml(e) {
  if (!e) return '';
  return '<span class="item-eff" lang="ja"' + zhAttr(e.key, { n: e.n }) + '>' + tx(e.key, { n: e.n }) + '</span>';
}

export function renderItemShop() {
  const el = document.getElementById('shop-panel');
  const vm = art.itemShop;
  if (!el || el.hidden || !vm) return;
  const shelf = vm.shelf.map(function (it) {
    return '<li class="item-cell' + (it.reveal ? ' is-revealed' : '') + '" data-item-id="' + esc(it.id) + '">' +
      itemNameHtml(it) +
      '<span class="item-hints"><i' + zhAttr('item.hint') + '>' + tx('item.hint') + '</i>' +
        it.hints.map(function (h) { return '<em>' + esc(h) + '</em>'; }).join('') + '</span>' +
      (it.reveal ? '<span class="item-reveal">' + itemEffHtml(it.reveal) + '</span>' : '<span class="item-reveal is-hidden" aria-hidden="true">？？？</span>') +
      '<button type="button" class="btn btn-primary item-buy"' + (it.canBuy ? '' : ' disabled') + zhAttr('item.buy', { price: it.price }) +
        ' data-item-buy="' + esc(it.id) + '">' + tx('item.buy', { price: it.price }) + '</button>' +
    '</li>';
  }).join('');
  const bag = vm.bag.length
    ? '<ul class="item-bag">' + vm.bag.map(function (it) {
      return '<li class="item-own">' + itemNameHtml(it) + '<span class="item-n">×' + it.n + '</span>' + itemEffHtml(it.eff) +
        '<button type="button" class="btn item-sell"' + zhAttr('item.sell', { gain: it.gain }) + ' data-item-sell="' + esc(it.id) + '">' + tx('item.sell', { gain: it.gain }) + '</button></li>';
    }).join('') + '</ul>'
    : '<p class="empty"' + zhAttr('item.bagEmpty') + '>' + tx('item.bagEmpty') + '</p>';
  el.innerHTML = '<div class="shop-box item-shop" data-item-shop="1">' +
    '<div class="shop-head"><span class="shop-title" lang="ja"' + zhAttr('item.title') + '>' + tx('item.title') + '</span>' +
      '<span class="shop-coins"' + zhAttr('item.coins', { coins: vm.coins }) + '>' + tx('item.coins', { coins: vm.coins }) + '</span>' +
      '<button type="button" class="btn shop-close" data-shop-close="1" aria-label="' + esc(tx('item.close')) + '">×</button></div>' +
    '<div class="shop-body">' +
      (vm.clue ? '<p class="item-clue" lang="ja"' + zhAttr(vm.clue.key) + '><b>' + esc(vm.clue.who) + '</b>「' + tx(vm.clue.key) + '」</p>' : '') +   // P12-8：方位线索
      '<p class="item-intro"' + zhAttr('item.intro') + '>' + tx('item.intro') + '</p>' +
      '<ul class="item-shelf">' + shelf + '</ul>' +
      '<h4 class="item-bag-head"' + zhAttr('item.bagHead') + '>' + tx('item.bagHead') + '</h4>' + bag +
    '</div>' +
  '</div>';
}

// 背包「道具」页（P11-7：使用时消耗）—— 同一个视图模型里的 bag 列表；按钮 [使う]
export function itemsTabHtml() {
  const vm = art.itemBagVM;
  if (!vm || !vm.length) return '<p class="empty"' + zhAttr('bag.noItems') + '>' + tx('bag.noItems') + '</p>';
  return '<ul class="item-bag is-bag">' + vm.map(function (it) {
    return '<li class="item-own">' + itemNameHtml(it) + '<span class="item-n">×' + it.n + '</span>' + itemEffHtml(it.eff) +
      '<button type="button" class="btn btn-primary item-use"' + zhAttr('item.use') + ' data-item-use="' + esc(it.id) + '">' + tx('item.use') + '</button></li>';
  }).join('') + '</ul>';
}
