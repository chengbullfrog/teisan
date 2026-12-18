// teisan · NPC 美术（用户原创设计稿，原样移植，未改动造型）
// 来源：NPC.html（6 职业）+ NPC1.html（清道夫 Type C）
// 原始规格：32x32 unit 精灵，4 方向 x 4 帧
// 用法：bindCtx(canvasCtx) -> drawXxx(ox, oy, dir, step)

let ctx = null;
export function bindCtx(c){ ctx = c; }
export function getCtx(){ return ctx; }

const OUT = '#141619';

// 清道夫（NPC1.html）的调色板——原稿是嵌套函数里的外层常量，这里提到模块级
const C = {
  out: '#1a1a1a', bodyDk: '#8b5e3c', bodyLt: '#bf8f65',
  metDk: '#546e7a', metLt: '#90a4ae', eye: '#ffeb3b',
  shellDk: '#3e2723', shellLt: '#5d4037', acc: '#e65100', inv: '#ffffff'
};
function px(x, y, w, h, color) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.floor(x), Math.floor(y), Math.floor(w), Math.floor(h));
}

function drawSentinel(ox, oy, dir, step) {
  const bob = (step === 1 || step === 3) ? 1 : 0;
  const by = oy + bob;
  const dk = '#23382e', md = '#365747', lt = '#4e7a64', met = '#78909c', eye = '#ff1744';

  // 厚重双腿
  const lOff = (dir !== 'side' && step === 1) ? -1 : 0;
  const rOff = (dir !== 'side' && step === 3) ? -1 : 0;
  if (dir === 'side') {
    px(ox+11, by+22, 10, 8, OUT);
    px(ox+12, by+23, 8, 6, dk);
  } else {
    px(ox+8, by+22+lOff, 6, 8, OUT); px(ox+9, by+23+lOff, 4, 6, dk);
    px(ox+18, by+22+rOff, 6, 8, OUT); px(ox+19, by+23+rOff, 4, 6, dk);
  }

  // 宽大防暴躯干
  px(ox+6, by+10, 20, 13, OUT);
  px(ox+7, by+11, 18, 11, md);
  px(ox+9, by+12, 14, 5, lt);

  // 宽肩甲与电磁棍
  px(ox+4, by+10, 4, 9, OUT); px(ox+5, by+11, 2, 7, met);
  // 双臂（装甲上臂 + 金属关节）
  px(ox+4, by+19, 4, 5, OUT);  px(ox+5, by+19, 2, 3, met);
  px(ox+24, by+19, 4, 5, OUT); px(ox+25, by+19, 2, 3, met);
  px(ox+24, by+10, 4, 9, OUT); px(ox+25, by+11, 2, 7, met);
  if (dir !== 'up') {
    px(ox+26, by+16, 2, 9, '#263238'); // 电磁棍
    px(ox+26, by+23, 2, 2, '#00e5ff');
  }

  // 扁平矩形头盔 + 红色扫描光条
  px(ox+9, by+4, 14, 7, OUT);
  px(ox+10, by+5, 12, 5, dk);
  if (dir === 'down') {
    px(ox+11, by+7, 10, 2, eye);
    px(ox+12 + (step % 3) * 2, by+7, 2, 2, '#ffffff');
  } else if (dir === 'side') {
    px(ox+16, by+7, 6, 2, eye);
  }
}

function drawScalpel(ox, oy, dir, step) {
  const bob = (step % 2 === 1) ? 1 : 0;
  const by = oy + bob;
  const wht = '#eceff1', gry = '#b0bec5', blu = '#29b6f6', eye = '#00e5ff', cr = '#e53935';

  // 纤细双腿
  px(ox+11, by+22, 4, 8, OUT); px(ox+12, by+23, 2, 6, gry);
  px(ox+17, by+22, 4, 8, OUT); px(ox+18, by+23, 2, 6, gry);

  // 医疗白大褂感躯干
  px(ox+9, by+11, 14, 12, OUT);
  px(ox+10, by+12, 12, 10, wht);
  if (dir === 'down') {
    px(ox+15, by+14, 2, 4, cr); px(ox+14, by+15, 4, 2, cr); // 红十字
  // 双臂（白甲袖 + 青色医疗环）
  px(ox+5, by+12, 4, 9, OUT);  px(ox+6, by+13, 2, 7, wht);
  px(ox+5, by+19, 4, 4, OUT);  px(ox+6, by+20, 2, 2, '#29b6f6');
  px(ox+23, by+12, 4, 9, OUT); px(ox+24, by+13, 2, 7, gry);
  px(ox+23, by+19, 4, 4, OUT); px(ox+24, by+20, 2, 2, '#29b6f6');
  }

  // 背部折叠手术机械臂
  const armSpread = (step === 1 || step === 2) ? 2 : 0;
  px(ox+5-armSpread, by+7, 4, 8, OUT); px(ox+6-armSpread, by+8, 2, 5, blu);
  px(ox+23+armSpread, by+7, 4, 8, OUT); px(ox+24+armSpread, by+8, 2, 5, blu);

  // 圆形医用头罩 + 幽蓝单眼
  px(ox+11, by+4, 10, 8, OUT);
  px(ox+12, by+5, 8, 6, wht);
  if (dir === 'down') {
    px(ox+14, by+7, 4, 3, OUT);
    px(ox+15, by+8, 2, 1, eye);
  } else if (dir === 'side') {
    px(ox+17, by+7, 3, 2, eye);
  }
}

function drawHound(ox, oy, dir, step) {
  const bob = (step === 1 || step === 3) ? 1 : 0;
  const by = oy + bob;
  const snd = '#d4a373', blk = '#2b2d42', scf = '#9b2226', vis = '#ffb703';

  // 敏捷战术腿
  px(ox+10, by+21, 4, 9, OUT); px(ox+11, by+22, 2, 7, blk);
  px(ox+18, by+21, 4, 9, OUT); px(ox+19, by+22, 2, 7, blk);

  // 沙黄迷彩躯干 + 暗红战术围巾
  px(ox+9, by+11, 14, 11, OUT);
  px(ox+10, by+12, 12, 9, snd);
  px(ox+9, by+11, 14, 3, scf); // 围巾领口
  const scarfWave = (step % 2 === 0) ? 0 : 1;
  px(ox+6, by+12+scarfWave, 4, 6, scf); // 飘动围巾
  // 双臂（沙黄战术袖 + 黑色机械关节）
  px(ox+5, by+12, 4, 9, OUT);  px(ox+6, by+13, 2, 7, snd);
  px(ox+5, by+19, 4, 4, OUT);  px(ox+6, by+20, 2, 2, blk);
  px(ox+23, by+12, 4, 9, OUT); px(ox+24, by+13, 2, 7, '#b8875d');
  px(ox+23, by+19, 4, 4, OUT); px(ox+24, by+20, 2, 2, blk);

  // 侦察头盔 + 橙色护目镜
  px(ox+11, by+4, 10, 8, OUT);
  px(ox+12, by+5, 8, 6, snd);
  if (dir === 'down') {
    px(ox+12, by+7, 8, 2, vis);
  } else if (dir === 'side') {
    px(ox+16, by+7, 4, 2, vis);
  }
}

function drawGhost(ox, oy, dir, step) {
  const base = '#4a4e69', holo = '#00f5d4', glitch = '#ff007f';
  const flicker = (step === 2) ? 1 : 0;

  // 底部废弃终端主机箱（固定不动）
  px(ox+9, oy+23, 14, 7, OUT);
  px(ox+10, oy+24, 12, 5, base);
  px(ox+12, oy+26, 2, 2, holo);
  px(ox+16, oy+26, 4, 1, glitch);

  // 全息投影少女虚影（上下浮动 + 故障条纹）
  const fy = oy + 5 + (step % 2);
  px(ox+12+flicker, fy, 8, 7, holo); // 头部
  px(ox+10-flicker, fy+7, 12, 9, holo); // 披肩/长发轮廓
  // 双臂（全息投影，半透明青 + 故障点）
  px(ox+7, fy+9, 3, 8, holo);
  px(ox+21, fy+9, 3, 8, holo);
  if (step === 1 || step === 3) { px(ox+7, fy+12, 3, 1, glitch); px(ox+21, fy+12, 3, 1, glitch); }
  if (step === 1 || step === 3) {
    px(ox+9, fy+9, 14, 1, glitch); // 故障扫描线
  }
  px(ox+8, fy+3, 1, 2, holo);
  px(ox+23, fy+11, 1, 2, glitch);
}

function drawHeavyMetal(ox, oy, dir, step) {
  const vib = (step % 2 === 1) ? 1 : 0;
  const yel = '#ffb703', dkYel = '#fb8500', trk = '#37474f', box = '#6d4c41';

  // 底部履带底盘
  px(ox+5, oy+23, 22, 7, OUT);
  px(ox+6, oy+24, 20, 5, trk);
  const treadShift = step % 2;
  for (let tx = 7 + treadShift; tx < 25; tx += 3) {
    px(ox+tx, oy+25, 1, 3, '#90a4ae');
  }

  // 工业黄重型车体
  const by = oy + vib;
  px(ox+6, by+13, 20, 11, OUT);
  px(ox+7, by+14, 18, 9, yel);
  // 黑黄警示条纹
  px(ox+8, by+20, 3, 2, OUT);
  px(ox+14, by+20, 3, 2, OUT);
  px(ox+20, by+20, 3, 2, OUT);
  // 双臂（黄色重型机械臂 + 深灰关节）
  px(ox+3, by+12, 4, 11, OUT);  px(ox+4, by+13, 2, 9, yel);
  px(ox+3, by+21, 4, 4, OUT);   px(ox+4, by+22, 2, 2, trk);
  px(ox+25, by+12, 4, 11, OUT); px(ox+26, by+13, 2, 9, dkYel);
  px(ox+25, by+21, 4, 4, OUT);  px(ox+26, by+22, 2, 2, trk);

  // 顶部弹药箱与操作台
  px(ox+8, by+7, 7, 6, OUT); px(ox+9, by+8, 5, 4, box);
  px(ox+16, by+6, 8, 7, OUT); px(ox+17, by+7, 6, 5, dkYel);
  if (dir !== 'up') {
    px(ox+18, by+8, 4, 2, '#00e5ff'); // 驾驶窗
  }
}

function drawShrine(ox, oy, dir, step) {
  // 低空悬浮漂浮效果
  const hover = [0, -2, -4, -2][step];   // 加大悬浮（原 1~2px → 2~4px）
  const by = oy + hover;
  const red = '#9b2226', dkRed = '#641220', hat = '#ca6702', hatLt = '#ee9b00', eye = '#ffd166';

  // 悬浮光纤僧袍下摆（无脚部）
  px(ox+9, by+13, 14, 15, OUT);
  px(ox+10, by+14, 12, 13, red);
  px(ox+12, by+15, 8, 11, dkRed);
  // 宽大袍袖（朱红 + 金边，袖口发光）
  px(ox+4, by+13, 5, 13, OUT);  px(ox+5, by+14, 3, 11, red);
  px(ox+4, by+24, 5, 3, OUT);   px(ox+5, by+24, 3, 2, hat);
  px(ox+23, by+13, 5, 13, OUT); px(ox+24, by+14, 3, 11, dkRed);
  px(ox+23, by+24, 5, 3, OUT);  px(ox+24, by+24, 3, 2, hat);
  if (dir === 'down') {
    px(ox+13, by+16, 6, 2, eye); // 数码念珠
  }

  // 宽檐金属武士斗笠
  px(ox+6, by+7, 20, 4, OUT);
  px(ox+8, by+5, 16, 3, OUT);
  px(ox+11, by+3, 10, 3, OUT);
  px(ox+7, by+8, 18, 2, hat);
  px(ox+9, by+6, 14, 2, hatLt);

  // 斗笠阴影下的金黄单眼
  if (dir === 'down') {
    px(ox+15, by+11, 2, 2, eye);
  } else if (dir === 'side') {
    px(ox+18, by+11, 2, 2, eye);
  }
}

function drawScavenger(ox, oy, dir, step) {
    const s = step || 0;
    // 轮滑机体的轻微浮动效果 (y轴偏移)
    const float = (dir === 'down' && (s === 1 || s === 3)) ? 1 : 0;
    const by = oy + float;

    // 1. 腿部/底盘 (轮滑机构)
    if (dir === 'side') {
      // 侧面轮子
      px(ox+12, by+26, 8, 4, C.out);
      px(ox+13, by+27, 6, 2, C.metLt); // 轮毂
      px(ox+15, by+28, 2, 1, C.eye);
    } else {
      // 前/后方视角底盘
      px(ox+10, by+26, 12, 4, C.out);
      px(ox+11, by+27, 10, 2, C.metLt);
      // 左右小轮子
      px(ox+8, by+28, 4, 2, C.out); px(ox+10, by+28, 2, 2, C.eye);
      px(ox+20, by+28, 4, 2, C.out); px(ox+22, by+28, 2, 2, C.eye);
    }
    // 腿部液压杆连接
    px(ox+14, by+22, 4, 5, C.metLt);

    // 2. 躯干与背包 (核心部件)
    // 主躯干
    px(ox+9, by+12, 14, 11, C.out);
    px(ox+10, by+13, 12, 9, C.bodyLt); // 生锈米色主甲

    if (dir === 'up') {
      // 背面：巨大的蜗牛壳状集装箱背包
      px(ox+11, by+10, 10, 12, C.out);
      px(ox+12, by+11, 8, 10, C.shellDk);
      px(ox+13, by+13, 6, 6, C.shellLt);
      px(ox+15, by+15, 2, 2, C.inv); // 背包中央高光
    } else {
      // 正面/侧面：背包侧视
      px(ox+18, by+10, 9, 12, C.out);
      px(ox+19, by+11, 7, 10, C.shellDk);
      px(ox+21, by+13, 3, 6, C.shellLt);
      // 胸前细节
      px(ox+13, by+16, 6, 4, C.metLt); // 检修口
      px(ox+15, by+17, 2, 2, C.acc);  // 橙色警示灯
    }

    // 3. 手臂 (细长多关节)
    const armY = by + 16;
    if (dir === 'up') {
      // 背面看手臂自然垂在两侧
      px(ox+6, armY, 3, 8, C.out); px(ox+7, armY+1, 1, 6, C.metDk);
      px(ox+23, armY, 3, 8, C.out); px(ox+24, armY+1, 1, 6, C.metDk);
    } else {
      // 正面/侧面看手臂
      const offset = (dir === 'down' && s === 1) ? 2 : 0; // 简单的摆臂动画
      // 左臂 (画面右侧)
      px(ox+23, armY+offset, 3, 8, C.out); px(ox+24, armY+1+offset, 1, 6, C.metDk);
      // 右臂 (画面左侧)
      px(ox+6, armY-offset, 3, 8, C.out); px(ox+7, armY+1-offset, 1, 6, C.metDk);
      // 手部钳子
      px(ox+5, armY+7-offset, 5, 2, C.out);
      px(ox+22, armY+7+offset, 5, 2, C.out);
    }

    // 4. 头部 (圆润监视器)
    px(ox+11, by+4, 10, 8, C.out);
    px(ox+12, by+5, 8, 6, C.metDk); // 金属色头壳
    
    if (dir === 'down') {
      // 正面：黄色独眼监视器
      px(ox+15, by+7, 2, 2, C.eye);
      px(ox+14, by+10, 4, 1, C.out); // 嘴部散热栅
    } else if (dir === 'up') {
      // 背面：后脑勺
      px(ox+14, by+7, 4, 4, C.metLt);
    } else {
      // 侧面：独眼侧视
      const eyeX = (dir === 'left') ? ox+12 : ox+18;
      px(eyeX, by+7, 2, 2, C.eye);
    }
  }

export { drawSentinel, drawScalpel, drawHound, drawGhost, drawHeavyMetal, drawShrine, drawScavenger };


/* ===== 对话立绘（用户原稿原样移植，NPC.html/NPC1.html）===== */
function drawSentinelDialog(ox, oy) {
  const dk = '#23382e', md = '#365747', lt = '#4e7a64', met = '#78909c', eye = '#ff1744';
  // 巨型肩甲与胸甲
  px(ox+6, oy+30, 52, 32, OUT);
  px(ox+8, oy+32, 48, 28, md);
  px(ox+14, oy+34, 36, 12, lt);
  px(ox+4, oy+26, 12, 22, OUT); px(ox+6, oy+28, 8, 18, met);
  px(ox+48, oy+26, 12, 22, OUT); px(ox+50, oy+28, 8, 18, met);
  // 胸口编号条
  px(ox+20, oy+48, 24, 6, OUT);
  px(ox+22, oy+50, 8, 2, '#ffab00');
  // 头部与红光扫描器
  px(ox+16, oy+10, 32, 22, OUT);
  px(ox+18, oy+12, 28, 18, dk);
  px(ox+20, oy+18, 24, 5, OUT);
  px(ox+21, oy+19, 22, 3, eye);
  px(ox+26, oy+19, 6, 3, '#ff8a80');
}

function drawScalpelDialog(ox, oy) {
  const wht = '#eceff1', gry = '#b0bec5', blu = '#0288d1', eye = '#00e5ff', cr = '#e53935';
  // 背后的手术机械臂
  px(ox+8, oy+12, 6, 26, OUT); px(ox+10, oy+14, 2, 20, gry);
  px(ox+6, oy+10, 6, 4, blu);
  px(ox+50, oy+12, 6, 26, OUT); px(ox+52, oy+14, 2, 20, gry);
  px(ox+52, oy+10, 6, 4, blu);
  // 躯干
  px(ox+14, oy+32, 36, 30, OUT);
  px(ox+16, oy+34, 32, 26, wht);
  px(ox+18, oy+34, 6, 26, gry);
  // 胸口红十字
  px(ox+30, oy+42, 4, 12, cr);
  px(ox+26, oy+46, 12, 4, cr);
  // 头部
  px(ox+20, oy+10, 24, 22, OUT);
  px(ox+22, oy+12, 20, 18, wht);
  px(ox+27, oy+17, 10, 8, OUT);
  px(ox+29, oy+19, 6, 4, eye);
}

function drawHoundDialog(ox, oy) {
  const snd = '#d4a373', dkSnd = '#bc8a5f', blk = '#2b2d42', scf = '#9b2226', vis = '#ffb703';
  // 躯干与肩甲
  px(ox+12, oy+32, 40, 30, OUT);
  px(ox+14, oy+34, 36, 26, snd);
  px(ox+20, oy+42, 24, 12, dkSnd);
  // 战术围巾
  px(ox+14, oy+28, 36, 8, OUT);
  px(ox+16, oy+30, 32, 5, scf);
  px(ox+10, oy+32, 8, 18, scf);
  // 头部与防沙护目镜
  px(ox+18, oy+8, 28, 22, OUT);
  px(ox+20, oy+10, 24, 18, snd);
  px(ox+20, oy+16, 24, 6, OUT);
  px(ox+22, oy+17, 20, 4, vis);
  px(ox+24, oy+17, 6, 2, '#ffffff');
}

function drawGhostDialog(ox, oy) {
  const holo = '#00f5d4', holoDk = '#00bbf9', glitch = '#ff007f';
  // 全息长发与半身轮廓
  px(ox+14, oy+12, 36, 48, holoDk);
  px(ox+18, oy+10, 28, 46, holo);
  // 面部留白与全息双眼
  px(ox+22, oy+16, 20, 18, '#121417');
  px(ox+25, oy+23, 4, 4, holo);
  px(ox+35, oy+23, 4, 4, holo);
  // 故障错位条纹
  px(ox+10, oy+28, 44, 2, glitch);
  px(ox+12, oy+44, 40, 2, glitch);
  px(ox+8, oy+18, 3, 3, holo);
  px(ox+52, oy+36, 3, 3, glitch);
}

function drawHeavyMetalDialog(ox, oy) {
  const yel = '#ffb703', dkYel = '#fb8500', met = '#546e7a', metLt = '#90a4ae', box = '#6d4c41';
  // 堡垒装甲底座与警示纹
  px(ox+6, oy+36, 52, 26, OUT);
  px(ox+8, oy+38, 48, 22, yel);
  for (let x = 10; x < 52; x += 8) {
    px(ox+x, oy+52, 4, 6, OUT);
  }
  // 左侧弹药箱
  px(ox+8, oy+22, 16, 16, OUT);
  px(ox+10, oy+24, 12, 12, box);
  // 右侧重型加特林炮管
  px(ox+44, oy+14, 14, 24, OUT);
  px(ox+46, oy+16, 10, 20, met);
  px(ox+48, oy+18, 2, 16, metLt);
  px(ox+52, oy+18, 2, 16, metLt);
  // 中央操纵员机甲上半身
  px(ox+22, oy+16, 20, 20, OUT);
  px(ox+24, oy+18, 16, 16, dkYel);
  px(ox+27, oy+22, 10, 4, '#00e5ff');
}

function drawShrineDialog(ox, oy) {
  const red = '#9b2226', dkRed = '#641220', hat = '#ca6702', hatLt = '#ee9b00', eye = '#ffd166';
  // 电子僧袍双肩
  px(ox+10, oy+30, 44, 32, OUT);
  px(ox+12, oy+32, 40, 28, red);
  px(ox+22, oy+32, 20, 28, dkRed);
  // 芯片数码念珠
  for (let i = 0; i < 5; i++) {
    px(ox+20 + i * 5, oy+38 + (i % 2) * 2, 4, 4, eye);
  }
  // 斗笠阴影面部
  px(ox+20, oy+20, 24, 12, OUT);
  px(ox+30, oy+24, 4, 4, eye); // 锐利金黄传感器
  // 巨型金属斗笠
  px(ox+6, oy+16, 52, 6, OUT);
  px(ox+12, oy+10, 40, 6, OUT);
  px(ox+20, oy+6, 24, 4, OUT);
  px(ox+8, oy+17, 48, 4, hat);
  px(ox+14, oy+11, 36, 4, hatLt);
}

function drawScavengerDialog(ox, oy) {
    // 头部特写 (放大版)
    px(ox+16, oy+8, 32, 24, C.out);
    px(ox+18, oy+10, 28, 20, C.metDk); // 头壳
    // 巨型黄色独眼
    px(ox+26, oy+14, 12, 12, C.out);
    px(ox+28, oy+16, 8, 8, C.eye);
    px(ox+30, oy+18, 4, 4, C.metLt); // 瞳孔细节
    // 额头标识
    px(ox+29, oy+4, 6, 4, C.out);
    px(ox+30, oy+5, 4, 2, C.acc); // 橙色警示块

    // 躯干部分特写
    px(ox+12, oy+30, 40, 30, C.out);
    px(ox+14, oy+32, 36, 26, C.bodyLt); // 生锈米色甲
    // 胸前破旧徽章 (例如一个回收标志的抽象)
    px(ox+26, oy+40, 12, 12, C.out);
    px(ox+28, oy+42, 8, 8, C.metLt);
    px(ox+30, oy+44, 4, 4, C.acc); // 橙色内圈
    
    // 缆线细节
    px(ox+10, oy+20, 4, 16, C.metDk);
    px(ox+50, oy+20, 4, 16, C.metDk);
  }

export { drawSentinelDialog, drawScalpelDialog, drawHoundDialog, drawGhostDialog, drawHeavyMetalDialog, drawShrineDialog, drawScavengerDialog };


/* ===== 村民 NPC（用户原稿 村民NPC.html，3 款）===== */
function drawWrench(ox, oy, dir, step) {
  const bob = (step === 1 || step === 3) ? 1 : 0;
  const by = oy + bob;
  const blue = '#3a506b', apron = '#8d5524', metal = '#90a4ae', spark = '#ffea00';

  // 双腿
  px(ox+10, by+22, 4, 8, OUT); px(ox+11, by+23, 2, 6, '#212529');
  px(ox+18, by+22, 4, 8, OUT); px(ox+19, by+23, 2, 6, '#212529');

  // 工装躯干 + 皮围裙
  px(ox+9, by+11, 14, 12, OUT);
  px(ox+10, by+12, 12, 10, blue);
  px(ox+11, by+14, 10, 8, apron);
  // 双臂（工装袖 + 深色手套）
  px(ox+5, by+12, 4, 9, OUT);  px(ox+6, by+13, 2, 7, blue);
  px(ox+5, by+19, 4, 4, OUT);  px(ox+6, by+20, 2, 2, '#212529');
  px(ox+23, by+12, 4, 9, OUT); px(ox+24, by+13, 2, 7, '#2b3d52');
  px(ox+23, by+19, 4, 4, OUT); px(ox+24, by+20, 2, 2, '#212529');

  // 背部大扳手轮廓
  if (dir === 'up' || dir === 'side') {
    px(ox+22, by+8, 3, 14, metal);
    px(ox+21, by+7, 5, 3, metal);
  }

  // 焊接面罩头部
  px(ox+11, by+4, 10, 8, OUT);
  px(ox+12, by+5, 8, 6, apron);
  if (dir === 'down') {
    px(ox+13, by+7, 6, 3, '#111111'); // 黑色面罩窗
    px(ox+14, by+8, 4, 1, spark);   // 焊接反光
  }
}

function drawSprout(ox, oy, dir, step) {
  const bob = (step % 2 === 1) ? 1 : 0;
  const by = oy + bob;
  const grn = '#588157', wht = '#dad7cd', glass = '#a9d6e5', leaf = '#38b000';

  // 支撑腿
  px(ox+11, by+22, 4, 8, OUT); px(ox+12, by+23, 2, 6, wht);
  px(ox+17, by+22, 4, 8, OUT); px(ox+18, by+23, 2, 6, wht);

  // 躯干与水箱
  px(ox+9, by+11, 14, 12, OUT);
  px(ox+10, by+12, 12, 10, wht);
  px(ox+12, by+14, 8, 6, grn);
  // 双臂（白防护服袖 + 绿手套）
  px(ox+5, by+12, 4, 9, OUT);  px(ox+6, by+13, 2, 7, wht);
  px(ox+5, by+19, 4, 4, OUT);  px(ox+6, by+20, 2, 2, grn);
  px(ox+23, by+12, 4, 9, OUT); px(ox+24, by+13, 2, 7, '#c4c1b6');
  px(ox+23, by+19, 4, 4, OUT); px(ox+24, by+20, 2, 2, grn);

  // 圆顶透明玻璃头罩
  px(ox+10, by+3, 12, 9, OUT);
  px(ox+11, by+4, 10, 7, glass);
  if (dir === 'down' || dir === 'side') {
    px(ox+15, by+6, 2, 3, leaf); // 内部小绿芽
  }
}

function drawVinyl(ox, oy, dir, step) {
  const bob = (step === 1 || step === 3) ? 1 : 0;
  const by = oy + bob;
  const pur = '#560bad', hat = '#240046', lens = '#b5179e', gold = '#ffd166';

  // 双腿
  px(ox+10, by+22, 4, 8, OUT); px(ox+11, by+23, 2, 6, '#10002b');
  px(ox+18, by+22, 4, 8, OUT); px(ox+19, by+23, 2, 6, '#10002b');

  // 华丽大衣躯干
  px(ox+9, by+11, 14, 12, OUT);
  px(ox+10, by+12, 12, 10, pur);
  px(ox+14, by+14, 4, 6, gold); // 领结/胸针
  // 双臂（紫大衣袖 + 金袖口）
  px(ox+5, by+12, 4, 9, OUT);  px(ox+6, by+13, 2, 7, pur);
  px(ox+5, by+18, 4, 3, OUT);  px(ox+6, by+18, 2, 2, gold);
  px(ox+23, by+12, 4, 9, OUT); px(ox+24, by+13, 2, 7, '#3f0880');
  px(ox+23, by+18, 4, 3, OUT); px(ox+24, by+18, 2, 2, gold);

  // 呢帽与解码镜头部
  px(ox+11, by+5, 10, 7, OUT);
  px(ox+12, by+3, 8, 3, hat); // 帽冠
  px(ox+9, by+6, 14, 2, hat);  // 帽檐
  if (dir === 'down') {
    px(ox+15, by+8, 4, 2, lens); // 解码镜
  } else if (dir === 'side') {
    px(ox+17, by+8, 3, 2, lens);
  }
}

function drawWrenchDialog(ox, oy) {
  const blue = '#3a506b', apron = '#8d5524', metal = '#90a4ae', spark = '#ffea00';
  // 躯干与围裙
  px(ox+14, oy+32, 36, 30, OUT);
  px(ox+16, oy+34, 32, 26, blue);
  px(ox+18, oy+38, 28, 22, apron);
  // 口袋里的工具
  px(ox+22, oy+42, 6, 12, metal);
  px(ox+24, oy+38, 2, 6, spark);
  // 头部面罩
  px(ox+18, oy+8, 28, 24, OUT);
  px(ox+20, oy+10, 24, 20, apron);
  px(ox+24, oy+16, 16, 8, '#111111');
  px(ox+27, oy+18, 10, 3, spark);
}

function drawSproutDialog(ox, oy) {
  const grn = '#588157', wht = '#dad7cd', glass = '#a9d6e5', leaf = '#38b000';
  // 躯干
  px(ox+14, oy+32, 36, 30, OUT);
  px(ox+16, oy+34, 32, 26, wht);
  px(ox+22, oy+38, 20, 16, grn);
  // 巨型透明玻璃头罩
  px(ox+16, oy+4, 32, 28, OUT);
  px(ox+18, oy+6, 28, 24, glass);
  // 头罩内发光植物
  px(ox+28, oy+14, 8, 12, leaf);
  px(ox+24, oy+18, 4, 6, leaf);
  px(ox+36, oy+18, 4, 6, leaf);
}

function drawVinylDialog(ox, oy) {
  const pur = '#560bad', hat = '#240046', lens = '#b5179e', gold = '#ffd166';
  // 躯干与大衣
  px(ox+14, oy+32, 36, 30, OUT);
  px(ox+16, oy+34, 32, 26, pur);
  px(ox+26, oy+38, 12, 8, gold);
  // 呢帽与头部
  px(ox+18, oy+12, 28, 20, OUT);
  px(ox+20, oy+8, 24, 6, hat); // 帽冠
  px(ox+14, oy+14, 36, 4, hat); // 帽檐
  // 单边黑胶解码镜
  px(ox+26, oy+20, 8, 6, OUT);
  px(ox+28, oy+22, 4, 2, lens);
}

export { drawWrench, drawSprout, drawVinyl, drawWrenchDialog, drawSproutDialog, drawVinylDialog };
