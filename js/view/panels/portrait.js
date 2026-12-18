// teisan · view/panels/portrait（P4-4：对话立绘绘制，三级回退）
//   ① assets/portraits/<type>.png（talk-portrait.js 负责加载，甜心放图）
//   ② npc-art.js 程序化 drawXxxDialog（talk-portrait.portraitCanvas）
//   ③ 占位剪影（本文件，只在前两级都没有时出现）
// 任一级出错都落到下一级，不抛错、不白屏。PNG 是异步加载：先画 ②，PNG 到了再换成 ①。
import { drawImagePortrait, hasImagePortrait, portraitCanvas, PORTRAIT_SRC, PORTRAIT_SCALE } from '../../talk-portrait.js';
import { ctx } from '../../app/state.js';

export const PORTRAIT_SIZE = 192;   // = PORTRAIT_SRC(64) × PORTRAIT_SCALE(3)
const RETRY_MS = 120;
const RETRY_MAX = 15;               // PNG 最多等 ~1.8s，之后保持程序化

// 进图时预热 PNG（触发 Image 加载）；没有 Image 的环境（node）直接跳过
export function preloadPortraits(types) {
  for (const t of types || []) {
    if (!t) continue;
    try { if (typeof hasImagePortrait === 'function') hasImagePortrait(t); } catch (err) { /* 没有 Image：只用程序化 */ }
  }
}

function pngReady(type) {
  try { return typeof hasImagePortrait === 'function' && hasImagePortrait(type) === true; } catch (err) { return false; }
}

function drawPng(g, type) {
  try {
    return typeof drawImagePortrait === 'function' && drawImagePortrait(type, g, 0, 0, PORTRAIT_SIZE) === true;
  } catch (err) { return false; }
}

function drawProcedural(g, type) {
  try {
    if (typeof portraitCanvas !== 'function') return false;
    const src = portraitCanvas(type, ctx);
    if (!src) return false;
    const n = (PORTRAIT_SRC || 64) * (PORTRAIT_SCALE || 3);
    g.drawImage(src, 0, 0, n, n);
    return true;
  } catch (err) { return false; }
}

// ③ 占位剪影：头 + 肩，深灰
function drawPlaceholder(g) {
  const S = PORTRAIT_SIZE;
  g.fillStyle = '#2a3140';
  g.fillRect(S * 0.36, S * 0.16, S * 0.28, S * 0.30);
  g.fillRect(S * 0.18, S * 0.50, S * 0.64, S * 0.50);
  return true;
}

// 画到 canvas（192×192）。返回实际用的那一级：'png' | 'procedural' | 'placeholder' | 'none'
export function paintPortrait(canvas, type) {
  if (!canvas || typeof canvas.getContext !== 'function') return 'none';
  let g = null;
  try { g = canvas.getContext('2d'); } catch (err) { g = null; }
  if (!g) return 'none';
  g.imageSmoothingEnabled = false;
  if (typeof g.clearRect === 'function') g.clearRect(0, 0, PORTRAIT_SIZE, PORTRAIT_SIZE);
  if (drawPng(g, type)) return 'png';
  const level = drawProcedural(g, type) ? 'procedural' : (drawPlaceholder(g) && 'placeholder');
  // PNG 还在加载：稍后再试，到了就换上（canvas 已被下一句替换掉则停止）
  let tries = 0;
  const retry = function () {
    tries += 1;
    if (canvas.isConnected === false) return;
    if (pngReady(type)) {
      if (typeof g.clearRect === 'function') g.clearRect(0, 0, PORTRAIT_SIZE, PORTRAIT_SIZE);
      if (drawPng(g, type)) return;
    }
    if (tries < RETRY_MAX) setTimeout(retry, RETRY_MS);
  };
  if (typeof setTimeout === 'function') setTimeout(retry, RETRY_MS);
  return level;
}
