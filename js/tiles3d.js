// teisan · 伪3D 瓦片渲染器（程序化生成，不依赖美术素材）
// 规则：height 高度 → 画正面(最暗)+侧面(次暗)+顶面(最亮)；光源统一左上；脚下椭圆投影

const P = {
  grass:   { top:'#4f8f3f', side:'#3a6b30', front:'#244a22', dirt:'#1a3618' },
  dirt:    { top:'#6b5a42', side:'#54452f', front:'#3d3124' },
  stone:   { top:'#7d7263', side:'#6b6152', front:'#544e46' },
  water:   { top:'#3f8fb8', side:'#2a6b8c', front:'#1f4f6b' },
  paddy:   { top:'#5a8f4a', side:'#3d6b34', front:'#2b4a26' },
  rail:    { top:'#5a5f68', side:'#3a3e46', front:'#2b2f36' },
  wood:    { top:'#8a6a3c', side:'#6b4a2f', front:'#4a3423' },
  pine:    { top:'#4f8f3f', side:'#3d7434', front:'#244a22' },
  sakura:  { top:'#f0a8c8', side:'#d98aae', front:'#a8607e' },
  rock:    { top:'#a2916b', side:'#8a7c5a', front:'#5a5044' },
  torii:   { top:'#d94f3d', side:'#a83a2c', front:'#7a2a20' },
  wall:    { top:'#dfe6ee', side:'#b9c3cf', front:'#8a93a6' },
  roof:    { top:'#3a4552', side:'#2a3446', front:'#1f2733' },
  metal:   { top:'#9aa8b8', side:'#6b7688', front:'#4a525c' },
  orange:  { top:'#e8641c', side:'#b84a12', front:'#7a300c' },
  rust:    { top:'#8a6a3c', side:'#6b4a2f', front:'#4a3423' },
  white:   { top:'#e8eefc', side:'#c2ccdb', front:'#8a93a6' },
  mountain:{ top:'#6b7688', side:'#4a525c', front:'#2f3540' },
  gold:    { top:'#f0b429', side:'#c98f18', front:'#8a5f0c' }
};

const T3 = {};

function shadow(g,S,h){
  if(!h) return;
  g.save(); g.fillStyle='rgba(0,0,0,0.30)';
  g.beginPath(); g.ellipse(S*0.5, S-h*0.15, S*0.42, S*0.13, 0,0,Math.PI*2); g.fill(); g.restore();
}
/* 通用立体块：正面 + 侧面 + 顶面 + 高光/暗边 */
function block(g,S,o){
  const h=o.h, top=o.top, side=o.side, front=o.front;
  const topH = S - h;
  g.fillStyle=front; g.fillRect(0, S-h, S, h);              // 正面（下缘）
  g.fillStyle=side;  g.fillRect(S*0.80, 0, S*0.20, topH);   // 侧面（右缘）
  g.fillStyle=top;   g.fillRect(0, 0, S*0.80, topH);        // 顶面
  // 左上高光
  g.fillStyle='rgba(255,255,255,0.14)'; g.fillRect(0,0,S*0.80,2); g.fillRect(0,0,2,topH);
  // 右下暗边
  g.fillStyle='rgba(0,0,0,0.20)'; g.fillRect(0,topH-2,S*0.80,2);
}
/* 地面平铺纹理 */
function ground(g,S,c,kind){
  g.fillStyle=c.top; g.fillRect(0,0,S,S);
  for(let i=0;i<S*3;i++){
    const x=Math.random()*S, y=Math.random()*S;
    g.fillStyle = Math.random()<0.5 ? c.side : c.front;
    g.fillRect(Math.round(x),Math.round(y),1,2);
  }
  if(kind==='water'){
    for(let y=0;y<S;y+=6){
      for(let x=0;x<S;x+=8){
        g.fillStyle = ((x+y)%16===0) ? '#6bb8d8' : c.side;
        g.fillRect(x+((y/6|0)%2)*3, y+Math.round(Math.sin((x+y)*0.2)*2), 5, 1);
      }
    }
  }
  if(kind==='paddy'){
    g.strokeStyle=c.front; g.lineWidth=2;
    g.strokeRect(1,1,S-2,S-2);
    for(let k=6;k<S;k+=8){ g.beginPath(); g.moveTo(0,k); g.lineTo(S,k); g.stroke(); }
  }
  if(kind==='rail'){
    g.fillStyle=c.side; g.fillRect(0,S*0.18,S,S*0.14); g.fillRect(0,S*0.68,S,S*0.14);
    g.fillStyle='#8a7c5a';
    for(let x=4;x<S;x+=14) g.fillRect(x,S*0.30,6,S*0.40);
  }
}
/* 树：树干 + 三层树冠（上亮下暗） */
function tree(g,S,pal,wide){
  const cx=S*0.5, baseY=S*0.94, tw=S*0.10, th=S*0.26;
  shadow(g,S,S*0.30);
  g.fillStyle=pal.front; g.fillRect(cx-tw/2, baseY-th, tw, th);
  g.fillStyle=pal.side;  g.fillRect(cx+tw/2-tw*0.3, baseY-th, tw*0.3, th);
  const layers=[[0.60,0.30],[0.50,0.26],[0.38,0.22]];
  layers.forEach(([w,hh],i)=>{
    const y=baseY-th-S*0.55*(i*0.30);
    g.fillStyle=pal.front;
    g.beginPath(); g.ellipse(cx, y, S*w/2, S*hh*0.5, 0,0,Math.PI*2); g.fill();
    g.fillStyle= i===0?pal.side:pal.top;
    g.beginPath(); g.ellipse(cx-S*0.03, y-S*0.05, S*w*0.42, S*hh*0.34, 0,0,Math.PI*2); g.fill();
    g.fillStyle='rgba(255,255,255,0.16)';
    g.beginPath(); g.ellipse(cx-S*0.07, y-S*0.09, S*w*0.20, S*hh*0.15, 0,0,Math.PI*2); g.fill();
  });
}

/* ===== 各瓦片 ===== */
T3['.'] = (g,S)=>{ ground(g,S,P.grass,'grass'); };
T3[','] = (g,S)=>{ ground(g,S,P.dirt,'dirt'); };
T3['='] = (g,S)=>{ ground(g,S,P.stone,'stone'); };
T3['~'] = (g,S)=>{ ground(g,S,P.water,'water'); };
T3['F'] = (g,S)=>{ ground(g,S,P.paddy,'paddy'); };
T3['R'] = (g,S)=>{ ground(g,S,P.rail,'rail'); };
T3['d'] = (g,S)=>{ ground(g,S,P.stone,'stone'); g.fillStyle='#241a12'; g.fillRect(S*0.18,S*0.10,S*0.64,S*0.80);
  g.fillStyle='#4a3423'; g.fillRect(S*0.18,S*0.10,S*0.64,S*0.16); };
T3['s'] = (g,S)=>{ ground(g,S,P.grass,'grass');
  const h=S*0.34, by=S*0.90;
  shadow(g,S,h);
  g.fillStyle=P.rock.front; g.fillRect(S*0.26,by-h,S*0.48,h);
  g.fillStyle=P.rock.side;  g.fillRect(S*0.62,by-h,S*0.12,h);
  g.fillStyle=P.rock.top;
  g.beginPath(); g.moveTo(S*0.26,by-h); g.lineTo(S*0.40,by-h-S*0.10);
  g.lineTo(S*0.62,by-h-S*0.07); g.lineTo(S*0.74,by-h); g.closePath(); g.fill();
  g.fillStyle='rgba(255,255,255,0.18)'; g.fillRect(S*0.32,by-h-2,S*0.20,2);
};
T3['#'] = (g,S)=>{ ground(g,S,P.grass,'grass');
  const h=S*0.30;
  shadow(g,S,h*0.7);
  g.fillStyle=P.wood.front; g.fillRect(S*0.12,S*0.30,S*0.18,S*0.64);
  g.fillStyle=P.wood.side;  g.fillRect(S*0.28,S*0.30,S*0.05,S*0.64);
  g.fillStyle=P.wood.top;   g.fillRect(S*0.10,S*0.26,S*0.24,S*0.08);
  g.fillStyle=P.wood.front; g.fillRect(S*0.58,S*0.30,S*0.18,S*0.64);
  g.fillStyle=P.wood.side;  g.fillRect(S*0.74,S*0.30,S*0.05,S*0.64);
  g.fillStyle=P.wood.top;   g.fillRect(S*0.56,S*0.26,S*0.24,S*0.08);
  g.fillStyle=P.wood.side;  g.fillRect(S*0.12,S*0.44,S*0.66,S*0.06);
  g.fillStyle='rgba(255,255,255,0.14)'; g.fillRect(S*0.12,S*0.44,S*0.66,1);
};
T3['T'] = (g,S)=>{ ground(g,S,P.grass,'grass'); tree(g,S,P.pine); };
T3['K'] = (g,S)=>{ ground(g,S,P.grass,'grass'); tree(g,S,P.sakura); };
T3['A'] = (g,S)=>{ ground(g,S,P.grass,'grass');
  const h=S*0.62;
  shadow(g,S,h*0.5);
  // 两根柱
  [0.24,0.66].forEach(x=>{
    g.fillStyle=P.torii.front; g.fillRect(S*x,S*0.26,S*0.10,S*0.68);
    g.fillStyle=P.torii.top;   g.fillRect(S*x,S*0.26,S*0.04,S*0.68);
  });
  // 上横梁（笠木）+ 下横梁（贯）
  g.fillStyle=P.torii.front; g.fillRect(S*0.10,S*0.20,S*0.80,S*0.10);
  g.fillStyle=P.torii.top;   g.fillRect(S*0.10,S*0.20,S*0.80,S*0.04);
  g.fillStyle='rgba(255,255,255,0.20)'; g.fillRect(S*0.10,S*0.20,S*0.80,2);
  g.fillStyle=P.torii.front; g.fillRect(S*0.16,S*0.40,S*0.68,S*0.07);
  g.fillStyle=P.torii.side;  g.fillRect(S*0.16,S*0.45,S*0.68,S*0.02);
};
T3['H'] = (g,S)=>{ ground(g,S,P.grass,'grass');           // 町屋：墙 + 瓦顶 + 窗光
  const wh=S*0.42, rh=S*0.22, by=S*0.94, w=S*0.78, x=(S-w)/2;
  shadow(g,S,wh);
  g.fillStyle=P.wood.front; g.fillRect(x,by-wh,w,wh);
  g.fillStyle=P.wood.side;  g.fillRect(x+w*0.82,by-wh,w*0.18,wh);
  g.fillStyle='#ffb000'; g.fillRect(x+w*0.10,by-wh*0.68,w*0.16,wh*0.24);
  g.fillStyle='rgba(255,176,0,0.25)'; g.fillRect(x+w*0.07,by-wh*0.72,w*0.22,wh*0.32);
  g.fillStyle='#241a12'; g.fillRect(x+w*0.62,by-wh*0.66,w*0.18,wh*0.66);
  g.fillStyle=P.roof.front;
  g.beginPath(); g.moveTo(x-w*0.10,by-wh); g.lineTo(x+w*0.5,by-wh-rh); g.lineTo(x+w*1.10,by-wh); g.closePath(); g.fill();
  g.fillStyle=P.roof.top;
  g.beginPath(); g.moveTo(x-w*0.10,by-wh); g.lineTo(x+w*0.5,by-wh-rh); g.lineTo(x+w*0.5,by-wh); g.closePath(); g.fill();
  g.fillStyle='rgba(255,255,255,0.22)'; g.fillRect(x+w*0.40,by-wh-rh,w*0.20,2);
  g.fillStyle='rgba(0,0,0,0.26)'; g.fillRect(x,by-wh,w,3);
};
T3['W'] = (g,S)=>{ ground(g,S,P.grass,'grass');           // 水塔
  const h=S*0.68;
  shadow(g,S,h*0.4);
  g.fillStyle=P.metal.front; g.fillRect(S*0.44,S*0.40,S*0.12,h*0.58);
  g.fillStyle=P.metal.side;  g.fillRect(S*0.52,S*0.40,S*0.04,h*0.58);
  g.fillStyle=P.metal.front; g.fillRect(S*0.22,S*0.16,S*0.56,S*0.28);
  g.fillStyle=P.metal.top;   g.fillRect(S*0.22,S*0.16,S*0.56,S*0.10);
  g.fillStyle='rgba(255,255,255,0.20)'; g.fillRect(S*0.22,S*0.16,S*0.56,2);
  g.fillStyle=P.orange.front; g.fillRect(S*0.40,S*0.22,S*0.20,S*0.04);
};
T3['P'] = (g,S)=>{ ground(g,S,P.grass,'grass');           // 电线杆
  const h=S*0.72;
  shadow(g,S,h*0.25);
  g.fillStyle=P.wood.front; g.fillRect(S*0.44,S*0.18,S*0.10,h*0.80);
  g.fillStyle=P.wood.top;   g.fillRect(S*0.44,S*0.18,S*0.04,h*0.80);
  g.fillStyle=P.wood.front; g.fillRect(S*0.28,S*0.26,S*0.44,S*0.05);
  g.fillStyle=P.wood.front; g.fillRect(S*0.32,S*0.36,S*0.36,S*0.04);
  g.strokeStyle='rgba(20,24,30,0.7)'; g.lineWidth=1;
  g.beginPath(); g.moveTo(S*0.28,S*0.28); g.lineTo(S*0.05,S*0.34); g.stroke();
  g.beginPath(); g.moveTo(S*0.72,S*0.28); g.lineTo(S*0.95,S*0.34); g.stroke();
};
T3['C'] = (g,S)=>{ ground(g,S,P.grass,'grass');           // 集装箱
  const h=S*0.40;
  shadow(g,S,h*0.8);
  g.fillStyle=P.orange.front; g.fillRect(S*0.10,S*0.34,S*0.80,h);
  g.fillStyle=P.orange.side;  g.fillRect(S*0.74,S*0.34,S*0.16,h);
  g.fillStyle=P.orange.top;   g.fillRect(S*0.10,S*0.28,S*0.80,S*0.08);
  g.fillStyle='rgba(0,0,0,0.18)';
  for(let x=S*0.16;x<S*0.86;x+=S*0.08) g.fillRect(x,S*0.36,2,h*0.86);
  g.fillStyle='rgba(255,255,255,0.18)'; g.fillRect(S*0.10,S*0.28,S*0.80,2);
};
T3['V'] = (g,S)=>{ ground(g,S,P.grass,'grass');           // 废车
  const h=S*0.28, by=S*0.90;
  shadow(g,S,h);
  g.fillStyle=P.rust.front; g.fillRect(S*0.12,by-h,S*0.76,h);
  g.fillStyle=P.rust.side;  g.fillRect(S*0.74,by-h,S*0.14,h);
  g.fillStyle=P.rust.top;   g.fillRect(S*0.12,by-h,S*0.76,S*0.10);
  g.fillStyle='#6b7688'; g.fillRect(S*0.26,by-h-S*0.10,S*0.32,S*0.10);
  g.fillStyle='#2f3540'; g.fillRect(S*0.18,by-S*0.06,S*0.14,S*0.06); g.fillRect(S*0.66,by-S*0.06,S*0.14,S*0.06);
};
T3['L'] = (g,S)=>{ ground(g,S,P.grass,'grass');           // 石灯笼
  const by=S*0.92;
  shadow(g,S,S*0.30);
  g.fillStyle=P.stone.front; g.fillRect(S*0.38,by-S*0.18,S*0.24,S*0.18);
  g.fillStyle=P.stone.side;  g.fillRect(S*0.54,by-S*0.18,S*0.08,S*0.18);
  g.fillStyle=P.stone.front; g.fillRect(S*0.42,by-S*0.34,S*0.16,S*0.16);
  g.fillStyle='#ffb000'; g.fillRect(S*0.45,by-S*0.32,S*0.10,S*0.10);
  g.fillStyle='rgba(255,176,0,0.30)'; g.fillRect(S*0.40,by-S*0.36,S*0.20,S*0.18);
  g.fillStyle=P.stone.top;   g.fillRect(S*0.34,by-S*0.46,S*0.32,S*0.10);
  g.fillStyle='rgba(255,255,255,0.18)'; g.fillRect(S*0.34,by-S*0.46,S*0.32,2);
};
T3['J'] = (g,S)=>{ ground(g,S,P.grass,'grass');           // 贩卖机
  const h=S*0.52, by=S*0.92;
  shadow(g,S,h*0.7);
  g.fillStyle=P.white.front; g.fillRect(S*0.24,by-h,S*0.52,h);
  g.fillStyle=P.white.side;  g.fillRect(S*0.64,by-h,S*0.12,h);
  g.fillStyle=P.white.top;   g.fillRect(S*0.24,by-h,S*0.52,S*0.06);
  g.fillStyle='#e8641c'; g.fillRect(S*0.30,by-h*0.86,S*0.40,h*0.14);
  g.fillStyle='#45e8ff'; g.fillRect(S*0.30,by-h*0.62,S*0.40,h*0.22);
  g.fillStyle='#2f3540'; g.fillRect(S*0.34,by-h*0.30,S*0.32,h*0.12);
  g.fillStyle='rgba(255,255,255,0.20)'; g.fillRect(S*0.24,by-h,S*0.52,2);
};
T3['G'] = (g,S)=>{ ground(g,S,P.grass,'grass');           // 天守阁
  const by=S*0.96;
  shadow(g,S,S*0.40);
  const tiers=[[0.86,0.26,0.12],[0.66,0.22,0.34],[0.46,0.20,0.56]];
  tiers.forEach(([w,hh,yy],i)=>{
    const y=by-S*yy, ww=S*w, x=(S-ww)/2;
    g.fillStyle=P.wall.front; g.fillRect(x,y-hh*S,ww,hh*S);
    g.fillStyle=P.wall.side;  g.fillRect(x+ww*0.80,y-hh*S,ww*0.20,hh*S);
    g.fillStyle=P.roof.front; g.fillRect(x-ww*0.10,y-hh*S-4,ww*1.20,4);
    g.fillStyle=P.roof.top;   g.fillRect(x-ww*0.10,y-hh*S-8,ww*1.20,4);
    g.fillStyle='rgba(255,255,255,0.20)'; g.fillRect(x-ww*0.10,y-hh*S-8,ww*1.20,1);
    g.fillStyle='#f0b429'; g.fillRect(x+ww*0.42,y-hh*S+hh*S*0.25,ww*0.16,hh*S*0.30);
  });
};
T3['M'] = (g,S)=>{                                          // 山峰（不是黑石头）
  // 底色（山雾/远山）
  g.fillStyle='#1b2030'; g.fillRect(0,0,S,S);
  // 主峰：右侧暗面
  g.fillStyle='#2f3a4d';
  g.beginPath(); g.moveTo(-S*0.1,S); g.lineTo(S*0.50,S*0.10); g.lineTo(S*1.1,S); g.closePath(); g.fill();
  // 主峰：左侧受光面
  g.fillStyle='#55647d';
  g.beginPath(); g.moveTo(-S*0.1,S); g.lineTo(S*0.50,S*0.10); g.lineTo(S*0.50,S); g.closePath(); g.fill();
  // 山脊亮线
  g.strokeStyle='rgba(220,232,246,0.55)'; g.lineWidth=1.5;
  g.beginPath(); g.moveTo(-S*0.1,S); g.lineTo(S*0.50,S*0.10); g.stroke();
  // 雪顶
  g.fillStyle='#e8eefc';
  g.beginPath();
  g.moveTo(S*0.36,S*0.40); g.lineTo(S*0.44,S*0.30); g.lineTo(S*0.50,S*0.10);
  g.lineTo(S*0.58,S*0.32); g.lineTo(S*0.64,S*0.42);
  g.lineTo(S*0.56,S*0.38); g.lineTo(S*0.50,S*0.44); g.lineTo(S*0.44,S*0.36);
  g.closePath(); g.fill();
  // 次峰（右侧小峰，增加层次）
  g.fillStyle='#3e4b60';
  g.beginPath(); g.moveTo(S*0.60,S); g.lineTo(S*0.82,S*0.46); g.lineTo(S*1.15,S); g.closePath(); g.fill();
  g.fillStyle='rgba(220,232,246,0.28)';
  g.beginPath(); g.moveTo(S*0.60,S); g.lineTo(S*0.82,S*0.46); g.lineTo(S*0.82,S); g.closePath(); g.fill();
  // 山脚暗部
  g.fillStyle='rgba(0,0,0,0.35)'; g.fillRect(0,S*0.92,S,S*0.08);
};


/* ===== 室内：木地板 / 砖墙 ===== */
T3['f'] = function(g,S){                    // 木地板
  g.fillStyle='#6b4a2f'; g.fillRect(0,0,S,S);
  const rows=4;
  for(let r=0;r<rows;r++){
    const y=S*r/rows;
    g.fillStyle='#543a25'; g.fillRect(0,y,S,Math.max(1,S*0.035));
    g.fillStyle='rgba(160,122,69,0.40)'; g.fillRect(0,y+Math.max(1,S*0.05),S,S*0.11);
    // 板缝（错位）
    g.fillStyle='rgba(0,0,0,0.18)';
    g.fillRect(S*(r%2?0.35:0.75), y, Math.max(1,S*0.03), S/rows);
  }
  g.fillStyle='rgba(0,0,0,0.10)';
  for(let i=0;i<12;i++) g.fillRect((i*37)%S, (i*53)%S, S*0.12, Math.max(1,S*0.02));
};
T3['w'] = function(g,S){                    // 砖墙
  g.fillStyle='#2b231d'; g.fillRect(0,0,S,S);
  const bh=S*0.25;
  for(let r=0;r<4;r++){
    const y=r*bh;
    const off=(r%2)? S*0.25 : 0;
    for(let x=-off; x<S; x+=S*0.5){
      g.fillStyle='#3a3028'; g.fillRect(x+1, y+1, S*0.5-2, bh-2);
      g.fillStyle='rgba(255,225,180,0.08)'; g.fillRect(x+1, y+1, S*0.5-2, Math.max(1,S*0.02));
    }
  }
  g.fillStyle='rgba(255,225,180,0.10)'; g.fillRect(0,0,S,Math.max(1,S*0.03));
  g.fillStyle='rgba(0,0,0,0.25)'; g.fillRect(0,S-Math.max(1,S*0.05),S,Math.max(1,S*0.05));
};

/* 山口：雪山脚下的洞口（深色拱门），视觉上「能进山」 */
T3['E'] = function(g,S){
  // 岩壁底
  g.fillStyle='#2a3446'; g.fillRect(0,0,S,S);
  // 左侧亮面
  g.fillStyle='rgba(120,145,180,0.28)'; g.fillRect(0,0,S*0.16,S);
  // 洞口（拱形）
  g.fillStyle='#070a10';
  g.beginPath();
  g.moveTo(S*0.12,S);
  g.lineTo(S*0.12,S*0.46);
  g.quadraticCurveTo(S*0.50,S*0.10,S*0.88,S*0.46);
  g.lineTo(S*0.88,S);
  g.closePath(); g.fill();
  // 洞内渐暗
  g.fillStyle='rgba(20,26,36,0.85)';
  g.fillRect(S*0.22,S*0.60,S*0.56,S*0.40);
  // 洞口岩石边缘高光
  g.strokeStyle='rgba(200,216,236,0.45)'; g.lineWidth=Math.max(1,S*0.05);
  g.beginPath();
  g.moveTo(S*0.12,S*0.46);
  g.quadraticCurveTo(S*0.50,S*0.10,S*0.88,S*0.46);
  g.stroke();
  // 地面碎石
  g.fillStyle='#5a5044';
  for(let k=0;k<5;k++){ g.fillRect(S*(0.15+k*0.16), S*0.94, S*0.07, S*0.05); }
};

/* ===== 雪山：任意 mw×mh 块拼一座 =====
   每格都画「整座山」，用 translate 偏移到本格位置，
   超出本格的部分被 canvas 裁掉 → mw×mh 块拼起来就是完整雪山。
   col/row = 本格在区域内的索引（0 起）*/
/* 竖条雪山（右边界 3 列 x 全高）：画「雪山墙」而不是三角形 */
function drawSnowWall(g, S, col, row, mw, mh){
  const W3=S*mw, H3=S*mh;
  g.save(); g.translate(-col*S, -row*S);

  // 确定性伪随机（同一格纹理固定，不闪）
  const rnd = function(n){ const x = Math.sin(n*12.9898)*43758.5453; return x - Math.floor(x); };

  // ===== 1) 整面岩壁底 + 岩块纹理 =====
  g.fillStyle='#2a3446'; g.fillRect(0,0,W3,H3);
  for(let i=0;i<46;i++){
    const rx = rnd(i*3.1)*W3;
    const ry = rnd(i*7.7)*H3;
    const rw = W3*(0.14 + rnd(i*5.3)*0.34);
    const rh = H3*(0.010 + rnd(i*2.9)*0.026);
    const t  = rnd(i*11.1);
    g.fillStyle = t>0.70 ? '#46536d' : (t>0.38 ? '#333f56' : '#1b232e');
    g.fillRect(rx, ry, rw, rh);
  }
  // 竖裂纹
  g.strokeStyle='rgba(8,12,18,0.55)'; g.lineWidth=Math.max(1,S*0.03);
  for(let i=0;i<18;i++){
    const cx=rnd(i*13.7)*W3, cy=rnd(i*17.3)*H3;
    const len=H3*(0.012 + rnd(i*19.1)*0.030);
    g.beginPath(); g.moveTo(cx,cy); g.lineTo(cx+W3*0.12, cy+len); g.stroke();
  }
  // 岩壁受光（左上）
  g.fillStyle='rgba(150,175,210,0.10)'; g.fillRect(0,0,W3*0.35,H3);

  // ===== 2) 中间那一列 = 雪 =====
  const sx0 = S*1, sx1 = S*2;        // 整面墙的中间列
  g.fillStyle='#e8eefc'; g.fillRect(sx0, 0, sx1-sx0, H3);
  // 雪面右侧阴影
  g.fillStyle='rgba(150,172,205,0.42)'; g.fillRect(sx1-S*0.44, 0, S*0.44, H3);
  // 左侧高光
  g.fillStyle='rgba(255,255,255,0.60)'; g.fillRect(sx0, 0, S*0.20, H3);
  // 雪脊高光（中央偏左一条亮线）
  g.fillStyle='rgba(255,255,255,0.75)'; g.fillRect(sx0+S*0.30, 0, Math.max(1,S*0.13), H3);
  // 雪面纹理（横向短纹，表现积雪起伏）
  for(let k=0;k<70;k++){
    const y = H3*(k/70);
    g.fillStyle = (k%2) ? 'rgba(172,192,218,0.40)' : 'rgba(255,255,255,0.45)';
    g.fillRect(sx0 + rnd(k*23.1)*(S*0.56), y, S*(0.18 + rnd(k*7.3)*0.24), Math.max(1,H3*0.0045));
  }
  // 雪与岩的交界（深色缝）
  g.fillStyle='rgba(20,28,40,0.45)';
  g.fillRect(sx0-Math.max(1,S*0.06), 0, Math.max(1,S*0.06), H3);
  g.fillRect(sx1, 0, Math.max(1,S*0.06), H3);

  // ===== 3) 列间明暗 =====
  if (col===mw-1) { g.fillStyle='rgba(0,0,0,0.30)'; g.fillRect(0,0,W3,H3); }

  // ===== 4) 底部渐暗 =====
  const grd=g.createLinearGradient(0,H3*0.85,0,H3);
  grd.addColorStop(0,'rgba(0,0,0,0)'); grd.addColorStop(1,'rgba(0,0,0,0.50)');
  g.fillStyle=grd; g.fillRect(0,H3*0.85,W3,H3*0.15);

  g.restore();
}

/* 岩石山（黑灰黄三色）：按左上光源，左偏黄(受光) → 中灰 → 右黑(背光) */
function drawRockMountain(g, S, col, row, mw, mh){
  const W3=S*mw, H3=S*mh;
  g.save(); g.translate(-col*S, -row*S);
  const rnd = function(n){ const x=Math.sin(n*12.9898)*43758.5453; return x-Math.floor(x); };

  // 底色近黑
  g.fillStyle='#1c222b'; g.fillRect(0,0,W3,H3);

  // 大岩块（不规则四边形，加密）
  for(let i=0;i<90;i++){
    const cx = rnd(i*3.7)*W3;
    const cy = rnd(i*8.3)*H3;
    const rw = W3*(0.20+rnd(i*2.1)*0.42);
    const rh = H3*(0.018+rnd(i*5.9)*0.055);
    const t  = rnd(i*7.7);
    const rel = cx / W3;
    let body;
    if (rel < 0.38)      body = t>0.5 ? '#8f7337' : '#6f5a2a';   // 黄（受光）
    else if (rel < 0.72) body = t>0.5 ? '#5a6570' : '#3a4450';   // 灰
    else                 body = t>0.5 ? '#2a3138' : '#141920';   // 黑（背光）
    g.fillStyle = body;
    g.beginPath();
    g.moveTo(cx, cy);
    g.lineTo(cx+rw, cy+rh*0.28);
    g.lineTo(cx+rw*0.78, cy+rh);
    g.lineTo(cx+rw*0.12, cy+rh*0.82);
    g.closePath(); g.fill();
    // 顶部受光亮边
    g.fillStyle='rgba(214,190,140,0.14)';
    g.fillRect(cx, cy, rw, Math.max(1,H3*0.0032));
    // 右下暗边
    g.fillStyle='rgba(0,0,0,0.30)';
    g.fillRect(cx+rw*0.55, cy+rh*0.72, rw*0.45, Math.max(1,H3*0.0032));
  }

  // 碎石颗粒
  for(let i=0;i<160;i++){
    const x=rnd(i*11.3)*W3, y=rnd(i*17.1)*H3;
    const t=rnd(i*5.5);
    g.fillStyle = t>0.66 ? 'rgba(143,115,55,0.42)'
               : (t>0.33 ? 'rgba(90,101,112,0.40)' : 'rgba(20,25,32,0.55)');
    g.fillRect(x, y, Math.max(1,W3*0.045), Math.max(1,H3*0.0042));
  }

  // 黑色裂纹
  g.strokeStyle='rgba(0,0,0,0.62)'; g.lineWidth=Math.max(1,S*0.045);
  for(let i=0;i<22;i++){
    const x=rnd(i*23.7)*W3, y=rnd(i*31.3)*H3;
    const len=H3*(0.012+rnd(i*13.9)*0.032);
    g.beginPath(); g.moveTo(x,y); g.lineTo(x+W3*0.16, y+len); g.stroke();
  }

  // 左列整体提亮 / 右列整体压暗
  if (col===0)      { g.fillStyle='rgba(190,165,110,0.09)'; g.fillRect(0,0,W3,H3); }
  if (col===mw-1)   { g.fillStyle='rgba(0,0,0,0.34)'; g.fillRect(0,0,W3,H3); }

  // 底部渐暗
  const grd=g.createLinearGradient(0,H3*0.86,0,H3);
  grd.addColorStop(0,'rgba(0,0,0,0)'); grd.addColorStop(1,'rgba(0,0,0,0.55)');
  g.fillStyle=grd; g.fillRect(0,H3*0.86,W3,H3*0.14);

  g.restore();
}

export function drawSnowMountain(g, S, col, row, mw, mh, type){
  if (type === 'rock') { drawRockMountain(g, S, col, row, mw, mh); return; }
  if (mw <= 4 && mh >= 16) { drawSnowWall(g, S, col, row, mw, mh); return; }
  const W3 = S*mw, H3 = S*mh;
  g.save();
  g.translate(-col*S, -row*S);

  // 天空
  g.fillStyle = '#141a26'; g.fillRect(0,0,W3,H3);

  const peakX = W3*0.46, peakY = H3*0.04;

  // 后方远山（增加层次）
  g.fillStyle = '#202a38';
  g.beginPath(); g.moveTo(-W3*0.1,H3); g.lineTo(W3*0.22,H3*0.30); g.lineTo(W3*0.52,H3); g.closePath(); g.fill();
  g.beginPath(); g.moveTo(W3*0.46,H3); g.lineTo(W3*0.78,H3*0.24); g.lineTo(W3*1.1,H3); g.closePath(); g.fill();

  // 主峰：右暗面
  g.fillStyle = '#2a3446';
  g.beginPath(); g.moveTo(-W3*0.06,H3); g.lineTo(peakX,peakY); g.lineTo(W3*1.06,H3); g.closePath(); g.fill();
  // 主峰：左受光面
  g.fillStyle = '#4f5f79';
  g.beginPath(); g.moveTo(-W3*0.06,H3); g.lineTo(peakX,peakY); g.lineTo(peakX,H3); g.closePath(); g.fill();

  // 山脊亮线
  g.strokeStyle='rgba(226,238,252,0.65)'; g.lineWidth=Math.max(1, S*0.03);
  g.beginPath(); g.moveTo(-W3*0.06,H3); g.lineTo(peakX,peakY); g.stroke();
  g.beginPath(); g.moveTo(peakX,peakY); g.lineTo(W3*1.06,H3); g.stroke();

  // 雪线以下的分界（雪盖范围）
  const snowBottom = peakY + H3*0.30;
  g.fillStyle = '#dfe8f6';
  g.beginPath();
  g.moveTo(peakX-W3*0.19, snowBottom);
  g.lineTo(peakX-W3*0.10, peakY+H3*0.16);
  g.lineTo(peakX, peakY);
  g.lineTo(peakX+W3*0.10, peakY+H3*0.17);
  g.lineTo(peakX+W3*0.20, snowBottom);
  // 雪线锯齿（山脊起伏）
  g.lineTo(peakX+W3*0.13, snowBottom-H3*0.03);
  g.lineTo(peakX+W3*0.07, snowBottom+H3*0.01);
  g.lineTo(peakX+W3*0.02, snowBottom-H3*0.02);
  g.lineTo(peakX-W3*0.04, snowBottom+H3*0.02);
  g.lineTo(peakX-W3*0.10, snowBottom-H3*0.01);
  g.closePath(); g.fill();

  // 雪面阴影（右下侧压暗，体现体积）
  g.fillStyle='rgba(120,140,170,0.45)';
  g.beginPath();
  g.moveTo(peakX,peakY); g.lineTo(peakX+W3*0.20,snowBottom);
  g.lineTo(peakX+W3*0.13,snowBottom-H3*0.03); g.lineTo(peakX+W3*0.07,snowBottom+H3*0.01);
  g.lineTo(peakX+W3*0.02,snowBottom-H3*0.02); g.lineTo(peakX,snowBottom+H3*0.01);
  g.closePath(); g.fill();

  // 岩层纹理（雪线以下）
  g.globalAlpha = 0.15;
  for(let k=0;k<16;k++){
    const t = k/16;
    const yy = snowBottom + (H3-snowBottom)*t;
    const halfW = (W3*0.5)*(0.55 + 0.5*t);
    g.fillStyle = k%2 ? '#0c1118' : '#c8d8ec';
    g.beginPath();
    g.moveTo(peakX-halfW, yy); g.lineTo(peakX+halfW, yy);
    g.lineTo(peakX+halfW*0.96, yy+H3*0.022);
    g.lineTo(peakX-halfW*0.96, yy+H3*0.022);
    g.closePath(); g.fill();
  }
  g.globalAlpha = 1;

  // 山脚压暗
  const grd = g.createLinearGradient(0,H3*0.70,0,H3);
  grd.addColorStop(0,'rgba(0,0,0,0)'); grd.addColorStop(1,'rgba(0,0,0,0.6)');
  g.fillStyle = grd; g.fillRect(0,H3*0.70,W3,H3*0.30);

  g.restore();
}

/* 兼容：单格 'M' 仍可当普通山壁用 */
T3['M'] = function(g,S){
  g.fillStyle='#2a3446'; g.fillRect(0,0,S,S);
  g.fillStyle='#4f5f79';
  g.beginPath(); g.moveTo(0,S); g.lineTo(S*0.5,S*0.3); g.lineTo(S,S); g.closePath(); g.fill();
};


const CACHE = new Map();
export function tileCanvas(ch, size){
  const key = ch + '@' + size;
  if (CACHE.has(key)) return CACHE.get(key);
  const c = document.createElement('canvas');
  c.width = size; c.height = size;
  const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
  const draw = T3[ch] || T3['.'];
  draw(g, size);
  CACHE.set(key, c);
  return c;
}
export const TILE_KEYS = Object.keys(T3);

/* 雪山单格（带缓存）：按区域内的相对位置取整座山的对应部分 */
const MCACHE = new Map();
export function mountainTile(col, row, mw, mh, size, type){
  const k = (type||'snow') + ':' + col + ',' + row + ',' + mw + ',' + mh + '@' + size;
  if (MCACHE.has(k)) return MCACHE.get(k);
  const c = document.createElement('canvas');
  c.width = size; c.height = size;
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  drawSnowMountain(g, size, col, row, mw, mh, type);
  MCACHE.set(k, c);
  return c;
}
