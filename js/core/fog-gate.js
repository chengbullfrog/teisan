// teisan · core/fog-gate（用户 2026-12-14 裁决：出村黑雾「真挡住」）—— 纯逻辑，零 DOM。
// 数据：L1.json villageRestore 里 kind:'fog_clear' 那一条（stamp = 要掌握几个词；at = 出口那格）+ exits[].require.stamps。
// 规则：
//   · 掌握词数 < stamp → 出口前 FOG_WALL_DEPTH 列、上下 FOG_WALL_HALF 格（含出口那一列往外 1 格）都不可走；走过去 → 提示「まだ ことばが たりない（掌握 n/15）」
//   · 墙的范围 = 黑雾画得最浓的那几列（view/world.js：越靠出口越浓），看到哪里浓、哪里就过不去
//   · 不卡死：人已经站在墙里（老存档 / 数据改了），墙对他不生效 —— 往哪走都行，走出去之后墙才恢复
//   · 村子里其余地方一格不挡；够数（≥ stamp）的那一刻墙就没了（黑雾同时开始散）
//   · P42-2（用户 12-21「没打 BOSS 就可以进山了，一定要改」）：出口 require.boss（'boss1' 或数组）→ 词够 **且** Boss 都打赢过才开；
//     词够了 Boss 没打 → 墙照挡、雾照在（不出现「雾散了却过不去」），提示换成出口的 denyText（「まず 洞窟の ボスを…」）
import { isBossDefeated, lessonGateOf, lessonStageOf, masteredWordCount } from '../core.js';

export const FOG_WALL_DEPTH = 3;   // 出口往回 3 列（含出口那列）
export const FOG_WALL_HALF = 4;    // 上下各 4 格（与 village-restore 的雾区同高）

function fgNum(v) { const n = Number(v); return Number.isFinite(n) ? Math.trunc(n) : NaN; }

// 本图的黑雾门：{ need, at, rect:{x0,y0,x1,y1}, exit } / 没有 fog_clear → null
export function fogGateOf(sub) {
  const list = sub && Array.isArray(sub.villageRestore) ? sub.villageRestore : [];
  const e = list.filter(function (r) { return r && r.kind === 'fog_clear'; })[0];
  if (!e || !e.at) return null;
  const x = fgNum(e.at.x), y = fgNum(e.at.y);
  const stamp = fgNum(e.stamp);
  if (!Number.isFinite(x) || !Number.isFinite(y) || !(stamp >= 0)) return null;
  const exits = sub && Array.isArray(sub.exits) ? sub.exits : [];
  const exit = exits.filter(function (q) { return q && q.at && q.at.x === x && q.at.y === y; })[0] || null;
  // 要几个词：出口数据的 require.stamps 优先（出口才是「出村条件」本身），没有就用黑雾条目的 stamp
  const req = exit && exit.require ? fgNum(exit.require.stamps) : NaN;
  const need = req >= 0 ? req : stamp;
  return { need: need, at: { x: x, y: y }, exit: exit,
    rect: { x0: x - (FOG_WALL_DEPTH - 1), y0: y - FOG_WALL_HALF, x1: x + 1, y1: y + FOG_WALL_HALF } };
}

function fgIn(r, x, y) { return !!r && x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1; }

// 现在掌握几个 / 要几个 / 开没开
export function fogState(sub, save) {
  const g = fogGateOf(sub);
  if (!g) return null;
  const have = masteredWordCount(save || {}, lessonStageOf(sub));
  return { have: have, need: g.need, open: have >= g.need && exitBossOk(g.exit, save), rect: g.rect };
}

// (x, y) 这一格现在被黑雾挡住吗？pos = 主角现在站的格（站在墙里 → 不挡，保证走得出来）
export function fogBlocked(sub, save, x, y, pos) {
  const g = fogGateOf(sub);
  if (!g || !fgIn(g.rect, x, y)) return false;
  if (pos && fgIn(g.rect, pos.x, pos.y)) return false;
  return masteredWordCount(save || {}, lessonStageOf(sub)) < g.need || !exitBossOk(g.exit, save);
}

// P42-2：出口要打赢的 Boss 列表（require.boss：字符串或数组；没有 → []）
export function exitBossesOf(exit) {
  const b = exit && exit.require ? exit.require.boss : null;
  const list = Array.isArray(b) ? b : (b ? [b] : []);
  return list.filter(function (id) { return typeof id === 'string' && id; });
}
// 出口的 Boss 条件（canPassExit / 黑雾门共用）：列表里的 Boss 全打赢过 → true；没写 → 不拦
export function exitBossOk(exit, save) {
  return exitBossesOf(exit).every(function (id) { return isBossDefeated(save || {}, id); });
}
// 黑雾为什么还在：'words'（词不够，优先说）/ 'boss'（词够了、Boss 没打）/ null（开了或没有雾门）
export function fogWhy(sub, save) {
  const g = fogGateOf(sub);
  if (!g) return null;
  if (masteredWordCount(save || {}, lessonStageOf(sub)) < g.need) return 'words';
  return exitBossOk(g.exit, save) ? null : 'boss';
}

// 出口的「掌握 n 个词」条件（canPassExit 用）：没有 require.stamps → 不拦
export function exitStampsOk(exit, save, sub) {
  const need = exit && exit.require ? fgNum(exit.require.stamps) : NaN;
  if (!(need > 0)) return true;
  return masteredWordCount(save || {}, lessonStageOf(sub)) >= need;
}

// P44 §3：出口的「这一关三层课程全学完」条件（canPassExit 用）：require.lessonDone = 'L1' → lessonGateOf(save,'L1').ok（= 7 证齐）；没写 → 不拦
export function exitLessonOk(exit, save) {
  const id = exit && exit.require ? exit.require.lessonDone : null;
  if (typeof id !== 'string' || !id) return true;
  return lessonGateOf(save || {}, id).ok === true;
}

// P44 §3/§4：出口拦下来时说哪一句（confirmExit 用；顺序 = 词数 → Boss → 课程 → 钥匙）
//   返回 showNote 能吃的东西：{ k:'fog.need', v } / 文案 key / 日文原句（出口数据的 denyText / denyKeyText 两种写法都认）
//   · 词不够 → fog.need；Boss 没打 → denyText（没有 → door.denyMountainBoss）
//   · 课程没学完 → denyText（没有 → door.denyG1）；缺钥匙 → denyKeyText（没有 → denyText → travel.blocked）
export function exitDenyOf(exit, save, sub) {
  const e = exit || {};
  const req = e.require || {};
  const st = save || {};
  const need = fgNum(req.stamps);
  if (sub && need > 0) {
    const have = masteredWordCount(st, lessonStageOf(sub));
    if (have < need) return { k: 'fog.need', v: { have: have, need: need } };
  }
  if (!exitBossOk(e, st)) return e.denyText || 'door.denyMountainBoss';
  if (!exitLessonOk(e, st)) return e.denyText || 'door.denyG1';
  if (req.key && !(Array.isArray(st.keys) && st.keys.indexOf(req.key) !== -1)) return e.denyKeyText || e.denyText || 'travel.blocked';
  return e.denyText || 'travel.blocked';
}
