// teisan · app/viewport（P41-8 = P37-A，用户 12-21 选 A）：地图视口按屏幕比例 —— 竖屏变高、横屏占满。
//   量 index.html 的探针 #view-probe（= 画布 CSS 公式里的 --view-w × --view-h，扣掉刘海安全区；padding-left = --pad 触屏菜单键留边）
//   → core 的 viewGridFor 算格数（短边 14 格，长边 14 × 宽高比，可带小数格）→ art.view（相机 / 点击 / 调试用）→ view 的 applySize 定画布像素
//   启动一次 + 每次 resize（转屏 / 改窗口）。量不到（node / 没有探针）→ 默认 25×14 = 1200×672
import { viewGridFor } from '../core.js';
import { art } from './state.js';
import { applySize } from '../view/world.js';

export function measureView() {
  const probe = typeof document !== 'undefined' && document.getElementById ? document.getElementById('view-probe') : null;
  const r = probe && probe.getBoundingClientRect ? probe.getBoundingClientRect() : null;
  const pad = probe && typeof getComputedStyle === 'function' ? parseFloat(getComputedStyle(probe).paddingLeft) || 0 : 0;
  return { w: r ? r.width : 0, h: r ? r.height : 0, pad: pad };
}

export function fitView() {
  const m = measureView();
  art.view = viewGridFor(m.w, m.h, m.pad);
  applySize(art.view);
  return art.view;
}
