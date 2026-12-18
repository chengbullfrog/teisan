// teisan · audio/ctx（P5-1）：AudioContext 单例 + 主总线 + 音量 + 手势解锁
// 结构：
//   bgmBus(gain=bgm 音量) ─┐
//                          ├→ comp（压缩器）→ destination
//   sfxBus(gain=sfx 音量) ─┘
//   每条声部链（makeFx）= dry + 混响 send + 延迟 send，三路都接到给定的 dest
//   BGM 每首曲子各建一条链（停曲 = 断开它自己的链，混响尾巴也一起掐掉）；音效共用一条链
// 规则：本目录不 import core / view（玩法零感知）；模块顶层不碰 window / document（node 可 import 测试）
export const DEFAULT_VOLUME = Object.freeze({ bgm: 0.5, sfx: 0.7 });

let Backend = null;           // 测试可注入假 AudioContext（setAudioBackend）
let A = null;                 // { c, comp, bgmBus, sfxBus, sfxOut, impulse }
let created = 0;              // 创建过几次 AudioContext（单例断言用）
let unlocked = false;
const vol = { bgm: DEFAULT_VOLUME.bgm, sfx: DEFAULT_VOLUME.sfx };
const unlockFns = new Set();
let unlockUninstall = null;

function resolveBackend() {
  if (Backend) return Backend;
  const g = typeof globalThis !== 'undefined' ? globalThis : {};
  return g.AudioContext || g.webkitAudioContext || null;
}

// 测试用：换后端并清空单例（浏览器里不调用）
export function setAudioBackend(Ctor) {
  if (unlockUninstall) { unlockUninstall(); unlockUninstall = null; }
  Backend = Ctor || null;
  A = null;
  created = 0;
  unlocked = false;
  unlockFns.clear();
  vol.bgm = DEFAULT_VOLUME.bgm;
  vol.sfx = DEFAULT_VOLUME.sfx;
}

export function clamp01(v, dflt) {
  const n = Number(v);
  if (!Number.isFinite(n)) return dflt;
  return Math.max(0, Math.min(1, n));
}

function makeImpulse(c) {
  const len = Math.max(1, Math.floor(c.sampleRate * 2.2));
  const imp = c.createBuffer(2, len, c.sampleRate);
  for (let ch = 0; ch < 2; ch += 1) {
    const d = imp.getChannelData(ch);
    for (let i = 0; i < len; i += 1) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.4);
  }
  return imp;
}

// 建立单例（只建一次）；没有 Web Audio 的环境返回 null —— 声音是纯增益，没有也照常玩
export function init() {
  if (A) return A;
  const Ctor = resolveBackend();
  if (!Ctor) return null;
  let c;
  try { c = new Ctor(); } catch (err) { return null; }
  created += 1;
  const comp = c.createDynamicsCompressor();
  comp.threshold.value = -16;
  comp.ratio.value = 6;
  comp.connect(c.destination);
  const bgmBus = c.createGain();
  bgmBus.gain.value = vol.bgm;
  bgmBus.connect(comp);
  const sfxBus = c.createGain();
  sfxBus.gain.value = vol.sfx;
  sfxBus.connect(comp);
  // P10：混响冲激（~18ms）与音效混响链（ConvolverNode 设 buffer ~34ms）改成第一次用到时才建 ——
  //   init() 在首次按键的手势回调里跑，原来一次性建全套会把第一下按键卡住 ~130ms
  let impulse = null;
  let sfxOut = null;
  A = { c, comp, bgmBus, sfxBus };
  Object.defineProperty(A, 'impulse', { enumerable: true, get: function () { return impulse || (impulse = makeImpulse(c)); } });
  Object.defineProperty(A, 'sfxOut', { enumerable: true, get: function () { return sfxOut || (sfxOut = makeFx(sfxBus)); } });
  return A;
}

export function audio() { return A; }
export function createdCount() { return created; }
export function now() { return A ? A.c.currentTime : 0; }

// 一条声部链：乐器把节点接到 out.dry / out.wet / out.del（out 就是 synth.js 的 out 参数）
// opts：wet 混响量（默认 0.3）、delay 延迟时间秒（默认 0.469 = 附点八分 @96）、fb 反馈、delayWet 延迟量
export function makeFx(dest, opts) {
  const a = init();
  if (!a) return null;
  const o = opts || {};
  const c = a.c;
  const dry = c.createGain();
  dry.gain.value = 1;
  dry.connect(dest);
  const verb = c.createConvolver();
  verb.buffer = a.impulse;
  const wetG = c.createGain();
  wetG.gain.value = typeof o.wet === 'number' ? o.wet : 0.3;
  verb.connect(wetG);
  wetG.connect(dest);
  const dly = c.createDelay(1.2);
  const fb = c.createGain();
  const dw = c.createGain();
  dly.delayTime.value = typeof o.delay === 'number' ? o.delay : 0.469;
  fb.gain.value = typeof o.fb === 'number' ? o.fb : 0.3;
  dw.gain.value = typeof o.delayWet === 'number' ? o.delayWet : 0.22;
  dly.connect(fb);
  fb.connect(dly);
  dly.connect(dw);
  dw.connect(dest);
  const nodes = [dry, verb, wetG, dly, fb, dw];
  return {
    c: c,
    dry: dry,
    wet: verb,
    del: dly,
    disconnect: function () {
      for (const n of nodes) { try { n.disconnect(); } catch (err) { /* 已断开 */ } }
    }
  };
}

// 音量（0~1）。存档读写在 core（audioVolumes / setAudioVolume），这里只管把值推到总线
export function setVolume(kind, v) {
  if (kind !== 'bgm' && kind !== 'sfx') return false;
  vol[kind] = clamp01(v, vol[kind]);
  if (A) {
    const bus = kind === 'bgm' ? A.bgmBus : A.sfxBus;
    try { bus.gain.cancelScheduledValues(A.c.currentTime); } catch (err) { /* 旧浏览器 */ }
    bus.gain.setValueAtTime(vol[kind], A.c.currentTime);
    bus.gain.value = vol[kind];
  }
  return true;
}
export function getVolume(kind) { return vol[kind]; }
export function setVolumes(v) {
  if (!v) return;
  if (v.bgm !== undefined) setVolume('bgm', v.bgm);
  if (v.sfx !== undefined) setVolume('sfx', v.sfx);
}

// 解锁：必须在用户手势里调用（浏览器策略）。第一次解锁后通知订阅者（BGM 补播等待中的曲子）
export function unlock() {
  const a = init();
  if (!a) return false;
  try { if (a.c.state === 'suspended' && typeof a.c.resume === 'function') a.c.resume(); } catch (err) { /* ignore */ }
  if (unlocked) return true;
  unlocked = true;
  // P10：订阅者（补放等待中的 BGM 要排一整段音符，慢机器上 ~50ms）挪到手势回调之后的下一个任务 ——
  //   首次按键不再把页面卡住 ~190ms（第一步的按键 / 松键被拖晚 → 多走一格）。context 的创建与 resume 仍在手势里（iOS 要求）
  const fns = [...unlockFns];
  const run = function () { for (const fn of fns) { try { fn(); } catch (err) { /* 单个订阅出错不影响其它 */ } } };
  if (typeof setTimeout === 'function') setTimeout(run, 0); else run();
  return true;
}
export function isUnlocked() { return unlocked; }
export function onUnlock(fn) {
  if (typeof fn !== 'function') return function () {};
  if (unlocked) { fn(); return function () {}; }
  unlockFns.add(fn);
  return function () { unlockFns.delete(fn); };
}

// 首次点击 / 按键 / 触摸时解锁；解锁后自动摘掉监听。重复安装只装一次。
const GESTURES = ['pointerdown', 'keydown', 'touchstart'];
export function installUnlock(target) {
  const t = target || (typeof window !== 'undefined' ? window : null);
  if (!t || typeof t.addEventListener !== 'function') return function () {};
  if (unlockUninstall) return unlockUninstall;
  const handler = function () {
    unlock();
    if (unlockUninstall) { unlockUninstall(); unlockUninstall = null; }
  };
  for (const ev of GESTURES) t.addEventListener(ev, handler, true);
  unlockUninstall = function () {
    for (const ev of GESTURES) t.removeEventListener(ev, handler, true);
  };
  return unlockUninstall;
}
