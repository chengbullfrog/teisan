// teisan · app/sound（P8 优先级 4）：BGM 按场景自动切 + 走路脚步声（限流）。
// 曲目 / 音效映射读 levels/n5/audio.json（没有就用 audio/ 模块自带的默认表）；声音是纯增益，没有 Web Audio 也照常玩。
// 场景怎么判定在 core.bgmSceneOf（纯函数，可测）；这里只在场景「变了」的那一刻调一次 bgm.play。
import { audioVolumes, bgmSceneOf, footstepDue, setSfxOn, setTypewriter, sfxOn, typewriterOn } from '../core.js';
import * as bgm from '../audio/bgm.js';
import { footstep, hit as sfxHit, setSfxMap } from '../audio/sfx.js';
import { installUnlock, setVolumes } from '../audio/ctx.js';
import { BLIP_EVERY, TYPE_MS } from './cutscene.js';
import { touch } from './store.js';
import { loadJson } from './data.js';
import { art } from './state.js';

let lastScene = null;
let stepCount = 0;

// boot 时调一次：第一次点击 / 按键解锁音频；读 audio.json 的映射
export async function installSound() {
  installUnlock(window);
  const map = await loadJson('levels/n5/audio.json');
  if (map && typeof map === 'object') {
    if (map.bgm) bgm.setSceneMap(map.bgm);
    if (map.sfx) setSfxMap(map.sfx);
  }
  soundTick();
}

// 每帧调：场景变了才切曲（bgm.play 对同一首本来就不重播，这里再省掉每帧的调用）
// P22-4：存档里的音量（settings.bgm / sfx，菜单开关改它）变了才推到总线（原来 audioVolumes 只存不用）
let lastVol = '';
export function soundTick() {
  const v = audioVolumes(art.save);
  const key = v.bgm + '/' + v.sfx;
  if (key !== lastVol) { lastVol = key; setVolumes(v); }
  const scene = bgmSceneOf({
    intro: art.intro === true,
    started: art.started === true && art.stopped !== true,
    battle: !!(art.battleUI && art.battleUI.isOpen()),
    sub: art.sub, pos: art.player
  });
  if (!scene || scene === lastScene) return scene;
  lastScene = scene;
  bgm.play(scene);
  return scene;
}

// 主角每走进 1 格调一次；FOOTSTEP_EVERY 格响一下
export function stepSound(now) {
  stepCount += 1;
  if (!footstepDue(stepCount)) return false;
  return footstep(now);
}

// ---------- P22-4：对话打字机 + 音效贯穿全游戏 ----------
// 游戏内对话框（art.storyUI）的打字机：跟开场演出同一个速度（30ms/字）、每 3 字一声「字幕走字」；菜单关掉「文字送り」→ 0 = 整句直出
export function storyTypeMs() { return typewriterOn(art.save) ? TYPE_MS : 0; }
export function storyBlip(i) { if (i % BLIP_EVERY === 0) sfxHit('typewriter'); }
// 界面音效：只用现成的音色（audio/sfx.js 的 SFX 表，事件名见 DEFAULT_SFX_MAP），没解锁 / 没 Web Audio → 静默
export function cue(name) { return sfxHit(name); }
// 菜单「情報」页的两个开关（存进 save.settings，跟语言一样跟着存档走）
export function toggleSetting(which) {
  if (which === 'sfx') art.save = setSfxOn(art.save, !sfxOn(art.save));
  else if (which === 'type') art.save = setTypewriter(art.save, !typewriterOn(art.save));
  else return false;
  touch();   // 跟语言设置一样标脏，下次存档写进去
  soundTick();
  return true;
}
