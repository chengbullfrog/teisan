// teisan · audio/bgm（P5-1）：BGM 前瞻调度器 + 场景切换
// 硬约束（任务书 2.4，上一版「停不下来」的教训）：
//   1. 只提前排 LOOKAHEAD = 0.5 秒（每 TICK_MS 补排一次），绝不一次排整圈
//   2. stop()：gen++ 让所有调度器作废 + 每首曲子自己的输出链立刻静音并断开（混响尾巴一起掐）
//   3. 同一首曲子不重播：play() 解析到的曲目和正在放的一样 → 什么都不做
//   4. 切曲：旧曲 0.4 秒线性降到 0（同时停止补排），新曲 0.4 秒从 0 升到 1
//   5. 还没解锁（没有用户手势）→ 记下想放的场景，解锁那一刻再放
// 规则：不 import core / view。
import { init, makeFx, isUnlocked, onUnlock, audio } from './ctx.js';
import { VOICES } from './synth.js';
import { SCORES } from './scores.js';

export const LOOKAHEAD = 0.5;     // 秒
export const TICK_MS = 120;       // 补排间隔
export const XFADE = 0.4;         // 交叉淡出秒数
export const START_DELAY = 0.1;   // 第一个音符离现在多远（给主线程一点余量）

// 场景 → 曲目（levels/n5/audio.json 的 bgm 段；没给就用这张默认表）
export const DEFAULT_SCENE_MAP = Object.freeze({ title: 'theme', village: 'village', field: 'field', learn: 'learn', battle: 'battle' });

let tracks = SCORES;
let sceneMap = Object.assign({}, DEFAULT_SCENE_MAP);
let setT = function (fn, ms) { return setTimeout(fn, ms); };
let clearT = function (id) { clearTimeout(id); };

let gen = 0;                 // stop() 自增：所有旧调度器看到 gen 变了就退出
let cur = null;              // 正在放的 Track
let fading = [];             // 正在淡出的 Track
let pendingScene = null;     // 解锁前想放的场景
let unlockHooked = false;
const stats = { starts: 0, scheduled: 0, maxLead: 0, log: null };

// 测试 / 数据接入用
export function setTracks(t) { tracks = t || SCORES; }
export function setSceneMap(m) { sceneMap = Object.assign({}, DEFAULT_SCENE_MAP, m || {}); }
export function _setTimers(set, clear) {
  setT = set || function (fn, ms) { return setTimeout(fn, ms); };
  clearT = clear || function (id) { clearTimeout(id); };
}
export function _reset() {
  stopAll(true);
  cur = null; fading = []; pendingScene = null; unlockHooked = false;
  stats.starts = 0; stats.scheduled = 0; stats.maxLead = 0; stats.log = null;
}
// 调试：stats.log = [] 时记录每个音符 [排的时刻, 发声时刻, 曲目]
export function debug() { return stats; }
// 测试用：看正在放 / 正在淡出的曲子
export function _tracks() { return { cur: cur, fading: fading.slice() }; }

// 场景 id 或曲目 id → 曲目 id（找不到返回 null）
export function trackOf(sceneOrTrack) {
  if (!sceneOrTrack) return null;
  const id = Object.prototype.hasOwnProperty.call(sceneMap, sceneOrTrack) ? sceneMap[sceneOrTrack] : sceneOrTrack;
  return tracks && tracks[id] ? id : null;
}

export function current() {
  return cur ? { scene: cur.scene, track: cur.id } : (pendingScene ? { scene: pendingScene, track: trackOf(pendingScene), pending: true } : null);
}

function makeTrack(id, scene) {
  const a = audio();
  const c = a.c;
  const T = tracks[id];
  const out = c.createGain();             // 这首曲子的总推子（交叉淡出就推它）
  out.gain.value = 0;
  out.connect(a.bgmBus);
  const fx = makeFx(out);                 // 每首自己的混响 / 延迟（参数同试听页：0.3 / 0.469s / 0.3 / 0.22）
  const evs = (T.events || []).slice().sort(function (x, y) { return x[0] - y[0]; });
  return {
    id, scene, T, out, fx, evs,
    spb: 60 / T.bpm,
    t0: c.currentTime + START_DELAY,
    i: 0, loop: 0, gen: gen, alive: evs.length > 0, timer: null
  };
}

function schedule(tr) {
  if (!tr.alive || tr.gen !== gen) return;       // 已被停止 / 已切走 → 立刻退出，不再排
  const a = audio();
  const now = a.c.currentTime;
  const loopBeats = tr.T.loop || 1;
  for (;;) {
    const ev = tr.evs[tr.i];
    const t = tr.t0 + (tr.loop * loopBeats + ev[0]) * tr.spb;
    if (t > now + LOOKAHEAD) break;               // 只提前排 0.5 秒
    const v = VOICES[ev[1]];
    if (v && t >= now - 0.05) {                   // 掉帧太久的旧音符直接跳过（不要一次补一堆）
      try { v.apply(null, [tr.fx, t, tr.spb].concat(ev.slice(2))); } catch (err) { /* 单个音符出错不影响整首 */ }
      stats.scheduled += 1;
      stats.maxLead = Math.max(stats.maxLead, t - now);
      if (stats.log) stats.log.push([now, t, tr.id]);
    }
    tr.i += 1;
    if (tr.i >= tr.evs.length) { tr.i = 0; tr.loop += 1; }
  }
  tr.timer = setT(function () { schedule(tr); }, TICK_MS);
}

function ramp(param, from, to, t0, dur) {
  try { param.cancelScheduledValues(t0); } catch (err) { /* ignore */ }
  param.setValueAtTime(from, t0);
  param.linearRampToValueAtTime(to, t0 + dur);
}

// 立刻静音并断开（不等淡出）
function kill(tr) {
  tr.alive = false;
  if (tr.timer !== null) { clearT(tr.timer); tr.timer = null; }
  const a = audio();
  if (a) {
    try { tr.out.gain.cancelScheduledValues(a.c.currentTime); } catch (err) { /* ignore */ }
    tr.out.gain.setValueAtTime(0, a.c.currentTime);
    tr.out.gain.value = 0;
  }
  try { tr.out.disconnect(); } catch (err) { /* 已断开 */ }
  if (tr.fx) tr.fx.disconnect();
  tr.disconnected = true;
}

function fadeOut(tr) {
  tr.alive = false;                               // 不再补排：只剩已排的 ≤0.5 秒在淡出里响完
  if (tr.timer !== null) { clearT(tr.timer); tr.timer = null; }
  const c = audio().c;
  const v = typeof tr.out.gain.value === 'number' ? tr.out.gain.value : 1;
  ramp(tr.out.gain, v, 0, c.currentTime, XFADE);
  fading.push(tr);
  setT(function () {
    kill(tr);
    fading = fading.filter(function (x) { return x !== tr; });
  }, Math.round(XFADE * 1000) + 60);
}

// 放某个场景的曲子。返回：'start' 新开 | 'switch' 切曲 | 'same' 同一首不重播 | 'pending' 等解锁 | 'unknown' 没这首 | 'nosound'
export function play(sceneId) {
  const id = trackOf(sceneId);
  if (!id) return 'unknown';
  if (!isUnlocked()) {
    pendingScene = sceneId;
    if (!unlockHooked) {
      unlockHooked = true;
      onUnlock(function () {
        unlockHooked = false;
        const want = pendingScene;
        pendingScene = null;
        if (want) play(want);
      });
    }
    return 'pending';
  }
  pendingScene = null;
  if (cur && cur.id === id && cur.alive) { cur.scene = sceneId; return 'same'; }
  if (!init()) return 'nosound';
  const prev = cur;
  if (prev) fadeOut(prev);
  const tr = makeTrack(id, sceneId);
  cur = tr;
  stats.starts += 1;
  ramp(tr.out.gain, 0, 1, audio().c.currentTime, XFADE);
  schedule(tr);
  return prev ? 'switch' : 'start';
}

function stopAll(hard) {
  gen += 1;                                       // 所有旧调度器作废
  pendingScene = null;
  const list = (cur ? [cur] : []).concat(fading);
  for (const tr of list) kill(tr);
  cur = null;
  fading = [];
  return hard;
}

// 停止：立刻静音（不淡出）
export function stop() { stopAll(true); }
