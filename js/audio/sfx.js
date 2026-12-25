// teisan · audio/sfx（P5-1）：12 个音效（照搬 audio-preview.html，用户 2026-12-03 定稿）+ 1211 新增 entry（入大气层）/ step（脚步）
// 用法：hit('spell-ok') 直接按音效 id；或 hit('spellOk') 按事件名（levels/n5/audio.json 的 sfx 段做映射）
// 没解锁 / 没有 Web Audio → 安静地返回 false（声音是纯增益，不影响玩法）
// 规则：不 import core / view。
import { audio, isUnlocked } from './ctx.js';
import { freq as F, noise, taiko, pluck, bell, sweep } from './synth.js';

export const MAX_VOICES = 8;   // 同时最多几个音效（超出的直接丢，避免连打爆音）

// id → { name: 中文名, len: 秒（占用时长）, play(out, t) }
export const SFX = {
  'ship-land': { name: '飞船落地', len: 1.6, play: function (out, t) {
    sweep(out, 'sine', 320, 46, t, 1.5, 0.5, { attack: 0.5, sweepDur: 1.05, wet: true });
    noise(out, t + 0.92, 0.5, 0.42, 300); noise(out, t + 1.0, 0.35, 0.2, 2200);
    taiko(out, t + 0.97, 0.34); bell(out, 196, t + 1.02, 0.14);
  } },
  'text-blip': { name: '字幕走字', len: 0.13, play: function (out, t) {
    for (let i = 0; i < 3; i += 1) sweep(out, 'square', 1180 + ((i * 37) % 90), 0, t + i * 0.045, 0.028, 0.05);
  } },
  'spell-ok': { name: '拼对', len: 0.4, play: function (out, t) {
    pluck(out, F('E5'), t, 0.22, 0.22); pluck(out, F('G5'), t + 0.07, 0.3, 0.2);
  } },
  'spell-ng': { name: '拼错', len: 0.4, play: function (out, t) {
    pluck(out, F('C#4'), t, 0.26, 0.2); pluck(out, F('C4') * 0.92, t + 0.09, 0.3, 0.16); noise(out, t, 0.1, 0.12, 600);
  } },
  'timeout': { name: '超时', len: 0.85, play: function (out, t) {
    sweep(out, 'triangle', 180, 96, t, 0.8, 0.22, { sweepDur: 0.7, wet: true });
  } },
  'shield-break': { name: '破盾', len: 0.6, play: function (out, t) {
    noise(out, t, 0.34, 0.35, 2600); noise(out, t + 0.03, 0.24, 0.25, 4200);
    for (let i = 0; i < 4; i += 1) bell(out, F('C6') - i * 60, t + i * 0.055, 0.1);
    taiko(out, t + 0.05, 0.3);
  } },
  'enrage': { name: '小怪发怒', len: 0.65, play: function (out, t) {
    sweep(out, 'sawtooth', 110, 190, t, 0.62, 0.16, { linear: true, sweepDur: 0.5, lowpass: 900, wet: true });
    noise(out, t, 0.5, 0.18, 300);
  } },
  'victory': { name: '胜利', len: 1.1, play: function (out, t) {
    ['C5', 'E5', 'G5', 'C6'].forEach(function (n, i) { pluck(out, F(n), t + i * 0.11, 0.5, 0.2); });
    taiko(out, t + 0.44, 0.3); bell(out, F('C6') * 2, t + 0.5, 0.12);
  } },
  'defeat': { name: '失败', len: 1.1, play: function (out, t) {
    ['C6', 'G5', 'E5', 'C5'].forEach(function (n, i) { pluck(out, F(n), t + i * 0.16, 0.6, 0.18); });
  } },
  'menu-open': { name: '菜单开', len: 0.25, play: function (out, t) {
    pluck(out, F('G5'), t, 0.14, 0.14); pluck(out, F('B5'), t + 0.05, 0.18, 0.12);
  } },
  'menu-close': { name: '菜单关', len: 0.25, play: function (out, t) {
    pluck(out, F('E5'), t, 0.14, 0.12); pluck(out, F('C5'), t + 0.05, 0.16, 0.1);
  } },
  'save': { name: '存档', len: 1.3, play: function (out, t) {
    bell(out, F('E6'), t, 0.1); bell(out, F('B6'), t + 0.12, 0.08);
  } },
  // 1211 第五部分：入大气层「轰——」—— 200Hz 以下的噪声渐强 + 缓慢下扫，1.2 秒，0.35
  //   （shipLand 是「呼——砰」：前段上扫、0.95 秒处一记重击；entry 没有重击，只有持续的低频轰鸣）
  'entry': { name: '入大气层', len: 1.25, play: function (out, t) {
    noise(out, t, 1.2, 0.35, 0, { lpf: 190, attack: 0.25 });
    sweep(out, 'sawtooth', 150, 38, t, 1.2, 0.16, { attack: 0.2, sweepDur: 1.15, lowpass: 200 });
    noise(out, t + 0.05, 0.9, 0.08, 400, { lpf: 900, attack: 0.3 });
  } },
  // 1211 第四部分：脚步 —— 40~60ms 极短低频噪声 + 轻高通，0.15，像踩草地（不进混响）
  'step': { name: '脚步', len: 0.06, play: function (out, t) {
    noise(out, t, 0.05, 0.15, 140, { lpf: 1100, dry: true });
  } },
  // P15-4 ⑥ 打击感：命中（短促的金属敲击 + 高频噪声）/ 受击（低频闷响）/ 击杀（下扫 + 碎裂噪声 + 收尾铃）
  'hit': { name: '命中', len: 0.22, play: function (out, t) {
    noise(out, t, 0.06, 0.32, 3200); taiko(out, t, 0.22); bell(out, F('A5'), t + 0.01, 0.07);
  } },
  'hurt': { name: '受击', len: 0.3, play: function (out, t) {
    taiko(out, t, 0.34); noise(out, t, 0.14, 0.2, 260, { lpf: 900 });
    sweep(out, 'square', 220, 110, t, 0.16, 0.08, { sweepDur: 0.14 });
  } },
  'kill': { name: '击杀', len: 0.7, play: function (out, t) {
    sweep(out, 'sawtooth', 420, 60, t, 0.5, 0.14, { sweepDur: 0.45, lowpass: 1600 });
    noise(out, t + 0.04, 0.4, 0.3, 1800); noise(out, t + 0.1, 0.3, 0.18, 5200);
    bell(out, F('E6'), t + 0.36, 0.08);
  } },
  // P44 §8/§9：Boss 开场（0.9s）：太鼓两记 + 低频轰鸣 + 铃
  'boss-intro': { name: 'BOSS开场', len: 0.9, play: function (out, t) {
    sweep(out, 'sine', 90, 42, t, 0.85, 0.42, { sweepDur: 0.8, wet: true });
    noise(out, t, 0.45, 0.22, 240);
    taiko(out, t, 0.36); taiko(out, t + 0.42, 0.4);
    bell(out, F('A5'), t + 0.46, 0.12); bell(out, F('E6'), t + 0.5, 0.07);
  } },
  // P45-9（P44 §9）：第 3 阶段暴走（0.8s）：下扫 + 噪声 + 高音刺
  'boss-rage': { name: 'BOSS暴走', len: 0.8, play: function (out, t) {
    sweep(out, 'sawtooth', 260, 70, t, 0.7, 0.2, { sweepDur: 0.6, lowpass: 1400, wet: true });
    noise(out, t, 0.55, 0.24, 420);
    taiko(out, t + 0.02, 0.32);
    sweep(out, 'square', 1680, 2240, t + 0.08, 0.22, 0.05, { linear: true, sweepDur: 0.2 });
    bell(out, F('F#6'), t + 0.12, 0.06);
  } },
  // P45-9（P44 §9）：打赢 Boss（1.2s）：低频扫 + 碎裂 + 长铃
  'boss-down': { name: 'BOSS击破', len: 1.2, play: function (out, t) {
    sweep(out, 'sine', 160, 36, t, 1.0, 0.4, { sweepDur: 0.9, wet: true });
    noise(out, t + 0.06, 0.45, 0.32, 1800); noise(out, t + 0.14, 0.35, 0.2, 5200);
    taiko(out, t, 0.36); taiko(out, t + 0.3, 0.3);
    bell(out, F('C6'), t + 0.5, 0.12); bell(out, F('G6'), t + 0.62, 0.08);
  } }
};
export const SFX_IDS = Object.freeze(Object.keys(SFX));

// 事件名 → 音效 id（levels/n5/audio.json 的 sfx 段；没给就用默认表）
export const DEFAULT_SFX_MAP = Object.freeze({
  shipLand: 'ship-land', typewriter: 'text-blip', spellOk: 'spell-ok', spellNg: 'spell-ng',
  timeout: 'timeout', shieldBreak: 'shield-break', enrage: 'enrage', victory: 'victory', defeat: 'defeat',
  menuOpen: 'menu-open', menuClose: 'menu-close', save: 'save', entry: 'entry', step: 'step',
  hit: 'hit', hurt: 'hurt', kill: 'kill', bossIntro: 'boss-intro', bossRage: 'boss-rage', bossDown: 'boss-down'
});
let sfxMap = Object.assign({}, DEFAULT_SFX_MAP);
export function setSfxMap(m) { sfxMap = Object.assign({}, DEFAULT_SFX_MAP, m || {}); }

export function sfxIdOf(name) {
  if (!name) return null;
  if (Object.prototype.hasOwnProperty.call(SFX, name)) return name;
  const id = Object.prototype.hasOwnProperty.call(sfxMap, name) ? sfxMap[name] : null;
  return id && SFX[id] ? id : null;
}

let busyUntil = [];   // 正在响的音效结束时刻
let lastStepAt = -Infinity;
export function _reset() { busyUntil = []; lastStepAt = -Infinity; }

// 脚步：主角每走 1 格调一次。限流 —— 距上次 < STEP_MIN_MS 就不响（连按 / 快走不叠成一团）
//   play 可注入（测试数调用次数）；返回 true = 这一下发声了
export const STEP_MIN_MS = 120;
export function footstep(nowMs, play) {
  const t = Number(nowMs);
  if (!Number.isFinite(t) || t - lastStepAt < STEP_MIN_MS) return false;
  lastStepAt = t;
  const fn = typeof play === 'function' ? play : hit;
  fn('step');
  return true;
}

// 播一个音效：返回 true = 发声了
export function hit(name) {
  const id = sfxIdOf(name);
  if (!id || !isUnlocked()) return false;
  const a = audio();
  if (!a || !a.sfxOut) return false;
  const t = a.c.currentTime + 0.01;
  busyUntil = busyUntil.filter(function (x) { return x > a.c.currentTime; });
  if (busyUntil.length >= MAX_VOICES) return false;
  try { SFX[id].play(a.sfxOut, t); } catch (err) { return false; }
  busyUntil.push(t + SFX[id].len);
  return true;
}
