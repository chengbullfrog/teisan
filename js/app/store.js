// teisan · app/store（P4-3）：存档写入口（唯一写盘 persist）、标脏、金币同步、菜单存盘。
import { markDirty, markSaved } from '../core.js';
import { save as saveSave } from '../save.js';
import { hit as sfxHit } from '../audio/sfx.js';
import { showNote, updateDirtyHud, updateHud } from '../view/panels/hud.js';
import { art } from './state.js';

// 唯一的写盘入口：只有「存档点存档」与「Boss 胜利自动存档」会调用它
export function persist(atPos) {
  const prev = art.save || {};
  const pos = atPos || art.player;
  // 继承旧存档的全部字段，只覆盖位置/金币 —— 避免白名单漏掉新字段（kana/耐久/学会/钥匙等）
  art.save = saveSave(Object.assign({}, prev, {
    levelId: art.level.id,
    subId: art.sub.id,
    x: pos.x,
    y: pos.y,
    dir: art.player.dir,
    coins: art.coins
  }));
  art.save = markSaved(art.save);
  updateDirtyHud();
  return art.save;
}

// 内存态改动：只标脏，不写盘
export function touch() {
  art.save = markDirty(art.save);
  updateDirtyHud();
}

export function nowStamp() {
  try {
    return new Date().toLocaleTimeString('ja-JP', { hour12: false });
  } catch (err) {
    const d = new Date();
    const p = function (n) { return (n < 10 ? '0' : '') + n; };
    return p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds());
  }
}

// 经济操作后同步 HUD（art.coins 跟 save.coins 保持一致）
export function syncCoins() {
  art.coins = art.save ? art.save.coins : art.coins;
  updateHud();
}

// 存盘（X-14：取消存档点 → 呼出菜单 / 飞船菜单里随时可存）：写盘 + 提示
export function doSave() {
  if (!art.level || !art.sub || !art.save) return false;
  persist();
  sfxHit('save');   // P22-4：存档音（不走 sound.js 的 cue：sound.js 引 store.js，这里反过来引会成环）
  showNote('store.saved', { time: nowStamp() });
  return true;
}
