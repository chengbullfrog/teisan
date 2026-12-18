// teisan · anim/ease —— 缓动与插值（纯函数，零副作用，node 可测）
export const EASE = {
  linear: (t) => t,
  inQuad: (t) => t * t,
  outQuad: (t) => t * (2 - t),
  inOutQuad: (t) => (t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t),
  outCubic: (t) => 1 - Math.pow(1 - t, 3),
  outBack: (t) => { const c = 1.70158; const u = t - 1; return 1 + (c + 1) * u * u * u + c * u * u; },
};

export function clamp01(t) {
  if (!(t > 0)) return 0;      // NaN / 负数 -> 0
  return t > 1 ? 1 : t;
}

// 归一化进度：elapsed/dur 夹到 [0,1] 后过缓动曲线
export function easeValue(elapsed, dur, name) {
  if (!(dur > 0)) return 1;
  const fn = EASE[name] || EASE.outQuad;
  return fn(clamp01(elapsed / dur));
}

export function lerp(a, b, t) { return a + (b - a) * t; }

// 一次性插值：不用建对象，直接给数
export function tweenValue(from, to, elapsed, dur, name) {
  return lerp(from, to, easeValue(elapsed, dur, name));
}
