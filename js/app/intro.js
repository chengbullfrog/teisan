// teisan · app/intro（P8 T2）：开场演出接进正式流程（levels/n5/cutscene-intro.json，41 步）。
// 主流程（main.js enterGame）先用 core.introNeeded 判定；要播就调 startIntro。读档一律不播。
// 菜单「開場をもう一度」= startIntro({ force: true })：播完把主角放回原位（不改进度）。
// 本文件只做接线：执行器 / 宿主 / 跳过全部用 app/cutscene.js 现成的，不另写一套。
import { isWalkable, markDirty } from '../core.js';
import { createDomHost, installSkip, loadCutscene, playIntro, validateScript } from './cutscene.js';
import { loadJson } from './data.js';
import { paintPortrait } from '../view/panels/portrait.js';
import { art, canvas, storyRoot } from './state.js';
import { touch } from './store.js';

let introHost = null;

// 黑幕层只在演出期间存在（不常驻 DOM：P4-4c 规定 .app 里走路时没有常驻信息区）
function mountFade() {
  const parent = layerParent();
  if (!parent || typeof document.createElement !== 'function') return null;
  const el = document.createElement('div');
  el.className = 'fade-root';
  el.id = 'fade-root';
  if (storyRoot && storyRoot.parentNode === parent) parent.insertBefore(el, storyRoot);   // 黑幕在对话框下面
  else parent.appendChild(el);
  return el;
}
// 太空层 / 闪光 / 字幕都插在对话框（story-root）前面 → 必须挂在对话框的同一个父节点上
function layerParent() {
  return (storyRoot && storyRoot.parentNode) || document.body || null;
}

// 每帧推进演出里 NPC / 飞船的插值（main.js 的 tick 调）
export function introTick(now) {
  if (art.intro && introHost && introHost.stage) introHost.stage.update(now);
}

// 播开场。o：{ force }。返回 Promise<{ played, skipped?, reason? }>（播不了也照常进游戏，不白屏）
export async function startIntro(o) {
  const opts = o || {};
  if (art.intro) return { played: false, reason: 'busy' };
  art.intro = true;                     // 同步立起：读脚本的这段时间里也不许走动 / 开菜单
  art.steps = [];
  art.anim = null;
  const back = opts.force ? { x: art.player.x, y: art.player.y, dir: art.player.dir } : null;
  const script = await loadCutscene('intro', loadJson);
  if (!script || !validateScript(script).ok) {
    console.warn('[teisan] cutscene-intro.json 不可用：开场不播，直接进游戏');
    art.intro = false;
    return { played: false, reason: 'bad-script' };
  }
  art.steps = [];
  art.anim = null;
  const fadeEl = mountFade();
  introHost = createDomHost({ fadeEl: fadeEl, storyRoot: storyRoot, paintPortrait: paintPortrait, state: art,
    layerParent: layerParent(), layerBefore: storyRoot, fixedLayers: true, shakeEl: canvas });
  let uninstall = null;
  let res = null;
  try {
    res = await playIntro({
      save: art.save, isNew: true, force: true, script: script, host: introHost,
      onStart: function (cs) { uninstall = installSkip({ parent: document.body, onSkip: function () { cs.skip(); } }); },
      onSave: function (save) { art.save = markDirty(save); touch(); }
    });
  } catch (err) {
    console.warn('[teisan] 开场演出出错，直接进游戏', err);
  } finally {
    if (uninstall) uninstall();
    // 演出里临时生成的角色删掉、挪过的 NPC 放回原位、飞船回到地图（主角留在演出最后的位置）
    if (introHost && introHost.stage) introHost.stage.restore();
    if (fadeEl && fadeEl.parentNode) fadeEl.parentNode.removeChild(fadeEl);
    if (storyRoot) storyRoot.hidden = true;
    introHost = null;
    settleHero(back);
    art.intro = false;
  }
  return res ? { played: !!res.played, skipped: !!(res.result && res.result.skipped) } : { played: false, reason: 'error' };
}

// 演出结束：主角落到整数格；重播 → 回到重播前的位置；落点不可走 → 出生点
function settleHero(back) {
  art.steps = [];
  art.anim = null;
  const p = back || { x: Math.round(art.player.x), y: Math.round(art.player.y), dir: art.player.dir || 'down' };
  const ok = art.map && isWalkable(art.map, p.x, p.y);
  const sp = art.sub && art.sub.spawn;
  art.player = ok ? { x: p.x, y: p.y, dir: p.dir || 'down' } : { x: sp.x, y: sp.y, dir: sp.dir || 'down' };
}
