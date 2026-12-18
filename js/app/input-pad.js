// teisan · app/input-pad（P4-4d：手柄轮询 + 分派）。读数归一化在 input/gamepad.js（纯函数），这里只管「每帧读一次、按场景分派」。
// 规则（任务书三）：
//   - 轮询接进主循环 tick（每帧读，不建定时器）
//   - 没连过手柄 → 早退，不调 navigator.getGamepads()（gamepadconnected 事件才打开轮询）
//   - 断连 / 拔掉 → 清掉上一帧状态、关掉轮询，回到键盘；不报错、不弹窗
//   - 方向：按下沿触发一次，按住每 PAD_REPEAT_MS 连发（菜单 / 托盘光标）；走图另走 hold（每帧问一次，空闲才迈步）
//   - 触屏 / 键盘 / 手柄同时存在互不干扰：手柄只调用和键盘相同的动作函数
import { dirNames, firstPad, padEdges, padEdgeY, readPad } from '../input/gamepad.js';
import { isWalkable } from '../core.js';
import { art } from './state.js';

export const PAD_REPEAT_MS = 180;

let padPrev = null;          // 上一帧快照（readPad 的结果）
let padActive = false;       // true = 收到过 gamepadconnected，需要轮询
let padRepeatAt = 0;
let padHandlers = {};

function setConnected(on) {
  const was = !!art.padConnected;
  art.padConnected = !!on;
  if (!on) { padPrev = null; padActive = false; }
  if (was !== !!on && typeof padHandlers.change === 'function') padHandlers.change(!!on);
}

// main.boot 里调一次（B-08 修好后只挂一份）。h = { start, a, b, dir(dx,dy), hold(dx,dy), change(on) }
export function installPad(h) {
  padHandlers = h || {};
  if (typeof window === 'undefined' || !window.addEventListener) return;
  window.addEventListener('gamepadconnected', function () { padActive = true; });
  window.addEventListener('gamepaddisconnected', function () { setConnected(false); });
}

function readGamepads() {
  try {
    return typeof navigator !== 'undefined' && navigator.getGamepads ? navigator.getGamepads() : null;
  } catch (err) {
    return null;
  }
}

// 每帧由 tick 调用。返回 true = 这一帧读到了手柄
export function pollPad(now) {
  if (!padActive) return false;                 // 早退：没有手柄不消耗
  const pad = firstPad(readGamepads());
  if (!pad) { setConnected(false); return false; }
  if (!art.padConnected) setConnected(true);
  const cur = readPad(pad);
  const e = padEdges(padPrev, cur);
  const ey = padEdgeY(padPrev, cur);   // P20-1：Y = 直接提交「攻撃」（padEdges 的形状不动）
  padPrev = cur;
  navSyncRoot(overlayRoot());   // P20-3：先认弹层根换没换（换了 → 旧序号作废），再分派；自动落光标放在分派之后（navKeep）
  const h = padHandlers;
  if (e.start) { padLog('start'); if (h.start) h.start(); }
  if (e.b) { padLog('b'); if (h.b) h.b(); }
  if (e.a) { padLog('a'); if (h.a) h.a(); }
  if (ey) { padLog('y'); if (h.y) h.y(); }
  if (cur.dx || cur.dy) {
    if (h.hold) h.hold(cur.dx, cur.dy);
    if (e.dir || now - padRepeatAt >= PAD_REPEAT_MS) {
      padRepeatAt = now;
      if (overlayRoot()) padLog('dir ' + cur.dx + ',' + cur.dy);
      if (h.dir) h.dir(cur.dx, cur.dy);
    }
  }
  navKeep();   // P20-1：弹层整块重画（战斗托盘每选一格就换 innerHTML）后，把光标高亮补回去
  return true;
}

// P20-5：开场演出中 Start / B = 点「スキップ」（同 Esc）；没有这个按钮 → 不动
export function padSkipIntro() {
  const el = typeof document !== 'undefined' && document.querySelector ? document.querySelector('.cutscene-skip') : null;
  if (el && typeof el.click === 'function') { el.click(); return true; }
  return false;
}

// 走图一步（原在 main.js；P20 挪来给 main.js 腾行数）：斜向先试横后试竖，挑能走的
export function padStep(dx, dy) {
  const delta = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
  const names = dirNames(dx, dy);
  const steps = [];
  let x = art.player.x;
  let y = art.player.y;
  for (const d of names) {
    const nx = x + delta[d][0];
    const ny = y + delta[d][1];
    if (!isWalkable(art.map, nx, ny)) continue;
    steps.push({ x: nx, y: ny, dir: d });
    x = nx; y = ny;
  }
  if (!steps.length) { art.player.dir = names[0] || art.player.dir; return false; }
  art.steps = steps;
  return true;
}

// ---- 面板光标（键盘 ↑↓ / 手柄十字键 共用）：在当前弹层的可用按钮间移动，A / Enter 点它 ----
export function overlayRoot() {
  // P20-5：得卡动画（#card-get，盖在黑市 / 地图上面）最上层 —— 以前 A 穿过它点到下面黑市的「入れ替える」
  if (art.cardGet) { const cg = document.getElementById('card-get'); if (cg && !cg.hidden) return cg; }
  if (art.battleUI && art.battleUI.isOpen()) return document.getElementById('battle-root');
  if (art.gateOpen) return document.getElementById('gate-root');
  if (art.deathOpen) return document.getElementById('death-root');
  if (art.panelOpen === 'bag') return document.getElementById('bag-panel');
  if (art.panelOpen === 'shop') return document.getElementById('shop-panel');
  // P20 验收：train-panel 实际是 'learn'（学習センター）/ 'learned'（覚えた列表）；原 === 'train' 从没设过 → 落到 card-modal
  if (art.panelOpen === 'train' || art.panelOpen === 'learn' || art.panelOpen === 'learned') return document.getElementById('train-panel');
  if (art.panelOpen === 'rain') return document.getElementById('rain-root');   // P6 假名雨：手柄十字键在 ← つかむ → やめる 间移动，A 按下
  if (art.panelOpen || art.modalOpen) return document.getElementById('card-modal');
  // P20-2：标题页（还没进游戏）—— 十字键在 はじめから / つづきから / 覚えた… / 言語 间移动，A 点
  if (!art.started) { const t = document.getElementById('title-screen'); if (t && !t.hidden) return t; }
  return null;
}

// P20-2：标题页没有主循环（art.stopped → tick 不跑）→ 另起一个只读手柄的帧循环；进游戏（started）或演出中就停
let titleLoop = false;
export function startTitlePad() {
  art.navIdx = null;   // 回标题：上一局的光标序号作废
  if (titleLoop || typeof requestAnimationFrame !== 'function') return false;
  titleLoop = true;
  const step = function (now) {
    if (art.started || !art.stopped) { titleLoop = false; return; }
    pollPad(now);
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
  return true;
}

function navList(root) {
  if (!root || typeof root.querySelectorAll !== 'function') return [];
  // P20-1：战斗托盘（.spell-keys）里的禁用格也收进来 —— 选掉一格它变 disabled，若滤掉，后面的序号全前移、光标跳走；
  //   禁用格只占位：navMoveGrid / navMove 跳过它，navActivate 不点它
  const all = Array.prototype.slice.call(root.querySelectorAll('button:not([disabled]), .spell-keys button'));
  // P4-6（BUG-1）：背包 / 商店先走内容区（词卡格 / 九宫格 / 卡片），再走页签，最后才是头部「返回 / ×」
  //   以前第一下落在「返回」上，按 A 就退出了背包；页签又没有高亮 —— 真机上看着像「十字键没反应、A 选不了」
  const body = typeof root.querySelector === 'function' ? root.querySelector('.bag-body, .shop-body') : null;
  // P20-5：学习中心黑板的头部「×」（.board-head）也排到最后 —— 以前黑板一打开光标先落「×」，顺手一按 A 就关了
  const boardHead = function (el) { return !!(el.closest && el.closest('.board-head')); };
  if (!body || typeof body.contains !== 'function') {
    const bh = all.filter(boardHead);
    return bh.length ? all.filter(function (el) { return bh.indexOf(el) === -1; }).concat(bh) : all;
  }
  const head = all.filter(function (el) { return el.closest && (el.closest('.shop-head') || boardHead(el)); });
  const inBody = all.filter(function (el) { return body.contains(el); });
  const rest = all.filter(function (el) { return inBody.indexOf(el) === -1 && head.indexOf(el) === -1; });
  return inBody.concat(rest, head);
}

// P4-6（BUG-1）：手柄日志 —— 最近 20 次动作（动作 / 面板 / 弹层根 / 可选按钮数 / 光标），__teisan.state.padLog 可读
export function padLog(act) {
  const root = overlayRoot();
  const rec = { t: Math.round(typeof performance !== 'undefined' ? performance.now() : 0), act: act, panel: art.panelOpen || null,
    root: root && root.id ? root.id : null, n: navList(root).length, idx: art.navIdx == null ? null : art.navIdx };
  const log = Array.isArray(art.padLog) ? art.padLog : [];
  log.push(rec);
  art.padLog = log.slice(-20);
  return rec;
}

// P20-4：按钮的身份 = id，否则 data-* 属性（去掉 data-zh / data-en / data-tx 这些显示用的）；都没有 → null（只能按序号）
export function navKeyOf(el) {
  if (!el) return null;
  if (el.id) return '#' + el.id;
  const at = el.attributes;
  if (!at || typeof at.length !== 'number') return null;
  const parts = [];
  for (let i = 0; i < at.length; i++) {
    const n = at[i] && at[i].name;
    if (n === 'data-nav-first') continue;   // P20-5：只是「先落这里」的标记，不算身份
    if (n && /^data-/.test(n) && !/^data-(zh|en|tx)$/.test(n)) parts.push(n + '=' + at[i].value);
  }
  return parts.length ? parts.join(' ') : null;
}
// 「第一个可点项」：有 data-nav-first 的先（标题页「つづきから」、黑市货架第一张），否则第一个没禁用的
function navFirstIdx(list) {
  const pref = list.findIndex(function (el) { return !el.disabled && typeof el.hasAttribute === 'function' && el.hasAttribute('data-nav-first'); });
  return pref !== -1 ? pref : list.findIndex(function (el) { return !el.disabled; });
}
function navSet(list, i) {
  art.navIdx = i;
  art.navKey = navKeyOf(list[i]);
}

// 弹层整块重画（renderBag / renderShop 换 innerHTML）后，把光标高亮补回去
// P20-4：按原来那颗按钮的身份（navKey）找回它的新位置（切 tab 后按钮整批换了、序号全变）；找不到 → 落第一个；没身份 → 照旧按序号
export function navRefresh(root) {
  if (art.navIdx == null) return false;
  const list = navList(root || overlayRoot());
  if (!list.length) { art.navIdx = null; art.navKey = null; return false; }
  let i;
  if (art.navKey) {
    i = list.findIndex(function (el) { return navKeyOf(el) === art.navKey; });
    if (i === -1) i = navFirstIdx(list);   // 原来那颗没了 → 第一个可点项（托盘里用过的格子还在、是占位，留在原地）
    if (i === -1) i = 0;
  } else {
    i = Math.min(Math.max(0, Number(art.navIdx) || 0), list.length - 1);
  }
  navSet(list, i);
  list.forEach(function (el, k) { if (el.classList) el.classList.toggle('is-focus', k === i); });
  return true;
}

// P20-1：光标还在、但高亮没了（整块重画）→ 补画；没有弹层 / 没有光标 → 不动
// P20-3：面板一打开就定光标 —— 换了弹层根（菜单 → 背包、开黑市 / 道具屋 / 战斗…）先清掉旧序号，没光标就落第一个可点项
//   只在连着手柄时跑（pollPad 里调）：键鼠玩家不会凭空多一个黄框
export function navSyncRoot(r) {
  const rid = r ? r.id || '?' : null;
  if (rid !== art.navRoot) { art.navRoot = rid; if (art.navIdx != null) art.navIdx = null; art.navKey = null; }
}
export function navKeep(root) {
  const r = root === undefined ? overlayRoot() : root;
  navSyncRoot(r);
  if (!r) return false;
  if (art.navIdx == null) return navMove(r, 1);
  const el = navList(r)[art.navIdx];
  if (el && el.classList && typeof el.classList.contains === 'function' && el.classList.contains('is-focus') &&
    (!art.navKey || navKeyOf(el) === art.navKey)) return false;   // P20-4：高亮在、而且还是原来那颗 → 不动
  return navRefresh(r);
}

export function navMove(root, delta) {
  const list = navList(root);
  if (!list.length) return false;
  const n = list.length;
  // navIdx == null（刚打开的弹层）：第一下先落在第一个 / 最后一个按钮上（P20-2：有 data-nav-first 的先落它，如标题页「つづきから」）
  const step = delta > 0 ? 1 : -1;
  const pref = art.navIdx == null ? list.findIndex(function (el) { return typeof el.hasAttribute === 'function' && el.hasAttribute('data-nav-first'); }) : -1;
  let i = pref !== -1 ? pref : art.navIdx == null ? (delta > 0 ? 0 : n - 1)
    : ((Math.min(Math.max(0, Number(art.navIdx) || 0), n - 1) + step) % n + n) % n;
  for (let s = 0; s < n && list[i].disabled; s++) i = ((i + step) % n + n) % n;   // P20-1：托盘禁用格只占位，不落光标
  navSet(list, i);
  list.forEach(function (el, k) { if (el.classList) el.classList.toggle('is-focus', k === i); });
  if (typeof list[i].focus === 'function') list[i].focus();
  return true;
}

// 指令单第三部分 BUG-1：网格二维导航。←→ = ±1 格，↑↓ = ±cols 格；横向到行首/行尾不动（不跨行回绕）。
//   网格容器 = 光标按钮最近的祖先里带 data-cols 的、或下面这几种已知 4 列网格（CSS repeat(4,…)）。
//   卡片网格是 auto-fill：浏览器里按实际渲染列数（gridTemplateColumns 的轨道数）算，拿不到就当 4 列。
//   纵向越出网格：沿 navList 顺序找网格外的下一个（↓）/ 上一个（↑）按钮，不回绕；找不到 = 不动。
//   不在网格里（菜单 / 列表）→ 照旧一维 navMove。
export const NAV_GRIDS = [['.spell-keys', 4], ['.kgrid', 4], ['.bag-grid', 4], ['.card-grid', 4]];

function gridOf(el) {
  if (!el || typeof el.closest !== 'function') return null;
  const own = el.closest('[data-cols]');
  if (own) return { box: own, cols: Math.max(1, Number(own.getAttribute('data-cols')) || 1) };
  for (let i = 0; i < NAV_GRIDS.length; i++) {
    const box = el.closest(NAV_GRIDS[i][0]);
    if (!box) continue;
    let cols = NAV_GRIDS[i][1];
    try {
      const cs = typeof getComputedStyle === 'function' ? getComputedStyle(box) : null;
      const tracks = cs && cs.gridTemplateColumns ? cs.gridTemplateColumns.trim().split(/\s+/).filter(Boolean).length : 0;
      if (tracks > 0 && cs.gridTemplateColumns !== 'none') cols = tracks;
    } catch (e) { /* 非浏览器：用默认列数 */ }
    return { box: box, cols: cols };
  }
  return null;
}

// P23-1：卡片网格（黑市货架 / 图鉴）的格子是 <div class="card-cell">，一格里 0~2 个按钮（card-art / card-buy；
//   空格 / 锁格没有按钮，已拥有 / 不卖 / 钱不够 只有 card-art）→ 不能拿 button 当格子数。改成按 .card-cell 排行列：
//   每格按 CSS grid 自动排布（行优先、不回填）占位，横版 .is-wide 占 2 列；空格 / 锁格照样占位、光标跳过。
//   格内 ←→ 先在同一张卡的按钮间走（card-art → card-buy），走到头再跨格；↑↓ 落目标格里同序号的按钮（買う → 買う），没有就落第一个。
export function cardGridLayout(cells, cols) {
  const pos = [];
  let r = 0, c = 0;
  for (let i = 0; i < cells.length; i++) {
    const el = cells[i];
    const wide = !!(el && el.classList && typeof el.classList.contains === 'function' && el.classList.contains('is-wide'));
    const span = Math.min(cols, wide ? 2 : 1);
    if (c + span > cols) { r++; c = 0; }
    pos.push({ r: r, c: c, span: span });
    c += span;
    if (c >= cols) { r++; c = 0; }
  }
  return pos;
}

function navMoveCells(list, at, cell, g, dx, dy) {
  const cells = Array.prototype.slice.call(g.box.querySelectorAll('.card-cell'));
  const ci = cells.indexOf(cell);
  if (ci === -1) return -2;
  const btnsOf = function (k) {   // 这一格里光标能落的按钮（navList 里的、没禁用的）
    return Array.prototype.slice.call(cells[k].querySelectorAll('button')).filter(function (b) { return !b.disabled && list.indexOf(b) !== -1; });
  };
  const own = btnsOf(ci);
  const bi = own.indexOf(list[at]);
  if (dx && !dy && bi !== -1) {
    const nb = bi + (dx > 0 ? 1 : -1);
    if (nb >= 0 && nb < own.length) return list.indexOf(own[nb]);
  }
  const pos = cardGridLayout(cells, g.cols);
  const p = pos[ci];
  if (dx && !dy) {
    for (let k = ci + (dx > 0 ? 1 : -1); k >= 0 && k < cells.length && pos[k].r === p.r; k += dx > 0 ? 1 : -1) {
      const bs = btnsOf(k);
      if (bs.length) return list.indexOf(dx > 0 ? bs[0] : bs[bs.length - 1]);
    }
    return -1;
  }
  const lastRow = pos.length ? pos[pos.length - 1].r : 0;
  for (let r = p.r + (dy > 0 ? 1 : -1); r >= 0 && r <= lastRow; r += dy > 0 ? 1 : -1) {
    // 目标行里盖住同一列的格；这一行在那一列没有格（末行不满 / 横版留下的空位）→ 取列距最近的
    let best = -1, bestD = Infinity;
    for (let k = 0; k < pos.length; k++) {
      if (pos[k].r !== r) continue;
      const d = p.c < pos[k].c ? pos[k].c - p.c : p.c >= pos[k].c + pos[k].span ? p.c - (pos[k].c + pos[k].span - 1) : 0;
      if (d < bestD) { bestD = d; best = k; }
    }
    if (best === -1) continue;
    const bs = btnsOf(best);
    if (!bs.length) continue;   // 空格 / 锁格：同方向继续找
    return list.indexOf(bs[Math.min(Math.max(0, bi), bs.length - 1)]);
  }
  return -1;
}

export function navMoveGrid(root, dx, dy) {
  const list = navList(root);
  if (!list.length) return false;
  if (art.navIdx == null) return navMove(root, (dx || dy) > 0 ? 1 : -1);
  const at = Math.min(Math.max(0, Number(art.navIdx) || 0), list.length - 1);
  const g = gridOf(list[at]);
  if (!g) return navMove(root, dx || dy);
  const cell = typeof list[at].closest === 'function' ? list[at].closest('.card-cell') : null;
  if (cell && g.box.contains && g.box.contains(cell)) {
    let target = navMoveCells(list, at, cell, g, dx, dy);
    if (target === -2) return navMove(root, dx || dy);
    if (target === -1 && dy) {
      // 纵向出网格：同下面的旧规则（↓ 网格后第一个 / ↑ 网格前最后一个，不回绕）
      const outside = function (el) { return !g.box.contains(el); };
      if (dy > 0) { for (let i = at + 1; i < list.length; i++) if (outside(list[i])) { target = i; break; } }
      else { for (let i = at - 1; i >= 0; i--) if (outside(list[i])) { target = i; break; } }
    }
    if (target < 0) return false;
    navSet(list, target);
    list.forEach(function (el, k) { if (el.classList) el.classList.toggle('is-focus', k === target); });
    if (typeof list[target].focus === 'function') list[target].focus();
    return true;
  }
  // 网格内所有按钮（含禁用的：保持格位不塌），按 DOM 顺序
  const cells = Array.prototype.slice.call(g.box.querySelectorAll('button'));
  const idx = cells.indexOf(list[at]);
  if (idx === -1) return navMove(root, dx || dy);
  const cols = g.cols, rows = Math.ceil(cells.length / cols);
  let r = Math.floor(idx / cols), c = idx % cols;
  let target = -1;
  for (;;) {
    r += dy > 0 ? 1 : dy < 0 ? -1 : 0;
    c += dx > 0 ? 1 : dx < 0 ? -1 : 0;
    if (c < 0 || c >= cols || r < 0 || r >= rows) break;
    const k = r * cols + c;
    if (k >= cells.length) break;
    const li = list.indexOf(cells[k]);
    if (li !== -1 && !cells[k].disabled) { target = li; break; }       // 禁用格：同方向继续找（P20-1：托盘禁用格在 navList 里占位，这里跳过）
  }
  if (target === -1 && dy) {
    // 纵向出网格：↓ 找网格之后的第一个，↑ 找网格之前的最后一个（不回绕）
    const outside = function (el) { return cells.indexOf(el) === -1; };
    if (dy > 0) { for (let i = at + 1; i < list.length; i++) if (outside(list[i])) { target = i; break; } }
    else { for (let i = at - 1; i >= 0; i--) if (outside(list[i])) { target = i; break; } }
  }
  if (target === -1) return false;               // 边界：不动
  navSet(list, target);
  list.forEach(function (el, k) { if (el.classList) el.classList.toggle('is-focus', k === target); });
  if (typeof list[target].focus === 'function') list[target].focus();
  return true;
}

// P20 验收：门槛面板 / 死亡画面的 B —— 点面板本身（不点光标那颗）：门槛只关、死亡提前醒来
export function padDismiss() {
  const root = overlayRoot();
  if (root && typeof root.click === 'function') { root.click(); return true; }
  return false;
}

export function navActivate(root) {
  const list = navList(root);
  const el = list[Math.min(Math.max(0, Number(art.navIdx) || 0), list.length - 1)];
  if (el && el.disabled) return false;   // P20-1：光标停在用过的托盘格上，A 不点（光标原地不动）
  if (el && typeof el.click === 'function') { el.click(); return true; }
  if (root && typeof root.click === 'function') { root.click(); return true; }   // 门槛面板 / 死亡画面：点任意处
  return false;
}
