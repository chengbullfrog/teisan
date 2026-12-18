// teisan · 单位精灵绘制（飞船 + 7 Boss）
// 来源：用户 2026-12-03 提供的 BOSS和飞船.html，画法原样保留，只把全局 ctx 改成按次绑定
// 不使用代码内的 drawXxxDialog（对话立绘统一用 assets/portraits/*.png，384×384 RGBA）

let ctx = null;
export function bindCtx(c) { ctx = c; }
export const SPRITE_SIZE = 32;

const OUT = '#141619';

function px(x, y, w, h, color) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.floor(x), Math.floor(y), Math.floor(w), Math.floor(h));
}

// ==========================================
// 0. 宇宙船 (ship.js · 出生点地标)
// ==========================================
function drawShip(ox, oy, dir, step) {
  const pulse = (step % 2 === 0) ? '#ffea00' : '#ff9100';
  const hull = '#cfd8dc', dark = '#455a64', solar = '#1565c0';
  // 底座支架
  px(ox+6, oy+26, 20, 4, OUT);
  px(ox+8, oy+27, 16, 2, dark);
  // 着陆舱主塔
  px(ox+10, oy+10, 12, 16, OUT);
  px(ox+11, oy+11, 10, 14, hull);
  // 能量核心窗
  px(ox+13, oy+16, 6, 6, OUT);
  px(ox+14, oy+17, 4, 4, pulse);
  // 顶部天线与太阳能帆板
  px(ox+15, oy+3, 2, 7, OUT);
  px(ox+14, oy+2, 4, 2, '#ff1744');
  const wingW = (dir === 'side') ? 2 : (step === 1 || step === 3 ? 4 : 6);
  px(ox+22, oy+11, wingW, 6, OUT);
  px(ox+22, oy+12, Math.max(1, wingW-1), 4, solar);
  if (dir !== 'side') {
    px(ox+10-wingW, oy+11, wingW, 6, OUT);
    px(ox+11-wingW, oy+12, Math.max(1, wingW-1), 4, solar);
  }
}


// ==========================================
// 1. 装甲将軍 (boss-a)
// ==========================================
function drawBossA(ox, oy, dir, step) {
  const bob = (step === 1 || step === 3) ? 1 : 0;
  const by = oy + bob;
  const navy = '#1d3557', red = '#e63946', gold = '#ffb703', blade = '#a8dadc';
  // 披风
  px(ox+6, by+11, 20, 17, OUT); px(ox+7, by+12, 18, 15, '#780000');
  // 双腿
  px(ox+10, by+22, 4, 8, OUT); px(ox+11, by+23, 2, 6, navy);
  px(ox+18, by+22, 4, 8, OUT); px(ox+19, by+23, 2, 6, navy);
  // 铠甲躯干 + 胸核
  px(ox+8, by+10, 16, 13, OUT); px(ox+9, by+11, 14, 11, navy);
  px(ox+14, by+14, 4, 4, gold); px(ox+15, by+15, 2, 2, '#fff');
  // 骷髅大肩甲
  px(ox+5, by+9, 5, 6, OUT); px(ox+6, by+10, 3, 4, '#e0e0e0');
  px(ox+22, by+9, 5, 6, OUT); px(ox+23, by+10, 3, 4, '#e0e0e0');
  // 兜盔与前立角
  px(ox+11, by+4, 10, 7, OUT); px(ox+12, by+5, 8, 5, red);
  px(ox+10, by+1, 2, 4, gold); px(ox+20, by+1, 2, 4, gold);
  if (dir !== 'up') px(ox+13, by+7, 6, 2, '#00f5d4');
  // 大剑
  if (dir !== 'up') {
    px(ox+3, by+8, 3, 21, OUT); px(ox+4, by+9, 1, 18, blade);
    px(ox+2, by+19, 5, 2, gold);
  }
}


// ==========================================
// 2. 多眼機獣 (boss-b)
// ==========================================
function drawBossB(ox, oy, dir, step) {
  const bob = (step % 2 === 1) ? 1 : 0;
  const by = oy + bob;
  const bio = '#3a5a40', flesh = '#6d2e46', eye = '#80ed99';
  // 粗壮兽腿与尾巴
  px(ox+9, by+22, 5, 8, OUT); px(ox+10, by+23, 3, 6, bio);
  px(ox+18, by+22, 5, 8, OUT); px(ox+19, by+23, 3, 6, bio);
  if (dir === 'side' || dir === 'up') {
    px(ox+22, by+20, 6, 4, OUT); px(ox+23, by+21, 4, 2, flesh);
  }
  // 畸变躯干
  px(ox+7, by+7, 18, 16, OUT); px(ox+8, by+8, 16, 14, bio);
  px(ox+10, by+10, 12, 10, flesh);
  // 中央巨眼 + 副眼
  if (dir !== 'up') {
    px(ox+12, by+10, 8, 6, '#fff');
    px(ox+15, by+11, 2, 4, eye);
    px(ox+9, by+9, 2, 2, eye); px(ox+21, by+9, 2, 2, eye);
    px(ox+11, by+17, 2, 2, '#ff595e'); px(ox+19, by+17, 2, 2, '#ff595e');
  }
}


// ==========================================
// 3. 巨炮要塞 (boss-c)
// ==========================================
function drawBossC(ox, oy, dir, step) {
  const recoil = (step === 1) ? 1 : 0;
  const steel = '#5c677d', armor = '#33415c', red = '#d90429';
  // 履带底座
  px(ox+3, oy+23, 26, 7, OUT); px(ox+4, oy+24, 24, 5, '#212529');
  px(ox+6, oy+25, 20, 3, red);
  // 梯形堡垒车体
  px(ox+5, oy+14, 22, 10, OUT); px(ox+6, oy+15, 20, 8, steel);
  px(ox+8, oy+9, 16, 6, OUT); px(ox+9, oy+10, 14, 4, armor);
  // 双联主炮管
  px(ox+11, oy+4+recoil, 3, 7, OUT); px(ox+12, oy+5+recoil, 1, 5, '#adb5bd');
  px(ox+18, oy+4+recoil, 3, 7, OUT); px(ox+19, oy+5+recoil, 1, 5, '#adb5bd');
  // 传感器红灯
  if (dir !== 'up') px(ox+14, oy+17, 4, 2, '#ffbe0b');
}


// ==========================================
// 4. 双刃機兵 (boss-d)
// ==========================================
function drawBossD(ox, oy, dir, step) {
  const hover = (step % 2 === 1) ? -1 : 0;
  const by = oy + hover;
  const blue = '#0077b6', white = '#f8f9fa', blade = '#00f5d4', orange = '#ff9e00';
  // 推进器光翼
  px(ox+5, by+6, 6, 8, orange); px(ox+21, by+6, 6, 8, orange);
  // 修长机体与腿部
  px(ox+11, by+21, 3, 9, OUT); px(ox+12, by+22, 1, 7, white);
  px(ox+18, by+21, 3, 9, OUT); px(ox+19, by+22, 1, 7, white);
  px(ox+11, by+10, 10, 11, OUT); px(ox+12, by+11, 8, 9, blue);
  // 锐利头部
  px(ox+12, by+3, 8, 7, OUT); px(ox+13, by+4, 6, 5, white);
  if (dir !== 'up') px(ox+14, by+6, 4, 2, blade);
  // 双臂光束刃
  px(ox+4, by+15, 6, 2, blade); px(ox+2, by+16, 4, 2, '#fff');
  px(ox+22, by+15, 6, 2, blade); px(ox+26, by+16, 4, 2, '#fff');
}


// ==========================================
// 5. 蜘蛛機 (boss-e)
// ==========================================
function drawBossE(ox, oy, dir, step) {
  const s = (step % 2 === 1) ? 1 : 0;
  const shell = '#3d405b', leg = '#81b29a', red = '#e07a5f';
  // 6条机械步足（交替迈步）
  px(ox+3, oy+16+s, 6, 11, OUT); px(ox+4, oy+17+s, 4, 9, leg);
  px(ox+23, oy+16+(1-s), 6, 11, OUT); px(ox+24, oy+17+(1-s), 4, 9, leg);
  px(ox+6, oy+19+(1-s), 4, 10, OUT); px(ox+7, oy+20+(1-s), 2, 8, leg);
  px(ox+22, oy+19+s, 4, 10, OUT); px(ox+23, oy+20+s, 2, 8, leg);
  // 穹顶甲壳 + 背部双炮
  px(ox+8, oy+11, 16, 12, OUT); px(ox+9, oy+12, 14, 10, shell);
  px(ox+10, oy+7, 3, 5, OUT); px(ox+19, oy+7, 3, 5, OUT);
  // 复眼阵列
  if (dir !== 'up') {
    px(ox+12, oy+17, 2, 2, red); px(ox+15, oy+16, 2, 3, '#ffea00'); px(ox+18, oy+17, 2, 2, red);
  }
}


// ==========================================
// 6. 浮遊砲台 (boss-f)
// ==========================================
function drawBossF(ox, oy, dir, step) {
  const bob = (step % 2 === 1) ? 1 : 0;
  const body = '#4a6fa5', pod = '#166088', beam = '#48cae4';
  // 能量连线
  px(ox+9, oy+12, 14, 1, beam);
  px(ox+15, oy+12, 1, 11, beam);
  // 3台浮游子机编队
  const units = [[ox+5, oy+7+bob], [ox+19, oy+7+(1-bob)], [ox+12, oy+19+bob]];
  units.forEach(([ux, uy]) => {
    px(ux, uy, 8, 7, OUT);
    px(ux+1, uy+1, 6, 5, body);
    px(ux+2, uy+2, 4, 2, pod);
    if (dir !== 'up') px(ux+3, uy+3, 2, 2, '#ff1744');
  });
}


// ==========================================
// 7. 最終形態 (boss-g)
// ==========================================
function drawBossG(ox, oy, dir, step) {
  const bob = (step === 1 || step === 3) ? 1 : 0;
  const by = oy + bob;
  const gold = '#ffb703', crim = '#9b2226', aura = (step % 2 === 0) ? '#ffea00' : '#ff5400';
  // 背后六翼光羽
  px(ox+2, by+4, 8, 14, aura); px(ox+22, by+4, 8, 14, aura);
  // 黄金重装双腿
  px(ox+9, by+22, 5, 8, OUT); px(ox+10, by+23, 3, 6, gold);
  px(ox+18, by+22, 5, 8, OUT); px(ox+19, by+23, 3, 6, gold);
  // 神魔躯干 + 暴走核心
  px(ox+8, by+9, 16, 14, OUT); px(ox+9, by+10, 14, 12, crim);
  px(ox+13, by+13, 6, 6, gold); px(ox+14, by+14, 4, 4, '#fff');
  // 鬼神双角头盔
  px(ox+11, by+3, 10, 7, OUT); px(ox+12, by+4, 8, 5, gold);
  px(ox+9, by+0, 2, 4, '#fff'); px(ox+21, by+0, 2, 4, '#fff');
  if (dir !== 'up') px(ox+13, by+6, 6, 2, '#ff1744');
  // 巨型光束重剑与利爪
  if (dir !== 'up') {
    px(ox+2, by+10, 4, 20, OUT); px(ox+3, by+11, 2, 18, '#ffccd5');
    px(ox+26, by+15, 4, 8, '#ffccd5');
  }
}


// ==========================================
// 渲染调度器
// ==========================================

export const UNIT_PAINTERS = {
  ship: drawShip,
  'boss-a': drawBossA, 'boss-b': drawBossB, 'boss-c': drawBossC, 'boss-d': drawBossD,
  'boss-e': drawBossE, 'boss-f': drawBossF, 'boss-g': drawBossG,
};

export function paintUnit(canvas, id, scale, dir, step) {
  const fn = UNIT_PAINTERS[id];
  if (!fn) return false;
  const s = Math.max(1, Math.floor(scale || 1));
  canvas.width = SPRITE_SIZE * s; canvas.height = SPRITE_SIZE * s;
  const c = canvas.getContext('2d');
  if (!c) return false;
  c.clearRect(0, 0, canvas.width, canvas.height);
  c.save(); c.scale(s, s); bindCtx(c);
  fn(0, 0, dir || 'front', step || 0);
  c.restore();
  return true;
}
