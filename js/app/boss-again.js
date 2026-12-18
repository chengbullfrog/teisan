// teisan · app/boss-again（P13-3）：BOSS 可反复打 —— 走到打赢过的 BOSS 旁边 → 「もう一度 たたかいますか？」→ たたかう / やめる。
// 只管弹窗；开战由 menu.handleModalClick 调 battle-flow.startBossBattle（避免互相 import）。
import { art } from './state.js';
import { tx, zhAttr } from './texts.js';
import { showModal } from './ui.js';

export function rematchHtml(boss) {
  const name = (boss && (boss.name || boss.id)) || '';
  return '<p class="card-pattern" lang="ja"' + zhAttr('boss.again', { name: name }) + '>' + tx('boss.again', { name: name }) + '</p>' +
    '<p class="card-line" lang="ja"' + zhAttr('boss.againHint') + '>' + tx('boss.againHint') + '</p>' +
    '<div class="modal-actions" style="justify-content:flex-end;gap:10px">' +
      '<button type="button" class="btn btn-primary"' + zhAttr('boss.againGo') + ' data-rematch-go="1">' + tx('boss.againGo') + '</button>' +
      '<button type="button" class="btn"' + zhAttr('exit.cancel') + ' data-modal-close="1">' + tx('exit.cancel') + '</button>' +
    '</div>';
}

export function showRematch(boss) {
  if (!boss) return false;
  art.steps.length = 0;            // 站定
  art.rematchBoss = boss;
  showModal(rematchHtml(boss), { bare: true });
  art.panelOpen = 'rematch';
  return true;
}
