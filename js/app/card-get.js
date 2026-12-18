// teisan · app/card-get（P14-2）：得到卡片时的动画（卡背 → 翻面 → 放大 → 星级 / 名字浮现 → 点「受け取る」收下）。
//   用在：黑市买卡（P17-a A：翻面后盖「収集済み」章）、打赢 BOSS 掉 BOSS 卡 / 炫彩卡、小怪掉炫彩卡。
//   P17-a B：背包「カード」页点已拥有的卡不再走这里（改成看卡 collInfoHtml）；opts.replay 保留不删。
//   独立弹层 #card-get（不借 card-modal / panelOpen：黑市开着时收下卡回到黑市，不会连黑市一起关）。
//   键盘在捕获阶段接走：Enter / 空格 / E / Esc = 收下；其余键吞掉（弹层开着时主角不走、菜单不开）。
//   一次得到多张 → 排队，一张一张播。
import { cardGetHtml } from '../view/panels/shop.js';
import { art } from './state.js';
import { cue } from './sound.js';

let queue = [];
let keyOn = false;

export function cardGetOpen() {
  return !!art.cardGet;
}

export function showCardGet(card, opts) {
  if (!card) return false;
  queue.push({ card: card, opts: opts || {} });
  if (!art.cardGet) nextCardGet();
  return true;
}

function nextCardGet() {
  const el = document.getElementById('card-get');
  const it = queue.shift();
  if (!el || !it) { art.cardGet = null; if (el) { el.hidden = true; el.innerHTML = ''; } return; }
  art.cardGet = { id: it.card.id, replay: !!it.opts.replay };
  art.cardGetShown = (art.cardGetShown || 0) + 1;
  cue('victory');   // P22-4：得卡（买卡 / 掉落 / 炫彩都走这里）
  el.innerHTML = cardGetHtml(it.card, it.opts);
  el.hidden = false;
  if (!keyOn && typeof window !== 'undefined' && window.addEventListener) {
    window.addEventListener('keydown', onCardGetKey, true);
    keyOn = true;
  }
  if (!el.onclick) el.onclick = function (ev) { if (ev && ev.stopPropagation) ev.stopPropagation(); closeCardGet(); };
}

export function closeCardGet() {
  if (!art.cardGet) return false;
  art.cardGet = null;
  nextCardGet();
  return true;
}

function onCardGetKey(ev) {
  if (!art.cardGet) return;
  if (ev.preventDefault) ev.preventDefault();
  if (ev.stopImmediatePropagation) ev.stopImmediatePropagation();
  const k = ev.key;
  if (k === 'Enter' || k === ' ' || k === 'e' || k === 'E' || k === 'Escape') closeCardGet();
}

// 测试 / 换存档时清掉排队（回标题等）
export function resetCardGet() {
  queue = [];
  art.cardGet = null;
  const el = document.getElementById('card-get');
  if (el) { el.hidden = true; el.innerHTML = ''; }
}
