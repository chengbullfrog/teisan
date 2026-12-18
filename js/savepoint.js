// teisan · 存档水晶像素图（16x16，零图片）

export const SAVE_PALETTE = {"K": "#0b1020", "C": "#45e8ff", "W": "#eafcff", "G": "#f0b429"};

export const SAVE_CRYSTAL = [
  "................",
  ".......K........",
  "......KCK.......",
  ".....KCCCK......",
  "....KCCWCCK.....",
  "....KCWWWCK.....",
  "...KCCWWWCCK....",
  "...KCWWWWWCK....",
  "...KCWWWWWCK....",
  "....KCWWWCK.....",
  "....KCCWCCK.....",
  ".....KCCCK......",
  "......KCK.......",
  "....KGGGGGK.....",
  "...KGGGGGGGK....",
  "................"
];

export function drawSavePoint(canvas, scale) {
  const s = scale || 3;
  if (canvas.width !== 16 * s) { canvas.width = 16 * s; canvas.height = 16 * s; }
  const ctx = canvas.getContext('2d');
  if (!ctx) return false;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  for (let y = 0; y < 16; y++) {
    const row = SAVE_CRYSTAL[y] || '';
    for (let x = 0; x < 16; x++) {
      const ch = row[x];
      if (!ch || ch === '.') continue;
      ctx.fillStyle = SAVE_PALETTE[ch] || '#fff';
      ctx.fillRect(x * s, y * s, s, s);
    }
  }
  return true;
}
