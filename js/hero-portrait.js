// teisan · 主角正面对话立绘（64×64，风格对齐 主角生成.html 的 drawBattleBack64）
// 配色取自用户原稿：armorDark #2b3a55 / armorLight #4a628a / silver #cbd5e1
//                   绯红披风 #e11d48 / 金色角饰 #fbbf24 / 青色护目镜 #38bdf8

const C = {
  out:    '#12131a',
  dark:   '#2b3a55',
  mid:    '#4a628a',
  lt:     '#6b7f9e',
  silver: '#cbd5e1',
  gold:   '#fbbf24',
  goldDk: '#b45309',
  goldLt: '#ffe9a8',
  red:    '#e11d48',
  redDk:  '#881337',
  cyan:   '#38bdf8',
  cyanLt: '#aef4ff'
};

/** 正面立绘，画在 (ox,oy) 起点的 64×64 区域 */
export function drawHeroDialog(g, ox, oy){
  const px = function(x, y, w, h, c){ g.fillStyle = c; g.fillRect(ox+x, oy+y, w, h); };

  // ── 披风（身后，左右两片） ──
  px(5, 30, 12, 30, C.out);  px(7, 32, 8, 26, C.redDk);  px(8, 33, 5, 24, C.red);
  px(47, 30, 12, 30, C.out); px(49, 32, 8, 26, C.redDk); px(51, 33, 5, 24, C.red);

  // ── 躯干 ──
  px(19, 30, 26, 27, C.out);
  px(21, 32, 22, 23, C.dark);
  px(23, 34, 8, 19, C.mid);          // 左侧受光
  px(37, 34, 5, 19, '#1e2a40');      // 右侧暗部
  px(21, 32, 22, 2, C.lt);           // 胸甲上沿高光

  // 能量核心（胸口）
  px(27, 38, 11, 11, C.out);
  px(28, 39, 9, 9, C.goldDk);
  px(29, 40, 7, 7, C.gold);
  px(30, 41, 5, 5, C.goldLt);
  px(31, 42, 3, 3, '#fffdf0');

  // 腰甲分割
  px(21, 52, 22, 2, C.out);
  px(22, 54, 20, 3, C.dark);

  // ── 肩甲 ──
  px(9, 25, 16, 12, C.out);
  px(11, 27, 12, 8, C.mid);
  px(12, 28, 4, 6, C.lt);
  px(39, 25, 16, 12, C.out);
  px(41, 27, 12, 8, C.dark);
  px(42, 28, 4, 6, C.mid);

  // ── 手臂 ──
  px(11, 37, 9, 16, C.out);  px(13, 39, 5, 12, C.dark);  px(14, 40, 2, 10, C.mid);
  px(44, 37, 9, 16, C.out);  px(46, 39, 5, 12, '#1e2a40');

  // ── 头盔 ──
  px(21, 8, 22, 18, C.out);
  px(23, 10, 18, 14, C.dark);
  px(24, 11, 7, 12, C.mid);          // 左脸受光
  px(36, 11, 4, 12, '#1e2a40');      // 右脸暗部
  px(23, 10, 18, 2, C.lt);           // 头顶高光

  // 护目镜（青色横条）
  px(25, 15, 14, 6, C.out);
  px(26, 16, 12, 4, C.cyan);
  px(27, 16, 4, 2, C.cyanLt);
  px(33, 17, 4, 2, '#1c6f8a');

  // 面罩下沿
  px(26, 22, 12, 3, C.out);
  px(27, 23, 10, 2, C.silver);

  // ── 金色角饰（左右各一） ──
  px(20, 3, 5, 8, C.out);  px(21, 4, 3, 6, C.goldDk);  px(21, 3, 3, 2, C.gold);
  px(39, 3, 5, 8, C.out);  px(40, 4, 3, 6, C.goldDk);  px(40, 3, 3, 2, C.gold);
  px(21, 3, 1, 2, C.goldLt); px(40, 3, 1, 2, C.goldLt);

  // 额头中央宝石
  px(30, 9, 4, 3, C.out);
  px(31, 10, 2, 1, C.red);
}

export const HERO_PORTRAIT_SIZE = 64;
