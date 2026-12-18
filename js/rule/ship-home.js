// teisan · rule/ship-home（P4-4c：飞船「回血 + 存档」做成可选模块，默认关闭 —— 定稿 2.5 / 用户 2026-12-03 拍板）
// 飞船默认只是地标 + 出生点。开关：save.settings.shipHome === true 才生效（缺省 undefined = 关）。
// 打开后行为同 X-14 时的飞船：回满血 + 存档（存档动作由 app 层落盘，本模块只给出新 save）。
// 纯函数：不碰 DOM、不改入参；只 import core（对齐 rule/durability、rule/memory-flip）。
import { heartsOf } from '../core.js';

export function isOn(save) {
  return !!(save && save.settings && save.settings.shipHome === true);
}

// 进飞船：开 → { ok:true, save: 回满血的新存档, healed }；关 → { ok:false, save: 原样, healed:0 }
// maxHp 由调用方给（heroHpMax(save, sub)，本模块不认识关卡）；缺省时只能按当前 hp 处理（不回血）
export function enter(save, maxHp) {
  if (!isOn(save)) return { ok: false, save: save, healed: 0 };
  const max = Number(maxHp);
  const hp = save && typeof save.hp === 'number' ? save.hp : 0;
  if (!Number.isFinite(max) || max <= 0) return { ok: true, save: Object.assign({}, save), healed: 0 };
  const next = Object.assign({}, save, { hp: max });
  return { ok: true, save: next, healed: Math.max(0, max - hp) };
}

// 界面用：飞船菜单里的心形血量（♥ 满 / ♡ 空）；关时返回 ''
export function hearts(save, maxHp) {
  if (!isOn(save)) return '';
  const max = Number(maxHp);
  if (!Number.isFinite(max) || max <= 0) return '';
  const hp = save && typeof save.hp === 'number' ? save.hp : max;
  const h = heartsOf(hp, max);
  let out = '';
  for (let i = 0; i < h.total; i += 1) out += i < h.filled ? '♥' : '♡';
  return out;
}
