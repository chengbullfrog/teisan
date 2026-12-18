// teisan · view/space（指令单 1211 第五部分）：开场「太空 → 落地」过场的画面 —— 全部程序化，不用图片
//   星海（两层视差、慢速）+ 蓝绿星球（从下方升起、左上受光、1~2px 大气亮边、外圈光晕）+ 飞船（像素放大）+ 橙黄尾焰
//   只管「给定状态画一帧」；时间轴 / 图层 / 跳过在 app/cutscene.js 的 createSpaceLayer
//   规则：view 不 import core。

export const SPACE_PIXEL = 2;          // 太空层按 1/2 分辨率画，再用 CSS pixelated 放大（保持像素风）
export const STAR_COUNT = 72;          // 任务书：60~80 个
export const STAR_SPEED = [2, 3];      // 两层星点每秒移动的屏幕像素（慢，不要像雪花）

// 确定性随机（同一次开场星星位置固定，测试可复现）
export function makeRng(seed) {
  let s = (Number(seed) >>> 0) || 0x9e3779b9;
  return function () {
    s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}

export function makeStars(n, rng) {
  const r = typeof rng === 'function' ? rng : makeRng(7);
  const out = [];
  for (let i = 0; i < (n || STAR_COUNT); i += 1) {
    const layer = r() < 0.6 ? 0 : 1;
    out.push({ x: r(), y: r(), layer: layer, b: layer ? 0.75 + r() * 0.25 : 0.35 + r() * 0.3, tw: r() * Math.PI * 2 });
  }
  return out;
}

function clamp01(v) { return Math.max(0, Math.min(1, v)); }
function lerp(a, b, k) { return a + (b - a) * k; }
function easeOut(k) { return 1 - (1 - k) * (1 - k); }
function easeIn(k) { return k * k; }

// 飞船在镜头 3 里的位置 / 大小（屏幕比例坐标 + 屏幕像素大小）：越飞越近 → 先慢后快地放大
//   size 对 k 单调递增（断言用）
export function shipAt(k, from, to, sizeFrom, sizeTo) {
  const kk = clamp01(k);
  const f = from || { x: 0.72, y: 0.42 }, t = to || { x: 0.5, y: 0.55 };
  const e = easeIn(kk);
  return {
    x: lerp(f.x, t.x, easeOut(kk)),
    y: lerp(f.y, t.y, easeOut(kk)),
    size: lerp(sizeFrom == null ? 6 : sizeFrom, sizeTo == null ? 40 : sizeTo, e)
  };
}

// 星球几何：rise 0→1 从画面下方升起；zoom 0→1 逼近（半径变大、往下沉一点，像在下降）
export function planetAt(w, h, rise, zoom) {
  const r0 = h / 3;
  const r = r0 * (1 + clamp01(zoom) * 1.5);
  const yUp = h * 0.98 + clamp01(zoom) * r0 * 0.9;       // 升起后的圆心
  const yDown = h + r + 4;                               // 完全在画面下面
  return { cx: w * 0.5, cy: lerp(yDown, yUp, easeOut(clamp01(rise))), r: r };
}

function hexRgb(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || ''));
  const n = m ? parseInt(m[1], 16) : 0x4a9ec8;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function rgba(c, a) { return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')'; }
function shade(c, k) { return [Math.round(c[0] * k), Math.round(c[1] * k), Math.round(c[2] * k)]; }

function drawPlanet(g, w, h, v) {
  const p = planetAt(w, h, v.rise, v.zoom);
  if (p.cy - p.r > h + 2) return p;
  const base = hexRgb(v.planet);
  const has = typeof g.createRadialGradient === 'function';
  // 外圈光晕（大气）
  if (has) {
    const halo = g.createRadialGradient(p.cx, p.cy, p.r * 0.96, p.cx, p.cy, p.r * 1.22);
    halo.addColorStop(0, 'rgba(140,220,255,0.45)');
    halo.addColorStop(1, 'rgba(140,220,255,0)');
    g.fillStyle = halo;
    g.beginPath(); g.arc(p.cx, p.cy, p.r * 1.22, 0, Math.PI * 2); g.fill();
  }
  // 星球本体：左上受光（光源统一左上）
  if (has) {
    const body = g.createRadialGradient(p.cx - p.r * 0.45, p.cy - p.r * 0.5, p.r * 0.1, p.cx, p.cy, p.r);
    body.addColorStop(0, rgba(shade(base, 1.35).map(function (x) { return Math.min(255, x); }), 1));
    body.addColorStop(0.55, rgba(base, 1));
    body.addColorStop(1, rgba(shade(base, 0.38), 1));
    g.fillStyle = body;
  } else {
    g.fillStyle = rgba(base, 1);
  }
  g.beginPath(); g.arc(p.cx, p.cy, p.r, 0, Math.PI * 2); g.fill();
  // 大陆斑块（绿）：固定几块，跟着星球缩放
  if (typeof g.save === 'function') {
    g.save();
    g.beginPath(); g.arc(p.cx, p.cy, p.r, 0, Math.PI * 2);
    if (typeof g.clip === 'function') g.clip();
    const land = [[-0.35, -0.25, 0.28, 0.16], [0.1, -0.45, 0.2, 0.1], [0.25, 0.05, 0.32, 0.2], [-0.15, 0.35, 0.22, 0.12], [-0.6, 0.15, 0.16, 0.22]];
    g.fillStyle = 'rgba(92,170,96,0.85)';
    for (const L of land) {
      g.beginPath();
      if (typeof g.ellipse === 'function') g.ellipse(p.cx + L[0] * p.r, p.cy + L[1] * p.r, L[2] * p.r, L[3] * p.r, 0.3, 0, Math.PI * 2);
      g.fill();
    }
    // 背光面压暗
    if (has) {
      const dark = g.createRadialGradient(p.cx - p.r * 0.5, p.cy - p.r * 0.55, p.r * 0.7, p.cx - p.r * 0.2, p.cy - p.r * 0.2, p.r * 1.45);
      dark.addColorStop(0, 'rgba(0,0,0,0)');
      dark.addColorStop(1, 'rgba(0,0,20,0.6)');
      g.fillStyle = dark;
      g.fillRect(p.cx - p.r, p.cy - p.r, p.r * 2, p.r * 2);
    }
    g.restore();
  }
  // 1~2px 大气亮边
  g.strokeStyle = 'rgba(190,240,255,0.9)';
  g.lineWidth = 1;
  g.beginPath(); g.arc(p.cx, p.cy, p.r - 0.5, Math.PI * 0.95, Math.PI * 1.85); g.stroke();
  g.strokeStyle = 'rgba(150,220,255,0.45)';
  g.beginPath(); g.arc(p.cx, p.cy, p.r + 0.5, 0, Math.PI * 2); g.stroke();
  return p;
}

function drawStars(g, w, h, v) {
  const sec = (v.t || 0) / 1000;
  const px = v.pixel || SPACE_PIXEL;
  for (const s of v.stars || []) {
    const speed = STAR_SPEED[s.layer] / px;                  // 屏幕像素 → 本层像素
    let x = (s.x * w - sec * speed) % w;
    if (x < 0) x += w;
    const y = s.y * h;
    const a = s.b * (0.8 + 0.2 * Math.sin(sec * 2 + s.tw));
    g.fillStyle = 'rgba(255,255,255,' + a.toFixed(3) + ')';
    g.fillRect(Math.floor(x), Math.floor(y), s.layer ? 1 : 1, 1);
    if (s.layer && s.b > 0.95) { g.fillRect(Math.floor(x) - 1, Math.floor(y), 3, 1); g.fillRect(Math.floor(x), Math.floor(y) - 1, 1, 3); }
  }
}

// 尾焰：沿运动反方向拖一截，橙→黄，长度随时间抖
function drawFlame(g, sx, sy, size, dir, t) {
  const len = size * (0.9 + 0.35 * Math.abs(Math.sin(t / 45)) + 0.15 * Math.sin(t / 17));
  const ux = -dir.x, uy = -dir.y;
  const steps = Math.max(3, Math.round(len));
  for (let i = 0; i < steps; i += 1) {
    const k = i / steps;
    const r = Math.max(1, size * 0.22 * (1 - k));
    g.fillStyle = k < 0.35 ? 'rgba(255,236,140,' + (1 - k).toFixed(2) + ')' : 'rgba(255,140,50,' + (0.9 - k).toFixed(2) + ')';
    g.fillRect(Math.round(sx + ux * i - r / 2), Math.round(sy + uy * i - r / 2), Math.ceil(r), Math.ceil(r));
  }
}

function drawShipAt(g, w, h, v) {
  const s = v.ship;
  if (!s) return;
  const px = v.pixel || SPACE_PIXEL;
  const size = Math.max(1, s.size / px);
  const x = s.x * w, y = s.y * h;
  const d = v.shipDir || { x: -0.6, y: 0.4 };
  const n = Math.hypot(d.x, d.y) || 1;
  if (v.flame) drawFlame(g, x, y, size, { x: d.x / n, y: d.y / n }, v.t || 0);
  g.imageSmoothingEnabled = false;
  if (v.shipImg && size >= 3) {
    g.drawImage(v.shipImg, Math.round(x - size / 2), Math.round(y - size / 2), Math.round(size), Math.round(size));
  } else {
    // 远处：一个亮点（任务书：约 6×6 px 的小点）
    g.fillStyle = '#e8f4ff';
    g.fillRect(Math.round(x - size / 2), Math.round(y - size / 2), Math.max(1, Math.round(size)), Math.max(1, Math.round(size)));
  }
}

// 画一帧。v = { t, stars, rise, zoom, planet, ship:{x,y,size}|null, shipDir, flame, shipImg, pixel }
export function drawSpace(g, w, h, v) {
  if (!g) return;
  const view = v || {};
  g.fillStyle = '#03040a';
  g.fillRect(0, 0, w, h);
  drawStars(g, w, h, view);
  drawPlanet(g, w, h, view);
  drawShipAt(g, w, h, view);
}
