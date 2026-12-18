// teisan · 村民机甲 NPC（16x16，零图片；由 tools/art/npcs.py 生成）

export const NPC_PALETTE = {"K": "#0a0b0f", "S": "#23262c", "s": "#3a3f47", "L": "#6b7688", "C": "#45e8ff", "O": "#e8641c", "G": "#ff8a3d", "W": "#9ff5ff", "E": "#7bd45a"};

export const NPC_BODY = {"farmer": ["#242a24", "#39422f"], "miner": ["#2a2620", "#43392a"], "merchant": ["#2a2422", "#43312c"], "lanky": ["#262430", "#3b3550"], "scribe": ["#222836", "#333f5c"], "guard": ["#2a2224", "#432e33"]};

export const NPC_SPRITES = {
  "farmer": [
    "................",
    "....KKKKKKKK....",
    "...KSSSSSSSSK...",
    "..KKSCCCCCCSKK..",
    ".KSSSCCCCCCSSSK.",
    ".KSsSSSSSSSSsSK.",
    "KSSssssssssssSSK",
    "KSSssssssssssSEK",
    "KSSsssOOOOsssSEE",
    "KSSsssOsOOsssSSE",
    "KSSsssOOOOsssSEK",
    "KSSssssssssssSSK",
    "KSSssssssssssSSK",
    ".KSSSSSSSSSSSSK.",
    "..KKSSSKKSSSKK..",
    "...KSSSKKSSSK..."
  ],
  "miner": [
    "....KKKGGKKK....",
    "...KSSSSSSSSK...",
    "...KSCCCCCCSK...",
    "...KSCCCCCCSK...",
    "...KSCCCCCCSK...",
    "...KSSSSSSSSK...",
    ".KKKSSSSSSSSK..K",
    "KSSSSssssssSK.KL",
    "KSSSSssssssSKKLK",
    "KSSSSssssssSKLK.",
    "KSSSSssssssSLKsK",
    "KSSSSssssssOOKKs",
    "KSSSSSSSSSSOOK.K",
    ".KKKKKSSSSKOOK..",
    ".....KSSSSKKK...",
    ".....KSSSSK....."
  ],
  "merchant": [
    ".....KKKKKK.....",
    "....KSSSSSSK....",
    "....KSOOOOSK....",
    "....KSOOOOSK....",
    "....KSSSSSSK....",
    "..KKKSSSSSSK....",
    ".KOOSSSSSSSSK...",
    ".KGGSssssssSK...",
    ".KGGSssssssSK...",
    ".KGGSssssssSKKK.",
    ".KOOSssssssSGGGK",
    "..KKSssssssSGKGK",
    "...KSSSSSSSSGGGK",
    "....KKSSSSKKGGGK",
    ".....KSSSSK.KKK.",
    ".....KSSSSK....."
  ],
  "lanky": [
    "......KKKOOK....",
    ".....KSSSSK.....",
    ".....KSCCSK.....",
    ".....KSSSSK.....",
    ".....KSSSSK.....",
    "......KSSK......",
    ".....KssssK.....",
    "....KSssssSK....",
    "....KSssssSK....",
    "....KSssssSK....",
    "....KSssssSK....",
    "....KSKSSKSK....",
    ".....KKSSKK.....",
    "......KSSK......",
    "......KSSK......",
    "......KSSK......"
  ],
  "scribe": [
    ".....KKKKKK.....",
    "....KSSSSSSK....",
    "....KSCCCCSK....",
    "....KSSSSSSK....",
    "....KSSSSSSK....",
    "..KKKKKKKKKKKK..",
    ".KSSSSSSSSSSSSK.",
    ".KSssssssssssSK.",
    ".KSsssssssssWWWK",
    ".KSsssssssssWsWK",
    ".KSsssssssssWsWK",
    ".KSsssssssssWWWK",
    ".KSSSSSSSSSSWWWK",
    "..KKKKSSSSKKKKK.",
    ".....KSSSSK.....",
    ".....KSSSSK....."
  ],
  "guard": [
    ".....KKKKKOOK...",
    "....KSSSSSSK....",
    "....KSCCCCSK....",
    "....KSSSSSSK....",
    "....KSSSSSSK....",
    "....KKKKKKKK....",
    "...KSSSSSSSSK...",
    "...KSssssssSKKKK",
    "...KSssssssssssC",
    "...KSsssssssssss",
    "...KSssssssSKKKK",
    "...KSssssssSK...",
    "...KSSSSSSSSK...",
    "....KKSSSSKK....",
    ".....KSSSSK.....",
    ".....KSSSSK....."
  ],
};

export function npcPalette(id) {
  const b = NPC_BODY[id] || ['#232a35', '#3a4453'];
  return Object.assign({}, NPC_PALETTE, { S: b[0], s: b[1] });
}

export function drawNpc(canvas, id, scale) {
  const art = NPC_SPRITES[id] || NPC_SPRITES.farmer;
  const pal = npcPalette(id);
  const s = scale || 3;
  if (canvas.width !== 16 * s) { canvas.width = 16 * s; canvas.height = 16 * s; }
  const ctx = canvas.getContext('2d');
  if (!ctx) return false;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  for (let y = 0; y < 16; y++) {
    const row = art[y] || '';
    for (let x = 0; x < 16; x++) {
      const ch = row[x];
      if (!ch || ch === '.') continue;
      ctx.fillStyle = pal[ch] || '#fff';
      ctx.fillRect(x * s, y * s, s, s);
    }
  }
  return true;
}
