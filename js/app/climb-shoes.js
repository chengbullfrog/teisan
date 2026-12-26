// teisan · app/climb-shoes（P47 §1-4）：打赢 boss1 后跟 K7 情報屋说话 → 「ついてきて」→ 黑幕 → 镜头到守阁旁 K4 → 旅の道具屋 给登山靴。
//   判定 / 给鞋在 core（climbShoesDue / grantClimbShoes）；这里只接线：执行器 / 宿主 / 跳过用 app/cutscene.js 现成的（同 app/boss-intro.js）。
//   脚本 = levels/n5/cutscene-climb-shoes.json（甜心写）；读不到 / 校验不过 → 内置占位脚本（文案 key climb.*）。
//   换图时机：脚本里第一个 { "fade": "out" } 黑完 → 切到 K4 道具屋跟前；脚本没写 fade out → 演完再切。
//   播完 / 跳过 / 出错都给鞋 + 记 playedScenes + 存档（不会卡在没鞋的状态）。
import { CLIMB_SHOES, climbShoesDue, grantClimbShoes, markDirty, npcsOf, subById, tIn, tMain } from '../core.js';
import { createCutscene, createDomHost, installSkip, loadCutscene, validateScript } from './cutscene.js';
import { loadJson } from './data.js';
import { paintPortrait } from '../view/panels/portrait.js';
import { showNote } from '../view/panels/hud.js';
import { art, canvas, storyRoot } from './state.js';
import { persist } from './store.js';
import { switchScene } from './travel.js';

function climbLayerParent() { return (storyRoot && storyRoot.parentNode) || document.body || null; }
function climbFadeMount() {
  const parent = climbLayerParent();
  if (!parent || typeof document.createElement !== 'function') return null;
  const el = document.createElement('div');
  el.className = 'fade-root';
  if (storyRoot && storyRoot.parentNode === parent) parent.insertBefore(el, storyRoot);
  else parent.appendChild(el);
  return el;
}

function climbNpcOf(subId, id) {
  const sub = subById(art.level, subId);
  return (sub ? npcsOf(sub) : []).filter(function (n) { return n.id === id || n.npcId === id; })[0] || null;
}
function climbSay(npc, key) {
  return { say: { who: npc ? npc.id : 'npc', name: (npc && npc.name) || '', portrait: (npc && npc.portrait) || '', key: key, ja: tIn('ja', key), zh: tIn('zh', key) } };
}
function climbHeroSay(key) { return { say: { who: 'hero', key: key, ja: tIn('ja', key), zh: tIn('zh', key) } }; }

// 内置占位脚本（甜心的 cutscene-climb-shoes.json 到了就不用）
export function climbShoesBuiltin(guide) {
  const giver = climbNpcOf(CLIMB_SHOES.sub, CLIMB_SHOES.giver);
  return { id: CLIMB_SHOES.scene, steps: [
    climbSay(guide, 'climb.k7.1'), climbHeroSay('climb.k7.2'), climbSay(guide, 'climb.k7.3'),
    { fade: 'out', ms: 500 }, { wait: 200 }, { fade: 'in', ms: 500 },
    climbSay(giver, 'climb.k4.1'), climbSay(giver, 'climb.k4.2'),
    { end: true }
  ] };
}

// 跟 npc 说话时先问这里：该播 → 开播并返回 true（接管对话）
export function climbShoesTalk(npc) {
  if (!npc || art.intro || !climbShoesDue(art.save, npc.npcId || npc.id)) return false;
  playClimbShoes(npc);
  return true;
}

export async function playClimbShoes(guide) {
  if (art.intro) return { played: false, reason: 'busy' };
  art.intro = true;                     // 同开场：演出期间不走动 / 不开菜单 / 不遇敌，Esc / 手柄 B = スキップ
  art.steps = [];
  art.anim = null;
  let script = null;
  try { script = await loadCutscene(CLIMB_SHOES.scene, loadJson); } catch (err) { script = null; }
  if (!script || !validateScript(script).ok) script = climbShoesBuiltin(guide);
  const fadeEl = climbFadeMount();
  const host = createDomHost({ fadeEl: fadeEl, storyRoot: storyRoot, paintPortrait: paintPortrait, state: art,
    layerParent: climbLayerParent(), layerBefore: storyRoot, fixedLayers: true, shakeEl: canvas });
  let warped = false;
  const warp = function () {
    if (warped) return;
    warped = true;
    if (!art.sub || art.sub.id !== CLIMB_SHOES.sub) switchScene(CLIMB_SHOES.sub, CLIMB_SHOES.at);
  };
  const baseFade = host.fade;
  host.fade = function (dir, ms) { return Promise.resolve(baseFade(dir, ms)).then(function () { if (dir === 'out') warp(); }); };
  const cs = createCutscene(host);
  const uninstall = installSkip({ parent: document.body, onSkip: function () { cs.skip(); } });
  let res = null;
  try {
    res = await cs.run(script);
  } catch (err) {
    console.warn('[teisan] 登山靴演出出错，直接给鞋', err);
  } finally {
    uninstall();
    warp();
    if (fadeEl && fadeEl.parentNode) fadeEl.parentNode.removeChild(fadeEl);
    if (storyRoot) storyRoot.hidden = true;
    art.save = markDirty(grantClimbShoes(art.save));
    persist();
    art.intro = false;
    showNote({ k: 'boss.gotKey', v: { name: tMain('climb.shoes') } });
  }
  return { played: true, skipped: !!(res && res.result && res.result.skipped) };
}
