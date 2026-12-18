// teisan · core/cycle（P13-4）：周目 —— 打完第 7 关 BOSS = 一周目；通关后清进度、留卡片图鉴、回新手村（或自选已通过的关）重来。
// 纯逻辑，不碰 DOM。用户 12-14 定：
//   清空：词库 / 掌握度 / 金币 / 道具 / 印 / 位置 / 已学课程
//   保留：图鉴（收集过的卡）+ 已解锁的图鉴条目
//   可选：从第几关开始 —— 本周目已通过的关卡，可以自选起点
import { DEFAULT_PROGRESSION, bossesOf, defaultSave, isInterior } from '../core.js';
import { normalizeCardSave } from './cards.js';

// 「第 7 关 BOSS」是谁：DEFAULT_PROGRESSION.finalBoss（关卡 progression 可覆盖）
export function cycleFinalBoss(sub) {
  const p = (sub && sub.progression) || {};
  return typeof p.finalBoss === 'string' && p.finalBoss ? p.finalBoss : DEFAULT_PROGRESSION.finalBoss;
}
export function isFinalBoss(bossId, sub) { return !!bossId && bossId === cycleFinalBoss(sub); }

function strList(v) { return Array.isArray(v) ? Array.from(new Set(v.filter(function (x) { return typeof x === 'string' && x; }))) : []; }

// 存档里的周目记录：{ n: 已通关次数, bosses: 历次打赢过的 Boss（图鉴里 BOSS 卡保持解锁 + 自选起点用） }
export function normalizeCycle(raw) {
  const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const n = Math.max(0, Math.trunc(Number(src.n) || 0));
  return { n: n, bosses: strList(src.bosses) };
}
export function cycleOf(save) { return normalizeCycle(save && save.cycle); }
export function cycleSaveHas(raw) { const c = normalizeCycle(raw); return c.n > 0 || c.bosses.length > 0; }

// 通关待处理 = 本周目已经打赢最终 BOSS、还没选起点重来（读档时也靠它重新弹通关画面）
export function cyclePending(save, sub) {
  const beaten = save && Array.isArray(save.bossesBeaten) ? save.bossesBeaten : [];
  return beaten.indexOf(cycleFinalBoss(sub)) !== -1;
}

// 可选起点：大地图（非室内）里 —— 第一张图永远可选；其余图要它的 BOSS 在历次周目里打赢过
//   level = 装配好的关卡（subLevels）；返回 [{ id, name, spawn }]，按 subLevels 顺序
export function cycleStartOptions(level, save) {
  const subs = level && Array.isArray(level.subLevels) ? level.subLevels.filter(function (s) { return s && !isInterior(s) && s.spawn; }) : [];
  const won = cycleOf(save).bosses.concat(save && Array.isArray(save.bossesBeaten) ? save.bossesBeaten : []);
  return subs.filter(function (s, i) {
    if (i === 0) return true;
    const bs = bossesOf(s);
    return bs.length > 0 && bs.every(function (b) { return won.indexOf(b.id) !== -1; });
  }).map(function (s) { return { id: s.id, name: s.name || s.id, spawn: s.spawn }; });
}

// 清档重来（不改入参）：新档 = 开局档，只带走 卡片 / 设置 / 看过的开场与教学 / 周目记录（n + 1、并入本周目打赢的 Boss）
//   o：{ levelId, subId, spawn }（起点；缺省 = 存档里的 levelId、第一张图 L1、坐标 0）
export function cycleReset(save, o) {
  const s = save || {};
  const opt = o || {};
  const sp = opt.spawn || null;
  const next = defaultSave(opt.levelId || s.levelId || 'n5', opt.subId || 'L1', sp, 0);
  const prev = cycleOf(s);
  next.cycle = { n: prev.n + 1, bosses: strList(prev.bosses.concat(Array.isArray(s.bossesBeaten) ? s.bossesBeaten : [])) };
  if (s.cards) next.cards = normalizeCardSave(s.cards);                // 图鉴原样保留（owned / seen 一张不动）
  if (s.settings && typeof s.settings === 'object') next.settings = JSON.parse(JSON.stringify(s.settings));
  if (s.seenIntro === true) next.seenIntro = true;                    // 开场不再强制重播（菜单里仍可重看）
  if (s.seenSpellTutorial === true) next.seenSpellTutorial = true;
  return next;
}
