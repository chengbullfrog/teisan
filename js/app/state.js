// teisan · app/state（共享状态与常量；P4 步 1 从 engine.js 原样搬来。步 2：渲染缓存移到 view/world.js 的 gfx）
// 规则：本文件不 import 任何业务模块。art 是全局可变状态对象，各层拿到的都是同一引用。

export const STEP_MS = 180;   // 每格 180ms 线性插值（P9-3：原 140 = 7 格/秒偏快，任务书给 170~190）
export const HERO_SIZE = 64;  // 主角显示尺寸（格子 48，左右各留 4、底部对齐）
export const SHAKE_MS = 200;
export const MAX_PATH_STEPS = 120;   // 一次点击最多走 120 步
// 画布网格尺寸（view 层不 import core，从这里取；值必须与 core.js 的同名常量一致，selftest 有断言把关）
export const TILE_SIZE = 48;
export const SUB_COLS = 25;   // P25-0：20 → 25（16:9）。P41-8 起只是「小关地图尺寸 + 没量到屏幕时的默认视口」，真正的视口看 art.view
export const SUB_ROWS = 14;
// P41-8：真正的视口在 art.view（app/viewport.js 按屏幕比例算，规则在 core 的 viewGridFor）
export const canvas = document.getElementById('game');
export const ctx = canvas && canvas.getContext ? canvas.getContext('2d') : null;
export const hudStage = document.getElementById('hud-stage');
export const hudCoins = document.getElementById('hud-coins');
export const hudWords = document.getElementById('hud-words');
export const hudWordsSub = document.getElementById('hud-words-sub');
export const note = document.getElementById('note');
export const hudHearts = document.getElementById('hud-hearts');
export const storyRoot = document.getElementById('story-root');
export const deathRoot = document.getElementById('death-root');
export const art = {
  level: null, sub: null, map: null,
  player: { x: 0, y: 0, dir: 'down' },
  coins: 0, steps: [], anim: null, shakeUntil: 0, stopped: false,
  save: null, words: null, grammar: null, battleUI: null, cam: { x: 0, y: 0 }, roomId: null, roomTimer: null,
  view: { cols: SUB_COLS, rows: SUB_ROWS, pxW: SUB_COLS * TILE_SIZE, pxH: SUB_ROWS * TILE_SIZE },   // P41-8：当前视口（app/viewport.js 按屏幕重算；默认 25×14）
  started: false, dirty: false,
  poolCache: null,
  shop: null, panelOpen: null, shopTab: 'cards', modalOpen: false,
  practice: null, kanaIndex: null, kanaPool: null,
  storyUI: null, storyData: null, deathOpen: false, deathTimer: null, deathAt: 0
};
export const PAL48 = {
  K: '#0a0b0f', S: '#23262c', s: '#3a3f47', L: '#6b7688', C: '#45e8ff',
  O: '#e8641c', G: '#ff8a3d', W: '#9ff5ff', E: '#7bd45a',
  R: '#e8641c', B: '#2f3540', b: '#3a3f47', D: '#525862', V: '#525862'
};
export const HERO48_PALETTE = PAL48;
export const NPC48_PALETTE = PAL48;
// 画布内部 = art.view.pxW × pxH（P41-8 按屏幕比例；默认 SUB_COLS×SUB_ROWS 格 × 48 = 1200×672，P25-0：原 960×672）；屏幕显示尺寸交给 CSS
//（桌面 960px = 3x，窄屏 640px = 2x）。换算一律用 rect.width / canvas.width。
export const RENDER_SCALE = 1;

// S：共享状态对象的统一入口（与 art 同一引用，不是拷贝）
export const S = art;
