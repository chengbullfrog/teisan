// teisan · app/travel（P4-3）：切图：出口提示 → 确认 → 换场景。
import { canPassExit, exitForcesSave, exitAt, exitBossOk, exitDenyOf, exitLessonOk, fogBlocked, fogGateOf, fogState, fogWhy, isInterior, subById } from '../core.js';
import { NOTE_LONG_MS, showNote, updateHud } from '../view/panels/hud.js';
import { art } from './state.js';
import { persist } from './store.js';
import { closeAll } from './ui.js';
import { tx, zhAttr } from './texts.js';

/* ---------- 切图（场景切换） ---------- */
export function switchScene(toSubId, spawnAt) {
  // art.level.subLevels 里已经是「解析好的」sub，直接用，不要再走一遍 normalizeLevel
  const sub = subById(art.level, toSubId);
  if (!sub) { showNote('travel.noNext'); return false; }
  if (!sub.map || !Array.isArray(sub.map.rows)) { showNote('travel.badScene'); return false; }
  art.sub = sub;
  art.map = art.sub.map;
  art.steps.length = 0;
  art.anim = null;
  const sp = spawnAt || art.sub.spawn || { x: 1, y: 1, dir: 'down' };
  art.player = { x: sp.x, y: sp.y, dir: sp.dir || 'down' };
  art.save = Object.assign({}, art.save, {
    levelId: art.level.id, subId: art.sub.id, x: sp.x, y: sp.y, dir: art.player.dir
  });
  persist();
  updateHud();
  showNote('travel.entered', { name: art.sub.name });
  return true;
}

/** 出口标志物：站上去 → 弹窗问「要进入吗？」（不自动切图） */
let exitPromptedAt = '';          // 防止取消后原地反复弹

export function checkExit() {
  if (!art.sub || !art.save) return false;
  if (art.modalOpen) return false;                  // 已有弹窗
  const e = exitAt(art.sub, art.player.x, art.player.y);
  if (!e) { exitPromptedAt = ''; return false; }     // 离开后重置
  const key = art.player.x + ',' + art.player.y;
  if (exitPromptedAt === key) return false;          // 同一个格子只弹一次
  exitPromptedAt = key;
  art.steps.length = 0;                              // 站定
  showExitPrompt(e);
  return true;
}

export function showExitPrompt(e) {
  const toSub = subById(art.level, (e.to && e.to.sub) || '');
  const placeName = (toSub && toSub.name) || (e.to && e.to.sub) || tx('exit.nextPlace');
  const pass = canPassExit(e, art.save, art.sub);
  const req = e.require || {};
  let needLine = '';
  // P44 §4：钥匙行 —— 原来按「整个出口能不能过」选 有 / 没有（Boss 没打时带着钥匙也显示没有）；现在按身上有没有这把钥匙。
  //   没有、且出口写了 denyKeyText（登山靴）→ 直接说那句（「登山靴が 要る」），不再显示「かぎ climb_shoes」
  const hasKey = !!req.key && Array.isArray(art.save.keys) && art.save.keys.indexOf(req.key) !== -1;
  const nk = hasKey ? 'exit.needKeyHave' : (e.denyKeyText || 'exit.needKeyNone');
  if (req.key) needLine += '<p class="card-line"' + zhAttr(nk, { key: req.key }) + '>' + tx(nk, { key: req.key }) + '</p>';
  const fs = req.stamps ? fogState(art.sub, art.save) : null;   // 12-14：出村要掌握 n 个词
  if (fs && fs.have < fs.need) needLine += '<p class="card-line"' + zhAttr('fog.need', fs) + '>' + tx('fog.need', fs) + '</p>';
  else if (!exitBossOk(e, art.save)) needLine += '<p class="card-line"' + zhAttr(bossDenyOf(e)) + '>' + tx(bossDenyOf(e)) + '</p>';   // P42-2：词够了、Boss 没打
  else if (!exitLessonOk(e, art.save)) needLine += '<p class="card-line"' + zhAttr(e.denyText || 'door.denyG1') + '>' + tx(e.denyText || 'door.denyG1') + '</p>';   // P44 §3：三层没学完
  // P10-4：问句 = 数据里的 promptText（日文原句，文案表有就配中文副行）；没有就用 exit.ask
  const ask = e.promptText ? e.promptText : { k: 'exit.ask', v: { place: placeName } };
  const goKey = isInterior(art.sub) ? 'exit.goOut' : 'exit.go';   // P11-6：室内往外走 → 「出る」（原来一律「入る」）
  const inner =
    '<p class="card-pattern"' + zhAttr(ask) + '>' + tx(ask) + '</p>' +
    needLine +
    '<div class="modal-actions" style="justify-content:flex-end;gap:10px">' +
    '<button type="button" class="btn"' + zhAttr(goKey) + ' data-exit-go="1">' + tx(goKey) + '</button>' +
    '<button type="button" class="btn"' + zhAttr('exit.cancel') + ' data-exit-cancel="1">' + tx('exit.cancel') + '</button>' +
    '</div>';
  const el = document.getElementById('card-modal');
  if (!el) return;
  el.hidden = false;
  el.innerHTML = '<div class="card-modal-box">' + inner + '</div>';
  art.modalOpen = true;
  art.pendingExit = e;
  // 直接绑 onclick（不依赖事件委托，最稳）
  const go = el.querySelector('[data-exit-go]');
  if (go) go.onclick = function (ev2) { ev2.stopPropagation(); confirmExit(); };
  const cancel = el.querySelector('[data-exit-cancel]');
  if (cancel) cancel.onclick = function (ev2) { ev2.stopPropagation(); art.pendingExit = null; closeAll(); };
}

/** 确认进入：再验一次条件 */
export function confirmExit() {
  const e = art.pendingExit;
  art.pendingExit = null;
  if (!e) { closeAll(); return; }
  if (!canPassExit(e, art.save, art.sub)) {
    closeAll();
    // P44 §3/§4：拒绝句统一走 core.exitDenyOf —— 词数 → Boss → 课程（door.denyG1）→ 钥匙（denyKeyText：登山靴）
    //   原文：fogState 词不够 → fog.need；Boss 没打 → bossDenyOf；其余 → denyText || travel.blocked
    const msg = exitDenyOf(e, art.save, art.sub);
    setTimeout(function () { showNote(msg, null, NOTE_LONG_MS); }, 0);
    return;
  }
  const to = (e.to && e.to.sub) || null;
  closeAll();
  // P47 §1-5（用户：「BOSS 之前要有一个强制存盘，进入阁前」）：通往有 Boss 的图（守阁 G1）→ 点「入る」那一刻先在门口存档，再切图
  const force = !!to && exitForcesSave(e, art.level);
  if (force) persist();
  if (to && switchScene(to, e.spawnAt || null) && force) showNote('travel.savedBeforeBoss', null, NOTE_LONG_MS);
}

/* ---------- 12-14 裁决：出村黑雾真挡路 ---------- */
// 往黑雾墙里迈步 → 不动、提示「まだ ことばが たりない（掌握 n/15）」（按住不放时 1.5 秒最多提示一次）；不是黑雾 → false（照旧撞墙）
let fogNoteAt = -Infinity;
export function fogBump(x, y) {
  if (!art.sub || !fogBlocked(art.sub, art.save, x, y, art.player)) return false;
  const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
  if (now - fogNoteAt >= 1500) {
    fogNoteAt = now;
    const fs = fogState(art.sub, art.save);
    // P42-2：词够了、Boss 没打 → 说 Boss（雾门那个出口的 denyText）；词不够 → 照旧「まだ ことばが たりない」
    const boss = fogWhy(art.sub, art.save) === 'boss';
    showNote(boss ? bossDenyOf(fogGateOf(art.sub).exit) : { k: 'fog.need', v: { have: fs.have, need: fs.need } }, null, NOTE_LONG_MS);
  }
  return true;
}

// P42-2：Boss 没打时的拒绝句 —— 出口数据的 denyText 优先（甜心 b7ec8ee），没有就用 door.denyMountainBoss
function bossDenyOf(e) { return (e && e.denyText) || 'door.denyMountainBoss'; }
