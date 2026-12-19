// teisan · 对话立绘（GalGame 式大头像）—— P2
// 用 npc-art.js 里用户原稿的 drawXxxDialog(ox, oy)，渲染到 64×64 离屏画布并按 type 缓存；
// 页面再用 imageSmoothing=false 整数放大（3 倍 = 192×192）。
// 注意：npc-art.js 的 bindCtx 是模块级全局——借用后必须恢复（restoreCtx），否则后续绘制会画到立绘画布上。

import { drawHeroDialog } from './hero-portrait.js';
import {
  bindCtx, getCtx,
  drawSentinelDialog, drawScalpelDialog, drawHoundDialog, drawGhostDialog,
  drawHeavyMetalDialog, drawShrineDialog, drawScavengerDialog,
  drawWrenchDialog, drawSproutDialog, drawVinylDialog
} from './npc-art.js';

export const PORTRAIT_SRC = 64;     // 立绘原稿画布边长（全部 drawXxxDialog 都落在 0..64 内）
export const PORTRAIT_SCALE = 3;    // 显示放大倍数 → 192×192

// 说话者 type → 立绘函数；'hero' 先占位 null（用户后续提供主角立绘）
export const NPC_DIALOG = {
  npc_sentinel: drawSentinelDialog,
  npc_scalpel: drawScalpelDialog,
  npc_hound: drawHoundDialog,
  npc_ghost: drawGhostDialog,
  npc_heavymetal: drawHeavyMetalDialog,
  npc_shrine: drawShrineDialog,
  npc_scavenger: drawScavengerDialog,
  npc_wrench: drawWrenchDialog,
  npc_sprout: drawSproutDialog,
  npc_vinyl: drawVinylDialog,
  // 主角立绘：drawHeroDialog(g, ox, oy) 需要 ctx，包装成统一签名 (ox, oy)
  hero: (ox, oy) => drawHeroDialog(getCtx(), ox, oy)
};

const cache = new Map();

function defaultCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

// 取某 type 的立绘离屏画布（64×64，已缓存）；没有立绘（未登记或 null）返回 null
// restoreCtx：画完后重新 bindCtx 回去的 ctx（传主画布 ctx）；makeCanvas 供 node 测试注入
export function portraitCanvas(type, restoreCtx, makeCanvas) {
  if (cache.has(type)) return cache.get(type);
  const fn = NPC_DIALOG[type];
  if (!fn) return null;                       // 不缓存 null：主角立绘以后补上即生效
  const c = (makeCanvas || defaultCanvas)(PORTRAIT_SRC, PORTRAIT_SRC);
  const pg = c.getContext('2d');
  pg.imageSmoothingEnabled = false;
  try {
    bindCtx(pg);
    fn(0, 0);
  } finally {
    bindCtx(restoreCtx || null);
  }
  cache.set(type, c);
  return c;
}

export function clearPortraitCache() { cache.clear(); }


/* ===== 主角立绘三形态（用户定稿）=====
   talk     = 平时对话（放松叉手）
   battle   = 战斗（战姿）
   ultimate = 大招（变身带光翼） */
const HERO_SRC = {
  talk:     'assets/portraits/hero_talk_full.png',    // 对话·叉手（放松）
  battle:   'assets/portraits/hero_ult_full.png',     // 战斗：P16.5-4 换成带翅膀的 hero_ult_full（同战斗立绘；原 hero_battle_full）
  angry:    'assets/portraits/hero_angry_full.png',   // 发怒·半身像
  ultimate: 'assets/portraits/hero_ult_full.png'      // 大招·光翼拿斧
};
let heroForm = 'talk';
export function setHeroForm(f){ if (HERO_SRC[f]) heroForm = f; }
export function getHeroForm(){ return heroForm; }

/* ===== AI 立绘（PNG 图片）支持 =====
   优先用 assets/portraits/<type>.png；加载失败则回退到 npc-art.js 的程序化立绘 */
const IMG_CACHE = new Map();
function imagePortrait(type){
  const key = (type === 'hero') ? ('hero:' + heroForm) : type;
  if (IMG_CACHE.has(key)) return IMG_CACHE.get(key);
  const rec = { img: null, ready: false };
  const im = new Image();
  im.onload = function(){ rec.img = im; rec.ready = true; };
  im.onerror = function(){ rec.failed = true; };
  // 主角读 hero_bust.png（P4-4e 查证：对话 / 情报页实际读的就是这张，384×384 RGBA），其他用同名 PNG
  im.src = (type === 'hero') ? 'assets/portraits/hero_bust.png' : ('assets/portraits/' + type + '.png');
  IMG_CACHE.set(key, rec);
  return rec;
}

/** 给外部调用：是否已有图片立绘 */
export function hasImagePortrait(type){ const r = imagePortrait(type); return !!(r && r.ready); }
/** P27-1：加载状态 'ready' | 'failed' | 'loading'（第一次问会顺手开始加载）—— 立绘「PNG 没到先不画、失败才回退程序化」用 */
export function imagePortraitState(type){ const r = imagePortrait(type); return r && r.ready ? 'ready' : (r && r.failed ? 'failed' : 'loading'); }

/** P4-4e：等比缩放进 dw×dh 的框（contain：不裁切、不拉伸，居中留透明边）。
    384×384 进 192×192 → 恰好 0.5 倍、铺满；非方图按短边留边。返回 { x, y, w, h, k } */
export function fitContain(sw, sh, dw, dh){
  const w0 = Number(sw) || 0, h0 = Number(sh) || 0;
  if (w0 <= 0 || h0 <= 0) return { x: 0, y: 0, w: dw, h: dh, k: 1 };
  const k = Math.min(dw / w0, dh / h0);
  const w = Math.round(w0 * k), h = Math.round(h0 * k);
  return { x: Math.round((dw - w) / 2), y: Math.round((dh - h) / 2), w: w, h: h, k: k };
}

/** 图片立绘画到 2D ctx 的 size×size 框里（甜心统一 384×384 RGBA → 等比缩放；缩小用平滑，避免锯齿） */
export function drawImagePortrait(type, g, x, y, size){
  const r = imagePortrait(type);
  if (!r || !r.ready) return false;
  const im = r.img;
  const f = fitContain(im.naturalWidth || im.width, im.naturalHeight || im.height, size, size);
  g.imageSmoothingEnabled = f.k < 1;
  if (f.k < 1 && 'imageSmoothingQuality' in g) g.imageSmoothingQuality = 'high';
  g.drawImage(im, x + f.x, y + f.y, f.w, f.h);
  return true;
}
