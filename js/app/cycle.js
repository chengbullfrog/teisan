// teisan · app/cycle（P13-4）：周目 —— 打赢第 7 关 BOSS → 通关画面（保留了多少卡）→ 选起点 → 清进度重来。
// 纯逻辑在 core/cycle.js；这里只管弹窗与换图。通关画面关不掉（Esc 关了会再弹），读档时还没选过起点也会再弹。
import { cardSaveOf, cycleOf, cyclePending, cycleReset, cycleStartOptions, heroHpMax, markDirty, subById } from '../core.js';
import { renderHearts, showNote, updateHud } from '../view/panels/hud.js';
import { art } from './state.js';
import { persist, syncCoins } from './store.js';
import { switchScene } from './travel.js';
import { closeAll, showModal } from './ui.js';
import { tx, zhAttr } from './texts.js';

function cyEsc(s) { return String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }

// 战斗结束 / 读档时调：本周目已打赢最终 BOSS → 弹通关画面
export function cycleCheck() {
  if (!art.save || !art.level || !cyclePending(art.save, art.sub)) return false;
  setTimeout(showCycleClear, 0);   // 等战斗面板 / 胜利提示先收好
  return true;
}

export function cycleClearHtml() {
  const n = cycleOf(art.save).n + 1;
  const cs = cardSaveOf(art.save);
  const opts = cycleStartOptions(art.level, art.save);
  const line = function (k, v, cls) { return '<p class="' + (cls || 'card-line') + '" lang="ja"' + zhAttr(k, v) + '>' + tx(k, v) + '</p>'; };
  return '<div class="cycle-clear" data-cycle="clear">' +
    line('cycle.title', { n: n }, 'card-pattern cycle-title') +
    line('cycle.body') +
    line('cycle.kept', { owned: cs.owned.length, seen: cs.seen.length }) +
    line('cycle.pick') +
    '<div class="modal-actions cycle-starts">' +
      opts.map(function (o, i) {
        return '<button type="button" class="btn' + (i === 0 ? ' btn-primary' : '') + '"' + zhAttr('cycle.startAt', { name: o.name }) +
          ' data-cycle-start="' + cyEsc(o.id) + '">' + tx('cycle.startAt', { name: o.name }) + '</button>';
      }).join('') +
    '</div></div>';
}

export function showCycleClear() {
  if (!art.save || !cyclePending(art.save, art.sub)) return false;
  showModal(cycleClearHtml(), { bare: true, cls: 'is-cycle' });
  art.panelOpen = 'cycle';
  art.afterModal = showCycleClear;    // 被 Esc / 别的面板关掉 → 再弹（必须选一个起点）；按钮点击走 menu.handleModalClick
  return true;
}

// 选好起点：清档（留卡片 / 设置）→ 换到那张图的出生点 → 落盘
export function startCycle(subId) {
  const sub = subById(art.level, subId);
  if (!sub || !cyclePending(art.save, art.sub)) return false;
  const next = cycleReset(art.save, { levelId: art.level.id, subId: sub.id, spawn: sub.spawn });
  art.save = markDirty(Object.assign(next, { hp: heroHpMax(next, sub) }));
  art.afterModal = null;
  closeAll();
  syncCoins();
  switchScene(sub.id, sub.spawn);     // 内部 persist + updateHud + 「○○ に 入った」
  persist();
  renderHearts();
  updateHud();
  showNote({ k: 'cycle.started', v: { n: art.save.cycle.n + 1 } });
  return true;
}
