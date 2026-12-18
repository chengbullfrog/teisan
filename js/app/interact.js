// teisan · app/interact（A-2，12-14 用户：「贩卖机的激活在手机和手柄上都不一样，要想一个办法比如按对话键之类的」）
// 一个「しらべる」（对话键）走天下 —— 键盘 E / 空格 / Enter、手柄 A（PAD_A = buttons[0]）、手机点头顶键帽，三者都落到 main 的 talkNearby()。
//   这里只管两件事：
//   ① interactHint()：主角现在「按しらべる会碰到什么」（和 talkNearby 同一个优先级：NPC > 贩卖机 > 石碑 > 门），给 scene 画键帽
//      格子 / 图变了才重算（P9-3 的缓存口径不变：站着不动 0 次 vendingNear）
//   ② hintHit(hint, cell)：手机点到键帽（目标头顶那一行）→ 当作按了しらべる（点目标本身仍走 onPointer 原来各自的分支，不抢）
//   ③ doorNearby()：站在门上（取消过提示后）或门就在相邻格时按しらべる → 弹「入りますか？」
import { exitAt, npcsOf } from '../core.js';
import { npcNextTo, signNextTo } from '../core/mainmap.js';
import { vendingNear, vendingRect } from '../rule/kana-rain.js';
import { art } from './state.js';
import { showExitPrompt } from './travel.js';

const IA_NEAR = [[0, 0], [0, -1], [0, 1], [-1, 0], [1, 0]];   // 脚下优先，再上下左右（不看朝向：缓存只认格子，P9-3 口径）
const iaMemo = { sub: null, x: null, y: null, v: null };

// p 脚下 / 相邻的门
export function doorAhead(sub, p) {
  if (!sub || !p) return null;
  for (const d of IA_NEAR) { const e = exitAt(sub, p.x + d[0], p.y + d[1]); if (e) return e; }
  return null;
}
export function doorNearby() {
  const e = doorAhead(art.sub, art.player);
  if (!e || art.modalOpen) return false;
  showExitPrompt(e);
  return true;
}

function iaRectOfNpc(n) {
  const cells = Array.isArray(n.cells) && n.cells.length ? n.cells : [n.at];
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const c of cells) { x0 = Math.min(x0, c.x); y0 = Math.min(y0, c.y); x1 = Math.max(x1, c.x); y1 = Math.max(y1, c.y); }
  return { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

// → { kind: 'npc' | 'vending' | 'sign' | 'door', x, y, w, h } 或 null
export function interactTarget(sub, p) {
  if (!sub || !p) return null;
  const npc = npcNextTo(npcsOf(sub), p);
  if (npc) return Object.assign({ kind: 'npc' }, iaRectOfNpc(npc));
  const v = vendingNear(sub, p);
  if (v) { const r = vendingRect(v); return { kind: 'vending', x: r.x0, y: r.y0, w: r.x1 - r.x0 + 1, h: r.y1 - r.y0 + 1 }; }
  const sg = signNextTo(sub.signs, p);
  if (sg) return { kind: 'sign', x: sg.at.x, y: sg.at.y, w: 1, h: 1 };
  const e = doorAhead(sub, p);
  if (e) return { kind: 'door', x: e.at.x, y: e.at.y, w: 1, h: 1 };
  return null;
}

export function interactHint() {
  if (art.intro) return null;
  const p = art.player;
  if (!p) return null;
  if (iaMemo.sub !== art.sub || iaMemo.x !== p.x || iaMemo.y !== p.y) {
    iaMemo.sub = art.sub; iaMemo.x = p.x; iaMemo.y = p.y;
    iaMemo.v = interactTarget(art.sub, p);
  }
  return iaMemo.v;
}

// 手机：点到键帽（目标顶上那一行、左右各宽 1 格）= 按しらべる
export function hintHit(h, cell) {
  if (!h || !cell) return false;
  return cell.y === h.y - 1 && cell.x >= h.x - 1 && cell.x <= h.x + h.w;
}
