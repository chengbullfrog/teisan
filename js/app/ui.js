// teisan · app/ui（P4-3）：面板开关（关全部 / 通用弹窗）：写 art 的 UI 标志位，所以放 app 层。
import { art } from './state.js';
import { tx, zhAttr } from './texts.js';
import { cue } from './sound.js';

export function closeAll() {
  if (art.panelOpen === 'menu') cue('menuClose');   // P22-4：菜单关
  const after = art.afterModal;   // P4-7 A7：一次性「弹窗关掉后」回调（拼词成功 → 回总菜单）
  art.afterModal = null;
  const shopEl = document.getElementById('shop-panel');
  if (shopEl) { shopEl.hidden = true; shopEl.innerHTML = ''; }
  const bagEl = document.getElementById('bag-panel');
  if (bagEl) { bagEl.hidden = true; bagEl.innerHTML = ''; }
  const modal = document.getElementById('card-modal');
  if (modal) {
    if (art.panelOpen === 'menu') menuGhost(modal);   // P4-4e：菜单关闭的反向动画（纯视觉）
    modal.hidden = true; modal.innerHTML = ''; modal.className = 'card-modal';
  }
  const train = document.getElementById('train-panel');
  if (train) { train.hidden = true; train.innerHTML = ''; train.classList.remove('over-title'); }
  const rain = document.getElementById('rain-root');   // P6 假名雨：art.rain 置空后它的 rAF 循环自己停
  if (rain) { rain.hidden = true; rain.innerHTML = ''; }
  art.rain = null;
  art.practice = null;
  art.pendingExit = null;
  art.modalOpen = false;
  art.panelOpen = null;
  art.menuLevel = null;
  art.navIdx = null;
  art.lesson = null;       // P4-4e：课程弹窗（大祭司 / 先生 / 答题）一并关掉
  if (typeof after === 'function') after();
}

// P4-4e：关菜单时复制一份菜单盒做「右侧滑出 + 遮罩变亮」0.18s，然后自删；状态在 closeAll 里已同步清掉
export const MENU_ANIM_MS = 180;
function menuGhost(modal) {
  if (!modal.innerHTML || typeof document.createElement !== 'function' || !document.body) return;
  try {
    const g = document.createElement('div');
    if (!g || typeof g.remove !== 'function') return;
    g.className = 'menu-ghost';
    g.setAttribute('aria-hidden', 'true');
    g.innerHTML = modal.innerHTML;
    document.body.appendChild(g);
    art.menuGhosts = (art.menuGhosts || 0) + 1;
    setTimeout(function () { g.remove(); }, MENU_ANIM_MS + 20);
  } catch (err) { /* 动画失败不影响关闭 */ }
}

// opts.bare：不自动加底部「关闭」（P4-4d 分级菜单自带 关闭 / 返回）
// opts.cls：加在 #card-modal 上的修饰类（P4-4e 菜单 = 'is-menu'：右侧面板）；opts.enter：播一次滑入动画
export function showModal(inner, opts) {
  const el = document.getElementById('card-modal');
  if (!el) return;
  el.hidden = false;
  el.className = 'card-modal' + (opts && opts.cls ? ' ' + opts.cls : '') + (opts && opts.enter ? ' is-enter' : '');
  el.innerHTML = '<div class="card-modal-box">' + inner +
    (opts && opts.bare ? '' : '<div class="modal-actions"><button type="button" class="btn"' + zhAttr('modal.close') + ' data-modal-close="1">' + tx('modal.close') + '</button></div>') + '</div>';
  art.modalOpen = true;
}
