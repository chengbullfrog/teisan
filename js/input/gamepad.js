// teisan · input/gamepad（P4-4d：手柄读数归一化 —— 纯函数，不碰 DOM / navigator，轮询在 app/input-pad.js）
// 标准映射（W3C Standard Gamepad）：A=buttons[0]  B=buttons[1]  Start=buttons[9]  十字键 12↑ 13↓ 14← 15→；左摇杆 axes[0]/[1]
// 摇杆：死区 0.25，超出死区按 (|v|-dz)/(1-dz) 归一化到 0..1；八方向（斜向 = 两个分量都过死区）
export const DEADZONE = 0.25;
export const PAD_A = 0;
export const PAD_B = 1;
export const PAD_START = 9;
export const PAD_Y = 3;   // P20-1：Y = 直接提交「攻撃」
const DPAD = { up: 12, down: 13, left: 14, right: 15 };

function btnDown(b) {
  if (!b) return false;
  return typeof b === 'object' ? !!b.pressed || Number(b.value) > 0.5 : Number(b) > 0.5;
}
function pressed(pad, i) {
  return !!(pad && pad.buttons) && btnDown(pad.buttons[i]);
}

export function normAxis(v, dz) {
  const d = typeof dz === 'number' ? dz : DEADZONE;
  const x = Number(v) || 0;
  const a = Math.abs(x);
  if (a <= d) return 0;
  return Math.sign(x) * Math.min(1, (a - d) / (1 - d));
}

// 一帧的手柄快照 → { connected, a, b, start, dx, dy }；dx/dy ∈ {-1,0,1}（十字键优先，摇杆补）
export function readPad(pad, dz) {
  if (!pad || pad.connected === false) return { connected: false, a: false, b: false, start: false, dx: 0, dy: 0 };
  let dx = (pressed(pad, DPAD.right) ? 1 : 0) - (pressed(pad, DPAD.left) ? 1 : 0);
  let dy = (pressed(pad, DPAD.down) ? 1 : 0) - (pressed(pad, DPAD.up) ? 1 : 0);
  const ax = pad.axes ? normAxis(pad.axes[0], dz) : 0;
  const ay = pad.axes ? normAxis(pad.axes[1], dz) : 0;
  if (!dx && ax) dx = Math.sign(ax);
  if (!dy && ay) dy = Math.sign(ay);
  // A = pad.buttons[0]、B = pad.buttons[1]、Start = pad.buttons[9]（标准映射；PAD_A / PAD_B / PAD_START 同值）
  return { connected: true, a: btnDown(pad.buttons && pad.buttons[0]), b: btnDown(pad.buttons && pad.buttons[1]),
    start: btnDown(pad.buttons && pad.buttons[9]), y: btnDown(pad.buttons && pad.buttons[PAD_Y]), dx: dx, dy: dy };
}

// P20-1：Y 的按下沿（单列出来，padEdges 的返回形状不变）
export function padEdgeY(prev, now) {
  return !!(now && now.y) && !(prev && prev.y);
}

// 两帧之间的「按下沿」：A / B / Start 只在由松到按的那一帧触发；方向在由 0 变非 0 或换方向时触发
export function padEdges(prev, now) {
  const p = prev || { a: false, b: false, start: false, dx: 0, dy: 0 };
  const n = now || p;
  return {
    a: n.a && !p.a,
    b: n.b && !p.b,
    start: n.start && !p.start,
    dir: (n.dx || n.dy) && (n.dx !== p.dx || n.dy !== p.dy) ? { dx: n.dx, dy: n.dy } : null
  };
}

// 八方向 → 走图名：斜向返回两个正交分量（app 层按可走性挑先后）
export function dirNames(dx, dy) {
  const out = [];
  if (dx > 0) out.push('right'); else if (dx < 0) out.push('left');
  if (dy > 0) out.push('down'); else if (dy < 0) out.push('up');
  return out;
}

// 从 navigator.getGamepads() 的结果里取第一个已连接的手柄；没有 → null（断连 / 拔掉都落这里）
export function firstPad(list) {
  if (!list) return null;
  for (let i = 0; i < list.length; i += 1) {
    const p = list[i];
    if (p && p.connected !== false) return p;
  }
  return null;
}
