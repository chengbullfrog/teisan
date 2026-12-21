// teisan · app/menu（P4-3）：呼出菜单（X-14）与通用弹窗点击（菜单 / 飞船）。
// P4-3b：复习确认下线（X-17 = C）；菜单加「遊び方」重看拼词战教学。
// P4-4c（X-19）：HUD 不再显示，原 HUD 的按钮迁进菜单；飞船回血存档走 rule/ship-home（默认关）。
// P4-4d：分级菜单（用户 2026-12-03 定）——
//   一级：情报 / 背包 / 存档 / 关闭（休む / 学習 / タイトル 移除：回标题只在标题画面，避免误触丢进度）
//   二级：情报 → 主角情報 + 立绘（遊び方 再下一级）；背包 → 背包界面（app/bag.js）
//   「返回」= 上一级；一级时「返回」= 关闭（手柄 B 同义）
import * as shipHome from '../rule/ship-home.js';
import { howtoHtml, maxPlayerHp, menuHtml } from '../view/panels/hud.js';
import { paintPortrait } from '../view/panels/portrait.js';
import { openBag } from './bag.js';
import { startCycle } from './cycle.js';
import { startBossBattle } from './battle-flow.js';
import { handleLessonClick } from './lesson.js';
import { openTrainer } from './learn.js';
import { art } from './state.js';
import { chooseLang } from './texts.js';
import { doSave } from './store.js';
import { handleSaveLinkClick, openSaveLink } from './save-link.js';
import { cue, toggleSetting } from './sound.js';
import { closeAll, showModal } from './ui.js';

// X-14：呼出菜单（Esc / 手柄 Start / 触屏右上按钮）→ 一级
export function openMenu() {
  if (!art.started || art.stopped || !art.save) return false;
  if (art.battleUI && art.battleUI.isOpen()) return false;
  if (art.storyUI && art.storyUI.isOpen()) return false;
  if (art.deathOpen || art.gateOpen || art.panelOpen || art.modalOpen) return false;
  art.menuOpens = (art.menuOpens || 0) + 1;   // B-08 断言用：一次点击只开一次
  showMenuLevel('top', true);
  cue('menuOpen');   // P22-4
  return true;
}

// ---- P4-4e：触屏浮动菜单按钮（桌面零按钮）----
// 默认 hidden；首次「触摸」（pointerType touch / touchstart）才出现，鼠标点击不会让它出现。
// 出现后 opacity 0.35（CSS），静止 PAD_IDLE_MS 再加 is-idle 淡到 0.15；每次触摸重新计时。
export const PAD_IDLE_MS = 3000;
let idleTimer = null;
export function touchWake(ev) {
  const touch = !!ev && (ev.pointerType === 'touch' || ev.type === 'touchstart');
  if (!touch) return false;
  const btn = document.getElementById('btn-pad-menu');
  if (!btn) return false;
  art.touchSeen = true;
  art.touchIdle = false;
  btn.hidden = false;
  if (btn.classList) btn.classList.remove('is-idle');
  if (idleTimer) clearTimeout(idleTimer);
  idleTimer = setTimeout(function () {
    art.touchIdle = true;
    if (btn.classList) btn.classList.add('is-idle');
  }, PAD_IDLE_MS);
  return true;
}
export function installTouchMenu() {
  if (typeof window === 'undefined' || !window.addEventListener) return;
  window.addEventListener('pointerdown', touchWake, { passive: true });
  window.addEventListener('touchstart', touchWake, { passive: true });
}

// 画某一级菜单（top / info / howto）。info 页右侧画主角立绘（PNG → 程序化 → 占位，三级回退在 view/panels/portrait）
// enter = 刚呼出（播一次右侧滑入 0.18s）；级间切换不重播
export function showMenuLevel(level, enter) {
  if (level === 'howto') { showModal(howtoHtml(), { cls: 'is-menu' }); art.panelOpen = 'menu'; art.menuLevel = 'howto'; art.navIdx = null; return; }
  showModal(menuHtml(level), { bare: true, cls: 'is-menu', enter: !!enter });
  art.panelOpen = 'menu';
  art.menuLevel = level === 'info' ? 'info' : 'top';
  art.navIdx = null;
  if (art.menuLevel === 'info') {
    try { art.menuPortrait = paintPortrait(document.getElementById('menu-portrait'), 'hero'); } catch (err) { art.menuPortrait = 'none'; }
  }
}

// 菜单系弹层统一用右侧面板外观（P4-4e）
function menuSkin() {
  const el = document.getElementById('card-modal');
  if (el && el.classList) el.classList.add('is-menu');
}

// 返回上一级：howto → info → top → 关闭
export function menuBack() {
  if (art.panelOpen !== 'menu') return false;
  if (art.menuLevel === 'howto') showMenuLevel('info');
  else if (art.menuLevel === 'info' || art.menuLevel === 'link') showMenuLevel('top');   // P36：存档链接页 → 回一级
  else closeAll();
  return true;
}

// 菜单里需要 main.js 内部逻辑的动作：main 启动时登记，避免 menu ↔ main 循环依赖
const menuActions = {};
export function setMenuActions(o) { Object.assign(menuActions, o || {}); }

// 菜单按钮（挂在 card-modal 的点击上，由 handleModalClick 先问这里）
function handleMenuClick(t) {
  // P10-4：情报页的语言按钮 → 换语言后重画情报页
  const lb = t && t.closest ? t.closest('[data-menu-lang]') : null;
  if (lb) { chooseLang(lb.getAttribute('data-menu-lang')); showMenuLevel('info'); return true; }
  // P22-4：効果音 / 文字送り 开关 → 切换后重画情报页，手柄光标留在这颗上（navKey 按 data-menu-set 找回）
  const sb = t && t.closest ? t.closest('[data-menu-set]') : null;
  if (sb) { const ni = art.navIdx; toggleSetting(sb.getAttribute('data-menu-set')); showMenuLevel('info'); art.navIdx = ni; cue('menuOpen'); return true; }
  if (handleSaveLinkClick(t)) return true;   // P36：存档链接页的「复制」
  const b = t && t.closest ? t.closest('[data-menu]') : null;
  if (!b) return false;
  const act = b.getAttribute('data-menu');
  if (act === 'info') { showMenuLevel('info'); return true; }
  if (act === 'link') { openSaveLink(); return true; }   // P36：二级「存档链接」页（返回 = 一级）
  if (act === 'back') { menuBack(); return true; }
  closeAll();
  if (act === 'save') doSave();                 // 直接存盘（不回血）
  else if (act === 'bag') openBag({ mode: 'view', from: 'menu' });
  else if (act === 'howto') { showModal(howtoHtml()); menuSkin(); art.panelOpen = 'menu'; art.menuLevel = 'howto'; }
  else if (typeof menuActions[act] === 'function') menuActions[act]();
  return true;
}

export function handleModalClick(ev) {
  const t = ev.target;
  if (!t || !t.closest) return;
  const cyB = t.closest('[data-cycle-start]');   // P13-4：通关画面选起点
  if (cyB) { startCycle(cyB.getAttribute('data-cycle-start')); return; }
  if (t.closest('[data-rematch-go]')) {          // P13-3：再挑战打赢过的 BOSS
    const boss = art.rematchBoss; art.rematchBoss = null;
    closeAll();
    if (boss) Promise.resolve(startBossBattle(boss)).catch(function (e) { console.error(e); });
    return;
  }
  if (handleMenuClick(t)) return;
  if (handleLessonClick(t)) return;     // P4-4e：大祭司 / 先生 / 答题弹窗
  const shipBtn = t.closest('[data-ship]');
  if (shipBtn) {
    const act = shipBtn.getAttribute('data-ship');
    if (act === 'cancel') { closeAll(); return; }
    if (act === 'save') {
      // P4-4c：回满血 + 存档只在 settings.shipHome === true 时生效（默认关：飞船只是地标）
      const r = shipHome.enter(art.save, maxPlayerHp());
      closeAll();
      if (!r.ok) return;
      art.save = r.save;
      art.coins = art.save.coins;
      doSave();
      return;
    }
    if (act === 'learn') { closeAll(); openTrainer(); return; }
  }
  if (t.closest('[data-modal-close]') || t === ev.currentTarget) closeAll();
}
