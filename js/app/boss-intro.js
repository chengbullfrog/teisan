// teisan · app/boss-intro（P44 §10）：守阁 Boss 出场对话 —— 第一次走到 boss1 跟前、门槛全过 → 先播 levels/n5/cutscene-boss1.json 再开战。
//   判定在 core.bossIntroScene（只播一次 / 打赢过、二周目不播）；本文件只做接线：执行器 / 宿主 / 跳过都用 app/cutscene.js 现成的（同 app/intro.js）。
//   对话里 Boss 第一次开口之前（= 主角第 2 句之后）插 §8 的开场演出：Boss 立绘从上方降下 + 震屏 + 名字横幅 + sfx bossIntro。
//   播完 / 跳过都记 save.playedScenes；脚本坏了 → 不播也不记，直接开战（不卡死）。
import { markDirty, markPlayed, tMain } from '../core.js';
import { hit as sfxHit } from '../audio/sfx.js';
import { createCutscene, createDomHost, installSkip, loadCutscene, validateScript } from './cutscene.js';
import { loadJson } from './data.js';
import { paintPortrait } from '../view/panels/portrait.js';
import { art, canvas, storyRoot } from './state.js';
import { touch } from './store.js';

export const BOSS_ENTER_MS = 900;          // §8：降下 0.5s + 落地震屏 → 0.9s 后才往下说
export const BOSS_ENTER_SHAKE_AT = 470;    // 落地那一下震屏（同 boss-anim-lab ①）
export const BOSS_ENTER_BANNER_AT = 520;   // 名字横幅（1.4s 淡入淡出，不挡后面的对话）
const BI_BANNER_MS = 1400;

function biLayerParent() { return (storyRoot && storyRoot.parentNode) || document.body || null; }

// Boss 是不是第一次开口：不是主角、立绘是 boss-*
export function bossEnterLine(line) {
  return !!line && line.who !== 'hero' && /^boss-/.test(String(line.portrait || ''));
}

// §8 开场演出（地图上）：返回 { done: Promise（0.9s 后 resolve）, remove() }。立绘留到对话结束（对话框后面），remove 时撤
export function bossEnterFx(o) {
  const opts = o || {};
  const parent = opts.parent;
  const sleep = opts.sleep || function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  if (!parent || !parent.ownerDocument) return { el: null, done: Promise.resolve(), remove: function () {} };
  const doc = parent.ownerDocument;
  const el = doc.createElement('div');
  el.className = 'boss-enter';
  const img = doc.createElement('img');
  img.className = 'boss-enter-img';
  img.alt = '';
  img.src = 'assets/portraits/' + opts.portrait + '.png';
  const banner = doc.createElement('div');
  banner.className = 'boss-banner';
  banner.textContent = opts.name || '';
  el.appendChild(img);
  el.appendChild(banner);
  if (opts.before && opts.before.parentNode === parent) parent.insertBefore(el, opts.before);
  else parent.appendChild(el);
  let alive = true;
  if (typeof el.getBoundingClientRect === 'function') el.getBoundingClientRect();   // 先落地初始态，再加 class 才有过渡
  el.classList.add('is-in');
  if (opts.sfx) opts.sfx('bossIntro');
  const shakeEl = opts.shakeEl;
  setTimeout(function () {
    if (!alive || !shakeEl || !shakeEl.classList) return;
    shakeEl.classList.remove('is-boss-enter-shake');
    if (typeof shakeEl.getBoundingClientRect === 'function') shakeEl.getBoundingClientRect();
    shakeEl.classList.add('is-boss-enter-shake');
    setTimeout(function () { shakeEl.classList.remove('is-boss-enter-shake'); }, 320);
  }, BOSS_ENTER_SHAKE_AT);
  setTimeout(function () { if (alive) banner.classList.add('show'); }, BOSS_ENTER_BANNER_AT);
  setTimeout(function () { if (alive) banner.classList.remove('show'); }, BOSS_ENTER_BANNER_AT + BI_BANNER_MS);
  return {
    el: el,
    done: sleep(BOSS_ENTER_MS),
    remove: function () {
      alive = false;
      if (shakeEl && shakeEl.classList) shakeEl.classList.remove('is-boss-enter-shake');
      if (el.parentNode) el.parentNode.removeChild(el);
    }
  };
}

// P45-7b ⑥（P44 §7b 武器碎裂）：第一次打赢、武器碎了 → 回到地图后震屏一下 + sfx kill + 金色横幅「「…」は 砕け散った…」
//   现有 note 文案照旧（battle-flow onBattleFinish）；这里只加演出，1.6s 后自己撤，不挡操作
export const WEAPON_BREAK_MS = 1600;
export function weaponBreakFx(name, o) {
  const opts = o || {};
  const parent = opts.parent || (typeof document !== 'undefined' ? document.body : null);
  const shakeEl = opts.shakeEl === undefined ? canvas : opts.shakeEl;
  const sfx = opts.sfx || sfxHit;
  sfx('kill');
  if (shakeEl && shakeEl.classList) {
    shakeEl.classList.remove('is-boss-enter-shake');
    if (typeof shakeEl.getBoundingClientRect === 'function') shakeEl.getBoundingClientRect();
    shakeEl.classList.add('is-boss-enter-shake');
    setTimeout(function () { shakeEl.classList.remove('is-boss-enter-shake'); }, 320);
  }
  if (!parent || !parent.ownerDocument) return null;
  const doc = parent.ownerDocument;
  const el = doc.createElement('div');
  el.className = 'boss-enter is-plain';
  const banner = doc.createElement('div');
  banner.className = 'boss-banner is-gold';
  banner.textContent = tMain('weapon.broken', { name: name || '' });
  el.appendChild(banner);
  parent.appendChild(el);
  if (typeof el.getBoundingClientRect === 'function') el.getBoundingClientRect();
  banner.classList.add('show');
  setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, WEAPON_BREAK_MS);
  return el;
}

// 播 Boss 出场对话。scene = core.bossIntroScene 的返回值（'boss1-intro'）。返回 Promise<{ played, skipped?, reason? }>
export async function playBossIntro(boss, scene) {
  if (!boss || !scene) return { played: false, reason: 'none' };
  if (art.intro) return { played: false, reason: 'busy' };
  art.intro = true;                     // 同开场：演出期间不走动 / 不开菜单 / 不遇敌，Esc / 手柄 B = スキップ
  art.steps = [];
  art.anim = null;
  let script = null;
  try { script = await loadCutscene(boss.id, loadJson); } catch (err) { script = null; }
  if (!script || !validateScript(script).ok) {
    console.warn('[teisan] cutscene-' + boss.id + '.json 不可用：出场对话不播，直接开战');
    art.intro = false;
    return { played: false, reason: 'bad-script' };
  }
  const parent = biLayerParent();
  const host = createDomHost({ fadeEl: null, storyRoot: storyRoot, paintPortrait: paintPortrait, state: art,
    layerParent: parent, layerBefore: storyRoot, fixedLayers: true, shakeEl: canvas });
  let fx = null;
  let skipped = false;
  const baseSay = host.say;
  const baseInterrupt = host.interrupt;
  host.say = function (line) {
    if (fx || !bossEnterLine(line)) return baseSay(line);
    fx = bossEnterFx({ parent: parent, before: storyRoot, portrait: line.portrait, name: line.name || boss.name || '',
      shakeEl: canvas, sfx: host.sfx });
    return fx.done.then(function () { return skipped ? null : baseSay(line); });
  };
  host.interrupt = function () { skipped = true; baseInterrupt(); };
  const cs = createCutscene(host);
  const uninstall = installSkip({ parent: document.body, onSkip: function () { cs.skip(); } });
  let res = null;
  try {
    res = await cs.run(script);
  } catch (err) {
    console.warn('[teisan] Boss 出场对话出错，直接开战', err);
  } finally {
    uninstall();
    if (fx) fx.remove();
    if (storyRoot) storyRoot.hidden = true;
    art.save = markDirty(markPlayed(scene, art.save));   // 播完 / 跳过 / 出错都记：只播一次，不会卡在对话里
    touch();
    art.steps = [];
    art.anim = null;
    art.intro = false;
  }
  return { played: true, skipped: !!(res && res.skipped) };
}
