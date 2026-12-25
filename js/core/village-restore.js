// teisan · core/village-restore（P11-4.3：村子慢慢变亮）—— 纯逻辑，零 DOM。
// 数据：L1.json 的 villageRestore（甜心的，代码不改它）：[{ stamp, kind, at:{x,y}, desc }]
//   stamp = 掌握词数（与情報页「出村」、出口 require.stamps 同一口径：masteredWordCount(save, 本图课程)）
// 输入 (sub, save) → 输出每一条「是否生效 + 强度 0~1」+ 效果作用的格子矩形；view/world.js 只按这份画。
// 阶段切换 0.8 秒过渡：强度每帧朝目标（生效 1 / 未生效 0）走 dt / 800；进游戏时已经生效的直接是 1（不重播）。
import { lessonLayersDone, lessonStageOf, mapLike, masteredWordCount } from '../core.js';
import { exitBossOk, fogGateOf } from './fog-gate.js';

export const VR_FADE_MS = 800;
export const VR_NEAR = 8;              // 「附近的同类对象」半径（格）：村口两盏灯笼 / 两块稻田 / 两棵樱花一起变
export const VR_PETALS_MAX = 30;       // 樱花瓣同时最多 30 片
// kind → 作用在哪类地图对象上（null = 不找对象：npc_talk 用 at 那一格，fog_clear 用出口一带）
export const VR_KINDS = { lantern: 'lantern', paddy: 'paddy', sakura: 'sakura', npc_talk: null, shop_light: 'machiya', fog_clear: null };

function vrNum(v) { const n = Number(v); return Number.isFinite(n) ? n : NaN; }
// fog_clear.thirds：3 个 0~1 的数（第 1 / 2 / 3 层学完后的雾浓系数）；不合规 → null（退回原来的布尔：印够 + Boss 才散）
function vrThirds(t) {
  if (!Array.isArray(t) || t.length !== 3) return null;
  const out = t.map(Number);
  return out.every(function (v) { return Number.isFinite(v) && v >= 0 && v <= 1; }) ? out : null;
}
// P44 §2（用户「黑雾没问题」= 接受甜心提案）：雾浓系数 —— 开局 1；第 N 层学完 → thirds[N-1]（0.8 / 0.6 / 0.4 = 雾底）；
//   印够 + 雾门 Boss 打赢 → 0（全散）。没写 thirds → 1（同原来：散之前浓度不变）
export function fogDensityOf(sub, save, entry) {
  const e = entry || villageRestoreOf(sub).filter(function (r) { return r.kind === 'fog_clear'; })[0];
  if (!e) return 0;
  if (villageStamps(save, sub) >= e.stamp && vrFogBossOk(sub, save)) return 0;
  if (!e.thirds) return 1;
  const n = Math.min(3, lessonLayersDone(save, lessonStageOf(sub)));
  return n > 0 ? e.thirds[n - 1] : 1;
}

// 本图的复原条目（校验 + 排序；未知 kind / 缺坐标的丢掉）
export function villageRestoreOf(sub) {
  const raw = sub && Array.isArray(sub.villageRestore) ? sub.villageRestore : [];
  const out = [];
  for (const e of raw) {
    if (!e || !Object.prototype.hasOwnProperty.call(VR_KINDS, e.kind)) continue;
    const stamp = Math.trunc(vrNum(e.stamp));
    const x = Math.trunc(vrNum(e.at && e.at.x)), y = Math.trunc(vrNum(e.at && e.at.y));
    if (!(stamp >= 0) || !Number.isFinite(x) || !Number.isFinite(y)) continue;
    const row = { id: e.kind + '@' + stamp, kind: e.kind, stamp: stamp, at: { x: x, y: y }, desc: typeof e.desc === 'string' ? e.desc : '' };
    const th = vrThirds(e.thirds);
    if (e.kind === 'fog_clear' && th) row.thirds = th;   // P44 §2：三层学完各降到 0.8 / 0.6 / 0.4
    out.push(row);
  }
  return out.sort(function (a, b) { return a.stamp - b.stamp; });
}

// 现在有几「印」= 本图课程的掌握词数（没有课程的图 → 全部关卡合计）
export function villageStamps(save, sub) {
  return masteredWordCount(save, lessonStageOf(sub));
}

function vrRectDist(o, p) {
  const dx = p.x < o.x ? o.x - p.x : p.x > o.x + o.w - 1 ? p.x - (o.x + o.w - 1) : 0;
  const dy = p.y < o.y ? o.y - p.y : p.y > o.y + o.h - 1 ? p.y - (o.y + o.h - 1) : 0;
  return Math.max(dx, dy);
}
// 一条效果作用的格子矩形 [{x,y,w,h}]
export function villageRestoreTargets(sub, entry) {
  if (!entry) return [];
  const at = entry.at;
  const type = VR_KINDS[entry.kind];
  const objs = sub && Array.isArray(sub.objects) ? sub.objects : [];
  if (type) {
    const near = entry.kind === 'shop_light' ? 0 : VR_NEAR;   // 黑市：只要包住 at 的那一栋
    const hit = objs.filter(function (o) { return o && o.type === type && vrRectDist({ x: o.x, y: o.y, w: o.w || 1, h: o.h || 1 }, at) <= near; })
      .map(function (o) { return { x: o.x, y: o.y, w: o.w || 1, h: o.h || 1 }; });
    if (hit.length) return hit;
    return [{ x: at.x, y: at.y, w: 1, h: 1 }];
  }
  if (entry.kind === 'npc_talk') {
    const npc = objs.filter(function (o) { return o && String(o.type).indexOf('npc_') === 0 && vrRectDist({ x: o.x, y: o.y, w: o.w || 1, h: o.h || 1 }, at) === 0; })[0];
    return [npc ? { x: npc.x, y: npc.y, w: npc.w || 1, h: npc.h || 1 } : { x: at.x, y: at.y, w: 1, h: 1 }];
  }
  // fog_clear —— P42-1 改（用户 12-21「黑雾一直只在洞口，村子里没有」）：
  //   原：出口往回 11 格、上下各 4 格的一片 { x: at.x - 11, y: at.y - 4, w: 12, h: 9 }（只盖洞口，村子一格雾都没有）
  //   新：整张图（村子 + 野外 + 出口）；浓淡交给 view —— 全图一层底雾，靠近出口 at 越浓（挡路墙 fog-gate 的范围不变）
  //   没有地图（坏数据 / 夹具）→ 退回原来那一片
  const m = sub && sub.map ? mapLike(sub.map) : null;   // 装配后是 parseMap 的 {width,height,rows}；原始数据是行数组 —— 都认
  if (m && m.width > 0 && m.height > 0) return [{ x: 0, y: 0, w: m.width, h: m.height }];
  return [{ x: at.x - 11, y: at.y - 4, w: 12, h: 9 }];
}

// P42-2：黑雾散的条件 = 印够 **且** 雾门出口要打的 Boss 都打赢过（同 fog-gate 的墙；不出现「雾散了却过不去」）
function vrFogBossOk(sub, save) {
  const g = fogGateOf(sub);
  return !g || exitBossOk(g.exit, save);
}

// 每帧推进：memo 由调用方保存（{ sub, last, level:{} }）；返回全部条目 + on / level / rects
export function villageRestoreTick(memo, sub, save, now) {
  const m = memo || {};
  const sid = sub && sub.id ? sub.id : null;
  if (m.sub !== sid) { m.sub = sid; m.last = null; m.level = {}; }   // 换图：重新开始（不对新图做过渡）
  if (!m.level) m.level = {};
  const t = Number(now) || 0;
  const dt = m.last == null ? null : Math.max(0, Math.min(250, t - m.last));
  m.last = t;
  const n = villageStamps(save, sub);
  const bossOk = vrFogBossOk(sub, save);
  return villageRestoreOf(sub).map(function (e) {
    const on = n >= e.stamp && (e.kind !== 'fog_clear' || bossOk);
    // P44 §2：黑雾的 level = 1 − 雾浓系数（view 画的是 1 − level）→ 每学完一层雾淡一档，也走 0.8 秒过渡；on 仍只在全散时为 true
    const target = e.kind === 'fog_clear' && !on ? 1 - fogDensityOf(sub, save, e) : on ? 1 : 0;
    let cur = m.level[e.id];
    if (cur === undefined || dt === null) cur = target;            // 第一次看到：直接是目标值（读档进来不重播过渡）
    else if (cur < target) cur = Math.min(target, cur + dt / VR_FADE_MS);
    else if (cur > target) cur = Math.max(target, cur - dt / VR_FADE_MS);
    m.level[e.id] = cur;
    return { id: e.id, kind: e.kind, stamp: e.stamp, at: e.at, on: on, level: cur, rects: villageRestoreTargets(sub, e) };
  });
}

// 樱花瓣：按时间算位置（无状态，可复现）；片数 = 30 × 强度，落在樱花树一带往下 4 格内
export function villagePetals(rects, now, level) {
  const lv = Math.max(0, Math.min(1, Number(level) || 0));
  const list = Array.isArray(rects) && rects.length ? rects : [];
  const count = Math.min(VR_PETALS_MAX, Math.round(VR_PETALS_MAX * lv));
  const out = [];
  if (!list.length) return out;
  const t = (Number(now) || 0) / 1000;
  for (let i = 0; i < count; i += 1) {
    const r = list[i % list.length];
    const seed = (i * 9301 + 49297) % 233280 / 233280;
    const period = 4 + seed * 3;                                   // 一片花瓣 4~7 秒落完一轮
    const ph = ((t / period) + seed) % 1;
    const sway = Math.sin((t + seed * 10) * 1.7) * 0.6;
    out.push({ x: r.x + seed * r.w + sway, y: r.y + ph * (r.h + 4), rot: (t * 2 + seed * 6) % (Math.PI * 2), alpha: lv * (ph > 0.85 ? (1 - ph) / 0.15 : 1) });
  }
  return out;
}
