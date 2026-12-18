// teisan · 主角飞船（地标 / 出生点）—— P4-4e：画法改用用户提供的 js/unit-art.js（甜心生成，只调用不改画法）
// 单位原稿 32×32（SPRITE_SIZE），地图显示 2 倍 = 64×64：占 1 格、脚底对齐格底、水平居中（world.js 负责摆放）
import { paintUnit } from './unit-art.js';

export const SHIP_SIZE = 96;   // 32 单位图 ×3 = 96，地图占 2×2 格

export function drawShip(canvas, scale) {
  try { return paintUnit(canvas, 'ship', scale || 3); } catch (err) { return false; }
}
