// teisan · 战斗立绘数据（48x48，纯代码绘制，无图片文件）
// 由 tools/art/portrait.py 生成，勿手改

export const PORTRAIT_SIZE = 48;

export const PORTRAIT_PALETTE = {"K": "#0d1424", "B": "#2b5fd9", "b": "#5b93f0", "R": "#cf3a33", "G": "#f5c22b", "W": "#e8eefc", "D": "#8d9ab0", "C": "#45e8ff"};

export const PORTRAIT = [
  "................................................",
  "................................................",
  "................................................",
  "................................................",
  "................................................",
  "................................................",
  "................................................",
  "....K...........................................",
  "...KWK................KKKK......................",
  "...KCK................KKKK......................",
  "..KCWCK.........KKKKKKKKKKKKKKKK................",
  "..KCWCK.........KKKKKKKKKKKKKKKK................",
  "..KCWCK.....KKKKGGGGKKKKKKKKGGGGKKKK............",
  "..KCWCK.....KKKKGGGGKKKKKKKKGGGGKKKK............",
  "..KCWCK.....KKGGRRRRRRRRRRRRRRRRGGKK............",
  "..KCWCK.....KKGGRRRRRRRRRRRRRRRRGGKK............",
  "..KCWCK.....KKRRRRWWWWWWWWWWWWRRRRKK............",
  "..KCWCK.....KKRRRRWWWWWWWWWWWWRRRRKK............",
  "..KCWCK.....KKRRRRWWKKKKKKKKWWRRRRKK............",
  "..KCWCK.....KKRRRRWWKKKKKKKKWWRRRRKK.....K......",
  "..KCWCK.....KKRRRRWWWWWWWWWWWWRRRRKK..KKKGKKK...",
  "..KCWCK.....KKRRRRWWWWWWWWWWWWRRRRKK.KGGGBGGGK..",
  "..KCWCK.......KKRRRRWWWWWWWWRRRRKK..KGBBBBBBBGK.",
  "..KCWCK.......KKRRRRWWWWWWWWRRRRKK.KGBBBBWBBBBGK",
  "..KCWCK...KKKKBBBBGGGGGGGGGGGGBBBBKKKKBBBWBBBBGK",
  "..KCWCK...KKKKBBBBGGGGGGGGGGGGBBBBKKKKBBWWWBBBGK",
  "..KCWCK.KKBBBBBBBBWWRRRRRRRRWWBBBBBBBBKKWWWWWBBG",
  "..KCWCK.KKBBBBBBBBWWRRRRRRRRWWBBBBBBBBKKWWWBBBGK",
  "..KCWCK.KKBBBBBBbbWWGGGGGGGGWWbbBBBBBBKKBWBBBBGK",
  "..KCWCK.KKBBBBBBbbWWGGGGGGGGWWbbBBBBBBKKBWBBBBGK",
  "..KCWCK...KKKKBBBBWWRRRRRRRRWWBBBBKKKKBBBBBBBGK.",
  "..KCWCK...KKKKBBBBWWRRRRRRRRWWBBBBKKKKGGGBGGGK..",
  ".KGGGGGK......KKKKBBWWWWWWWWBBKKKK....KKKGKKK...",
  "..KGGGK.......KKKKBBWWWWWWWWBBKKKK.......K......",
  "...KKK..........KKKKWWKKKKWWKKKK................",
  "....K...........KKKKWWKKKKWWKKKK................",
  "....K...........KKKKKK....KKKKKK................",
  "....K...........KKKKKK....KKKKKK................",
  "................................................",
  "................................................",
  "................................................",
  "................................................",
  "................................................",
  "................................................",
  "................................................",
  "................................................",
  "................................................",
  "................................................"
];

export function drawPortrait(canvas, scale) {
  const s = scale || 2;
  const n = PORTRAIT_SIZE;
  canvas.width = n * s;
  canvas.height = n * s;
  const ctx = canvas.getContext('2d');
  if (!ctx) return false;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  for (let y = 0; y < n; y++) {
    const row = PORTRAIT[y] || '';
    for (let x = 0; x < n; x++) {
      const ch = row[x];
      if (!ch || ch === '.') continue;
      const color = PORTRAIT_PALETTE[ch];
      if (!color) continue;
      ctx.fillStyle = color;
      ctx.fillRect(x * s, y * s, s, s);
    }
  }
  return true;
}
