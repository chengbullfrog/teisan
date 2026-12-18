// teisan · anim/frame —— 精灵帧选择（纯函数，node 可测）
// 用途：主角走路、NPC 腿部交替、Boss 呼吸。只算「第几帧」，不画图。

export function frameIndex(elapsed, frameMs, count, opts) {
  const { loop = true, pingpong = false } = opts || {};
  if (!(count > 0) || !(frameMs > 0)) return 0;
  const raw = Math.floor((elapsed > 0 ? elapsed : 0) / frameMs);
  if (pingpong && count > 1) {
    const period = (count - 1) * 2;
    const k = ((raw % period) + period) % period;
    return k < count ? k : period - k;
  }
  if (loop) return ((raw % count) + count) % count;
  return raw < count ? raw : count - 1;
}

export function spriteFrame(elapsed, fps, count, opts) {
  const frameMs = fps > 0 ? 1000 / fps : 0;
  return frameIndex(elapsed, frameMs || 1000, count, opts);
}

// 判断一次性动画是否结束（用于「播完再切状态」）
export function isDone(elapsed, dur) {
  if (!(dur > 0)) return true;
  return elapsed >= dur;
}
