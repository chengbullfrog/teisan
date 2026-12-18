// teisan · 机甲小怪像素图（16x16，零图片；由 tools/art/monsters.py 生成）

export const MONSTER_PALETTE = {"K": "#0a0b0f", "S": "#23262c", "s": "#3a3f47", "B": "#2f3540", "R": "#e8641c", "G": "#ff8a3d", "C": "#45e8ff", "V": "#525862", "W": "#9ff5ff"};

export const MONSTERS = {
  "zako": { nameJp: "ザコメカ", nameZh: "杂兵机甲", hp: 100, art: [
    "................",
    "......KKKK......",
    ".....KSSSSK.....",
    "....KSSSSSSK....",
    "....KSKKKKSK....",
    "....KSKRRKSK....",
    "....KSSSSSSK....",
    ".....KSSSSK.....",
    "....KKBBBBKK....",
    "...KBBBBBBBBK...",
    "...KBGBBBBGBK...",
    "...KBBBBBBBBK...",
    "....KKKKKKKK....",
    "...KSKKKKKKSK...",
    "...KSSKKKKSSK...",
    "................"
  ]},
  "hover": { nameJp: "ホバーメカ", nameZh: "悬浮机甲", hp: 80, art: [
    "................",
    ".......KK.......",
    "......KVVK......",
    ".....KVCCVK.....",
    "....KVVCCVVK....",
    "...KSSKKKKSSK...",
    "...KSKRRRRSK....",
    "...KSSSSSSSSK...",
    "....KBGBBGBK....",
    "....KBBBBBBK....",
    ".....KKKKKK.....",
    "....KCCKKCCK....",
    "....KCK..KCK....",
    "....KKK..KKK....",
    "................",
    "................"
  ]},
  "cannon": { nameJp: "キャノンメカ", nameZh: "炮击机甲", hp: 120, art: [
    "................",
    "....KKKKKK......",
    "...KSSSSSSK.....",
    "...KSKWKWSK.....",
    "...KSSSSSSK.....",
    "...KSKKKKSK.....",
    "....KKKKKK......",
    "..KKKBBBBKKK....",
    ".KBBBBBBBBBBK...",
    ".KBGBBBBBBGBK...",
    ".KBBBBBBBBBBK...",
    "..KKBBBBBBKK....",
    "...KSKKKKSK.....",
    "..KSSKKKKSSK....",
    "..KSSKKKKSSK....",
    "................"
  ]},
};

export function drawMonster(canvas, id, scale) {
  const m = MONSTERS[id] || MONSTERS.zako;
  const s = scale || 3;
  canvas.width = 16 * s;
  canvas.height = 16 * s;
  const ctx = canvas.getContext('2d');
  if (!ctx) return false;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  for (let y = 0; y < 16; y++) {
    const row = m.art[y] || '';
    for (let x = 0; x < 16; x++) {
      const ch = row[x];
      if (!ch || ch === '.') continue;
      ctx.fillStyle = MONSTER_PALETTE[ch] || '#fff';
      ctx.fillRect(x * s, y * s, s, s);
    }
  }
  return true;
}
