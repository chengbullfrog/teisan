// teisan · view/world（所有地图绘制函数。步 1 从 engine.js 原样搬来；步 2 改为只读 scene 快照）
import { TILES48, TILE_PALETTE, OVERLAY, HERO48, NPC48, MONSTER48, SHIP48, SHIP48_PALETTE, SHOP48, SHOP_PALETTE48, CRYSTAL48, CRYSTAL_PALETTE48 } from '../art48.js?v=20261127b';
import { tileCanvas } from '../tiles3d.js';
import { drawSavePoint } from '../savepoint.js';
import { drawShip } from '../ship.js';
import { drawNpc } from '../npc.js';
import { drawBoss } from '../boss-art.js';
import { drawShop } from '../shop-art.js';
import { objectCanvas } from '../objects3d.js';
import { HERO_SIZE, canvas, ctx, PAL48, HERO48_PALETTE, NPC48_PALETTE, RENDER_SCALE, TILE_SIZE, SUB_COLS, SUB_ROWS } from '../app/state.js';

// P4 步 2：view 只吃 core/scene.js 的只读快照（render(scene)），不 import core、不读写游戏状态。
// gfx = 本层自己的渲染缓存（预渲染的瓦片/精灵画布），原先挂在 art 上，与玩法无关。
const gfx = {
  scale: 3, tiles: new Map(), hero: new Map(), heroReady: false, heroImg: null,
  crystal: null, ship: null, npcArt: null, npcDefault: null, bossArt: null, shopArt: null, monsterArt: null
};
let SC = null;   // 当前帧快照（render 开头设置；各 drawXxx 读它）

/* 像素矩阵 → 48×48 离屏 canvas（1 逻辑像素 = 1 canvas 像素，1:1 显示） */
function artCanvas(rows, colors, bg) {
  const c = document.createElement('canvas');
  c.width = TILE_SIZE;
  c.height = TILE_SIZE;
  const g = c.getContext('2d');
  if (bg) { g.fillStyle = bg; g.fillRect(0, 0, TILE_SIZE, TILE_SIZE); }
  for (let y = 0; y < rows.length; y += 1) {
    const line = rows[y];
    for (let x = 0; x < line.length; x += 1) {
      const ch = line[x];
      if (ch === '.') continue;
      // H / S = 半透明高光/阴影，叠在上面已画的像素上
      const color = (ch === 'H' || ch === 'S') ? OVERLAY[ch] : colors[ch];
      if (!color) continue;
      g.fillStyle = color;
      g.fillRect(x, y, 1, 1);
    }
  }
  return c;
}
export function buildArt() {
  // 存档水晶（16×16 → 3x = 48×48），只画一次
  try {
    const c = document.createElement('canvas');
    drawSavePoint(c, 3);
    gfx.crystal = c;
  } catch (err) {
    gfx.crystal = null;
  }
  // 飞船（P4-4e：unit-art 32×32 → 2x = 64×64，占 1 格、脚底对齐）
  try {
    const c = document.createElement('canvas');
    drawShip(c, 3);                      // 占 2×2 格 = 96×96（32 单位图 ×3）
    gfx.ship = c;
  } catch (err) {
    gfx.ship = null;
  }
  // Boss（P4-4e：unit-art 32×32 → 3x = 96×96，画成 2×2 格、脚底居中；逻辑仍占 1 格）
  gfx.bossArt = new Map();
  // 铺子（32×32 → 3x = 96×96，覆盖 2×2 格）
  gfx.shopArt = new Map();
  // NPC 机甲（每种 sprite 预渲染一次）
  gfx.npcArt = new Map();
  try {
    const c = document.createElement('canvas');
    drawNpc(c, 'farmer', 3);
    gfx.npcDefault = c;
  } catch (err) {
    gfx.npcDefault = null;
  }
  try {
    gfx.crystal = artCanvas(CRYSTAL48, CRYSTAL_PALETTE48, null);
  } catch (err) { gfx.crystal = null; }
  gfx.shopArt = new Map();
  Object.keys(SHOP48).forEach((id) => {
    gfx.shopArt.set(id, artCanvas(SHOP48[id], SHOP_PALETTE48, null));
  });
  gfx.tiles.clear();
  // 伪3D 瓦片（tiles3d 程序化绘制）——art48 仅作兜底
  const T3_KEYS = ['.', ',', '=', '~', 'F', 'R', 'd', 'T', 'K', 's', '#', 'A', 'H', 'W', 'P',
                   'C', 'V', 'L', 'J', 'G', 'M', 'b', 'E', 'f', 'w'];
  T3_KEYS.forEach((ch) => {
    try { gfx.tiles.set(ch, tileCanvas(ch, TILE_SIZE)); } catch (err) { /* 忽略 */ }
  });
  Object.keys(TILES48).forEach((ch) => {
    if (!gfx.tiles.has(ch)) gfx.tiles.set(ch, artCanvas(TILES48[ch], TILE_PALETTE, null));
  });
  gfx.hero.clear();
  ['down', 'left', 'right', 'up'].forEach((dir) => {
    gfx.hero.set(dir, [0, 1].map((f) => artCanvas(HERO48[dir + '-' + f], HERO48_PALETTE, null)));
  });
  // 主角精灵图（用户素材 256×224，32×32 × 4帧 × 4方向）。加载成功后替换上面占位。
  gfx.heroReady = false;
  gfx.heroImg = null;
  if (typeof Image !== 'undefined') {
    gfx.heroImg = new Image();
    gfx.heroImg.onload = function () { buildHeroFromSheet(); };
    gfx.heroImg.onerror = function () { /* 失败则继续用 HERO48 占位 */ };
    gfx.heroImg.src = 'assets/goshogun_v2.png';
  }
  // NPC / 小怪 / 飞船（48×48，1:1）
  gfx.npcArt.clear();
  Object.keys(NPC48).forEach((id) => {
    gfx.npcArt.set(id, artCanvas(NPC48[id], NPC48_PALETTE, null));
  });
  gfx.monsterArt = new Map();
  Object.keys(MONSTER48).forEach((id) => {
    gfx.monsterArt.set(id, artCanvas(MONSTER48[id], PAL48, null));
  });
  if (!gfx.ship) {                      // P4-6 修复：新 ship.js（unit-art 64×64）失败时才回退旧 48×48
    try {
      gfx.ship = artCanvas(SHIP48, SHIP48_PALETTE, null);
    } catch (err) {
      gfx.ship = null;
    }
  }
}
export function applySize(view) {
  gfx.scale = RENDER_SCALE;
  if (!canvas) return;
  // P41-8：view = app/viewport.js 按屏幕比例算好的视口 { pxW, pxH }；不给 → 默认 25×14（1200×672）
  const pxW = view && view.pxW > 0 ? view.pxW : SUB_COLS * TILE_SIZE;
  const pxH = view && view.pxH > 0 ? view.pxH : SUB_ROWS * TILE_SIZE;
  canvas.width = Math.round(pxW * RENDER_SCALE);
  canvas.height = Math.round(pxH * RENDER_SCALE);
  if (canvas.style && canvas.style.setProperty) { canvas.style.setProperty('--cw', String(canvas.width)); canvas.style.setProperty('--ch', String(canvas.height)); }   // CSS 的 aspect-ratio / width 公式用
  // 不写行内宽高：显示尺寸由 CSS 决定，避免把 3x 又压回 1x
  canvas.style.removeProperty('width');
  canvas.style.removeProperty('height');
  if (ctx) ctx.imageSmoothingEnabled = false;
}
// 屏幕 CSS 像素 → 画布属性像素 的倍率（rect 可能被 CSS 缩放）
export function cssScale(rect) {
  if (!rect || !rect.width || !canvas || !canvas.width) return 1;
  return rect.width / canvas.width;
}
function drawTile(ch, x, y) {
  const img = gfx.tiles.get(ch);
  if (!img) return;
  const s = gfx.scale;
  ctx.drawImage(img, x * TILE_SIZE * s, y * TILE_SIZE * s, TILE_SIZE * s, TILE_SIZE * s);
}
// 用户精灵图 → gfx.hero：4方向 × 4帧（32×32）
// 布局：down y=32 / up y=64 / left y=96 / right y=128，每帧 x = f*32
function buildHeroFromSheet() {
  if (!gfx.heroImg || !gfx.heroImg.width) return;
  const ROW = { down: 32, up: 64, left: 96, right: 128 };
  Object.keys(ROW).forEach((dir) => {
    const arr = [];
    for (let f = 0; f < 4; f += 1) {
      const c = document.createElement('canvas');
      c.width = 32; c.height = 32;
      const g = c.getContext('2d');
      g.imageSmoothingEnabled = false;
      g.drawImage(gfx.heroImg, f * 32, ROW[dir], 32, 32, 0, 0, 32, 32);
      arr.push(c);
    }
    gfx.hero.set(dir, arr);
  });
  gfx.heroReady = true;
}
function drawHero(now) {
  const hero = SC.hero;
  if (!hero || hero.hidden) return;
  const frames = gfx.hero.get(hero.dir) || gfx.hero.get('down');
  if (!frames) return;
  const frame = hero.frame % frames.length;
  const pos = { x: hero.x, y: hero.y };
  const s = gfx.scale;
  let ox = 0;
  let oy = 0;
  if (SC.fx.shake) {
    ox = Math.sin(now / 18) * 2;
    oy = Math.cos(now / 22) * 1;
  }
  const cell = TILE_SIZE * s;
  const cx = Math.round(pos.x * cell + cell / 2 + ox);
  const bottom = Math.round(pos.y * cell + cell + oy);
  const size = Math.round(HERO_SIZE * s);
  if (gfx.heroReady) {
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.32)';
    ctx.beginPath();
    ctx.ellipse(cx, bottom - Math.round(1 * s), size * 0.42, size * 0.13, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.drawImage(frames[frame],
    cx - Math.round(size / 2), bottom - size,
    size, size);
}
// Boss 标记：紫色方块 + 像素剪影；已击败画成灰色残影
function drawBossMarker(x, y, color, ghost) {
  const s = gfx.scale;
  const px = x * TILE_SIZE * s;
  const py = y * TILE_SIZE * s;
  const u = s;
  ctx.globalAlpha = ghost ? 0.3 : 1;
  ctx.fillStyle = ghost ? '#5a5a66' : (color || '#8e44ad');
  ctx.fillRect(px + 2 * u, py + 4 * u, 12 * u, 10 * u);
  ctx.fillRect(px + 4 * u, py + 1 * u, 8 * u, 4 * u);
  ctx.fillRect(px + 3 * u, py + 2 * u, 1 * u, 3 * u);
  ctx.fillRect(px + 12 * u, py + 2 * u, 1 * u, 3 * u);
  ctx.fillStyle = ghost ? '#20242c' : '#ffcc00';
  ctx.fillRect(px + 5 * u, py + 5 * u, 2 * u, 2 * u);
  ctx.fillRect(px + 9 * u, py + 5 * u, 2 * u, 2 * u);
  ctx.globalAlpha = 1;
}
function visibleCell(x, y) {
  const vp = (SC && SC.cam) || { x: 0, y: 0, cols: SUB_COLS, rows: SUB_ROWS };
  return x >= vp.x - 1 && y >= vp.y - 1 && x <= vp.x + vp.cols && y <= vp.y + vp.rows;
}
// P4-4e：Boss 视觉 2×2 格（96×96）、脚底居中 —— 以逻辑格 (bx,by) 的底边中点为锚：
//   左 = (bx - 0.5) 格、上 = (by - 1) 格、宽高 = 2 格。碰撞 / 可站 / 寻路仍按 1 格（core 不动）
export function bossDrawRect(bx, by, size) {
  const w = size * 2;
  return { x: Math.round((bx - 0.5) * size), y: Math.round((by - 1) * size), w: w, h: w };
}
// 飞船 n×n（n = SHIP_SIZE 64 × 渲染倍率）：占 1 格，水平居中、脚底贴格底
export function shipDrawRect(r, cell, n) {
  const cx = Math.round((r.x0 + r.x1 + 1) / 2 * cell);
  const bottom = Math.round((r.y1 + 1) * cell);
  return { x: cx - Math.round(n / 2), y: bottom - n, w: n, h: n };
}
// Boss 单位图（预渲染 96×96，地图上画成 2×2 格）
function bossCanvas(sprite) {
  if (!gfx.bossArt) return null;
  if (gfx.bossArt.has(sprite)) return gfx.bossArt.get(sprite);
  let cv = null;
  try {
    cv = document.createElement('canvas');
    if (drawBoss(cv, sprite, 3) === false) cv = null;          // 3 × 32 = BOSS_SIZE 96
  } catch (err) {
    cv = null;
  }
  gfx.bossArt.set(sprite, cv);
  return cv;
}
function drawBosses() {
  const s = gfx.scale;
  const size = TILE_SIZE * s;
  for (const boss of ofKind('boss')) {
    if (!visibleCell(boss.x, boss.y)) continue;
    const beaten = boss.state === 'beaten';
    const cv = bossCanvas(boss.sprite);
    if (!cv) {
      drawBossMarker(boss.x, boss.y, boss.color, beaten);
      continue;
    }
    paintBossAt(boss, cv, size, beaten);
  }
}
function paintBossAt(boss, cv, size, beaten) {
  const r = bossDrawRect(boss.x, boss.y, size);
  ctx.globalAlpha = beaten ? 0.4 : 1;
  ctx.drawImage(cv, r.x, r.y, r.w, r.h);
  if (beaten) {
    ctx.fillStyle = 'rgba(120, 130, 140, 0.55)';
    ctx.fillRect(boss.x * size, boss.y * size, size, size);
  }
  ctx.globalAlpha = 1;
}
// Boss 房间：半透明深色地板
function drawRoomFloors() {
  const s = gfx.scale;
  for (const r of SC.rooms) {
    const w = (r.x1 - r.x0 + 1) * TILE_SIZE * s;
    const h = (r.y1 - r.y0 + 1) * TILE_SIZE * s;
    if (!visibleCell(r.x0, r.y0) && !visibleCell(r.x1, r.y1)) continue;
    ctx.fillStyle = 'rgba(20, 8, 34, 0.45)';
    ctx.fillRect(r.x0 * TILE_SIZE * s, r.y0 * TILE_SIZE * s, w, h);
  }
}
// 飞船：64×64 占 1 格、脚底对齐（瓦片之上、角色之下）
function drawShipSprite() {
  if (!gfx.ship) return;
  const s = gfx.scale;
  const p = ofKind('save').filter(function (x) { return x.sprite === 'ship'; })[0];
  if (!p) return;
  // 1211 第四部分 ①：演出 shipDrop —— fly = { hidden } 或 { ox, oy, gx, gy, wx }（格偏移：当前 / 落点；wx = 左右摆动像素）
  const fly = p.fly || null;
  if (fly && fly.hidden) return;
  const r0 = p.rect;
  const shift = function (dx, dy) { return { x0: r0.x0 + dx, y0: r0.y0 + dy, x1: r0.x1 + dx, y1: r0.y1 + dy }; };
  const r = fly ? shift(fly.ox || 0, fly.oy || 0) : r0;
  const ground = fly ? shift(fly.gx || 0, fly.gy || 0) : r0;
  if (!visibleCell(Math.round(ground.x0), Math.round(ground.y0)) && !visibleCell(Math.round(ground.x1), Math.round(ground.y1))) return;
  const d = shipDrawRect(r, TILE_SIZE * s, Math.round(gfx.ship.width * s));   // 画布本身 = SHIP_SIZE 64（drawShip ×2）
  if (fly && fly.wx) d.x += Math.round(fly.wx * s);
  const dg = fly ? shipDrawRect(ground, TILE_SIZE * s, d.w) : d;
  // 离地越高，投影越小越淡（落地 = 原来的大小 / 0.35）
  const lift = fly ? Math.max(0, (fly.gy || 0) - (fly.oy || 0)) : 0;
  const shadowK = 1 / (1 + lift * 0.18);
  // 脚底投影（与 NPC/主角同一做法：椭圆压暗，不占格）
  if (typeof ctx.beginPath === 'function' && typeof ctx.ellipse === 'function') {
    ctx.save();
    ctx.globalAlpha = 0.35 * shadowK;
    ctx.fillStyle = '#000';
    ctx.beginPath();
    ctx.ellipse(dg.x + dg.w / 2, dg.y + dg.h - Math.round(3 * s), Math.round(dg.w * 0.34 * shadowK), Math.round(3.2 * s * shadowK), 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  } else if (typeof ctx.fillRect === 'function') {
    ctx.save();
    ctx.globalAlpha = 0.3;
    ctx.fillStyle = '#000';
    ctx.fillRect(d.x + Math.round(d.w * 0.16), d.y + d.h - Math.round(3 * s), Math.round(d.w * 0.68), Math.round(3 * s));
    ctx.restore();
  }
  ctx.drawImage(gfx.ship, d.x, d.y, d.w, d.h);
}
// 存档点水晶：画在格子中央；玩家踩在同一格时半透明（X-14 后快照不再给水晶，这里自然不画）
function drawSavePoints(now) {
  if (!gfx.crystal) return;
  const s = gfx.scale;
  const size = TILE_SIZE * s;
  for (const p of ofKind('save')) {
    if (p.sprite === 'ship') continue;                 // 飞船单独画
    const r = p.rect;
    if (!visibleCell(r.x0, r.y0)) continue;
    const onIt = p.state === 'occupied';
    ctx.globalAlpha = onIt ? 0.45 : 1;
    ctx.drawImage(gfx.crystal, r.x0 * size, r.y0 * size, size, size);
    ctx.globalAlpha = 1;
  }
}
// 铺子：按 rect 画 2×2，上方写店名（描边保证可读）
function drawLabel(text, x, y, sizePx, color, align) {
  if (!ctx || typeof ctx.fillText !== 'function' || typeof ctx.strokeText !== 'function') return;
  ctx.font = '700 ' + sizePx + 'px "Hiragino Sans", "Noto Sans CJK JP", "Noto Sans CJK SC", system-ui, sans-serif';
  ctx.textAlign = align || 'left';
  ctx.textBaseline = 'bottom';
  ctx.lineWidth = 3;                                  // P16a：1px 深色描边（3x 视觉最清晰）
  ctx.strokeStyle = 'rgba(8, 11, 16, 0.95)';
  ctx.strokeText(text, x, y);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}
function kanaShopTile() {
  const c = document.createElement('canvas');
  c.width = TILE_SIZE;
  c.height = TILE_SIZE;
  const g = c.getContext('2d');
  if (!g) return null;
  g.fillStyle = '#241a38';
  g.fillRect(0, 0, TILE_SIZE, TILE_SIZE);
  g.fillStyle = '#3b2a5c';
  g.fillRect(4, 8, TILE_SIZE - 8, TILE_SIZE - 12);
  g.fillStyle = '#b48cff';
  g.fillRect(10, 16, TILE_SIZE - 20, 3);
  g.fillRect(10, 24, TILE_SIZE - 26, 3);
  g.fillStyle = '#f0e6ff';
  g.fillRect(TILE_SIZE / 2 - 6, TILE_SIZE - 16, 12, 12);
  return c;
}
function shopCanvas(id) {
  if (gfx.shopArt && gfx.shopArt.has(id)) return gfx.shopArt.get(id);
  if (!gfx.shopArt) return null;
  if (gfx.shopArt.has(id)) return gfx.shopArt.get(id);
  let cv = null;
  try {
    cv = document.createElement('canvas');
    drawShop(cv, id, 3);
  } catch (err) {
    cv = null;
  }
  gfx.shopArt.set(id, cv);
  return cv;
}
function drawShops() {
  const s = gfx.scale;
  for (const shop of ofKind('shop')) {
    const r = shop.rect;
    const isMerchant = (shop.id === 'shop-merchant');   // sprite 字段是 null，按 id 判断
    if (isMerchant) {          // 黑市由 (6,40) 那栋大房子表达，店名贴在大楼顶部
      drawLabel(shop.name, (6 + 3.5) * TILE_SIZE * s, 40 * TILE_SIZE * s - 6, 15, '#ffffff', 'center');
      continue;
    }
    if (!visibleCell(r.x0, r.y0) && !visibleCell(r.x1, r.y1)) continue;
    const cv = shopCanvas(shop.sprite);
    if (cv) {
      // P6b：铺子改占 1 格，48×48 1:1
      ctx.drawImage(cv, r.x0 * TILE_SIZE * s, r.y0 * TILE_SIZE * s, TILE_SIZE * s, TILE_SIZE * s);
    }
    // P16a：店名放大到 15px 加粗 + 描边，居中在铺子正上方（不压图）
    drawLabel(shop.name, r.x0 * TILE_SIZE * s + (TILE_SIZE * s) / 2,
      r.y0 * TILE_SIZE * s - 5, 15, '#ffffff', 'center');
  }
}
// 训练室：飞船上方的小标记
function drawTrainer(now) {
  const t = ofKind('trainer')[0];
  if (!t || !gfx.crystal) return;
  if (!visibleCell(t.x, t.y)) return;
  const s = gfx.scale;
  const size = TILE_SIZE * s;
  ctx.globalAlpha = 0.85;
  ctx.drawImage(gfx.crystal, t.x * size, t.y * size, size, size);
  ctx.globalAlpha = 1;
  drawLabel(t.name, t.x * size, t.y * size - 3 * s, 4 * s, '#9ff6ec');
}
// NPC：按 sprite 画机甲（npc.js 预渲染，缺 sprite 用默认图）
function npcCanvas(sprite) {
  if (!gfx.npcArt) return null;
  if (gfx.npcArt.has(sprite)) return gfx.npcArt.get(sprite);
  let cv = null;
  try {
    cv = document.createElement('canvas');
    drawNpc(cv, sprite, 3);
  } catch (err) {
    cv = null;
  }
  if (!cv) cv = gfx.npcDefault;
  gfx.npcArt.set(sprite, cv);
  return cv;
}
function drawNpcs() {
  const s = gfx.scale;
  const size = TILE_SIZE * s;
  for (const npc of ofKind('npc')) {
    if (npc.fromObject) continue;                       // P4-4：主图 NPC 在对象层里画
    if (!visibleCell(npc.x, npc.y)) continue;
    const cv = npcCanvas(npc.sprite);
    if (!cv) continue;
    ctx.drawImage(cv, npc.x * size, npc.y * size, size, size);
  }
}
/* ---------- P4-4：对象层（objects3d 多格对象整体绘制） ----------
   挂点：瓦片之后、主角之前。对象 / NPC / Boss / 铺子 / 主角按「脚底 y」统一排序（同 y：对象先画，角色压在上面）。
   只在快照带对象时走这里；旧图（objects 为空）完全保持原来的绘制顺序。 */
export const NPC_FRAME_MS = 400;                        // NPC 原地踏步帧（同 mapdemo3d）
function objectVisible(o) {
  const vp = SC.cam;
  return !(o.x + o.w < vp.x - 1 || o.x > vp.x + vp.cols + 1 || o.y + o.h < vp.y - 1 || o.y > vp.y + vp.rows + 1);
}
// 返回本帧要画的层（导出给 selftest：166 个对象都应能进清单）
export function objectLayers(scene, all) {
  const out = [];
  const list = scene && scene.map && Array.isArray(scene.map.objects) ? scene.map.objects : [];
  for (const o of list) {
    if (!all && !objectVisible(o)) continue;
    out.push({ y: o.y + o.h, order: 0, obj: o });
  }
  return out;
}
// 1211 第四部分 ②：NPC 朝向归一化。npc-art 只有 down / up / side 三张，side 画的是朝右；
//   left / right / side → side（left 水平翻转），up / back → up，其余（含非法值）→ down
export function normDir(d) {
  if (d === 'left' || d === 'right' || d === 'side') return 'side';
  if (d === 'up' || d === 'back') return 'up';
  return 'down';
}
export function npcFacing(d) { return { art: normDir(d), flip: d === 'left' }; }
// 画一张对象图；flip = 水平翻转（以图的竖中线为轴）
export function blitFlip(g, cv, x, y, flip) {
  if (!flip) { g.drawImage(cv, x, y); return; }
  g.save();
  g.translate(x + cv.width, y);
  g.scale(-1, 1);
  g.drawImage(cv, 0, 0);
  g.restore();
}

function drawObject(o, now) {
  const cell = TILE_SIZE * gfx.scale;
  // 黑市：shop 图放大替换原 machiya，保持透明底（不铺底色）
  if (o.type === 'machiya' && o.x === 6 && o.y === 40) {
    const sc = shopCanvas('shop-merchant');
    if (sc) {
      const px = Math.round(o.x * cell), py = Math.round(o.y * cell);
      const pw = o.w * cell, ph = o.h * cell;
      const size = Math.min(pw, ph);                    // 等比
      const dx = Math.round(px + (pw - size) / 2);      // 水平居中
      const dy = Math.round(py + (ph - size));          // 底边对齐
      ctx.drawImage(sc, dx, dy, size, size);
      // 门楣写字：招牌在源图 x=14~33 / y=21~25（48×48），按比例换算到屏幕
      const sx = dx + size * (24 / 48);
      const sy = dy + size * (24.8 / 48);
      drawLabel('闇市', sx, sy, Math.max(9, size * 0.052), '#f0d264', 'center');
    }
    return;
  }
  // P18-0：门通往室内店铺（T1 道具屋）的那栋 machiya —— 和黑市同一种做法：shop-lanky 放大替换 + 门楣写「道具屋」
  const shopIn = shopBuildingOf(o);
  if (shopIn && drawShopBuilding(o, shopIn, cell)) return;
  // P12-4：带 sprite 的小屋（hut3 医療屋 = shop-scribe）—— 和黑市同一种做法：立绘放大到整栋房子替换原 machiya
  const host = hutOfBuilding(o);
  if (host && drawHutBuilding(o, host, cell)) return;
  const isNpc = o.type.indexOf('npc_') === 0;
  const st = isNpc ? Math.floor(now / NPC_FRAME_MS) % 4 : 0;
  let cv = null;
  const face = npcFacing(isNpc ? o.dir : 'down');      // P5-1：演出可设 NPC 朝向；1211：left 用 side 翻转
  try { cv = objectCanvas(o.type, o.w, o.h, cell, st, face.art); } catch (err) { cv = null; }
  if (cv) blitFlip(ctx, cv, Math.round(o.x * cell), Math.round(o.y * cell), face.flip);
}
function drawSortedWorld(now) {
  const layers = objectLayers(SC, false);
  const s = gfx.scale;
  const size = TILE_SIZE * s;
  for (const e of SC.entities) {
    if (e.kind === 'shop' || e.kind === 'boss' || e.kind === 'stampMob' || e.kind === 'stele' || (e.kind === 'npc' && !e.fromObject) || (e.kind === 'hut' && e.sprite)) {
      layers.push({ y: e.y + 1, order: 1, ent: e });
    }
  }
  if (SC.hero) layers.push({ y: SC.hero.y + 1, order: 2, hero: true });
  layers.sort(function (a, b) { return a.y - b.y || a.order - b.order; });
  for (const l of layers) {
    if (l.obj) { drawObject(l.obj, now); drawRestoreOn(l.obj, now); continue; }
    if (l.hero) { drawHero(now); continue; }
    const e = l.ent;
    if (!visibleCell(e.x, e.y)) continue;
    if (e.kind === 'shop') { if (e.id === 'shop-merchant') continue; drawOneShop(e); }
    else if (e.kind === 'hut') drawOneHut(e);
    else if (e.kind === 'boss') drawOneBoss(e, size);
    else if (e.kind === 'stampMob') drawStampMob(e, size, now);
    else if (e.kind === 'stele') drawStele(e, size);
    else { const cv = npcCanvas(e.sprite); if (cv) ctx.drawImage(cv, e.x * size, e.y * size, size, size); }
  }
}
function drawOneShop(shop) {
  const s = gfx.scale;
  const r = shop.rect;
  const cv = shopCanvas(shop.sprite);
  if (cv) ctx.drawImage(cv, r.x0 * TILE_SIZE * s, r.y0 * TILE_SIZE * s, TILE_SIZE * s, TILE_SIZE * s);
  drawLabel(shop.name, r.x0 * TILE_SIZE * s + (TILE_SIZE * s) / 2, r.y0 * TILE_SIZE * s - 5, 15, '#ffffff', 'center');
}
// P18-0：室内店铺的门 → 房子立绘 + 门楣字（门的目标图 id → 立绘 / 店名）
export const INTERIOR_SHOP_ART = { T1: { sprite: 'shop-lanky', label: '道具屋' } };
export function shopBuildingOf(o) {
  if (!o || o.type !== 'machiya' || !SC || !Array.isArray(SC.doors)) return null;
  for (const d of SC.doors) {
    const a = INTERIOR_SHOP_ART[d.to];
    if (a && d.x >= o.x && d.x < o.x + o.w && d.y >= o.y && d.y < o.y + o.h) return a;
  }
  return null;
}
function drawShopBuilding(o, a, cell) {
  const sc = shopCanvas(a.sprite);
  if (!sc) return false;
  const px = Math.round(o.x * cell), py = Math.round(o.y * cell);
  const pw = o.w * cell, ph = o.h * cell;
  const size = Math.min(pw, ph);
  const dx = Math.round(px + (pw - size) / 2);
  const dy = Math.round(py + (ph - size));
  ctx.drawImage(sc, dx, dy, size, size);
  drawLabel(a.label, dx + size * (24 / 48), dy + size * (24.8 / 48), Math.max(9, size * 0.052), '#f0d264', 'center');   // 门楣位置同黑市（源图 48×48 的招牌行）
  return true;
}
// P12-4（12-14 用户：「医务室立绘没有放大、没有替换」）：小屋的门格落在哪栋 machiya 里，那栋就是它的房子
export function hutOfBuilding(o) {
  if (!o || o.type !== 'machiya' || !SC) return null;
  for (const h of ofKind('hut')) {
    if (h.sprite && h.x >= o.x && h.x < o.x + o.w && h.y >= o.y && h.y < o.y + o.h) return h;
  }
  return null;
}
// 立绘按整栋房子画：等比、取 min(宽, 高) 的正方形、水平居中、底边对齐（与黑市 (6,40) 同一套算法）；名字贴在房顶正上方
//   只换画面：碰撞仍是 machiya 的格子，门格照样能站
function drawHutBuilding(o, hut, cell) {
  const sc = shopCanvas(hut.sprite);
  if (!sc) return false;
  const px = Math.round(o.x * cell), py = Math.round(o.y * cell);
  const pw = o.w * cell, ph = o.h * cell;
  const size = Math.min(pw, ph);
  const dx = Math.round(px + (pw - size) / 2);
  const dy = Math.round(py + (ph - size));
  ctx.drawImage(sc, dx, dy, size, size);
  // 2026-12-16 用户：名牌放在门楣（和黑市 / 道具屋同一个坐标）
  if (hut.name) drawLabel(hut.name, dx + size * (24 / 48), dy + size * (24.8 / 48), Math.max(9, size * 0.052), '#f0d264', 'center');
  return true;
}
// 12-14 裁决 3：带 sprite 的小屋（hut3 医療屋）—— 门口那一格画铺子立绘（shop-art，与铺子同一套 1 格画法），名字贴在正上方
//   排序时 y = 门格 + 1，与小屋所在的 machiya 对象脚底同一行、order 1 → 画在房子之后，不被房子压住
//   P12-4：门格落在某栋 machiya 里 → 整栋已由 drawHutBuilding 放大替换，这里不再画 1 格小图；只有找不到房子（无对象层的图）才退回 1 格画法
function drawOneHut(hut) {
  if (hutHosted(hut)) return;
  const size = TILE_SIZE * gfx.scale;
  const cv = shopCanvas(hut.sprite);
  if (cv) ctx.drawImage(cv, hut.x * size, hut.y * size, size, size);
  if (hut.name) drawLabel(hut.name, hut.x * size + size / 2, hut.y * size - 5, 15, '#ffffff', 'center');
}
function hutHosted(hut) {
  const objs = SC && SC.map && Array.isArray(SC.map.objects) ? SC.map.objects : [];
  return objs.some(function (o) { return o.type === 'machiya' && hutOfBuilding(o) === hut; });
}
// P6 P4b：已解锁的守节小怪 —— 小怪图 + 呼吸（上下 1 像素级起伏）+ 每 2.4 秒转一次身；头上名字
function drawStampMob(e, size, now) {
  const cv = gfx.monsterArt && (gfx.monsterArt.get(e.sprite) || gfx.monsterArt.get('zako'));
  const x = e.x * size, y = e.y * size;
  const seed = (e.x * 7 + e.y * 13) * 97;                       // 各只错开节奏
  const bob = Math.round(Math.sin((now + seed) / 420) * size * 0.04);
  const flip = Math.floor((now + seed) / 2400) % 2 === 1 && typeof ctx.scale === 'function';   // 同 drawLabel：缺 API 的画布（自测桩）就不转身
  ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';                         // 脚下投影
  ctx.fillRect(x + size * 0.2, y + size * 0.86, size * 0.6, size * 0.1);
  if (cv && !flip) ctx.drawImage(cv, x, y + bob, size, size);
  else if (cv) {
    ctx.save();
    ctx.translate(x + size, y + bob);
    ctx.scale(-1, 1);
    ctx.drawImage(cv, 0, 0, size, size);
    ctx.restore();
  }
  if (e.name) drawLabel(e.name, x + size / 2, y - 4, 12, '#ffd45e', 'center');
}
// P6 P4b：未解锁 → 灰石碑（光源左上：左上亮、右下暗、脚下投影），不写名字
function drawStele(e, size) {
  const x = e.x * size, y = e.y * size, u = size / 16;
  ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
  ctx.fillRect(x + 3 * u, y + 14 * u, 12 * u, 2 * u);
  ctx.fillStyle = '#2a2d33'; ctx.fillRect(x + 3 * u, y + 2 * u, 10 * u, 13 * u);           // 轮廓
  ctx.fillStyle = '#6b7079'; ctx.fillRect(x + 4 * u, y + 3 * u, 8 * u, 11 * u);            // 中间调
  ctx.fillStyle = '#8d929b'; ctx.fillRect(x + 4 * u, y + 3 * u, 8 * u, 2 * u);             // 顶面受光
  ctx.fillRect(x + 4 * u, y + 3 * u, 2 * u, 11 * u);                                         // 左侧受光
  ctx.fillStyle = '#4a4e56'; ctx.fillRect(x + 10 * u, y + 5 * u, 2 * u, 9 * u);             // 右侧背光
  ctx.fillStyle = '#3a3e45';                                                                   // 刻痕
  ctx.fillRect(x + 6 * u, y + 6 * u, 4 * u, u); ctx.fillRect(x + 6 * u, y + 8 * u, 3 * u, u); ctx.fillRect(x + 6 * u, y + 10 * u, 4 * u, u);
  ctx.fillStyle = '#2a2d33'; ctx.fillRect(x + 2 * u, y + 14 * u, 12 * u, 2 * u);            // 底座
}
function drawOneBoss(boss, size) {
  const beaten = boss.state === 'beaten';
  const cv = bossCanvas(boss.sprite);
  if (!cv) { drawBossMarker(boss.x, boss.y, boss.color, beaten); return; }
  paintBossAt(boss, cv, size, beaten);
}

function ofKind(kind) {
  return SC.entities.filter(function (e) { return e.kind === kind; });
}

/* ---------- P11-4.3：村子变亮（数据 L1.json villageRestore；强度由 core/village-restore 算好放在 scene.restore） ----------
   两段画：
   ① 贴着对象画（drawSortedWorld 里每个对象画完紧接着画）—— 灯笼光 / 稻田褪灰转绿 / 黑市招牌暗→亮；
      这样仍在对象层的 y 排序里：主角 / NPC 站在前面时照样压住它们（= 对象之后、实体之前）
   ② 空中效果（整层对象 + 实体画完之后）—— 樱花瓣 / NPC 头上「…」气泡 / 出村黑雾
   只用 fillRect / fillText / globalAlpha（自测画布桩也有），不依赖渐变 API */
function restoreOf(kind) {
  const list = SC && Array.isArray(SC.restore) ? SC.restore : [];
  for (const r of list) if (r.kind === kind) return r;
  return null;
}
function rectHas(r, o) { return o.x === r.x && o.y === r.y && o.w === r.w && o.h === r.h; }
function fillA(color, a, x, y, w, h) {
  if (a <= 0.003) return;
  const g0 = ctx.globalAlpha;
  ctx.globalAlpha = g0 * Math.min(1, a);
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
  ctx.globalAlpha = g0;
}
const RESTORE_ON = { lantern: 'lantern', paddy: 'paddy', machiya: 'shop_light' };
function drawRestoreOn(o, now) {
  const kind = RESTORE_ON[o.type];
  if (!kind || !ctx) return;
  const r = restoreOf(kind);
  if (!r || !r.rects.some(function (q) { return rectHas(q, o); })) return;
  const cell = TILE_SIZE * gfx.scale;
  const x = o.x * cell, y = o.y * cell, w = o.w * cell, h = o.h * cell;
  const lv = r.level;
  if (kind === 'lantern') {
    // 灯笼：火袋（上半格）亮起 + 三圈由内到外的暖光，带轻微闪烁
    if (lv <= 0) return;
    const fl = 0.85 + 0.15 * Math.sin(now / 170 + o.x);
    const cx = x + w / 2, cy = y + cell * 0.45;
    for (const [rad, a] of [[1.6, 0.10], [1.0, 0.16], [0.55, 0.28]]) {
      const s = cell * rad;
      fillA('#ffcf6a', lv * a * fl, Math.round(cx - s), Math.round(cy - s), Math.round(s * 2), Math.round(s * 2));
    }
    fillA('#fff1b8', lv * 0.75 * fl, Math.round(cx - cell * 0.16), Math.round(cy - cell * 0.18), Math.round(cell * 0.32), Math.round(cell * 0.36));
  } else if (kind === 'paddy') {
    // 稻田：没复原 = 一层枯灰；复原 = 灰退掉 + 一层新绿 + 一排排秧苗点
    fillA('#7d7564', (1 - lv) * 0.55, x, y, w, h);
    fillA('#4fd16a', lv * 0.28, x, y, w, h);
    if (lv > 0) {
      const d = Math.max(2, Math.round(cell / 12));
      for (let yy = y + cell * 0.35; yy < y + h - d; yy += cell * 0.5) {
        for (let xx = x + cell * 0.25; xx < x + w - d; xx += cell * 0.5) fillA('#9cf08a', lv * 0.9, Math.round(xx), Math.round(yy), d, d * 2);
      }
    }
  } else {
    // 黑市：没复原 = 招牌牌面压暗（灯灭）；复原 = 招牌一带亮起（招牌位置同 drawObject 的「闇市」字：图宽 1/2、高 0.52 处）
    //   只盖招牌那一小块：黑市图是透明底，压暗整个对象矩形会连周围草地一起变黑
    const size = Math.min(w, h);
    const dx = x + (w - size) / 2, dy = y + (h - size);
    const sx = dx + size * 0.5, sy = dy + size * (24.8 / 48);
    fillA('#05060c', (1 - lv) * 0.7, Math.round(sx - size * 0.2), Math.round(sy - size * 0.045), Math.round(size * 0.4), Math.round(size * 0.09));
    const fl = 0.85 + 0.15 * Math.sin(now / 140);
    fillA('#ffd860', lv * 0.30 * fl, Math.round(sx - size * 0.26), Math.round(sy - size * 0.07), Math.round(size * 0.52), Math.round(size * 0.14));
    fillA('#ffd860', lv * 0.12 * fl, Math.round(sx - size * 0.36), Math.round(sy - size * 0.14), Math.round(size * 0.72), Math.round(size * 0.28));
  }
}
// P42-1：黑雾浓度 —— 全图底雾 / 出口最浓 / 出口影响半径（格）。用户看效果再调
const FOG_BASE = 0.5;
const FOG_PEAK = 0.95;
const FOG_NEAR = 14;
function drawRestoreAir(now) {
  if (!ctx || !SC || !Array.isArray(SC.restore) || !SC.restore.length) return;
  const cell = TILE_SIZE * gfx.scale;
  const sak = restoreOf('sakura');
  if (sak && sak.petals) {
    const p = Math.max(2, Math.round(cell / 9));
    for (const pt of sak.petals) {
      if (!visibleCell(Math.floor(pt.x), Math.floor(pt.y))) continue;
      const px = Math.round(pt.x * cell), py = Math.round(pt.y * cell);
      const wide = Math.abs(Math.cos(pt.rot)) > 0.5;                // 翻转：横 / 竖两种形状
      fillA('#ffc2d6', pt.alpha, px, py, wide ? p * 2 : p, wide ? p : p * 2);
      fillA('#ff8fb2', pt.alpha * 0.8, px, py, p, p);
    }
  }
  const talk = restoreOf('npc_talk');
  if (talk && talk.level > 0 && talk.rects[0]) {
    // 村民头上的「…」气泡（上下轻浮）
    const q = talk.rects[0];
    const bw = Math.round(cell * 0.9), bh = Math.round(cell * 0.5);
    const bob = Math.round(Math.sin(now / 320) * cell * 0.05);
    const bx = Math.round(q.x * cell + (q.w * cell - bw) / 2), by = Math.round(q.y * cell - bh - cell * 0.1 + bob);
    fillA('#0b0e14', talk.level * 0.9, bx - 2, by - 2, bw + 4, bh + 4);
    fillA('#ffffff', talk.level, bx, by, bw, bh);
    fillA('#ffffff', talk.level, bx + Math.round(bw * 0.2), by + bh, Math.round(cell * 0.12), Math.round(cell * 0.12));
    const d = Math.max(2, Math.round(cell / 12));
    for (let i = 0; i < 3; i += 1) fillA('#1a1d26', talk.level, Math.round(bx + bw * (0.27 + i * 0.23) - d / 2), Math.round(by + bh / 2 - d / 2), d, d);
  }
  const fog = restoreOf('fog_clear');
  if (fog && fog.level < 1) {
    // 出村黑雾：强度 100% → 0%（level 0 → 1）；半格一块、带缓慢起伏
    // P42-1 改（用户 12-21「黑雾一直只在洞口，村子里没有」）：
    //   原：rect = 出口往回 12×9 一片，浓度 0.95 × hx（越靠出口越浓）× vy（上下渐淡）× wave → 村子一格雾都没有
    //   新：rect = 整张图（core/village-restore）；浓度 = 底雾 FOG_BASE（村子 / 野外都有，人和房子还看得清）
    //       + 靠近出口 at（FOG_NEAR 格内）平滑加到 FOG_PEAK（洞口照旧最浓）× wave；循环先裁到视口，每帧 ≈ 视口格数 × 4 块（35×15 → ~2100 块）
    const half = cell / 2;
    const ax = fog.at.x + 0.5, ay = fog.at.y + 0.5;
    const k = 1 - fog.level;
    const vp = (SC && SC.cam) || { x: 0, y: 0, cols: SUB_COLS, rows: SUB_ROWS };
    for (const q of fog.rects) {
      // 整图 192×144 块 → 循环范围先裁到视口（同 visibleCell 的边界），不逐块判
      const y0 = Math.max(q.y, Math.floor(vp.y) - 1), y1 = Math.min(q.y + q.h, Math.ceil(vp.y + vp.rows) + 1);
      const x0 = Math.max(q.x, Math.floor(vp.x) - 1), x1 = Math.min(q.x + q.w, Math.ceil(vp.x + vp.cols) + 1);
      for (let yy = y0 * 2; yy < y1 * 2; yy += 1) {
        for (let xx = x0 * 2; xx < x1 * 2; xx += 1) {
          const d = Math.hypot(xx / 2 + 0.25 - ax, yy / 2 + 0.25 - ay);
          const near = Math.max(0, 1 - d / FOG_NEAR);
          const dens = FOG_BASE + (FOG_PEAK - FOG_BASE) * near * near * (3 - 2 * near);   // smoothstep：出口一带平滑变浓
          const wave = 0.8 + 0.2 * Math.sin(now / 600 + xx * 0.45 + yy * 0.65);
          fillA('#140c1f', k * dens * wave, xx * half, yy * half, half, half);
        }
      }
    }
  }
}

// 只吃 scene 快照（core/scene.js buildScene 的产物，深冻结只读）
// P8 T4：相邻贩卖机的提示 —— 外框轻闪 + 顶上一个键帽（上下轻浮）；A-2 起 NPC / 石碑 / 门也有，键帽写「しらべる」。只用 fillRect / fillText（自测画布桩也有）
function drawHint(now) {
  const h = SC.hint;
  if (!h || !ctx) return;
  const size = TILE_SIZE * gfx.scale;
  const x = h.x * size, y = h.y * size, w = h.w * size;
  // P18-3（用户 12-16：互动物体的黄边图框 → 隐形）：四边呼吸黄框不再画；头顶「しらべる」键帽保留（用户：头顶名牌可有）
  //   原：a = 0.25~0.45 呼吸透明度的 rgba(255,212,94) 四条 fillRect 细框（宽 = size / 16）
  // A-2：键帽写「しらべる」（四个字）→ 横向变宽：宽 = 字数 × 字号 + 边距（画布桩没有 measureText，按字数估）
  const k = Math.round(size * 0.5);                                     // 键帽高
  const label = String(h.key || 'しらべる');
  const fs = Math.max(8, Math.round(k * (label.length > 1 ? 0.5 : 0.7)));
  const kw = Math.max(k, Math.round(label.length * fs + fs * 0.8));
  const bob = Math.round(Math.sin(now / 300) * size * 0.05);
  const kx = Math.round(x + w / 2 - kw / 2), ky = Math.round(y - k - size * 0.15 + bob);
  ctx.fillStyle = 'rgba(8, 11, 16, 0.9)'; ctx.fillRect(kx - 2, ky - 2, kw + 4, k + 4);
  ctx.fillStyle = '#ffd45e'; ctx.fillRect(kx, ky, kw, k);
  ctx.fillStyle = '#c99a2e'; ctx.fillRect(kx, ky + k - Math.max(2, Math.round(k / 6)), kw, Math.max(2, Math.round(k / 6)));   // 键帽下沿背光
  if (typeof ctx.fillText === 'function') {
    ctx.font = '700 ' + fs + 'px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#1a1206';
    ctx.fillText(label, kx + kw / 2, ky + k / 2);
  }
}
// P12-8：先生头顶的「！」—— 金底黑字的小牌子，上下轻浮；视口外不画。只用 fillRect / fillText（自测画布桩也有）
function drawMarks(now) {
  const list = SC && Array.isArray(SC.marks) ? SC.marks : [];
  if (!list.length || !ctx) return;
  const size = TILE_SIZE * gfx.scale;
  for (const m of list) {
    if (!visibleCell(m.x, m.y)) continue;
    const bob = Math.round(Math.sin(now / 240 + m.x) * size * 0.08);
    const w = Math.round(size * 0.42), h = Math.round(size * 0.56);
    const x = Math.round(m.x * size + size / 2 - w / 2), y = Math.round(m.y * size - h - size * 0.2 + bob);
    ctx.fillStyle = 'rgba(8, 11, 16, 0.9)'; ctx.fillRect(x - 2, y - 2, w + 4, h + 4);
    ctx.fillStyle = '#ffd45e'; ctx.fillRect(x, y, w, h);
    if (typeof ctx.fillText === 'function') {
      ctx.font = '900 ' + Math.round(h * 0.8) + 'px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#1a1206';
      ctx.fillText('!', x + w / 2, y + h / 2 + 1);
    }
  }
}
export function render(scene) {
  if (!ctx || !scene || !scene.map) return;
  SC = scene;
  const now = scene.time;
  const s = gfx.scale;
  const cam = scene.cam;   // 已按画布像素取整（点击换算由 app 层用同一个值）
  const camPx = {
    x: Math.round(cam.x * TILE_SIZE * s),
    y: Math.round(cam.y * TILE_SIZE * s)
  };

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.save();
  ctx.translate(-camPx.x, -camPx.y);   // 整个世界平移，主角/瓦片都用世界坐标画

  const x0 = Math.floor(cam.x);
  const y0 = Math.floor(cam.y);
  const x1 = Math.ceil(cam.x + cam.cols);
  const y1 = Math.ceil(cam.y + cam.rows);
  for (let wy = y0; wy <= y1; wy += 1) {
    if (wy < 0 || wy >= scene.map.rows) continue;
    for (let wx = x0; wx <= x1; wx += 1) {
      if (wx < 0 || wx >= scene.map.cols) continue;
      drawTile(scene.map.tiles[wy][wx], wx, wy);
    }
  }
  drawRoomFloors();
  if (scene.map.objects && scene.map.objects.length) {
    // P4-4 对象层挂点：铺子 / NPC / Boss / 主角与 166 个对象一起按脚底 y 排序
    drawSavePoints(now);
    drawTrainer(now);
    drawSortedWorld(now);
    drawRestoreAir(now);   // P11-4.3：花瓣 / 气泡 / 出村黑雾（对象与实体之上）
  } else {
    drawShops();
    for (const h of ofKind('hut')) if (h.sprite && visibleCell(h.x, h.y)) drawOneHut(h);   // 没有对象层的图：小屋立绘同样画
    drawSavePoints(now);
    drawTrainer(now);
    drawNpcs();
    drawBosses();
    drawHero(now);
  }
  // P5-2 P2-1（方案 A）：飞船画在对象层之后 = 永远最上层，不被 (0,37) 树冠压住；飞船格不可走，主角不会被它挡住
  drawShipSprite();
  drawMarks(now);  // P12-8：先生头顶「！」（听过线索还没见到）—— 在对象层之上
  drawHint(now);   // P8 T4：贩卖机相邻 → 轻微高亮 + 「E」气泡（在对象层之上，不被树冠压住）
  ctx.restore();

  if (scene.fx.shake) {
    ctx.strokeStyle = 'rgba(255, 107, 44, 0.55)';
    ctx.lineWidth = s;
    ctx.strokeRect(s, s, canvas.width - 2 * s, canvas.height - 2 * s);
  }
}
