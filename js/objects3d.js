// teisan · 多格对象整体绘制（解决「7 个小房子拼成 1 栋町屋」的问题）
// 每个函数签名: (g, W, H) —— W/H 是像素尺寸（= 格数 × cellSize）
// 规则：光源左上、三档明暗、脚下投影

import { bindCtx, drawSentinel, drawScalpel, drawHound, drawGhost, drawHeavyMetal, drawShrine, drawScavenger,
         drawWrench, drawSprout, drawVinyl } from './npc-art.js';

const C = {
  woodTop:'#a07a45', woodSide:'#6b4a2f', woodFront:'#4a3423',
  roofTop:'#4a5a70', roofSide:'#2a3446', roofFront:'#1f2733',
  wallTop:'#e8eefc', wallSide:'#c2ccdb', wallFront:'#8a93a6',
  toriiTop:'#e05a45', toriiSide:'#a83a2c', toriiFront:'#7a2a20',
  metalTop:'#aab8c8', metalSide:'#6b7688', metalFront:'#4a525c',
  orangeTop:'#f07428', orangeSide:'#b84a12', orangeFront:'#7a300c',
  rustTop:'#8a6a3c', rustSide:'#6b4a2f', rustFront:'#4a3423',
  greenTop:'#5f9c46', greenSide:'#3d7434', greenFront:'#244a22',
  sakuraTop:'#f5b8d4', sakuraSide:'#d98aae', sakuraFront:'#a8607e',
  stoneTop:'#a2916b', stoneSide:'#8a7c5a', stoneFront:'#5a5044',
  waterTop:'#3f8fb8', waterSide:'#2a6b8c', waterFront:'#1f4f6b',
  white:'#e8eefc', dark:'#141a24'
};

function shadow(g, cx, by, w, h){
  g.save(); g.fillStyle='rgba(0,0,0,0.30)';
  g.beginPath(); g.ellipse(cx, by-h*0.10, w*0.46, h*0.13, 0,0,Math.PI*2); g.fill(); g.restore();
}

/* 町屋：木墙 + 出檐瓦顶 + 门 + 两扇窗 */
export function machiya(g, W, H){
  const wallH = H*0.52, roofH = H*0.30, baseY = H*0.96;
  const x = W*0.06, w = W*0.88;
  shadow(g, W*0.5, baseY, w, wallH);
  // 墙
  g.fillStyle=C.woodFront; g.fillRect(x, baseY-wallH, w, wallH);
  g.fillStyle=C.woodSide;  g.fillRect(x+w*0.86, baseY-wallH, w*0.14, wallH);
  g.fillStyle=C.woodTop;   g.fillRect(x, baseY-wallH, w*0.10, wallH);
  // 窗（暖光）
  const wy = baseY-wallH*0.74, wh = wallH*0.28;
  [0.14, 0.62].forEach(function(px){
    g.fillStyle='#ffb000'; g.fillRect(x+w*px, wy, w*0.20, wh);
    g.fillStyle='rgba(255,176,0,0.22)'; g.fillRect(x+w*px-2, wy-2, w*0.20+4, wh+4);
  });
  // 门
  g.fillStyle='#241a12'; g.fillRect(x+w*0.42, baseY-wallH*0.72, w*0.16, wallH*0.72);
  // 屋顶（梯形，出檐）
  const ry = baseY-wallH;
  g.fillStyle=C.roofFront;
  g.beginPath();
  g.moveTo(x-W*0.07, ry); g.lineTo(x+w*0.20, ry-roofH);
  g.lineTo(x+w*0.80, ry-roofH); g.lineTo(x+w*1.07, ry);
  g.closePath(); g.fill();
  // 屋顶受光面
  g.fillStyle=C.roofTop;
  g.beginPath();
  g.moveTo(x-W*0.07, ry); g.lineTo(x+w*0.20, ry-roofH);
  g.lineTo(x+w*0.50, ry-roofH); g.lineTo(x+w*0.50, ry);
  g.closePath(); g.fill();
  // 屋脊高光 + 瓦纹
  g.fillStyle='rgba(255,255,255,0.28)'; g.fillRect(x+w*0.20, ry-roofH, w*0.60, Math.max(1,H*0.02));
  g.strokeStyle='rgba(0,0,0,0.22)'; g.lineWidth=Math.max(1,H*0.012);
  for(let k=1;k<5;k++){
    const t=k/5;
    g.beginPath();
    g.moveTo(x-W*0.07+(W*0.27)*t, ry-roofH*t+ry*(1-t));
    g.lineTo(x+w*1.07-(W*0.27)*t, ry-roofH*t+ry*(1-t));
    g.stroke();
  }
  // 檐下阴影
  g.fillStyle='rgba(0,0,0,0.28)'; g.fillRect(x, ry, w, Math.max(2,H*0.04));
}

/* 鸟居：两根朱红柱 + 笠木 + 贯 */
export function torii(g, W, H){
  const baseY=H*0.97, colW=W*0.11, colX=[W*0.20, W*0.69];
  shadow(g, W*0.5, baseY, W*0.7, H*0.4);
  colX.forEach(function(cx){
    g.fillStyle=C.toriiFront; g.fillRect(cx, H*0.22, colW, baseY-H*0.22);
    g.fillStyle=C.toriiTop;   g.fillRect(cx, H*0.22, colW*0.38, baseY-H*0.22);
  });
  // 笠木（上横梁，两端上翘）
  g.fillStyle=C.toriiFront;
  g.beginPath();
  g.moveTo(W*0.06, H*0.20); g.lineTo(W*0.94, H*0.20);
  g.lineTo(W*0.90, H*0.26); g.lineTo(W*0.10, H*0.26);
  g.closePath(); g.fill();
  g.fillStyle=C.toriiTop; g.fillRect(W*0.06, H*0.20, W*0.88, H*0.025);
  g.fillStyle='rgba(255,255,255,0.25)'; g.fillRect(W*0.06, H*0.20, W*0.88, Math.max(1,H*0.012));
  // 贯（下横梁）
  g.fillStyle=C.toriiFront; g.fillRect(W*0.12, H*0.40, W*0.76, H*0.055);
  g.fillStyle=C.toriiSide;  g.fillRect(W*0.12, H*0.44, W*0.76, H*0.015);
}

/* 天守阁：三层白墙黑瓦 + 金饰 */
export function castle(g, W, H){
  const baseY=H*0.97;
  shadow(g, W*0.5, baseY, W*0.7, H*0.5);
  const tiers=[[0.92,0.26,0.10],[0.70,0.24,0.38],[0.48,0.22,0.64]];
  tiers.forEach(function(t){
    const w=W*t[0], hh=H*t[1], yy=baseY-H*t[2], x=(W-w)/2;
    // 石垣/墙
    g.fillStyle=C.wallFront; g.fillRect(x, yy-hh, w, hh);
    g.fillStyle=C.wallSide;  g.fillRect(x+w*0.82, yy-hh, w*0.18, hh);
    g.fillStyle=C.wallTop;   g.fillRect(x, yy-hh, w*0.10, hh);
    // 窗
    g.fillStyle='#2a3446';
    for(let k=1;k<=3;k++){ g.fillRect(x+w*(0.15*k+0.05), yy-hh*0.62, w*0.08, hh*0.24); }
    // 瓦檐
    const ry=yy-hh;
    g.fillStyle=C.roofFront; g.fillRect(x-w*0.08, ry-H*0.035, w*1.16, H*0.035);
    g.fillStyle=C.roofTop;   g.fillRect(x-w*0.08, ry-H*0.055, w*1.16, H*0.022);
    g.fillStyle='rgba(255,255,255,0.30)'; g.fillRect(x-w*0.08, ry-H*0.055, w*1.16, Math.max(1,H*0.010));
    // 金鯱
    g.fillStyle='#f0b429'; g.fillRect(x+w*0.46, ry-H*0.11, w*0.08, H*0.055);
  });

  // 门洞（底层正中，拱形）
  const dw = W*0.18, dh = H*0.17, dx = (W-dw)/2, dy = baseY-dh;
  g.fillStyle='#120e0a';
  g.beginPath();
  g.moveTo(dx, baseY);
  g.lineTo(dx, dy+dw*0.5);
  g.arc(dx+dw/2, dy+dw*0.5, dw/2, Math.PI, 0);
  g.lineTo(dx+dw, baseY);
  g.closePath(); g.fill();
  g.strokeStyle='rgba(232,222,200,0.45)'; g.lineWidth=Math.max(1, W*0.025);
  g.beginPath();
  g.moveTo(dx, baseY); g.lineTo(dx, dy+dw*0.5);
  g.arc(dx+dw/2, dy+dw*0.5, dw/2, Math.PI, 0);
  g.lineTo(dx+dw, baseY);
  g.stroke();
  g.fillStyle='rgba(255,176,0,0.16)';
  g.fillRect(dx+dw*0.15, dy+dw*0.6, dw*0.70, dh*0.8);
}

/* 水塔 */
export function watertower(g, W, H){
  const baseY=H*0.97, tankH=H*0.30, tankW=W*0.62, tx=(W-tankW)/2;
  shadow(g, W*0.5, baseY, W*0.5, H*0.3);
  // 支柱（交叉）
  g.strokeStyle=C.metalFront; g.lineWidth=Math.max(2,W*0.07);
  g.beginPath(); g.moveTo(W*0.28,baseY); g.lineTo(W*0.44,H*0.42); g.stroke();
  g.beginPath(); g.moveTo(W*0.72,baseY); g.lineTo(W*0.56,H*0.42); g.stroke();
  g.beginPath(); g.moveTo(W*0.28,baseY); g.lineTo(W*0.62,H*0.62); g.stroke();
  g.beginPath(); g.moveTo(W*0.72,baseY); g.lineTo(W*0.38,H*0.62); g.stroke();
  // 罐体
  g.fillStyle=C.metalFront; g.fillRect(tx, H*0.16, tankW, tankH);
  g.fillStyle=C.metalSide;  g.fillRect(tx+tankW*0.78, H*0.16, tankW*0.22, tankH);
  g.fillStyle=C.metalTop;   g.fillRect(tx, H*0.16, tankW, H*0.06);
  g.fillStyle='rgba(255,255,255,0.28)'; g.fillRect(tx, H*0.16, tankW, Math.max(1,H*0.015));
  // 警示条
  g.fillStyle=C.orangeFront; g.fillRect(tx+tankW*0.18, H*0.28, tankW*0.64, H*0.05);
}

/* 集装箱 */
export function container(g, W, H){
  const baseY=H*0.95, h=H*0.72;
  shadow(g, W*0.5, baseY, W*0.86, h);
  g.fillStyle=C.orangeFront; g.fillRect(W*0.05, baseY-h, W*0.90, h);
  g.fillStyle=C.orangeSide;  g.fillRect(W*0.05+W*0.90*0.82, baseY-h, W*0.90*0.18, h);
  g.fillStyle=C.orangeTop;   g.fillRect(W*0.05, baseY-h, W*0.90, H*0.14);
  g.fillStyle='rgba(255,255,255,0.25)'; g.fillRect(W*0.05, baseY-h, W*0.90, Math.max(1,H*0.02));
  // 竖凹槽
  g.fillStyle='rgba(0,0,0,0.22)';
  for(let k=1;k<8;k++){ g.fillRect(W*0.05+W*0.90*(k/8), baseY-h+H*0.14, Math.max(1,W*0.02), h-H*0.14); }
}

/* 废车 */
export function wreck(g, W, H){
  const baseY=H*0.92, h=H*0.42;
  shadow(g, W*0.5, baseY, W*0.8, h*1.6);
  g.fillStyle=C.rustFront; g.fillRect(W*0.08, baseY-h, W*0.84, h);
  g.fillStyle=C.rustSide;  g.fillRect(W*0.08+W*0.84*0.84, baseY-h, W*0.84*0.16, h);
  g.fillStyle=C.rustTop;   g.fillRect(W*0.08, baseY-h, W*0.84, H*0.10);
  // 车顶
  g.fillStyle='#6b7688'; g.fillRect(W*0.24, baseY-h-H*0.16, W*0.44, H*0.16);
  g.fillStyle='#2f3540'; g.fillRect(W*0.12, baseY-H*0.08, W*0.18, H*0.08);
  g.fillRect(W*0.70, baseY-H*0.08, W*0.18, H*0.08);
}

/* 石灯笼 */
export function lantern(g, W, H){
  const baseY=H*0.96;
  shadow(g, W*0.5, baseY, W*0.7, H*0.3);
  g.fillStyle=C.stoneFront; g.fillRect(W*0.30, baseY-H*0.22, W*0.40, H*0.22);
  g.fillStyle=C.stoneSide;  g.fillRect(W*0.30+W*0.40*0.75, baseY-H*0.22, W*0.40*0.25, H*0.22);
  g.fillStyle=C.stoneFront; g.fillRect(W*0.36, baseY-H*0.44, W*0.28, H*0.22);
  g.fillStyle='#ffb000';    g.fillRect(W*0.42, baseY-H*0.40, W*0.16, H*0.14);
  g.fillStyle='rgba(255,176,0,0.30)'; g.fillRect(W*0.36, baseY-H*0.46, W*0.28, H*0.26);
  g.fillStyle=C.stoneTop;   g.fillRect(W*0.26, baseY-H*0.58, W*0.48, H*0.14);
  g.fillStyle='rgba(255,255,255,0.22)'; g.fillRect(W*0.26, baseY-H*0.58, W*0.48, Math.max(1,H*0.02));
}

/* 贩卖机 */
export function vending(g, W, H){
  const baseY=H*0.95, h=H*0.78;
  shadow(g, W*0.5, baseY, W*0.7, h);
  g.fillStyle=C.white;      g.fillRect(W*0.18, baseY-h, W*0.64, h);
  g.fillStyle='#c2ccdb';    g.fillRect(W*0.18+W*0.64*0.84, baseY-h, W*0.64*0.16, h);
  g.fillStyle='#f5f8ff';    g.fillRect(W*0.18, baseY-h, W*0.64, H*0.08);
  g.fillStyle=C.orangeFront; g.fillRect(W*0.24, baseY-h*0.84, W*0.52, H*0.10);
  g.fillStyle='#45e8ff';     g.fillRect(W*0.24, baseY-h*0.60, W*0.52, H*0.26);
  g.fillStyle='#2f3540';     g.fillRect(W*0.28, baseY-h*0.26, W*0.44, H*0.14);
}

/* 松林（整块多棵树） */
export function grove(g, W, H){
  const n = Math.max(2, Math.round(W/48));
  for(let i=0;i<n;i++){
    const cx = W*(0.5+i)/n, baseY = H*0.92, th=H*0.22, cw=W/n*0.9;
    g.fillStyle=C.greenFront; g.fillRect(cx-th*0.12, baseY-th, th*0.24, th);
    [[0.95,0.30],[0.78,0.26],[0.60,0.22]].forEach(function(L,k){
      const y=baseY-th-H*0.5*(k*0.30);
      g.fillStyle=C.greenFront;
      g.beginPath(); g.ellipse(cx, y, cw*L[0]/2, H*L[1]*0.5, 0,0,Math.PI*2); g.fill();
      g.fillStyle=k===0?C.greenSide:C.greenTop;
      g.beginPath(); g.ellipse(cx-cw*0.03, y-H*0.05, cw*L[0]*0.42, H*L[1]*0.34, 0,0,Math.PI*2); g.fill();
      g.fillStyle='rgba(255,255,255,0.16)';
      g.beginPath(); g.ellipse(cx-cw*0.07, y-H*0.08, cw*L[0]*0.20, H*L[1]*0.15, 0,0,Math.PI*2); g.fill();
    });
  }
}

/* 樱花树 */
export function sakura(g, W, H){ groveSakura(g, W, H); }
function groveSakura(g, W, H){
  const cx=W*0.5, baseY=H*0.93, th=H*0.24, cw=W*0.86;
  shadow(g, cx, baseY, cw*0.5, H*0.2);
  g.fillStyle='#4a3423'; g.fillRect(cx-th*0.10, baseY-th, th*0.20, th);
  [[0.95,0.32],[0.76,0.28],[0.56,0.24]].forEach(function(L,k){
    const y=baseY-th-H*0.50*(k*0.30);
    g.fillStyle=C.sakuraFront;
    g.beginPath(); g.ellipse(cx, y, cw*L[0]/2, H*L[1]*0.5, 0,0,Math.PI*2); g.fill();
    g.fillStyle=k===0?C.sakuraSide:C.sakuraTop;
    g.beginPath(); g.ellipse(cx-cw*0.03, y-H*0.05, cw*L[0]*0.42, H*L[1]*0.34, 0,0,Math.PI*2); g.fill();
    g.fillStyle='rgba(255,255,255,0.22)';
    g.beginPath(); g.ellipse(cx-cw*0.07, y-H*0.08, cw*L[0]*0.20, H*L[1]*0.15, 0,0,Math.PI*2); g.fill();
  });
}

/* 池塘（不规则） */
export function pond(g, W, H){
  g.fillStyle=C.waterFront;
  g.beginPath(); g.ellipse(W*0.5, H*0.55, W*0.46, H*0.40, 0,0,Math.PI*2); g.fill();
  g.fillStyle=C.waterTop;
  g.beginPath(); g.ellipse(W*0.48, H*0.50, W*0.40, H*0.34, 0,0,Math.PI*2); g.fill();
  g.fillStyle=C.waterSide;
  for(let i=0;i<8;i++){
    const y=H*(0.35+i*0.06);
    g.fillRect(W*(0.18+((i%3)*0.06)), y, W*0.28, Math.max(1,H*0.012));
  }
  g.fillStyle='rgba(255,255,255,0.35)';
  g.fillRect(W*0.30, H*0.34, W*0.16, Math.max(1,H*0.015));
}

/* 水田（田埂 + 水面） */
export function paddy(g, W, H){
  g.fillStyle='#2b4a26'; g.fillRect(0,0,W,H);
  g.fillStyle='#3d6b34'; g.fillRect(W*0.04, H*0.04, W*0.92, H*0.92);
  g.fillStyle=C.waterFront;
  const rows=Math.max(2,Math.round(H/24));
  for(let r=0;r<rows;r++){
    const y=h0(H,r,rows);
    g.fillRect(W*0.08, y, W*0.84, H*0.06);
  }
  g.fillStyle=C.waterTop;
  for(let r=0;r<rows;r++){ const y=h0(H,r,rows); g.fillRect(W*0.08, y, W*0.84, Math.max(1,H*0.02)); }
  function h0(H,r,n){ return H*(0.14+r*0.70/n); }
}

/* 电线杆 */
export function denchu(g, W, H){
  const cx=W*0.5;
  shadow(g, cx, H*0.97, W*0.5, H*0.3);
  g.fillStyle=C.woodFront; g.fillRect(cx-W*0.09, H*0.08, W*0.18, H*0.88);
  g.fillStyle=C.woodTop;   g.fillRect(cx-W*0.09, H*0.08, W*0.07, H*0.88);
  g.fillStyle=C.woodFront; g.fillRect(W*0.04, H*0.18, W*0.92, H*0.06);
  g.fillRect(W*0.14, H*0.30, W*0.72, H*0.05);
  g.strokeStyle='rgba(24,30,40,0.75)'; g.lineWidth=Math.max(1,H*0.012);
  g.beginPath(); g.moveTo(W*0.04,H*0.20); g.lineTo(0,H*0.28); g.stroke();
  g.beginPath(); g.moveTo(W*0.96,H*0.20); g.lineTo(W,H*0.28); g.stroke();
}

/* 围栏（横排） */
export function fence(g, W, H){
  g.fillStyle=C.woodFront;
  g.fillRect(0, H*0.42, W, H*0.10);
  g.fillRect(0, H*0.66, W, H*0.10);
  const n=Math.max(2,Math.round(W/32));
  for(let i=0;i<n;i++){
    const x=W*(i+0.5)/n - W*0.022;
    g.fillStyle=C.woodFront; g.fillRect(x, H*0.22, W*0.045, H*0.72);
    g.fillStyle=C.woodTop;   g.fillRect(x, H*0.22, W*0.018, H*0.72);
  }
  g.fillStyle='rgba(255,255,255,0.16)'; g.fillRect(0, H*0.42, W, Math.max(1,H*0.02));
}

/* 竖向围栏（沿 y 方向） */
export function fence_v(g, W, H){
  g.fillStyle=C.woodFront;
  g.fillRect(W*0.30, 0, W*0.10, H);
  g.fillRect(W*0.60, 0, W*0.10, H);
  const n=Math.max(2,Math.round(H/28));
  for(let i=0;i<n;i++){
    const y=H*(i+0.5)/n - H*0.022;
    g.fillStyle=C.woodFront; g.fillRect(W*0.16, y, W*0.68, H*0.045);
    g.fillStyle=C.woodTop;   g.fillRect(W*0.16, y, W*0.22, H*0.045);
  }
}



/* ===== 学习中心：青蓝配色的町屋变体 ===== */
export function school(g, W, H){
  const wallH = H*0.52, roofH = H*0.30, baseY = H*0.96;
  const x = W*0.06, w = W*0.88;
  shadow(g, W*0.5, baseY, w, wallH);
  // 墙（青灰）
  g.fillStyle='#6b83a8'; g.fillRect(x, baseY-wallH, w, wallH);
  g.fillStyle='#4e6382'; g.fillRect(x+w*0.86, baseY-wallH, w*0.14, wallH);
  g.fillStyle='#8ba3c4'; g.fillRect(x, baseY-wallH, w*0.10, wallH);
  // 窗（暖光，更大更像教室）
  const wy = baseY-wallH*0.72, wh = wallH*0.38;
  [0.12, 0.64].forEach(function(px){        // 一边一个窗
    g.fillStyle='#ffd066'; g.fillRect(x+w*px, wy, w*0.22, wh);
    g.fillStyle='rgba(255,208,102,0.25)'; g.fillRect(x+w*px-2, wy-2, w*0.22+4, wh+4);
  });
  // 门
  g.fillStyle='#1e2a3a'; g.fillRect(x+w*0.42, baseY-wallH*0.72, w*0.16, wallH*0.72);
  // 屋顶（深蓝瓦）
  const ry = baseY-wallH;
  g.fillStyle='#223a55';
  g.beginPath();
  g.moveTo(x-W*0.07, ry); g.lineTo(x+w*0.20, ry-roofH);
  g.lineTo(x+w*0.80, ry-roofH); g.lineTo(x+w*1.07, ry);
  g.closePath(); g.fill();
  g.fillStyle='#2f4d6e';
  g.beginPath();
  g.moveTo(x-W*0.07, ry); g.lineTo(x+w*0.20, ry-roofH);
  g.lineTo(x+w*0.50, ry-roofH); g.lineTo(x+w*0.50, ry);
  g.closePath(); g.fill();
  g.fillStyle='rgba(190,220,255,0.35)'; g.fillRect(x+w*0.20, ry-roofH, w*0.60, Math.max(1,H*0.02));
  g.fillStyle='rgba(0,0,0,0.28)'; g.fillRect(x, ry, w, Math.max(2,H*0.04));
  // 屋上招牌（蓝底白字块）
  g.fillStyle='#1a3350'; g.fillRect(x+w*0.30, ry-roofH-H*0.07, w*0.40, H*0.06);
  g.fillStyle='#cfe3ff';
  for(let i=0;i<3;i++) g.fillRect(x+w*(0.35+i*0.11), ry-roofH-H*0.055, w*0.06, H*0.032);
  // 门楣（与墙同色系：深青底 + 浅金边 + 白字），位于门上方
  const mw = w*0.40, mh = H*0.075;
  const mx = x + w*0.5 - mw/2, my = baseY - wallH*0.72 - mh - H*0.02;
  g.fillStyle = '#17414f'; g.fillRect(mx, my, mw, mh);
  g.strokeStyle = '#9fc7d4'; g.lineWidth = Math.max(1, H*0.008);
  g.strokeRect(mx, my, mw, mh);
  g.fillStyle = '#e8f4f8';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = '700 ' + Math.round(mh*0.72) + 'px "Noto Sans CJK JP", "Noto Sans CJK SC", sans-serif';
  g.fillText('学習所', mx + mw/2, my + mh*0.54);
}

/* ===== 木招牌（1×1）：立柱 + 牌面 + 刻字 ===== */
export function sign(g, W, H){
  const baseY = H*0.96, pw = W*0.72, ph = H*0.46;
  shadow(g, W*0.5, baseY, W*0.5, H*0.14);
  // 立柱
  g.fillStyle='#4a3423'; g.fillRect(W*0.44, baseY-H*0.42, W*0.12, H*0.42);
  // 牌面
  g.fillStyle='#8a6a3c'; g.fillRect(W*0.14, baseY-H*0.92, pw, ph);
  g.fillStyle='#a07a45'; g.fillRect(W*0.14, baseY-H*0.92, pw, H*0.06);
  g.fillStyle='rgba(0,0,0,0.28)'; g.fillRect(W*0.14, baseY-H*0.92+ph-H*0.04, pw, H*0.04);
  // 刻字（三条横杠模拟日文）
  g.fillStyle='#2b2016';
  for(let i=0;i<3;i++) g.fillRect(W*0.22, baseY-H*0.84+i*H*0.11, pw*0.56, H*0.05);
}

/* ===== 无用 NPC 立绘（1×2 格） ===== */
function drawNpc(g, W, H, shirt, shirtDark, hair, skin, back){
  // 身高 64px（与主角一致），底部对齐；宽度 0.9 格
  const cx = W*0.5, baseY = H*0.95;
  const total = H*(64/96);   // 32px 设计 × 2 倍像素放大 = 64px
  const legH = total*0.30, bodyH = total*0.42, headH = total*0.24;
  const bw = W*0.90;
  shadow(g, cx, baseY, bw*0.72, H*0.10);
  // 腿
  g.fillStyle=shirtDark;
  g.fillRect(cx-bw*0.30, baseY-legH, bw*0.24, legH);
  g.fillRect(cx+bw*0.06, baseY-legH, bw*0.24, legH);
  // 身体
  const bodyTop = baseY-legH-bodyH;
  g.fillStyle=shirt;     g.fillRect(cx-bw/2, bodyTop, bw, bodyH);
  g.fillStyle=shirtDark; g.fillRect(cx+bw*0.24, bodyTop, bw*0.26, bodyH);
  g.fillStyle='rgba(255,255,255,0.18)'; g.fillRect(cx-bw/2, bodyTop, bw*0.20, bodyH);
  // 头
  const headTop = bodyTop-headH;
  if (back){
    // 背面：整个头都是后脑勺（头发），无脸
    g.fillStyle=hair; g.fillRect(cx-headH*0.42, headTop, headH*0.84, headH);
    g.fillStyle='rgba(255,255,255,0.10)'; g.fillRect(cx-headH*0.42, headTop, headH*0.40, headH);
    // 后颈（肤色一条）
    g.fillStyle=skin; g.fillRect(cx-headH*0.16, headTop+headH*0.86, headH*0.32, headH*0.14);
  } else {
    g.fillStyle=skin; g.fillRect(cx-headH*0.40, headTop, headH*0.80, headH);
    g.fillStyle=hair; g.fillRect(cx-headH*0.44, headTop-headH*0.16, headH*0.88, headH*0.44);
    g.fillStyle='#1a1a22';
    g.fillRect(cx-headH*0.24, headTop+headH*0.36, Math.max(1,W*0.06), Math.max(1,H*0.020));
    g.fillRect(cx+headH*0.10, headTop+headH*0.36, Math.max(1,W*0.06), Math.max(1,H*0.020));
  }
}
export function npc_a(g,W,H){ drawNpc(g,W,H,'#4a6fa5','#2b3a55','#2b2620','#e8c9a0'); }
export function npc_b(g,W,H){ drawNpc(g,W,H,'#4f8f3f','#2b5c25','#3a2a1a','#e8c9a0'); }
export function npc_c(g,W,H){ drawNpc(g,W,H,'#8a5fa5','#5a3d6b','#1f1a24','#f0d4b0'); }
/* 背面版（教室学生，面朝讲台） */
export function npc_ba(g,W,H){ drawNpc(g,W,H,'#4a6fa5','#2b3a55','#2b2620','#e8c9a0',true); }
export function npc_bb(g,W,H){ drawNpc(g,W,H,'#4f8f3f','#2b5c25','#3a2a1a','#e8c9a0',true); }
export function npc_bc(g,W,H){ drawNpc(g,W,H,'#8a5fa5','#5a3d6b','#1f1a24','#f0d4b0',true); }


/* ===== 机甲废土 NPC 阵容（7 职业，64px，三档明暗 + 左上光 + 描边）=====
   全部 1×2 格画布（48×96），人物高 64px、底部对齐 */
function npcBase(g, W, H, o){
  const cx = W*0.5, baseY = H*0.95;
  const total = H*(64/96);   // 32px 设计 × 2 倍像素放大 = 64px
  const legH = total*0.30, bodyH = total*0.42, headH = total*0.26;
  const bw = W*(o.wide || 0.86);
  const bodyTop = baseY-legH-bodyH, headTop = bodyTop-headH;

  // 投影
  shadow(g, cx, baseY, bw*0.78, H*0.10);

  // 腿
  g.fillStyle=o.dark;
  g.fillRect(cx-bw*0.30, baseY-legH, bw*0.24, legH);
  g.fillRect(cx+bw*0.06, baseY-legH, bw*0.24, legH);
  g.fillStyle=o.accent;
  g.fillRect(cx-bw*0.30, baseY-legH*0.16, bw*0.24, legH*0.16);

  // 身体
  g.fillStyle=o.body;    g.fillRect(cx-bw/2, bodyTop, bw, bodyH);
  g.fillStyle=o.dark;    g.fillRect(cx+bw*0.26, bodyTop, bw*0.24, bodyH);      // 右侧暗
  g.fillStyle=o.light;   g.fillRect(cx-bw/2, bodyTop, bw*0.18, bodyH);         // 左侧亮
  g.fillStyle='rgba(0,0,0,0.22)'; g.fillRect(cx-bw/2, bodyTop+bodyH-Math.max(1,H*0.02), bw, Math.max(1,H*0.02));

  // 胸甲点缀
  if (o.chest){
    g.fillStyle=o.accent;
    g.fillRect(cx-bw*0.16, bodyTop+bodyH*0.28, bw*0.32, bodyH*0.18);
    g.fillStyle='rgba(255,255,255,0.35)';
    g.fillRect(cx-bw*0.16, bodyTop+bodyH*0.28, bw*0.32, Math.max(1,H*0.012));
  }

  // 肩甲
  g.fillStyle=o.light; g.fillRect(cx-bw*0.62, bodyTop, bw*0.16, bodyH*0.34);
  g.fillStyle=o.dark;  g.fillRect(cx+bw*0.46, bodyTop, bw*0.16, bodyH*0.34);

  // 背包 / 装备
  if (o.pack){
    g.fillStyle='#4a3423';
    g.fillRect(cx+bw*0.30, bodyTop+bodyH*0.10, bw*0.26, bodyH*0.55);
    g.fillStyle='rgba(255,255,255,0.16)';
    g.fillRect(cx+bw*0.30, bodyTop+bodyH*0.10, bw*0.08, bodyH*0.55);
  }
  if (o.gun){
    g.fillStyle='#2b3038';
    g.fillRect(cx-bw*0.70, bodyTop+bodyH*0.24, bw*0.30, bodyH*0.16);
    g.fillStyle='#575f6b';
    g.fillRect(cx-bw*0.70, bodyTop+bodyH*0.24, bw*0.30, Math.max(1,H*0.012));
  }

  // 头
  if (o.headType === 'screen'){
    // 黑客：头部是显示屏
    g.fillStyle='#1a1424'; g.fillRect(cx-headH*0.44, headTop, headH*0.88, headH);
    g.fillStyle='#45e8ff'; g.fillRect(cx-headH*0.34, headTop+headH*0.22, headH*0.68, headH*0.44);
    g.fillStyle='rgba(69,232,255,0.35)'; g.fillRect(cx-headH*0.44, headTop, headH*0.88, headH*0.10);
  } else if (o.headType === 'visor'){
    // 面罩（黑医/警备）
    g.fillStyle=o.headCol; g.fillRect(cx-headH*0.40, headTop, headH*0.80, headH);
    g.fillStyle=o.accent;  g.fillRect(cx-headH*0.34, headTop+headH*0.30, headH*0.68, headH*0.22);
    g.fillStyle='rgba(255,255,255,0.30)'; g.fillRect(cx-headH*0.34, headTop+headH*0.30, headH*0.68, Math.max(1,H*0.010));
  } else {
    // 露脸（猎手/军火商/祭司/清道夫）
    g.fillStyle='#e8c9a0'; g.fillRect(cx-headH*0.38, headTop, headH*0.76, headH);
    g.fillStyle=o.hair;    g.fillRect(cx-headH*0.44, headTop-headH*0.14, headH*0.88, headH*0.42);
    g.fillStyle='#1a1a22';
    g.fillRect(cx-headH*0.24, headTop+headH*0.40, Math.max(1,W*0.06), Math.max(1,H*0.018));
    g.fillRect(cx+headH*0.08, headTop+headH*0.40, Math.max(1,W*0.06), Math.max(1,H*0.018));
  }

  // 长袍（祭司）
  if (o.robe){
    g.fillStyle=o.light;
    g.beginPath();
    g.moveTo(cx-bw*0.54, baseY);
    g.lineTo(cx-bw*0.30, bodyTop+bodyH*0.35);
    g.lineTo(cx+bw*0.30, bodyTop+bodyH*0.35);
    g.lineTo(cx+bw*0.54, baseY);
    g.closePath(); g.fill();
    g.fillStyle=o.accent;
    g.fillRect(cx-bw*0.06, bodyTop+bodyH*0.35, bw*0.12, (baseY-bodyTop-bodyH*0.35)*0.9);
  }
}

const NPCDEF = {
  // 调色板全部取自用户设计稿（NPC.html / NPC1.html）
  npc_sentinel:   { body:'#365747', dark:'#23382e', light:'#4e7a64', accent:'#ff1744', metal:'#78909c', headCol:'#23382e', headType:'visor', wide:0.96, chest:true },
  npc_scalpel:    { body:'#eceff1', dark:'#b0bec5', light:'#ffffff', accent:'#e53935', metal:'#29b6f6', headCol:'#b0bec5', headType:'visor', wide:0.78, chest:true },
  npc_hound:      { body:'#9b2226', dark:'#2b2d42', light:'#d4a373', accent:'#ffb703', hair:'#2b2d42', headType:'face', wide:0.86, gun:true },
  npc_ghost:      { body:'#4a4e69', dark:'#2b2d42', light:'#6b7093', accent:'#00f5d4', headType:'screen', wide:0.80 },
  npc_heavymetal: { body:'#ffb703', dark:'#fb8500', light:'#ffd166', accent:'#37474f', hair:'#37474f', headType:'face', wide:1.00, gun:true, chest:true, pack:true },
  npc_shrine:     { body:'#9b2226', dark:'#641220', light:'#ca6702', accent:'#ee9b00', hair:'#641220', headType:'face', wide:0.80, robe:true },
  npc_scavenger:  { body:'#6b5a42', dark:'#443728', light:'#9b8a6b', accent:'#9aa8b8', hair:'#2b2620', headType:'face', wide:0.86, pack:true }
};
Object.keys(NPCDEF).forEach(function(k){
  const o = NPCDEF[k];
  NPCDEF[k].fn = function(g, W, H){ npcBase(g, W, H, o); };
});
/* ===== 7 个职业 NPC：直接调用用户原版 drawXXX（32×32，底部对齐居中）===== */
function drawUserNpc(g, W, H, fn, step, dir){
  // 32×32 离屏画用户原稿，再整数 2 倍放大到 64px（不模糊，与主角等高）
  const SZ = 32, SCALE = 2;
  const tmp = document.createElement('canvas');
  tmp.width = SZ; tmp.height = SZ;
  const tg = tmp.getContext('2d');
  tg.imageSmoothingEnabled = false;
  bindCtx(tg);
  fn(0, 0, dir || 'down', (step | 0) % 4);
  g.imageSmoothingEnabled = false;
  const dw = SZ*SCALE, dh = SZ*SCALE;
  // P1-b 地面投影（参数同 engine.js drawHero：rgba(0,0,0,0.32)）——先画影子再画人
  // 64px 精灵对应 1 格(48px)：半径 0.5 格×0.13 格 = 24×6px，底边贴脚、不出画布
  const k = dw / 64, rx = 24 * k, ry = 6 * k;
  g.save(); g.fillStyle = 'rgba(0,0,0,0.32)';
  g.beginPath(); g.ellipse(W / 2, H - 1 - ry, rx, ry, 0, 0, Math.PI * 2); g.fill(); g.restore();
  g.drawImage(tmp, Math.round((W-dw)/2), Math.round(H-dh-2), dw, dh);
}
export const npc_sentinel = (g,W,H,st,dr)=>drawUserNpc(g,W,H,drawSentinel,st,dr);
export const npc_scalpel = (g,W,H,st,dr)=>drawUserNpc(g,W,H,drawScalpel,st,dr);
export const npc_hound = (g,W,H,st,dr)=>drawUserNpc(g,W,H,drawHound,st,dr);
export const npc_ghost = (g,W,H,st,dr)=>drawUserNpc(g,W,H,drawGhost,st,dr);
export const npc_heavymetal = (g,W,H,st,dr)=>drawUserNpc(g,W,H,drawHeavyMetal,st,dr);
export const npc_shrine = (g,W,H,st,dr)=>drawUserNpc(g,W,H,drawShrine,st,dr);
export const npc_scavenger = (g,W,H,st,dr)=>drawUserNpc(g,W,H,drawScavenger,st,dr);

export const npc_wrench = (g,W,H,st,dr)=>drawUserNpc(g,W,H,drawWrench,st,dr);
export const npc_sprout = (g,W,H,st,dr)=>drawUserNpc(g,W,H,drawSprout,st,dr);
export const npc_vinyl = (g,W,H,st,dr)=>drawUserNpc(g,W,H,drawVinyl,st,dr);

/* ===== 讲台（1×2 格）：木台 + 台面 ===== */
export function podium(g, W, H){
  const baseY = H*0.94, th = H*0.34;
  shadow(g, W*0.5, baseY, W*0.7, H*0.10);
  g.fillStyle='#4a3423'; g.fillRect(W*0.16, baseY-th, W*0.68, th);
  g.fillStyle='#6b4a2f'; g.fillRect(W*0.16, baseY-th, W*0.22, th);
  g.fillStyle='#8a6a3c'; g.fillRect(W*0.10, baseY-th-H*0.07, W*0.80, H*0.07);
  g.fillStyle='rgba(255,255,255,0.20)'; g.fillRect(W*0.10, baseY-th-H*0.07, W*0.80, Math.max(1,H*0.012));
  // 台上摊开的书
  g.fillStyle='#e8eefc'; g.fillRect(W*0.30, baseY-th-H*0.06, W*0.18, H*0.04);
  g.fillRect(W*0.50, baseY-th-H*0.06, W*0.18, H*0.04);
}


/* ===== 2026-12-15 用户：黑市要有货架；讲台后面要有大黑板 ===== */
export function shelf(g, W, H){
  const baseY = H*0.95, th = H*0.80;
  shadow(g, W*0.5, baseY, W*0.80, H*0.10);
  // 柜体
  g.fillStyle='#3f2d1c'; g.fillRect(W*0.08, baseY-th, W*0.84, th);
  g.fillStyle='#5b4127'; g.fillRect(W*0.10, baseY-th+H*0.02, W*0.80, th-H*0.03);
  // 三层隔板
  g.fillStyle='#2b1e12';
  for (let i=1;i<=3;i++) g.fillRect(W*0.10, baseY-th+H*0.02+ (th-H*0.03)*i/4, W*0.80, H*0.02);
  // 货品（彩色小方块 = 卡盒）
  const cols=['#e0564a','#e0a63a','#4aa8e0','#59c46a','#a86be0','#e06bb0'];
  let k=0;
  for (let i=0;i<3;i++) for (let j=0;j<4;j++){
    g.fillStyle=cols[k++%cols.length];
    g.fillRect(W*0.16+j*W*0.19, baseY-th+H*0.05+ (th-H*0.03)*i/4, W*0.12, H*0.10);
  }
  // 顶板高光
  g.fillStyle='rgba(255,255,255,0.18)'; g.fillRect(W*0.08, baseY-th, W*0.84, H*0.02);
}

export function blackboard(g, W, H){
  const top=H*0.10, bh=H*0.56;
  // 木框
  g.fillStyle='#4a3423'; g.fillRect(W*0.06, top, W*0.88, bh);
  // 板面
  g.fillStyle='#1f3a2e'; g.fillRect(W*0.09, top+H*0.035, W*0.82, bh-H*0.07);
  // 粉笔字（几条横线 + 一点）
  g.fillStyle='rgba(240,245,240,0.85)';
  for (let i=0;i<3;i++) g.fillRect(W*0.16, top+H*0.10+i*H*0.11, W*0.30+(i%2)*W*0.12, H*0.022);
  g.fillRect(W*0.16, top+H*0.46, W*0.20, H*0.020);
  g.fillStyle='rgba(240,245,240,0.45)';
  g.fillRect(W*0.60, top+H*0.12, W*0.22, H*0.14);
  // 粉笔槽
  g.fillStyle='#6b4a2f'; g.fillRect(W*0.06, top+bh-H*0.02, W*0.88, H*0.045);
  g.fillStyle='#e8eefc'; g.fillRect(W*0.34, top+bh-H*0.012, W*0.08, H*0.018);
}


/* ===== 2026-12-15 用户：医务室要病床 ===== */
export function bed(g, W, H){
  const baseY = H*0.92, bw = W*0.86, bh = H*0.55;
  shadow(g, W*0.5, baseY, bw*0.9, H*0.08);
  // 床架
  g.fillStyle='#5a4632'; g.fillRect(W*0.07, baseY-bh, bw, bh*0.32);
  // 床垫
  g.fillStyle='#e8eef6'; g.fillRect(W*0.07, baseY-bh-H*0.10, bw, H*0.12);
  g.fillStyle='#cfd8e3'; g.fillRect(W*0.07, baseY-bh-H*0.10, bw, H*0.03);
  // 枕头
  g.fillStyle='#ffffff'; g.fillRect(W*0.10, baseY-bh-H*0.17, W*0.26, H*0.09);
  // 被子
  g.fillStyle='#4a7fbf'; g.fillRect(W*0.34, baseY-bh-H*0.16, W*0.59, H*0.20);
  g.fillStyle='#3a68a0'; g.fillRect(W*0.34, baseY-bh-H*0.16+ H*0.16, W*0.59, H*0.04);
  // 床腿
  g.fillStyle='#3b2f22';
  g.fillRect(W*0.07, baseY-H*0.10, W*0.07, H*0.10);
  g.fillRect(W*0.86, baseY-H*0.10, W*0.07, H*0.10);
}

export const OBJECT_DRAW = {
  machiya, torii, castle, watertower, container, wreck, fence_v, npc_a, npc_b, npc_c, npc_ba, npc_bb, npc_bc,
  npc_sentinel, npc_scalpel, npc_hound, npc_ghost, npc_heavymetal, npc_shrine, npc_scavenger,
  npc_wrench, npc_sprout, npc_vinyl, podium,
  school, sign,
  lantern, vending, grove, sakura, pond, paddy, denchu, fence,
  shelf, blackboard, bed
};

const OCACHE = new Map();
export function objectCanvas(type, w, h, cell, step, dir){
  const key = type + '@' + w + 'x' + h + '@' + cell + '@' + (step||0) + '@' + (dir||'down');
  if (OCACHE.has(key)) return OCACHE.get(key);
  const c = document.createElement('canvas');
  c.width = w * cell; c.height = h * cell;
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  const draw = OBJECT_DRAW[type];
  if (draw) draw(g, w * cell, h * cell, step, dir);
  OCACHE.set(key, c);
  return c;
}
