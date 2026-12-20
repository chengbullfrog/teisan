// teisan · battle-hero（P28：从 battle.js 拆出 —— 战斗里的主角背影：待机半身 + 出招三帧）
// 用户定（P28 任务书 §五，12-19 更新）：待机 = 站立背影 hero_back_stand 裁半身（头顶 → 腰，战斗框左下）；
//   出招 起手 raise（举斧全身）→ 挥斧 swing → 收招 stand（站立全身）→ 回半身待机；攻击时一边前进一边从半身渐变成全身（CSS hero-strike）
import { replay } from './battle-fx.js';

const HERO_RAISE_SRC = 'assets/portraits/hero_back_raise.png';
const HERO_STAND_SRC = 'assets/portraits/hero_back_stand.png';   // 510×756（用户 12-19 新传「站立-背面」）
export const HERO_BACK = { idle: HERO_STAND_SRC, raise: HERO_RAISE_SRC, swing: 'assets/portraits/hero_back_swing.png', recover: HERO_STAND_SRC };
export const HERO_BACK_W = 192, HERO_BACK_H = 312;   // 全身画布：高 312；宽 = max(192, 原图按高 312 的宽) —— 举斧 465×756 → 192、站立 510×756 → 210（三张同一个缩放，不忽大忽小）
export const HERO_IDLE_CROP = 0.56;                  // 半身 = 原图从头顶往下 56%（到腰带下沿）；画进高 312 的画布，宽按比例（站立 510×756 → 376×312）
// 出招时序（ms）：起手（换全身举斧 + CSS hero-strike 从半身大小放大成全身、往前冲）→ HERO_SWING_AT 挥斧 + 刀气波 + 敌人这时才受击
//   → HERO_RECOVER_AT 收招（站立背影）→ HERO_STRIKE_MS 退回原位、落回半身待机。整段要在还击（mode/spell TURN_DELAY_MS 600）重画面板之前演完
export const HERO_SWING_AT = 230;
export const HERO_RECOVER_AT = 380;
export const HERO_STRIKE_MS = 520;

// opts = { root, getBattle(), img(src) → Image（缓存）, fallback(cv) 图没到 / 坏图时画像素小人 }
export function createHeroStandee(opts) {
  const root = opts.root;
  let heroFrame = 'idle';    // 当前主角帧（面板重画时按它画）；平时 = idle（半身）

  function draw(cv, b) {
    const frame = heroFrame;
    const img = opts.img(HERO_BACK[frame] || HERO_RAISE_SRC);
    if (frame === 'idle') { opts.img(HERO_RAISE_SRC); opts.img(HERO_BACK.swing); }   // 预载起手 / 挥斧帧（出招时不闪白）
    const paint = function () {
      if (opts.getBattle() !== b) return;
      if (!img.naturalWidth) { opts.fallback(cv); return; }
      const ctx = function () { const c = cv.getContext('2d'); c.clearRect(0, 0, cv.width, cv.height); c.imageSmoothingEnabled = true; return c; };
      if (frame === 'idle') {
        // 待机半身：源矩形只取头顶 → 腰（HERO_IDLE_CROP），铺满高 312，宽按比例（CSS height 固定、width auto → 元素跟着变宽，仍在左下原位）
        const sh = img.naturalHeight * HERO_IDLE_CROP;
        cv.height = HERO_BACK_H; cv.width = Math.round(img.naturalWidth * HERO_BACK_H / sh);
        if (cv.classList) cv.classList.add('is-idle');
        ctx().drawImage(img, 0, 0, img.naturalWidth, sh, 0, 0, cv.width, cv.height);
        return;
      }
      cv.width = Math.max(HERO_BACK_W, Math.round(img.naturalWidth * HERO_BACK_H / img.naturalHeight)); cv.height = HERO_BACK_H;
      if (cv.classList) cv.classList.remove('is-idle');
      const k = Math.min(cv.width / img.naturalWidth, cv.height / img.naturalHeight);
      const w = img.naturalWidth * k, h = img.naturalHeight * k;
      ctx().drawImage(img, (cv.width - w) / 2, cv.height - h, w, h);
    };
    if (img.complete) paint();
    else { opts.fallback(cv); if (typeof img.addEventListener === 'function') img.addEventListener('load', paint, { once: true }); }
  }

  // 出招三帧。没有真 DOM（node 自测）→ 返回 false，命中效果照旧立刻演
  function strike() {
    const cv = root && root.querySelector ? root.querySelector('#portrait') : null;
    const frame = root && root.querySelector ? root.querySelector('.battle-frame') : null;
    if (!cv || !frame || typeof Image === 'undefined' || typeof document === 'undefined' || !cv.classList) return false;
    const b = opts.getBattle();
    const live = function () { return opts.getBattle() === b; };
    const redraw = function () { const now = root.querySelector('#portrait'); if (now) draw(now, b); return now; };
    // 第 1 帧 起手：先换成全身举斧（CSS hero-strike 0% 把全身摆成和半身一样大小 → 不跳），再从半身渐变放大成全身往前冲
    heroFrame = 'raise';
    cv.classList.remove('hero-enter');   // 入场没演完就出招：入场的 animation 选择器更具体，会压住 hero-strike
    draw(cv, b);
    replay(cv, 'hero-strike');
    setTimeout(function () {
      if (!live()) return;
      heroFrame = 'swing';   // 第 2 帧 挥斧
      redraw();
      const f = root.querySelector('.battle-frame');
      if (f) { const wave = document.createElement('i'); wave.className = 'slash-wave'; f.appendChild(wave); setTimeout(function () { wave.remove(); }, 360); }
    }, HERO_SWING_AT);
    setTimeout(function () {
      if (!live()) return;
      heroFrame = 'recover';   // 第 3 帧 收招 = 站立背影（用户 12-19 定）
      redraw();
    }, HERO_RECOVER_AT);
    setTimeout(function () {
      heroFrame = 'idle';      // 回半身待机：摘掉 hero-strike（它 fill 停在「全身摆成半身大小」，留着会把半身再放大一次）
      if (!live()) return;
      const now = redraw();
      if (now && now.classList) now.classList.remove('hero-strike');
    }, HERO_STRIKE_MS);
    return true;
  }

  return {
    draw: draw,
    strike: strike,
    reset: function () { heroFrame = 'idle'; },
    frame: function () { return heroFrame; },
    srcs: function () { return [HERO_STAND_SRC, HERO_RAISE_SRC, HERO_BACK.swing]; },
  };
}
