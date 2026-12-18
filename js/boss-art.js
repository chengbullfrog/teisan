// teisan · Boss 地图角色图 —— P4-4e：画法改用用户提供的 js/unit-art.js（甜心生成，只调用不改画法）
// 单位原稿 32×32，3 倍 = 96×96；地图上画成 2×2 格、脚底居中（world.js），逻辑仍占 1 格（碰撞 / 可达不变）
// 对话立绘不在这里（统一用 assets/portraits/*.png）
import { paintUnit, UNIT_PAINTERS } from './unit-art.js';

export const BOSS_NAMES = {
  'boss-a': '装甲将軍', 'boss-b': '多眼機獣', 'boss-c': '巨炮要塞',
  'boss-d': '双刃機兵', 'boss-e': '蜘蛛機', 'boss-f': '浮遊砲台', 'boss-g': '最終形態'
};
export const BOSS_SIZE = 96;

// 旧接口兼容：battle.js 取 Boss 日文名（BOSS_ART[id].name）
export const BOSS_ART = {};
for (const id of Object.keys(BOSS_NAMES)) BOSS_ART[id] = { name: BOSS_NAMES[id] };

// 画不出来（未知 id / 环境没有完整 2D ctx）→ 返回 false，不抛错（战斗立绘 / 地图都有回退）
export function drawBoss(canvas, id, scale) {
  if (!UNIT_PAINTERS[id]) return false;
  try { return paintUnit(canvas, id, scale || 3); } catch (err) { return false; }
}
