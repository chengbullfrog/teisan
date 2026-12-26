// teisan · core（纯逻辑，不碰 DOM；浏览器与 node 双跑）
// 瓦片与主角都是「调色板 + 16×16 像素矩阵」，运行时画到 canvas，仓库内零图片文件。
import { lessonPhases, lessonStageOf, normalizeLessons, taughtWordIds } from './core/lessons.js';
import { cardSaveHas, normalizeCardSave, seenArtOf } from './core/cards.js';
import { itemBagOf } from './core/items.js';
import { exitBossOk, exitLessonOk, exitStampsOk, fogBlocked } from './core/fog-gate.js';
import { normalizeClues } from './core/clues.js';
import { cycleSaveHas, normalizeCycle } from './core/cycle.js';
import { normalizeShelf, shelfHas } from './core/shelf.js';
import { armorDropFor, armorHas, armorLevelOf, armorTotal, normalizeArmor, starKillHits } from './core/combat.js';
export * from './core/lessons.js';   // P4-4e：三段课程（纯逻辑）随 core 一起导出
export * from './core/cards.js';     // P4-6：小怪卡收集（纯逻辑）
import { subLang } from './core/texts.js';
export * from './core/texts.js';     // P10-4：文案表（日 / 中 / 英；纯逻辑）
export * from './core/death-penalty.js';   // P12-7：战死惩罚（掉 10% 金币 + 随机丢 1 件道具）
export * from './core/clues.js';     // P12-8：村民给方位线索 → 先生头顶「！」
export * from './core/items.js';     // P11-7：道具屋盲买（纯逻辑）
export * from './core/fog-gate.js';  // 12-14 裁决：出村黑雾真挡路（纯逻辑）
export * from './core/cycle.js';     // P13-4：周目（通关清档、留卡片图鉴、自选起点）
export * from './core/shelf.js';     // P14-4：黑市货架（每次 12 张、刷新第一次免费）
export * from './core/rainbow-drop.js';   // P13-3：炫彩卡掉落（BOSS / 特定敌人，可反复刷）
export * from './core/boss-fight.js';   // P43-B：BOSS 战重做（武器门槛 / 碎裂 / 三阶段破盾）
export * from './core/combat.js';    // P15：星级 K / 随机伤害 / 遇敌出星 / 防具 / 高星长词

export const TILE_SIZE = 48;

export const TILES = {
  ".": { name: "grassA", walkable: true, bg: null, colors: {"a": "#334a32", "b": "#283f28", "c": "#3c593a"}, art: ["aaaaaaaaaaaaaaaa", "aaaaaaaaaaaaaaaa", "aaaaaaaaacaaaaaa", "aaaaaabaaaaaaaaa", "aaaaaaaaaaaaaaaa", "aaaaaaaaaaacaaaa", "aaaaaaaaaaaaaaba", "aacaaaaaaaaaaaaa", "aaabaaaaaaaaaaaa", "aaaaaaaaaaaaaaaa", "aaaaaaaaaabaaaaa", "aaaaaaaaaaaaacaa", "aaaacaaaaaaaaaaa", "abaaaaaaaaaaaaaa", "aaaaaaacaaaaaaaa", "aaaaaaaaaaaaaaaa"] },
  ",": { name: "grassB", walkable: true, bg: null, colors: {"a": "#2f442d", "b": "#233522", "c": "#3c593a"}, art: ["aaaaaaaaaaaaaaaa", "aaaaaaaaaaaaaaaa", "aaaacaaaaaaacaaa", "aaaabaaaaaaabaaa", "aaaaaaaaaaaaaaaa", "aaaaaaaaaaaaaaaa", "aaaaaaaaaacaaaaa", "aacaaaaaaabaaaaa", "aabaaaaaaaaaaaaa", "aaaaaaaaaaaaaaaa", "aaaaaaaaaaaaacaa", "aaaaaacaaaaaabaa", "aaaaaabaaaaaaaaa", "aaaaaaaaaaaaaaaa", "aaaaaaaaaaaaaaaa", "aaaaaaaaaaaaaaaa"] },
  "=": { name: "path", walkable: true, bg: null, colors: {"a": "#807541", "b": "#665e3b", "c": "#9d8f3f"}, art: ["cccccbccccccbccc", "aaaaabaaaaaabaaa", "aaaaabaaaaaabaaa", "aaaaabaaaaaabaaa", "bbbbbbbbbbbbbbbb", "aabaaaaaabaaaaba", "aabaaaaaabaaaaba", "aabaaaaaabaaaaba", "aabaaaaaabaaaaba", "bbbbbbbbbbbbbbbb", "aaaaaabaaaabaaaa", "aaaaaabaaaabaaaa", "aaaaaabaaaabaaaa", "aaaaaabaaaabaaaa", "bbbbbbbbbbbbbbbb", "aaabaaaaaaaaaaaa"] },
  "#": { name: "cliff", walkable: false, bg: null, colors: {"a": "#47464e", "b": "#333339", "c": "#565461"}, art: ["cccccccccccccccc", "aaaaaaabaaaaaaab", "aaaaaaabaaaaaaab", "bbbbbbbbbbbbbbbb", "aaabaaaaaaabaaaa", "aaabaaaaaaabaaaa", "aaabaaaaaaabaaaa", "bbbbbbbbbbbbbbbb", "aaaaaaabaaaaaaab", "aaaaaaabaaaaaaab", "aaaaaaabaaaaaaab", "bbbbbbbbbbbbbbbb", "aaabaaaaaaabaaaa", "aaabaaaaaaabaaaa", "aaabaaaaaaabaaaa", "bbbbbbbbbbbbbbbb"] },
  "T": { name: "tree", walkable: false, bg: "#334a32", colors: {"a": "#263f2f", "b": "#3e3426", "c": "#32503b", "d": "#1a231d"}, art: ["................", "....aaaaaaaa....", "...aaaaaaaaaa...", "..aaccccccaaaa..", "..aaccccccaaaa..", "..aaaaaaaaaaaa..", "..aaaaaaaaaaaa..", "..aaaaaaaaaaaa..", "..aaaaaaaaaaaa..", "...aaaaaaaaaa...", ".......bb.......", ".......bb.......", ".......bb.......", ".......bb.......", ".......bb.......", ".....dbbbbd....."] },
  "b": { name: "bush", walkable: false, bg: "#334a32", colors: {"a": "#324a37", "b": "#243829", "c": "#3b5b42"}, art: ["................", "................", "................", "................", "................", "................", "...aaaaaaaaaa...", "..aaaccccaaaaa..", "..aaaccccaaaaa..", "..aaaaaaaaaaaa..", "..aaaaaaaaaaaa..", "..aaaaaaaaaaaa..", "..aaaaaaaaaaaa..", "...bbbbbbbbbb...", "................", "................"] },
  "~": { name: "water", walkable: false, bg: null, colors: {"a": "#2d425e", "b": "#24364f", "c": "#2f5278", "d": "#2c72d1"}, art: ["aaaaaaaaaaaaaaaa", "aaaaaaaaaaaaaaaa", "aaaaaaaaaaaaaaaa", "cccdcccccccccccc", "aaaaaaaaaaaaaaaa", "bbbbbbbbbbbbbbbb", "aaaaaaaaaaaaaaaa", "cccccccccccdcccc", "aaaaaaaaaaaaaaaa", "bbbbbbbbbbbbbbbb", "aaaaaaaaaaaaaaaa", "ccccccdccccccccc", "aaaaaaaaaaaaaaaa", "bbbbbbbbbbbbbbbb", "aaaaaaaaaaaaaaaa", "aaaaaaaaaaaaaaaa"] },
  "s": { name: "sign", walkable: false, bg: "#334a32", colors: {"a": "#7b6a36", "b": "#3e3426", "d": "#4c412c", "e": "#2c2719"}, art: ["................", "................", "................", "..dddddddddddd..", "..aaaaaaaaaaaa..", "..aaaeeeeeeaaa..", "..aaaeeeeaaaaa..", "..aaaaaaaaaaaa..", "..dddddddddddd..", ".......bb.......", ".......bb.......", ".......bb.......", ".......bb.......", ".......bb.......", ".......bb.......", "................"] },
  "M": { name: "mountain", walkable: false, bg: null, colors: {"a": "#5a5f68", "b": "#3a3e46", "c": "#dfe6ee"}, art: ["................", "................", ".......cc.......", ".......cc.......", "......accb......", "......accb......", ".....aaabbb.....", ".....aaabbb.....", "....aaaabbbb....", "....aaaabbbb....", "....aaaabbbb....", "...aaaaabbbbb...", "...aaaaabbbbb...", "..aaaaaabbbbbb..", "..aaaaaabbbbbb..", ".aaaaaaabbbbbbb."] },
  "d": { name: "door", walkable: false, bg: "#334a32", colors: {"a": "#2b2a31", "b": "#7b6a36", "c": "#ad9524", "e": "#212026", "f": "#84362d"}, art: ["ffffffffffffffff", "ffffffffffffffff", ".bbbbbbbbbbbbbb.", ".baaaaaaaaaaaab.", ".baccccccccccab.", ".baccccccccccab.", ".baccccccccccab.", ".baccccccccccab.", ".baeeeeeeeeeeab.", ".baeeeeeeeeeeab.", ".baeeeeeeecceab.", ".baeeeeeeecceab.", ".baeeeeeeeeeeab.", ".baeeeeeeeeeeab.", ".baeeeeeeeeeeab.", ".baaaaaaaaaaaab."] }
};

export const HERO_COLORS = {"o": "#0a0b0f", "h": "#e8641c", "c": "#2f3540", "l": "#454d5a", "w": "#45e8ff", "g": "#ff8a3d", "d": "#525862", "s": "#9ff5ff", "b": "#3a3f47"};

export const SPRITES = {
  "down": [[".......oo.......", "....oooooooo....", "..ooggooooggoo..", "..oghhhhhhhhgo..", "..ohhwwwwwwhho..", "..ohhwoooowhho..", "..ohhwwwwwwhho..", "...ohhwwwwhho...", ".ooccggggggccoo.", "occccwhhhhwcccco", "occclwggggwlccco", ".ooccwhhhhwccoo.", "...oocwwwwcoo...", "....oowoowoo....", "....ooo..ooo....", "................"], [".......oo.......", "....oooooooo....", "..ooggooooggoo..", "..oghhhhhhhhgo..", "..ohhwwwwwwhho..", "..ohhwoooowhho..", "..ohhwwwwwwhho..", "...ohhwwwwhho...", ".ooccggggggccoo.", "occccwhhhhwcccco", "occclwggggwlccco", ".ooccwhhhhwccoo.", "...oocwoowcoo...", "....oow..woo....", "....oo....oo....", "................"]],
  "up": [[".......oo.......", "....oooooooo....", "..ooggooooggoo..", "..oghhhhhhhhgo..", "..ohhhhhhhhhho..", "..ohhohhhhohho..", "..ohhhhhhhhhho..", "...oddddddddo...", ".ooccggggggccoo.", "occccwhhhhwcccco", "occclwggggwlccco", ".ooccwhhhhwccoo.", "...oocwwwwcoo...", "....oowoowoo....", "....ooo..ooo....", "................"], [".......oo.......", "....oooooooo....", "..ooggooooggoo..", "..oghhhhhhhhgo..", "..ohhhhhhhhhho..", "..ohhohhhhohho..", "..ohhhhhhhhhho..", "...oddddddddo...", ".ooccggggggccoo.", "occccwhhhhwcccco", "occclwggggwlccco", ".ooccwhhhhwccoo.", "...oocwoowcoo...", "....oow..woo....", "....oo....oo....", "................"]],
  "right": [["................", "......oo........", "....oooooo......", "...oggooooo.....", "...oghhhhhho....", "...ohhwwwwo.....", "...ohhwoowo.....", "...ohhwwwwo.....", "....ohhhho......", "...occggcco.....", "..occccccwo.....", "..occccggwo.....", "...occccwo......", "....owwwo.......", "....owowo.......", "....ooooo......."], ["................", "......oo........", "....oooooo......", "...oggooooo.....", "...oghhhhhho....", "...ohhwwwwo.....", "...ohhwoowo.....", "...ohhwwwwo.....", "....ohhhho......", "...occggcco.....", "..occccccwo.....", "..occccggwo.....", "...occccwo......", "...owwo.owo.....", "..ooo....ooo....", "................"]],
  "left": [["................", "........oo......", "......oooooo....", ".....oooooggo...", "....ohhhhhhgo...", ".....owwwwhho...", ".....owoowhho...", ".....owwwwhho...", "......ohhhho....", ".....occggcco...", ".....owcccccco..", ".....owggcccco..", "......owcccco...", ".......owwwo....", ".......owowo....", ".......ooooo...."], ["................", "........oo......", "......oooooo....", ".....oooooggo...", "....ohhhhhhgo...", ".....owwwwhho...", ".....owoowhho...", ".....owwwwhho...", "......ohhhho....", ".....occggcco...", ".....owcccccco..", ".....owggcccco..", "......owcccco...", ".....owo.owwo...", "....ooo....ooo..", "................"]]
};

// ---------- 地形字符 → 瓦片（唯一映射） ----------
// 全部来自 TILES：'.' 草地A '`,`' 草地B '=' 路 '#' 墙/崖 'T' 树 'b' 灌木 '~' 水 's' 告示牌 'd' 店门
export const TILE_CHARS = Object.keys(TILES);

export const SUB_COLS = 25;   // P25-0：视口 20×14 → 25×14（1200×672，≈16:9；上下不动只扩左右）
export const SUB_ROWS = 14;

export const SAVE_KEY = 'teisan.save.v1';
export const SAVE_VERSION = 1;

export function tileOf(ch) {
  return Object.prototype.hasOwnProperty.call(TILES, ch) ? TILES[ch] : null;
}

export function isWalkableChar(ch) {
  const t = tileOf(ch);
  return !!(t && t.walkable);
}

// ---------- 地图解析 ----------
export function parseMap(mapRows, expect) {
  const errors = [];
  if (!Array.isArray(mapRows)) return { width: 0, height: 0, rows: [], errors: ['map 不是数组'] };
  const rows = mapRows.map((r) => (typeof r === 'string' ? r : String(r || '')));
  const height = rows.length;
  const width = height ? rows[0].length : 0;
  // expect 省略时按视口 SUB_COLS×SUB_ROWS 校验（老行为）；显式传 null 则只查矩形与字符
  const exp = expect === undefined ? { cols: SUB_COLS, rows: SUB_ROWS } : (expect || {});
  if (exp.rows && height !== exp.rows) errors.push(`地图行数应为 ${exp.rows}，实际 ${height}`);
  rows.forEach((line, y) => {
    if (line.length !== width) errors.push(`第 ${y} 行宽应为 ${width}，实际 ${line.length}`);
    else if (exp.cols && line.length !== exp.cols) errors.push(`第 ${y} 行宽应为 ${exp.cols}，实际 ${line.length}`);
    for (let x = 0; x < line.length; x += 1) {
      const ch = line[x];
      if (!tileOf(ch)) errors.push(`(${x},${y}) 未知地形字符 ${JSON.stringify(ch)}`);
    }
  });
  return { width, height, rows, errors };
}

// P22b：容错取图 —— 传 parsed map / subLevel / 原始行数组 都能拿到 {width,height,rows}
export function mapLike(input) {
  if (!input) return null;
  if (Array.isArray(input)) {
    const rows = input.map(function (r) { return typeof r === 'string' ? r : String(r == null ? '' : r); });
    return { width: rows.length ? rows[0].length : 0, height: rows.length, rows: rows, errors: [] };
  }
  if (Array.isArray(input.rows)) return input;              // 已解析
  if (input.map && Array.isArray(input.map.rows)) return input.map;   // 传了 subLevel
  return null;
}

export function inBounds(map, x, y) {
  const m = mapLike(map);
  if (!m) return false;
  return x >= 0 && y >= 0 && x < m.width && y < m.height;
}

export function isWalkable(map, x, y) {
  const m = mapLike(map);
  if (!m) {
    // P22b：输入既不是 parsed map 也不是 subLevel/行数组 —— 明确报出，便于定位传参方
    if (typeof console !== 'undefined' && console.warn && map) {
      console.warn('[teisan] isWalkable 收到非法 map：', typeof map,
        Object.keys(map).slice(0, 8).join(','), 'at', x + ',' + y);
    }
    return false;
  }
  if (!inBounds(m, x, y)) return false;
  if (!isWalkableChar(m.rows[y][x])) return false;
  if (inRects(m.blocks, x, y)) return false;   // P5-2 P2-2：飞船占地（normalizeLevel 从 savePoints 挂上来）
  // P8 T3：动态占位（同 shipBlocks 思路，但跟着实体状态走）—— app 层用 installLiveBlocks 挂上；实体不在 → 格子照常可走
  return !(typeof m.occupied === 'function' && m.occupied(x, y));
}

// ---------- P5-2 P2-2 / P2-3：飞船占地不可走 + 到矩形的距离 ----------
// 数据驱动：savePoints 里 type === 'ship' 的 rect 一律不可走（不改地图字符：checks 第 6 步有可走字符白名单）
export function shipBlocks(savePoints) {
  const list = Array.isArray(savePoints) ? savePoints : [];
  return list.filter(function (p) { return p && p.type === 'ship'; })
    .map(savePointRect).filter(Boolean);
}
function inRects(rects, x, y) {
  if (!Array.isArray(rects)) return false;
  for (const r of rects) if (x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1) return true;
  return false;
}
// 格子到矩形最近点的曼哈顿距离（在矩形里 = 0）
export function rectDistance(r, cell) {
  if (!r || !cell) return Infinity;
  const dx = Math.max(r.x0 - cell.x, 0, cell.x - r.x1);
  const dy = Math.max(r.y0 - cell.y, 0, cell.y - r.y1);
  return dx + dy;
}
// 飞船旁边（含飞船本身）：飞船格不可走后，站在外沿（如 (3,36)）也要能开飞船菜单
export function nearShip(r, cell) { return rectDistance(r, cell) <= 1; }
function withBlocks(map, savePoints) {
  const blocks = shipBlocks(savePoints);
  if (blocks.length) map.blocks = blocks;
  return map;
}

// ---------- 关卡数据校验 ----------
export function validateLevel(data) {
  const errors = [];
  if (!data || typeof data !== 'object') return { ok: false, errors: ['level 数据不是对象'] };
  if (typeof data.id !== 'string' || !data.id) errors.push('缺 id');
  if (typeof data.name !== 'string' || !data.name) errors.push('缺 name');
  if (data.tileSize !== TILE_SIZE) errors.push(`tileSize 应为 ${TILE_SIZE}`);
  if (!Array.isArray(data.subLevels) || !data.subLevels.length) {
    errors.push('subLevels 必须是非空数组');
    return { ok: false, errors };
  }
  const seen = new Set();
  data.subLevels.forEach((sub, i) => {
    const tag = (sub && sub.id) || `#${i}`;
    if (!sub || typeof sub !== 'object') { errors.push(`subLevel ${tag} 不是对象`); return; }
    if (typeof sub.id !== 'string' || !sub.id) errors.push(`subLevel[${i}] 缺 id`);
    else if (seen.has(sub.id)) errors.push(`subLevel id 重复：${sub.id}`);
    else seen.add(sub.id);
    if (typeof sub.name !== 'string' || !sub.name) errors.push(`${tag} 缺 name`);
    const map = parseMap(sub.map, null);   // 大地图：只校验矩形与字符
    map.errors.forEach((e) => errors.push(`${tag} ${e}`));
    const spawn = sub.spawn;
    if (!spawn || typeof spawn.x !== 'number' || typeof spawn.y !== 'number') {
      errors.push(`${tag} 缺 spawn.x / spawn.y`);
      return;
    }
    if (!inBounds(map, spawn.x, spawn.y)) errors.push(`${tag} spawn 越界 (${spawn.x},${spawn.y})`);
    else if (!isWalkable(map, spawn.x, spawn.y)) errors.push(`${tag} spawn 落在不可走格 (${spawn.x},${spawn.y})`);
  });
  return { ok: errors.length === 0, errors };
}

// 归一化：补齐可缺省字段，返回可直接渲染的关卡对象
export function normalizeLevel(data) {
  const check = validateLevel(data);
  if (!check.ok) return { ok: false, errors: check.errors, level: null };
  const level = {
    id: data.id,
    name: data.name,
    tileSize: TILE_SIZE,
    startCoins: typeof data.startCoins === 'number' ? data.startCoins : 0,
    subLevels: data.subLevels.map((sub) => ({
      id: sub.id,
      name: sub.name,
      map: withBlocks(parseMap(sub.map, null), sub.savePoints),
      spawn: { x: sub.spawn.x, y: sub.spawn.y, dir: sub.spawn.dir || 'down' },
      shops: Array.isArray(sub.shops) ? sub.shops : [],
      wild: sub.wild || null,
      encounter: sub.encounter || null,
      village: sub.village || null,
      progression: sub.progression || null,
      cols: typeof sub.cols === 'number' ? sub.cols : null,
      rows: typeof sub.rows === 'number' ? sub.rows : null,
      battle: sub.battle || null,
      bosses: Array.isArray(sub.bosses) ? sub.bosses : [],
      npcs: Array.isArray(sub.npcs) ? sub.npcs : [],
      savePoints: Array.isArray(sub.savePoints) ? sub.savePoints : [],
      trainer: sub.trainer || null,
      huts: Array.isArray(sub.huts) ? sub.huts : [],
      village: sub.village || null,
      progression: sub.progression || null,
      encounter: sub.encounter || null,
      village: sub.village || null,
      progression: sub.progression || null,
      grammar: Array.isArray(sub.grammar) ? sub.grammar : [],
      story: sub.story || null,
      unlock: sub.unlock || null,
      exits: Array.isArray(sub.exits) ? sub.exits : [],
      signs: Array.isArray(sub.signs) ? sub.signs : [],   // P4-4c：石碑（以前被丢掉 → 石碑一直没生效）
      interior: sub.interior === true,
      lessonStage: typeof sub.lessonStage === 'string' ? sub.lessonStage : null,   // P4-4e：三段课程归属（主图 / 学习中心）
      stampMobs: Array.isArray(sub.stampMobs) ? sub.stampMobs : [],   // P6 P4b：守节小怪（以前被丢掉 → 地图上一直没有）
      villageRestore: Array.isArray(sub.villageRestore) ? sub.villageRestore : []   // P11-4.3：村子变亮（同上，以前没透传）
    }))
  };
  return { ok: true, errors: [], level };
}

// ---------- BFS 四向寻路 ----------
const DIRS = [[0, -1], [0, 1], [-1, 0], [1, 0]];

export function findPath(map, from, to) {
  if (!from || !to) return null;
  const m = mapLike(map);
  if (!m) {
    if (typeof console !== 'undefined' && console.warn && map) {
      console.warn('[teisan] findPath 收到非法 map：', typeof map,
        Object.keys(map).slice(0, 8).join(','), 'from', JSON.stringify(from), 'to', JSON.stringify(to));
    }
    return null;
  }
  if (!isWalkable(m, from.x, from.y)) return null;
  if (!isWalkable(m, to.x, to.y)) return null;
  if (from.x === to.x && from.y === to.y) return [];
  const key = (x, y) => y * m.width + x;
  const goal = key(to.x, to.y);
  const prev = new Map();
  const seen = new Set([key(from.x, from.y)]);
  const queue = [[from.x, from.y]];
  let head = 0;
  while (head < queue.length) {
    const [cx, cy] = queue[head];
    head += 1;
    for (const [dx, dy] of DIRS) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (!isWalkable(m, nx, ny)) continue;
      const k = key(nx, ny);
      if (seen.has(k)) continue;
      seen.add(k);
      prev.set(k, key(cx, cy));
      if (k === goal) {
        const path = [];
        let cur = k;
        const start = key(from.x, from.y);
        while (cur !== start) {
          path.push({ x: cur % m.width, y: Math.floor(cur / m.width) });
          cur = prev.get(cur);
        }
        return path.reverse();
      }
      queue.push([nx, ny]);
    }
  }
  return null;
}

// 从 from 出发能走到的所有格（用于连通性自测）
export function reachableCells(map, from) {
  const out = new Set();
  const m = mapLike(map);
  if (!m || !from) return out;
  if (!isWalkable(m, from.x, from.y)) return out;
  const key = (x, y) => `${x},${y}`;
  const queue = [[from.x, from.y]];
  out.add(key(from.x, from.y));
  let head = 0;
  while (head < queue.length) {
    const [cx, cy] = queue[head];
    head += 1;
    for (const [dx, dy] of DIRS) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (!isWalkable(m, nx, ny)) continue;
      const k = key(nx, ny);
      if (out.has(k)) continue;
      out.add(k);
      queue.push([nx, ny]);
    }
  }
  return out;
}

export function walkableCells(map) {
  const out = [];
  const m = mapLike(map);
  if (!m) return out;
  for (let y = 0; y < m.height; y += 1) {
    for (let x = 0; x < m.width; x += 1) {
      if (isWalkable(m, x, y)) out.push({ x, y });
    }
  }
  return out;
}

// ---------- 屏幕坐标 → 格子（纯函数，供 engine 与自测共用） ----------
// px,py 是相对 canvas 左上角的 CSS 像素；scale = rect.width / canvas.width（CSS→画布属性）。
// 瓦片在画布内的实际像素宽 tw = canvasW / cols，绝不写死 16/48。
export function pointToTile(px, py, scale, cols, rows, canvasW, canvasH) {
  if (!(cols > 0) || !(rows > 0)) return null;
  const s = scale > 0 && Number.isFinite(scale) ? scale : 1;
  const cw = canvasW > 0 ? canvasW : cols * TILE_SIZE;
  const ch = canvasH > 0 ? canvasH : rows * TILE_SIZE;
  const tw = cw / cols;
  const th = ch / rows;
  const x = Math.floor(px / s / tw);
  const y = Math.floor(py / s / th);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  if (x < 0 || y < 0 || x >= cols || y >= rows) return null;
  return { x: x, y: y };
}

// P41-8：画布上的点 → 世界格（相机可以带小数 / 为负：视口按屏幕比例、小地图居中）。出画布 → null
export function pointToWorld(px, py, scale, cam, canvasW, canvasH) {
  const s = scale > 0 && Number.isFinite(scale) ? scale : 1;
  const cx = px / s; const cy = py / s;
  if (!Number.isFinite(cx) || !Number.isFinite(cy) || cx < 0 || cy < 0 || cx >= canvasW || cy >= canvasH) return null;
  const c = cam || { x: 0, y: 0 };
  return { x: Math.floor(cx / TILE_SIZE + (Number(c.x) || 0) + 1e-9), y: Math.floor(cy / TILE_SIZE + (Number(c.y) || 0) + 1e-9) };
}

// ---------- 当前小关词数：shops[].sell ∪ wild.words 去重 ----------
export function wordsOfSubLevel(sub) {
  const set = new Set();
  if (!sub) return 0;
  const addAll = (list) => {
    if (!Array.isArray(list)) return;
    for (const id of list) if (typeof id === 'string' && id) set.add(id);
  };
  if (Array.isArray(sub.shops)) for (const shop of sub.shops) addAll(shop && shop.sell);
  if (sub.wild) addAll(sub.wild.words);
  return set.size;
}

// ---------- 战斗（纯逻辑，DOM 在 battle.js） ----------
// 数值一律来自 sub.battle，这里不写死任何平衡常量。

function num(v, d) {
  return typeof v === 'number' && Number.isFinite(v) ? v : d;
}

export function battleOf(sub) {
  const b = sub && sub.battle;
  return b && typeof b === 'object' ? b : null;
}

export function wildOf(sub) {
  const w = sub && sub.wild;
  return w && typeof w === 'object' && w.at ? w : null;
}

export function defeatedTag(subId, monsterId) {
  return String(subId) + ':' + String(monsterId);
}

export function isDefeated(save, subId, monsterId) {
  const list = save && Array.isArray(save.defeated) ? save.defeated : [];
  return list.indexOf(defeatedTag(subId, monsterId)) !== -1;
}

// 走到 wild.at 或上下左右相邻 → 触发；已击败则不触发
export function isWildTriggered(sub, save) {
  const wild = wildOf(sub);
  const cfg = battleOf(sub);
  if (!wild || !cfg || !wild.monsters || !wild.monsters.length) return false;
  const monsterId = (cfg.monster && cfg.monster.id) || wild.monsters[0];
  if (!monsterId) return false;
  if (isDefeated(save, sub.id, monsterId)) return false;
  const d = Math.abs(num(save && save.x, -99) - wild.at.x) + Math.abs(num(save && save.y, -99) - wild.at.y);
  return d <= 1;
}

export function createBattle(sub, save) {
  const cfg = battleOf(sub);
  if (!cfg || !cfg.monster) return null;
  const monster = cfg.monster;
  const maxMonsterHp = Math.max(0, num(monster.hp, 0));
  const maxPlayerHp = Math.max(0, num(cfg.player && cfg.player.hp, 0));
  const savedHp = save && typeof save.hp === 'number' && Number.isFinite(save.hp) ? save.hp : null;
  return {
    subId: sub.id,
    monsterId: monster.id || (cfg.monster && cfg.monster.id),
    monsterName: monster.name || '',
    monsterSprite: monster.sprite || monster.id || '',
    monsterHp: maxMonsterHp,
    monsterMaxHp: maxMonsterHp,
    playerHp: savedHp === null ? maxPlayerHp : Math.min(maxPlayerHp, Math.max(0, savedHp)),
    playerMaxHp: maxPlayerHp,
    damageCorrect: Math.max(0, num(cfg.damage && cfg.damage.correct, 0)),
    damageWrong: Math.max(0, num(cfg.damage && cfg.damage.wrong, 0)),
    rewardCoins: Math.max(0, num(cfg.reward && cfg.reward.coins, 0)),
    optionCount: Math.max(2, num(cfg.question && cfg.question.options, 2)),
    questionType: (cfg.question && cfg.question.type) || 'word-zh',
    asked: [],
    current: null,
    options: [],
    correctIndex: -1,
    done: false,
    result: null
  };
}

export function meaningOf(word) {
  if (!word) return '';
  if (Array.isArray(word.meanings) && word.meanings.length) return String(word.meanings[0]);
  if (typeof word.zh === 'string') return word.zh;
  return '';
}

function randPick(list, rng) {
  const r = Math.min(0.999999, Math.max(0, num(rng ? rng() : Math.random(), 0)));
  return list[Math.floor(r * list.length)];
}

function shuffle(list, rng) {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i -= 1) {
    const r = Math.min(0.999999, Math.max(0, num(rng ? rng() : Math.random(), 0)));
    const j = Math.floor(r * (i + 1));
    const t = out[i];
    out[i] = out[j];
    out[j] = t;
  }
  return out;
}

// 抽题：wild.words 抽完前不重复，抽完自动重置
export function pickQuestion(battle, pool, rng) {
  if (!battle || !Array.isArray(pool) || !pool.length) return null;
  let remaining = pool.filter(function (w) { return battle.asked.indexOf(w.id) === -1; });
  if (!remaining.length) {
    battle.asked = [];
    remaining = pool.slice();
  }
  const word = randPick(remaining, rng);
  battle.asked.push(word.id);
  battle.current = word;
  return word;
}

// 选项：正确答案必在其中，干扰项去重且不等于正确答案
export function buildOptions(word, pool, n, rng) {
  if (!word) return [];
  const correct = meaningOf(word);
  const count = Math.max(1, Math.floor(num(n, 2)));
  const seen = new Set([correct]);
  const distractors = [];
  for (const w of Array.isArray(pool) ? pool : []) {
    if (!w || w.id === word.id) continue;
    const m = meaningOf(w);
    if (!m || seen.has(m)) continue;
    seen.add(m);
    distractors.push(m);
  }
  const bag = shuffle(distractors, rng);
  const options = [correct];
  for (const m of bag) {
    if (options.length >= count) break;
    options.push(m);
  }
  return shuffle(options, rng);
}

// 作答：答对扣怪、答错扣人；HP 不为负；返回本轮结果
export function answer(battle, optionIndex) {
  if (!battle || battle.done) return null;
  const correct = optionIndex === battle.correctIndex;
  if (correct) {
    battle.monsterHp = Math.max(0, battle.monsterHp - battle.damageCorrect);
  } else {
    battle.playerHp = Math.max(0, battle.playerHp - battle.damageWrong);
  }
  if (battle.monsterHp <= 0) {
    battle.done = true;
    battle.result = 'win';
  } else if (battle.playerHp <= 0) {
    battle.done = true;
    battle.result = 'lose';
  }
  return {
    correct: correct,
    damage: correct ? battle.damageCorrect : battle.damageWrong,
    monsterHp: battle.monsterHp,
    playerHp: battle.playerHp,
    done: battle.done,
    result: battle.result
  };
}

// 结算：胜 → 加金币 + 记 defeated；负 → 回 spawn、血量重置、金币不动
export function applyBattleResult(battle, save, sub) {
  const next = normalizeSave(save);
  if (!battle || !battle.result) return next;
  if (battle.result === 'win') {
    next.coins = Math.max(0, next.coins + battle.rewardCoins);
    const tag = defeatedTag(sub && sub.id ? sub.id : battle.subId, battle.monsterId);
    if (next.defeated.indexOf(tag) === -1) next.defeated = next.defeated.concat(tag);
    // 胜利后小幅回血（+5），但不能超过上限
    const _maxHp = Math.max(0, Number(battle.playerMaxHp) || 0);
    const _after = Math.max(0, battle.playerHp) + 5;
    next.hp = _maxHp > 0 ? Math.min(_maxHp, _after) : _after;
    next.kills = Math.max(0, next.kills) + 1; // 小怪击败计数（Boss 门槛用）
    // P11-4：守节小怪打赢 → 记进 stampBeaten（该格从此留空）
    if (battle.stampMob) next.stampBeaten = stampBeatenOf(next).concat(stampBeatenOf(next).indexOf(battle.stampMob) === -1 ? [battle.stampMob] : []);
  } else if (battle.result === 'lose') {
    const spawn = sub && sub.spawn ? sub.spawn : null;
    if (spawn) {
      next.x = spawn.x;
      next.y = spawn.y;
    }
    next.hp = null;
  }
  return next;
}

// ---------- 血量心形（10 点 1 颗） ----------
export const HEART_SIZE = 10;

// hp=100 → 10/10；hp=35 → 4/10（向上取整，半个心也算一颗）；hp=0 → 0
export function heartsOf(hp, maxHp) {
  const max = Math.max(0, num(maxHp, 0));
  const total = Math.ceil(max / HEART_SIZE);
  if (!total) return { filled: 0, total: 0 };
  const value = Math.max(0, num(hp, max));
  const filled = Math.min(total, Math.ceil(value / HEART_SIZE));
  return { filled: filled, total: total };
}

// 死亡：回 spawn、满血、金币不动、已击败的怪不复活
// P11-5：战死 → 回满血（上限 = heroHpMax，随等级涨；以前用 battle.player.hp 固定值）
//   opts.hut = 医疗屋（infirmaryOf 的结果）→ 送到它门口那一格可走格；没有医疗屋 / 门口一圈都不可走 → 回 spawn（旧行为）
export function applyDeath(save, sub, opts) {
  const next = normalizeSave(save);
  const o = opts || {};
  next.hp = Math.max(1, Math.trunc(heroHpMax(next, sub)) || 0);
  const stand = o.hut ? hutStandCell(sub, o.hut) : null;
  if (stand) {
    next.x = stand.x;
    next.y = stand.y;
    next.dir = 'down';
  } else if (sub && sub.spawn) {
    next.x = sub.spawn.x;
    next.y = sub.spawn.y;
  }
  return next;
}

// ---------- 剧情（数据在 levels/n5/story.json） ----------
export function storyOf(storyData, id) {
  if (!storyData || !Array.isArray(storyData.scenes) || !id) return null;
  for (const scene of storyData.scenes) {
    if (scene && scene.id === id) return scene;
  }
  return null;
}

export function shouldPlay(sceneId, save) {
  if (!sceneId) return false;
  const played = save && Array.isArray(save.playedScenes) ? save.playedScenes : [];
  return played.indexOf(sceneId) === -1;
}

export function markPlayed(sceneId, save) {
  const next = normalizeSave(save);
  if (!sceneId) return next;
  if (next.playedScenes.indexOf(sceneId) === -1) next.playedScenes = next.playedScenes.concat(sceneId);
  return next;
}

// 告示牌：站在 s 格或上下左右相邻
export function canTriggerStory(sub, pos) {
  if (!sub || !sub.map || !sub.map.rows || !pos) return false;
  const rows = sub.map.rows;
  for (let dy = -1; dy <= 1; dy += 1) {
    for (let dx = -1; dx <= 1; dx += 1) {
      if (Math.abs(dx) + Math.abs(dy) > 1) continue;
      const x = pos.x + dx;
      const y = pos.y + dy;
      if (y < 0 || y >= rows.length) continue;
      const line = rows[y];
      if (x < 0 || x >= line.length) continue;
      if (line[x] === 's') return true;
    }
  }
  return false;
}


// ---------- Boss 战（数据全在 sub.bosses / grammar.json，这里不写死数值） ----------
export function bossesOf(sub) {
  const list = sub && Array.isArray(sub.bosses) ? sub.bosses : [];
  return list.filter(function (b) {
    return b && typeof b.id === 'string' && b.id && b.at &&
      typeof b.at.x === 'number' && typeof b.at.y === 'number';
  });
}

export function isBossDefeated(save, bossId) {
  const list = save && Array.isArray(save.bossesBeaten) ? save.bossesBeaten : [];
  return list.indexOf(bossId) !== -1;
}

// Boss 站在不可走格 / 越界 → 该 boss 跳过（不触发、也不画）
export function bossPlayable(sub, boss) {
  if (!boss || !sub || !sub.map) return false;
  if (!inBounds(sub.map, boss.at.x, boss.at.y)) return false;
  return isWalkable(sub.map, boss.at.x, boss.at.y);
}

// 走到 boss.at 或上下左右相邻 → 返回该 boss；否则 null
export function isBossTriggered(sub, save, pos) {
  if (!sub || !pos) return null;
  const list = bossesOf(sub);
  for (const boss of list) {
    if (!bossPlayable(sub, boss)) continue;
    if (isBossDefeated(save, boss.id)) continue;
    // 有房间的 boss：必须先走进房间才触发
    if (bossRoomOf(boss) && !inBossRoom(boss, pos)) continue;
    const d = Math.abs(pos.x - boss.at.x) + Math.abs(pos.y - boss.at.y);
    if (d <= 1) return boss;
  }
  return null;
}

// P13-3：BOSS 可反复打 —— 已打赢的 BOSS：站到它旁边（有房间的要先进房间）→ 返回该 BOSS，由 app 问「もう一度 たたかいますか？」
//   isBossTriggered 照旧只管没打过的（打过的不会自动开战）
// P14-1（用户 12-15）：重打 BOSS 必须在二周目 —— 一周目打完就消失、不能再打（bossVisible = false，view 不画、不问）
export function bossCycleNo(save) {
  const n = save && save.cycle ? Math.floor(Number(save.cycle.n)) : 1;
  return n >= 1 ? n : 1;
}
export function bossVisible(save, boss) {
  return !!boss && (!isBossDefeated(save, boss.id) || bossCycleNo(save) >= 2);
}
export function bossRematchAt(sub, save, pos) {
  if (!sub || !pos || bossCycleNo(save) < 2) return null;
  for (const boss of bossesOf(sub)) {
    if (!isBossDefeated(save, boss.id) || !bossPlayable(sub, boss)) continue;
    if (bossRoomOf(boss) && !inBossRoom(boss, pos)) continue;
    if (Math.abs(pos.x - boss.at.x) + Math.abs(pos.y - boss.at.y) <= 1) return boss;
  }
  return null;
}

// ---------- P6 P4b：学习解锁（docs/tasks/P6-假名雨-武器-解锁.md 第一节）----------
// 该小节是否全部学完 = 该节所有词都在 save.learned.words 里；空节 / 没有节 → false
export function sectionLearned(save, section) {
  const learned = learnedOf(save).words;
  const words = (section && Array.isArray(section.words) ? section.words : []).map(function (w) { return w && typeof w === 'object' ? w.id : w; });
  return words.length > 0 && words.every(function (id) { return learned.indexOf(id) !== -1; });
}
export function stampMobsOf(sub) {
  return sub && Array.isArray(sub.stampMobs) ? sub.stampMobs.filter(function (m) { return m && m.id && m.at; }) : [];
}
// 守节小怪对应的那一节（按 mob.section 在本图课程里找；找不到 → null，视为未解锁）
export function stampSectionOf(sub, mob) {
  const phases = lessonPhases(lessonStageOf(sub));
  if (!phases || !mob) return null;
  for (const p of phases) for (const sec of p.sections || []) if (sec.id === mob.section) return sec;
  return null;
}
// P15 五节：打赢守节小怪掉防具 —— 每关第 2 节掉 头 + 腿、第 3 节掉 身 + 手持（该节第 1 只打赢的掉前一件、第 2 只掉后一件）；
//   等级 = 关号（每关 +1 档）。save = 这只打赢【之前】的存档（stampBeaten 里还没有它）。返回 { slot, level, phase } 或 null
export function stampArmorDrop(sub, save, mobId) {
  const mob = stampMobsOf(sub).filter(function (m) { return m.id === mobId; })[0];
  const phases = lessonPhases(lessonStageOf(sub));
  if (!mob || !phases) return null;
  const secIds = function (p) { return (p.sections || []).map(function (sec) { return sec.id; }); };
  const phase = phases.filter(function (p) { return secIds(p).indexOf(mob.section) !== -1; })[0];
  if (!phase) return null;
  const ids = secIds(phase);
  const before = stampMobsOf(sub).filter(function (m) { return m.id !== mobId && ids.indexOf(m.section) !== -1 && isStampBeaten(save, m.id); }).length;
  const d = armorDropFor(save, phase.id, before, armorLevelOf(lessonStageOf(sub) || sub));
  return d ? Object.assign({ phase: Number(phase.id) }, d) : null;
}
// 学到第几节 → 就能打第几只，多一只都不给
export function stampMobUnlocked(sub, save, mob) {
  return sectionLearned(save, stampSectionOf(sub, mob));
}
function stampNear(mob, pos) {
  return !!pos && Math.abs(pos.x - mob.at.x) + Math.abs(pos.y - mob.at.y) <= 1;
}
// P11-4：打赢过的守节小怪（save.stampBeaten）—— 该格从此没有实体：不是小怪、也不是石碑，不挡路、不触发
export function stampBeatenOf(save) {
  return save && Array.isArray(save.stampBeaten) ? save.stampBeaten.filter(function (t) { return typeof t === 'string' && t; }) : [];
}
export function isStampBeaten(save, id) { return stampBeatenOf(save).indexOf(id) !== -1; }
export function markStampBeaten(save, id) {
  const next = Object.assign({}, save || {});
  const list = stampBeatenOf(save);
  next.stampBeaten = id && list.indexOf(id) === -1 ? list.concat(id) : list;
  return next;
}
// P8 T3：守节小怪在地图上的实体（场景快照与阻挡共用这一份，保证「画出来的」就是「挡路的」）
//   已解锁 → kind 'stampMob'（可打的小怪）；没解锁 → kind 'stele'（灰石碑）。不在 stampMobs 里 = 没有实体 = 不挡路
//   P11-4：已打赢（stampBeaten）→ 直接没有这一项（留空）
export function stampOccupants(sub, save) {
  return stampMobsOf(sub).filter(function (mob) { return !isStampBeaten(save, mob.id); }).map(function (mob) {
    return { mob: mob, kind: stampMobUnlocked(sub, save, mob) ? 'stampMob' : 'stele', x: mob.at.x, y: mob.at.y };
  });
}
// (x,y) 上站着守节小怪 / 石碑？—— 有实体就挡（不改地图字符：sm-kiru 在主路 '=' 上，改成 X 会变成永久的墙）
export function stampBlocked(sub, save, x, y) {
  for (const o of stampOccupants(sub, save)) if (o.x === x && o.y === y) return true;
  return false;
}
// 把动态占位挂到小关的地图上（getSave 每次现取：存档变了，阻挡立刻跟着变）
// 12-14 裁决：出村黑雾也走这里（fogBlocked）；getPos = 主角现在站的格（站在雾墙里 → 墙不挡他，保证走得出来）
export function installLiveBlocks(sub, getSave, getPos) {
  if (!sub || !sub.map || typeof sub.map !== 'object') return false;
  sub.map.occupied = function (x, y) {
    const save = typeof getSave === 'function' ? getSave() : null;
    return stampBlocked(sub, save, x, y) || fogBlocked(sub, save, x, y, typeof getPos === 'function' ? getPos() : null);
  };
  return true;
}

// P8：背景音乐跟场景走（levels/n5/audio.json 的 bgm 段：title / village / field / learn / battle）
//   intro 期间由演出脚本自己切曲 → 返回 null（不抢）
//   学习中心（室内且有老师 / 祭司 NPC 的 I 图）= learn；其余室内（黑市）= village；野外按是否在村子范围内
export function bgmSceneOf(o) {
  const st = o || {};
  if (st.intro) return null;
  if (!st.started) return 'title';
  if (st.battle) return 'battle';
  const sub = st.sub;
  if (!sub) return null;
  if (isInterior(sub)) return String(sub.id || '').charAt(0) === 'I' ? 'learn' : 'village';
  return inVillage(sub, st.pos) ? 'village' : 'field';
}

// P8：脚步声限流 —— 每 FOOTSTEP_EVERY 格响一下（一格一响太吵）；sfx.footstep 自身另有 120ms 的硬下限
export const FOOTSTEP_EVERY = 2;
export function footstepDue(stepCount) {
  const n = Math.floor(Number(stepCount));
  return Number.isFinite(n) && n > 0 && n % FOOTSTEP_EVERY === 0;
}

// P9-3：走动不跳格 —— 掉帧时宁可慢：一帧最多推进 STEP_FRAME_CAP_MS 的插值（多出来的时间顺延，不吃掉插值）
export const STEP_FRAME_CAP_MS = 100;
// 返回顺延后的 anim.t0：dt ≤ 上限 → 原样；dt 超出 → t0 往后推超出的那段
export function stepT0After(t0, dt) {
  const d = Number(dt);
  if (!Number.isFinite(d) || d <= STEP_FRAME_CAP_MS) return t0;
  return t0 + (d - STEP_FRAME_CAP_MS);
}
// P9-3：按住方向键 → 当前生效的方向（最后按下、还没松开的那个）；held = 方向数组（按下顺序）
export function heldDirOf(held) {
  const list = Array.isArray(held) ? held : [];
  return list.length ? list[list.length - 1] : null;
}
export function heldPress(held, dir) {
  return (Array.isArray(held) ? held : []).filter(function (d) { return d !== dir; }).concat([dir]);
}
export function heldRelease(held, dir) {
  return (Array.isArray(held) ? held : []).filter(function (d) { return d !== dir; });
}

// 走到已解锁守节小怪旁边（曼哈顿 ≤1，与 Boss 同规则）→ 这只；未解锁的一律不触发
export function stampMobTriggered(sub, save, pos) {
  for (const mob of stampMobsOf(sub)) if (!isStampBeaten(save, mob.id) && stampNear(mob, pos) && stampMobUnlocked(sub, save, mob)) return mob;
  return null;
}
// 走到未解锁的灰石碑旁边 → 这只（只用来提示「まだ ことばを まなんでいない」）
export function stampSteleNear(sub, save, pos) {
  for (const mob of stampMobsOf(sub)) if (!isStampBeaten(save, mob.id) && stampNear(mob, pos) && !stampMobUnlocked(sub, save, mob)) return mob;
  return null;
}

export function grammarOf(grammarData, id) {
  const points = grammarData && Array.isArray(grammarData.points) ? grammarData.points : [];
  for (const p of points) {
    if (p && p.id === id) return p;
  }
  return null;
}

// 语法释义：meaning_zh 优先，缺失回退 meaning_en
export function grammarLabel(point) {
  if (!point) return '';
  if (typeof point.meaning_zh === 'string' && point.meaning_zh.trim()) return point.meaning_zh.trim();
  if (typeof point.meaning_en === 'string' && point.meaning_en.trim()) return point.meaning_en.trim();
  return '';
}

// 武器库 → 伤害：baseDamage + floor(words / wordsPerDamage)
export function bossDamage(battle, save) {
  if (!battle) return 0;
  const words = save && Array.isArray(save.words) ? save.words : [];
  const per = battle.wordsPerDamage > 0 ? battle.wordsPerDamage : 1;
  return battle.baseDamage + Math.floor(words.length / per);
}

// boss 的技能槽：grammar 可以是单 id、id 数组，或 skills 里的三个槽
export function bossGrammarIds(boss) {
  const out = [];
  const push = function (v) {
    if (typeof v === 'string' && v) out.push(v);
    else if (Array.isArray(v)) v.forEach(push);
  };
  if (!boss) return out;
  push(boss.grammar);
  if (boss.skills && typeof boss.skills === 'object') {
    ['skill1', 'skill2', 'ultimate'].forEach(function (k) { push(boss.skills[k]); });
  }
  return Array.from(new Set(out));
}

export function createBossBattle(boss, save, grammar, cfg) {
  if (!boss) return null;
  const ids = bossGrammarIds(boss);
  let point = null;
  for (const id of ids) {
    point = grammarOf(grammar, id);
    if (point) break;
  }
  if (!point) return null;                    // 语法点缺失 → 跳过该 boss
  const c = cfg || {};
  const maxHp = Math.max(0, num(boss.hp, 0));
  const maxPlayerHp = Math.max(0, num(c.playerHp, 0));
  const savedHp = save && typeof save.hp === 'number' && Number.isFinite(save.hp) ? save.hp : null;
  return {
    kind: 'boss',
    bossId: boss.id,
    monsterId: boss.id,
    monsterName: boss.name || boss.id,
    bossColor: boss.color || '#8e44ad',
    monsterSprite: boss.sprite || '',
    grammarId: point.id,
    grammarIds: ids,
    grammarPoint: point,
    monsterHp: maxHp,
    monsterMaxHp: maxHp,
    playerHp: savedHp === null ? maxPlayerHp : Math.min(maxPlayerHp, Math.max(0, savedHp)),
    playerMaxHp: maxPlayerHp,
    baseDamage: Math.max(0, num(boss.baseDamage, 0)),
    wordsPerDamage: Math.max(1, num(boss.wordsPerDamage, 1)),
    wrongDamage: Math.max(0, num(boss.wrongDamage, 20)),
    rewardCoins: Math.max(0, num(boss.rewardCoins, 0)),
    optionCount: Math.max(2, num(c.optionCount, 4)),
    asked: [],
    current: point,
    options: [],
    correctIndex: -1,
    done: false,
    result: null
  };
}

// 出题：优先用 boss 绑定的语法点（缺则从全部语法点里随机）
export function pickGrammarQuestion(boss, grammarPoints, rng) {
  const points = Array.isArray(grammarPoints) ? grammarPoints : [];
  if (!points.length) return null;
  const ids = bossGrammarIds(boss);
  const own = ids.length
    ? points.filter(function (p) { return p && ids.indexOf(p.id) !== -1; })
    : [];
  if (own.length) return randPick(own, rng);
  return randPick(points, rng);
}

// 选项：正确答案必在其中，干扰项来自其他语法点，去重、非空
export function buildGrammarOptions(point, points, n, rng) {
  if (!point) return [];
  const correct = grammarLabel(point);
  const count = Math.max(1, Math.floor(num(n, 4)));
  const seen = new Set([correct]);
  const bag = [];
  for (const p of Array.isArray(points) ? points : []) {
    if (!p || p.id === point.id) continue;
    const label = grammarLabel(p);
    if (!label || seen.has(label)) continue;
    seen.add(label);
    bag.push(label);
  }
  const picked = [correct];
  for (const label of shuffle(bag, rng)) {
    if (picked.length >= count) break;
    picked.push(label);
  }
  return shuffle(picked, rng);
}

// 作答：答对伤害 = baseDamage + floor(武器库/每 X 词)，答错扣玩家
export function answerBoss(battle, optionIndex, save) {
  if (!battle || battle.done) return null;
  const correct = optionIndex === battle.correctIndex;
  let damage = 0;
  if (correct) {
    damage = bossDamage(battle, save);
    battle.monsterHp = Math.max(0, battle.monsterHp - damage);
  } else {
    battle.playerHp = Math.max(0, battle.playerHp - battle.wrongDamage);
  }
  if (battle.monsterHp <= 0) {
    battle.done = true;
    battle.result = 'win';
  } else if (battle.playerHp <= 0) {
    battle.done = true;
    battle.result = 'lose';
  }
  return {
    correct: correct,
    damage: damage,
    monsterHp: battle.monsterHp,
    playerHp: battle.playerHp,
    done: battle.done,
    result: battle.result,
    wordsGained: 0
  };
}

// 打赢 boss：金币 + 记 bossesBeaten（打输由 applyDeath 统一处理）
export function applyBossResult(battle, save) {
  const before = normalizeSave(save);
  const next = normalizeSave(save);
  const alreadyBeaten = !!(battle && before.bossesBeaten.indexOf(battle.bossId) !== -1);
  if (!battle || battle.result !== 'win') return next;
  next.coins = Math.max(0, next.coins + battle.rewardCoins);
  if (next.bossesBeaten.indexOf(battle.bossId) === -1) {
    next.bossesBeaten = next.bossesBeaten.concat(battle.bossId);
  }
  next.hp = Math.max(0, battle.playerHp);
  // P21a：击败 Boss → 解锁新能力
  const un = applyBossUnlock(next, battle.bossId);
  next.unlocked = un.save ? un.save.unlocked : next.unlocked;   // 总是同步（旧档可能已隐式解锁）
  if (!alreadyBeaten && UNLOCK_BY_BOSS[battle.bossId]) next.justUnlocked = UNLOCK_BY_BOSS[battle.bossId];
  return next;
}

// 小怪答对 → 收进武器库（去重、保序）
export function gainWord(save, wordId) {
  const next = normalizeSave(save);
  if (typeof wordId !== 'string' || !wordId) return next;
  if (next.words.indexOf(wordId) === -1) next.words = next.words.concat(wordId);
  return next;
}


// ---------- 大地图摄像机（视口 SUB_COLS×SUB_ROWS = 25×14，世界 64×48 也能用） ----------
export const VIEW_COLS = SUB_COLS;
export const VIEW_ROWS = SUB_ROWS;
// P41-8（P37-A，用户 12-21 选 A）：视口按屏幕比例算 —— 短边固定 14 格，长边 = 14 × 宽高比（可以带小数格，画布像素铺满），夹在 14~34 格
//   w / h = 可用区（扣掉刘海安全区）；pad = 触屏菜单键留边（桌面 0）：横屏留在左右、竖屏留在上下（与 index.html 的 width 公式一致）
//   量不到（node / 没有探针）→ 默认 25×14 = 1200×672（原样）。app/viewport.js 量屏幕后调这里
export const VIEW_SHORT = 14;
export const VIEW_LONG_MAX = 34;
export function viewGridFor(w, h, pad) {
  const W = Number(w); const H = Number(h); const p = Math.max(0, Number(pad) || 0);
  if (!(W > 0) || !(H > 0)) return { cols: SUB_COLS, rows: SUB_ROWS, pxW: SUB_COLS * TILE_SIZE, pxH: SUB_ROWS * TILE_SIZE };
  const short = VIEW_SHORT * TILE_SIZE;
  const clampPx = function (v) { return Math.max(short, Math.min(VIEW_LONG_MAX * TILE_SIZE, Math.round(v))); };
  let pxW = short; let pxH = short;
  if (W >= H) pxW = clampPx(short * Math.max(1, (W - 2 * p > 0 ? W - 2 * p : W) / H));
  else pxH = clampPx(short * Math.max(1, (H - 2 * p > 0 ? H - 2 * p : H) / W));
  return { cols: pxW / TILE_SIZE, rows: pxH / TILE_SIZE, pxW: pxW, pxH: pxH };
}

export function viewportOf(sub, pos, cols, rows) {
  const c = cols || VIEW_COLS;
  const r = rows || VIEW_ROWS;
  const mw = sub && sub.map ? sub.map.width : c;
  const mh = sub && sub.map ? sub.map.height : r;
  const maxX = Math.max(0, mw - c);
  const maxY = Math.max(0, mh - r);
  const px = pos && Number.isFinite(pos.x) ? pos.x : 0;
  const py = pos && Number.isFinite(pos.y) ? pos.y : 0;
  const x = Math.min(maxX, Math.max(0, Math.round(px - Math.floor(c / 2))));
  const y = Math.min(maxY, Math.max(0, Math.round(py - Math.floor(r / 2))));
  return { x: x, y: y, cols: c, rows: r };
}

export function worldToScreen(vp, x, y) {
  return { x: x - (vp ? vp.x : 0), y: y - (vp ? vp.y : 0) };
}

export function screenToWorld(vp, sx, sy) {
  return { x: sx + (vp ? vp.x : 0), y: sy + (vp ? vp.y : 0) };
}

// ---------- 随机遇敌 ----------
export function shouldEncounter(sub, save, pos, rng) {
  const enc = sub && sub.encounter;
  if (!enc || !Array.isArray(enc.tiles) || !enc.tiles.length) return false;
  if (!sub.map || !pos) return false;
  const row = sub.map.rows[pos.y];
  if (!row || row[pos.x] === undefined) return false;
  if (enc.tiles.indexOf(row[pos.x]) === -1) return false;
  if (inVillage(sub, pos)) return false;           // P17a：村内安全
  if (nearHut(sub, pos, 2)) return false;          // P19a：小屋附近安全
  const minSteps = Math.max(0, num(enc.minSteps, 0));
  const since = Math.max(0, num(save && save.stepsSinceBattle, 0));
  if (since < minSteps) return false;
  const radius = Math.max(0, num(enc.safeRadius, 0));
  if (radius && sub.spawn) {
    const d = Math.abs(pos.x - sub.spawn.x) + Math.abs(pos.y - sub.spawn.y);
    if (d <= radius) return false;
  }
  const chance = Math.min(1, Math.max(0, num(enc.chance, 0)));
  if (chance <= 0) return false;
  const roll = num(rng ? rng() : Math.random(), 1);
  return roll < chance;
}

// ---------- Boss 门槛 ----------
export function canChallengeBoss(save, boss) {
  const need = Math.max(0, num(boss && boss.requiresKills, 0));
  const kills = Math.max(0, num(save && save.kills, 0));
  const missing = Math.max(0, need - kills);
  return { ok: missing === 0, missing: missing, required: need, kills: kills };
}

// ---------- Boss 房间 / NPC / 怪物条目（P3g） ----------
export function npcsOf(sub) {
  const list = sub && Array.isArray(sub.npcs) ? sub.npcs : [];
  return list.filter(function (n) {
    return n && typeof n.id === 'string' && n.at &&
      typeof n.at.x === 'number' && typeof n.at.y === 'number';
  }).map(function (n) {
    return Object.assign({}, n, {
      sprite: typeof n.sprite === 'string' && n.sprite ? n.sprite : n.id,
      name: typeof n.name === 'string' ? n.name : n.id,
      scene: typeof n.scene === 'string' ? n.scene : ''
    });
  });
}

export function bossRoomOf(boss) {
  const r = boss && boss.room;
  if (!r) return null;
  if (typeof r.x0 !== 'number' || typeof r.y0 !== 'number' ||
      typeof r.x1 !== 'number' || typeof r.y1 !== 'number') return null;
  return r;
}

export function inBossRoom(boss, pos) {
  const r = bossRoomOf(boss);
  if (!r || !pos) return false;
  return pos.x >= r.x0 && pos.x <= r.x1 && pos.y >= r.y0 && pos.y <= r.y1;
}

// 怪物条目：对象 {id,name,hp} 或老数据字符串
export function monsterOf(entry) {
  if (!entry) return null;
  if (typeof entry === 'string') return { id: entry, name: entry, hp: null, sprite: '' };
  if (typeof entry === 'object') {
    const id = typeof entry.id === 'string' ? entry.id : '';
    const nameJp = typeof entry.nameJp === 'string' && entry.nameJp
      ? entry.nameJp
      : (typeof entry.name === 'string' && entry.name ? entry.name : id);
    const nameZh = typeof entry.nameZh === 'string' ? entry.nameZh : '';
    return {
      id: id,
      name: nameZh ? nameJp + '（' + nameZh + '）' : nameJp,   // 双语显示
      nameJp: nameJp,
      nameZh: nameZh,
      hp: typeof entry.hp === 'number' && entry.hp > 0 ? entry.hp : null,
      sprite: entry.sprite || id
    };
  }
  return null;
}

export function pickMonster(encounter, rng) {
  const list = encounter && Array.isArray(encounter.monsters) ? encounter.monsters : [];
  if (!list.length) return null;
  const r = Math.min(0.999999, Math.max(0, num(rng ? rng() : Math.random(), 0)));
  return monsterOf(list[Math.floor(r * list.length)]);
}

// 判断一段存档文本是否「合法可用」（标题页决定「つづきから」是否可点）
export function hasValidSave(text) {
  if (typeof text !== 'string' || !text.trim()) return false;
  let obj = null;
  try {
    obj = JSON.parse(text);
  } catch (err) {
    return false;
  }
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return false;
  if (typeof obj.levelId !== 'string' || !obj.levelId) return false;
  if (typeof obj.subId !== 'string' || !obj.subId) return false;
  if (typeof obj.x !== 'number' || !Number.isFinite(obj.x)) return false;
  if (typeof obj.y !== 'number' || !Number.isFinite(obj.y)) return false;
  return true;
}


// ---------- 出题（P3i：四种题型，纯函数） ----------
export const QUESTION_TYPES = ['word-zh', 'zh-word', 'reading', 'example'];

function posOf(w) {
  return w && Array.isArray(w.pos) ? w.pos : [];
}

function sharesPos(a, b) {
  const pa = posOf(a);
  const pb = posOf(b);
  for (const p of pa) if (pb.indexOf(p) !== -1) return true;
  return false;
}

function fieldOf(w, field) {
  if (!w) return '';
  if (field === 'meaning') {
    if (Array.isArray(w.meanings) && w.meanings.length) return String(w.meanings[0]);
    return typeof w.zh === 'string' ? w.zh : '';
  }
  if (field === 'reading') return typeof w.reading === 'string' ? w.reading : '';
  return typeof w.word === 'string' ? w.word : '';
}

// 干扰项：同词性优先 → 同长度 → 其余；可按首字过滤（Boss 用）；绝不重复、绝不等于正确答案
function pickDistractors(word, pool, field, count, rng, opts) {
  const correct = fieldOf(word, field);
  const noPrefix = !!(opts && opts.noSharedPrefix) && correct ? correct[0] : '';
  const seen = new Set([correct]);
  const samePosList = [];
  const sameLenList = [];
  const restList = [];
  const correctLen = correct.length;
  for (const w of Array.isArray(pool) ? pool : []) {
    if (!w || w.id === word.id) continue;
    const text = fieldOf(w, field);
    if (!text || seen.has(text)) continue;
    if (noPrefix && text[0] === noPrefix) continue;
    seen.add(text);
    if (sharesPos(w, word)) samePosList.push(text);
    else if (text.length === correctLen) sameLenList.push(text);
    else restList.push(text);
  }
  const ordered = shuffle(samePosList, rng).concat(shuffle(sameLenList, rng), shuffle(restList, rng));
  return ordered.slice(0, Math.max(0, count - 1));
}

// 题型：同一场战斗里连续两题不重复
export const BOSS_TYPES = ['reading', 'example', 'sentence-zh', 'pattern-fill', 'conjugation', 'grammar'];
const ALLOWED_TYPES = QUESTION_TYPES.concat(['grammar', 'sentence-zh', 'pattern-fill', 'conjugation']);

export function pickQuestionType(battle, types, rng) {
  const all = (Array.isArray(types) && types.length ? types : ['word-zh'])
    .filter(function (t) { return ALLOWED_TYPES.indexOf(t) !== -1; });
  const list = all.length ? all : ['word-zh'];
  const last = battle && battle.lastType;
  const pool = list.filter(function (t) { return t !== last; });
  const usable = pool.length ? pool : list;
  const r = Math.min(0.999999, Math.max(0, num(rng ? rng() : Math.random(), 0)));
  return usable[Math.floor(r * usable.length)];
}

// 例句挖空：把该词在例句里替换成 ____
function blankExample(word) {
  const ex = Array.isArray(word.examples) ? word.examples : [];
  for (const e of ex) {
    const ja = e && typeof e.ja === 'string' ? e.ja : '';
    if (!ja) continue;
    if (word.word && ja.indexOf(word.word) !== -1) {
      return ja.replace(word.word, '____');
    }
  }
  return null;
}

// 生成一道题：返回 {type, prompt, promptKana, options, optionKana, correctIndex, answer}
export function buildQuestion(type, word, pool, n, rng, opts) {
  if (!word) return null;
  const count = Math.max(2, Math.floor(num(n, 4)));
  const kind = QUESTION_TYPES.indexOf(type) !== -1 ? type : 'word-zh';

  if (kind === 'example') {
    const prompt = blankExample(word);
    if (!prompt) return null;   // 没有可挖空的例句 → 让调用方换题型
    const answer = fieldOf(word, 'word');
    const distractors = pickDistractors(word, pool, 'word', count, rng, opts);
    if (!distractors.length) return null;
    const options = shuffle([answer].concat(distractors), rng);
    return {
      type: kind,
      prompt: prompt,
      promptKana: '',
      options: options,
      optionKana: options.map(function () { return ''; }),
      correctIndex: options.indexOf(answer),
      answer: answer
    };
  }

  if (kind === 'reading') {
    const answer = fieldOf(word, 'reading');
    if (!answer) return null;
    const distractors = pickDistractors(word, pool, 'reading', count, rng, opts);
    if (!distractors.length) return null;
    const options = shuffle([answer].concat(distractors), rng);
    return {
      type: kind,
      prompt: fieldOf(word, 'word'),
      promptKana: '',
      options: options,
      optionKana: options.map(function () { return ''; }),
      correctIndex: options.indexOf(answer),
      answer: answer
    };
  }

  if (kind === 'zh-word') {
    const answer = fieldOf(word, 'word');
    if (!answer) return null;
    const distractors = pickDistractors(word, pool, 'word', count, rng, opts);
    if (!distractors.length) return null;
    const options = shuffle([answer].concat(distractors), rng);
    // 每个选项配一条假名提示（同 id 词取 reading）
    const kanaMap = new Map();
    for (const w of Array.isArray(pool) ? pool : []) {
      if (w && w.word && !kanaMap.has(w.word)) kanaMap.set(w.word, w.reading || '');
    }
    return {
      type: kind,
      prompt: fieldOf(word, 'meaning'),
      promptKana: '',
      options: options,
      optionKana: options.map(function (o) { return kanaMap.get(o) || ''; }),
      correctIndex: options.indexOf(answer),
      answer: answer
    };
  }

  // word-zh（默认）
  const answer = fieldOf(word, 'meaning');
  if (!answer) return null;
  const distractors = pickDistractors(word, pool, 'meaning', count, rng, opts);
  if (!distractors.length) return null;
  const options = shuffle([answer].concat(distractors), rng);
  return {
    type: 'word-zh',
    prompt: fieldOf(word, 'word'),
    promptKana: fieldOf(word, 'reading'),
    options: options,
    optionKana: options.map(function () { return ''; }),
    correctIndex: options.indexOf(answer),
    answer: answer
  };
}

// 依次尝试（example 可能没有例句 → 自动退到下一题型）
export function buildQuestionWithFallback(types, word, pool, n, rng, opts) {
  const list = Array.isArray(types) && types.length ? types : ['word-zh'];
  for (const t of list) {
    const q = buildQuestion(t, word, pool, n, rng, opts);
    if (q) return q;
  }
  return buildQuestion('word-zh', word, pool, n, rng, opts);
}


// ---------- 存档点（P3j：只有这里能存盘） ----------
// 存档点两种形态：rect（区域，如飞船 2×2）或 at（单格）
export function savePointRect(p) {
  if (!p) return null;
  const r = p.rect;
  if (r && typeof r.x0 === 'number' && typeof r.y0 === 'number' &&
      typeof r.x1 === 'number' && typeof r.y1 === 'number') {
    return { x0: r.x0, y0: r.y0, x1: r.x1, y1: r.y1 };
  }
  if (p.at && typeof p.at.x === 'number' && typeof p.at.y === 'number') {
    return { x0: p.at.x, y0: p.at.y, x1: p.at.x, y1: p.at.y };
  }
  return null;
}

// 存档时落盘用哪个坐标：rect 取「区域正下方一格」，单格取自身
export function savePointAnchor(p) {
  const r = savePointRect(p);
  if (!r) return null;
  if (p.at && typeof p.at.x === 'number' && typeof p.at.y === 'number') {
    return { x: p.at.x, y: p.at.y };
  }
  return { x: r.x0, y: r.y1 + 1 };
}

export function savePointsOf(sub) {
  const list = sub && Array.isArray(sub.savePoints) ? sub.savePoints : [];
  return list.filter(function (p) {
    return p && typeof p.id === 'string' && savePointRect(p);
  });
}

// 站在存档点区域内（含四邻）→ 返回该点，否则 null
export function isAtSavePoint(sub, pos) {
  if (!pos) return null;
  const list = savePointsOf(sub);
  for (const p of list) {
    const r = savePointRect(p);
    if (!r) continue;
    if (pos.x >= r.x0 - 1 && pos.x <= r.x1 + 1 && pos.y >= r.y0 - 1 && pos.y <= r.y1 + 1) return p;
  }
  return null;
}

// 内存态标记（不写盘、不改 schema）
export function markDirty(save) {
  const next = Object.assign({}, save || {});
  next.dirty = true;
  return next;
}

export function markSaved(save) {
  const next = Object.assign({}, save || {});
  next.dirty = false;
  return next;
}


// ---------- 注音渲染（P3k）：{漢字|かんじ} → <ruby>，异常标记降级为原文 ----------
function escRuby(s) {
  return String(s === null || s === undefined ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

export function rubyHtml(ja, jaRuby) {
  const src = (typeof jaRuby === 'string' && jaRuby.trim()) ? jaRuby : String(ja || '');
  let out = '';
  let i = 0;
  while (i < src.length) {
    const ch = src.charAt(i);
    if (ch === '{') {
      const end = src.indexOf('}', i + 1);
      if (end === -1) { i += 1; continue; }          // 孤立 { → 丢弃
      const inner = src.slice(i + 1, end);
      const parts = inner.split('|');
      if (parts.length === 2 && parts[0].trim() && parts[1].trim()) {
        out += '<ruby>' + escRuby(parts[0]) + '<rt>' + escRuby(parts[1]) + '</rt></ruby>';
      } else {
        out += escRuby(inner.replace(/\|/g, ''));    // 降级：去掉花括号与竖线
      }
      i = end + 1;
    } else if (ch === '}') {
      i += 1;                                        // 孤立 } → 丢弃
    } else {
      out += escRuby(ch);
      i += 1;
    }
  }
  return out;
}

// ---------- Boss 新题型（sentence-zh / pattern-fill / conjugation） ----------
export function pickBossQuestionType(battle, types, rng) {
  const list = Array.isArray(types) && types.length ? types : ['reading'];
  const hp = battle ? battle.monsterHp : 0;
  const max = battle ? battle.monsterMaxHp : 0;
  const desperate = max > 0 && hp * 2 <= max;   // ≤50% → 必杀：优先句型补全/变形
  const prefer = desperate
    ? ['pattern-fill', 'conjugation'].filter(function (t) { return list.indexOf(t) !== -1; })
    : [];
  const pool = prefer.length ? prefer : list;
  return pickQuestionType(battle, pool, rng);
}

function exampleZhOf(word) {
  const ex = word && Array.isArray(word.examples) ? word.examples : [];
  for (const e of ex) {
    if (e && typeof e.ja === 'string' && e.ja && typeof e.zh === 'string' && e.zh.trim()) {
      return { ja: e.ja, zh: e.zh.trim() };
    }
  }
  return null;
}

// 全句翻译：日语句子 → 中文整句（缺 zh 的词直接跳过）
export function buildSentenceZhQuestion(word, pool, n, rng, opts) {
  const ex = exampleZhOf(word);
  if (!ex) return null;
  const answer = ex.zh;
  const cands = [];
  const seen = new Set([answer]);
  for (const w of Array.isArray(pool) ? pool : []) {
    if (!w || w.id === word.id) continue;
    const o = exampleZhOf(w);
    if (!o || seen.has(o.zh)) continue;
    seen.add(o.zh);
    cands.push(o.zh);
  }
  if (!cands.length) return null;
  // 长度接近的优先
  const near = cands.filter(function (t) { return Math.abs(t.length - answer.length) <= 8; });
  const pickFrom = near.length >= 3 ? near : cands;
  const distractors = shuffle(pickFrom, rng).slice(0, Math.max(1, n - 1));
  if (distractors.length < Math.min(3, n - 1)) return null;
  const options = shuffle([answer].concat(distractors), rng);
  return {
    type: 'sentence-zh',
    prompt: ex.ja,          // 日语句子（渲染时不做 ruby，避免泄题）
    promptKana: '',
    options: options,
    optionKana: options.map(function () { return ''; }),
    correctIndex: options.indexOf(answer),
    answer: answer
  };
}

// 从 pattern 里取一个可挖空的片段（去掉 〜 后最长的片，且必须出现在例句里）
function fillTokenOf(point, ja) {
  const pattern = point && typeof point.pattern === 'string' ? point.pattern : '';
  const segs = pattern.split(/[〜~]/).map(function (s) { return s.trim(); })
    .filter(function (s) { return s.length > 0; });
  const hits = segs.filter(function (s) { return ja.indexOf(s) !== -1; })
    .sort(function (a, b) { return b.length - a.length; });
  return hits.length ? hits[0] : '';
}

// 句型补全：挖掉语法点片段 → 选正确形式（干扰项取同 tag 的其它语法点）
export function buildPatternFillQuestion(point, points, n, rng, opts) {
  if (!point) return null;
  const examples = Array.isArray(point.examples) ? point.examples : [];
  let ja = '';
  let token = '';
  for (const e of examples) {
    if (!e || typeof e.ja !== 'string' || !e.ja) continue;
    const t = fillTokenOf(point, e.ja);
    if (t) { ja = e.ja; token = t; break; }
  }
  if (!ja || !token) return null;
  const prompt = ja.split(token).join('____');
  if (prompt.indexOf('____') === -1) return null;

  const tags = Array.isArray(point.tags) ? point.tags : [];
  const sameTag = [];
  const others = [];
  for (const p of Array.isArray(points) ? points : []) {
    if (!p || p.id === point.id) continue;
    const t = fillTokenOf(p, ja);           // 在同一个句子里能对上 → 更像干扰项
    const tok = t || (typeof p.pattern === 'string' ? p.pattern.split(/[〜~]/).pop().trim() : '');
    if (!tok || tok === token) continue;
    if (tags.some(function (g) { return Array.isArray(p.tags) && p.tags.indexOf(g) !== -1; })) sameTag.push(tok);
    else others.push(tok);
  }
  const ordered = shuffle(sameTag, rng).concat(shuffle(others, rng));
  const uniq = [];
  for (const t of ordered) {
    if (t !== token && uniq.indexOf(t) === -1) uniq.push(t);
    if (uniq.length >= Math.max(1, n - 1)) break;
  }
  if (uniq.length < Math.min(3, n - 1)) return null;
  const options = shuffle([token].concat(uniq), rng);
  return {
    type: 'pattern-fill',
    prompt: prompt,
    promptKana: '',
    options: options,
    optionKana: options.map(function () { return ''; }),
    correctIndex: options.indexOf(token),
    answer: token
  };
}

let conjApi = null;
export function setConjModule(mod) { conjApi = mod || null; }


// ---------- 出题词池（P3l：全库 674 词 ∪ 本关词池，去重保序） ----------
export function questionPoolOf(sub) {
  const out = [];
  const seen = new Set();
  const push = function (id) {
    if (typeof id !== 'string' || !id || seen.has(id)) return;
    seen.add(id);
    out.push(id);
  };
  if (sub && sub.encounter && Array.isArray(sub.encounter.words)) {
    for (const id of sub.encounter.words) push(id);
  }
  if (sub && Array.isArray(sub.shops)) {
    for (const shop of sub.shops) {
      if (shop && Array.isArray(shop.sell)) for (const id of shop.sell) push(id);
    }
  }
  if (sub && sub.wild && Array.isArray(sub.wild.words)) {
    for (const id of sub.wild.words) push(id);
  }
  return out;
}


// ---------- 词库分层（P3m：击败 Boss 数 → 开放到第几层） ----------
export const MAX_TIER = 5;

export function maxTierOf(save) {
  const n = save && Array.isArray(save.bossesBeaten) ? save.bossesBeaten.length : 0;
  return Math.min(MAX_TIER, 1 + n);
}

// 按 id 建 tier 索引（初始化一次，之后只查表）
export function buildTierIndex(words) {
  const map = new Map();
  for (const w of Array.isArray(words) ? words : []) {
    if (!w || typeof w.id !== 'string') continue;
    const t = typeof w.tier === 'number' && w.tier >= 1 ? Math.min(MAX_TIER, Math.floor(w.tier)) : 1;
    map.set(w.id, t);
  }
  return map;
}

// 从 id 列表里筛出 tier ≤ maxTier 的（一次遍历，不重复过滤）
export function poolIdsByTier(ids, tierIndex, maxTier) {
  const out = [];
  const cap = Math.max(1, Math.min(MAX_TIER, Math.floor(maxTier || 1)));
  for (const id of Array.isArray(ids) ? ids : []) {
    const t = tierIndex && tierIndex.get ? tierIndex.get(id) : 1;
    if ((t || 1) <= cap) out.push(id);
  }
  return out;
}


// ---------- 经济闭环（P4a）：词图 / 假名 / 语法卡 / 卖词 ----------
export function shopData(shop) {
  const s = shop && typeof shop === 'object' ? shop : {};
  const prices = s.prices && typeof s.prices === 'object' ? s.prices : {};
  const grammarCards = Array.isArray(s.grammarCards) ? s.grammarCards : [];
  const blueprints = Array.isArray(s.blueprints) ? s.blueprints : [];
  const grammarById = new Map();
  for (const c of grammarCards) if (c && c.id) grammarById.set(c.id, c);
  // 数据里 N4 段复用了 N5 的 id 前缀（1304 张图只有 674 个 id）：
  // 按「先到先得」去重，保证 id → 词 的映射稳定（N5 优先）。
  const blueprintById = new Map();
  const uniq = [];
  for (const b of blueprints) {
    if (!b || !b.id || blueprintById.has(b.id)) continue;
    blueprintById.set(b.id, b);
    uniq.push(b);
  }
  return {
    prices: prices,
    grammarCards: grammarCards,
    blueprints: uniq,
    rawBlueprintCount: blueprints.length,
    grammarById: grammarById,
    blueprintById: blueprintById
  };
}

function ecoSave(save) {
  const s = normalizeSave(save);
  s.kana = (s.kana && typeof s.kana === 'object' && !Array.isArray(s.kana)) ? s.kana : {};
  s.blueprints = Array.isArray(s.blueprints) ? s.blueprints : [];
  s.wordsOwned = Array.isArray(s.wordsOwned) ? s.wordsOwned : [];
  s.grammarOwned = Array.isArray(s.grammarOwned) ? s.grammarOwned : [];
  return s;
}

export function blueprintPrice(bp, prices) {
  if (!bp) return 0;
  if (typeof bp.price === 'number' && bp.price > 0) return bp.price;
  const p = prices || {};
  return bp.rarity === 'rare'
    ? (typeof p.blueprintRare === 'number' ? p.blueprintRare : 30)
    : (typeof p.blueprintNormal === 'number' ? p.blueprintNormal : 8);
}

export function sellPriceOf(bp, prices) {
  if (!bp) return 0;
  if (typeof bp.sell === 'number' && bp.sell > 0) return bp.sell;
  const p = prices || {};
  return bp.level === 'n4'
    ? (typeof p.sellWordN4 === 'number' ? p.sellWordN4 : 30)
    : (typeof p.sellWordN5 === 'number' ? p.sellWordN5 : 15);
}

// 该词图还缺哪些假名（按出现次数计）
export function kanaNeeded(save, blueprint) {
  const s = ecoSave(save);
  const need = new Map();
  for (const ch of (blueprint && Array.isArray(blueprint.kana) ? blueprint.kana : [])) {
    if (typeof ch !== 'string' || !ch) continue;
    need.set(ch, (need.get(ch) || 0) + 1);
  }
  const out = [];
  for (const [ch, n] of need) {
    const have = Math.max(0, Number(s.kana[ch]) || 0);
    out.push({ ch: ch, need: n, have: have, short: Math.max(0, n - have) });
  }
  return out;
}

export function canCraft(save, blueprint) {
  if (!blueprint) return false;
  return kanaNeeded(save, blueprint).every(function (x) { return x.short === 0; });
}

export function addKana(save, ch, n) {
  const s = ecoSave(save);
  if (typeof ch !== 'string' || !ch) return { ok: false, reason: 'bad-kana', save: s };
  const n2 = Math.max(0, Math.floor(typeof n === 'number' ? n : 1));
  s.kana[ch] = Math.max(0, Number(s.kana[ch]) || 0) + n2;
  return { ok: true, reason: 'added', save: s, ch: ch, kana: s.kana };
}

export function buyBlueprint(save, shop, id) {
  const s = ecoSave(save);
  const data = shopData(shop);
  const bp = data.blueprintById.get(id);
  if (!bp) return { ok: false, reason: 'not-found', save: s };
  if (s.blueprints.indexOf(id) !== -1 || s.wordsOwned.indexOf(id) !== -1) {
    return { ok: false, reason: 'owned', save: s };
  }
  const price = blueprintPrice(bp, data.prices);
  if (s.coins < price) return { ok: false, reason: 'coins', price: price, save: s };
  s.coins = Math.max(0, s.coins - price);
  s.blueprints = s.blueprints.concat(id);
  return { ok: true, reason: 'bought', price: price, save: s, blueprint: bp };
}

export function buyGrammar(save, shop, id) {
  const s = ecoSave(save);
  const data = shopData(shop);
  const card = data.grammarById.get(id);
  if (!card) return { ok: false, reason: 'not-found', save: s };
  if (s.grammarOwned.indexOf(id) !== -1) return { ok: false, reason: 'owned', save: s };
  const price = typeof card.price === 'number' && card.price > 0
    ? card.price
    : (card.level === 'n4' ? (data.prices.grammarN4 || 18) : (data.prices.grammarN5 || 12));
  if (s.coins < price) return { ok: false, reason: 'coins', price: price, save: s };
  s.coins = Math.max(0, s.coins - price);
  s.grammarOwned = s.grammarOwned.concat(id);
  return { ok: true, reason: 'bought', price: price, save: s, card: card };
}

export function sellWord(save, shop, id) {
  const s = ecoSave(save);
  const data = shopData(shop);
  if (s.wordsOwned.indexOf(id) === -1) return { ok: false, reason: 'not-owned', save: s };
  const bp = data.blueprintById.get(id);
  const price = sellPriceOf(bp, data.prices);
  s.wordsOwned = s.wordsOwned.filter(function (x) { return x !== id; });
  s.coins = Math.max(0, s.coins + price);
  return { ok: true, reason: 'sold', price: price, save: s, word: bp || null };
}

// 拼词：扣假名 → 词进 wordsOwned
export function craftWord(save, shop, id) {
  // P7a：craftWord(save, kanaIndex, kanaStr) 走假名拼词
  if (shop && typeof shop === 'object' && id && typeof id === 'string' && (shop.index || shop.count)) {
    return craftWordByKana(save, shop, id);
  }
  const s = ecoSave(save);
  const data = shopData(shop);
  const bp = data.blueprintById.get(id);
  if (!bp) return { ok: false, reason: 'not-found', save: s };
  if (s.blueprints.indexOf(id) === -1) return { ok: false, reason: 'no-blueprint', save: s };
  if (!canCraft(s, bp)) return { ok: false, reason: 'kana', save: s, need: kanaNeeded(s, bp) };
  for (const x of kanaNeeded(s, bp)) {
    s.kana[x.ch] = Math.max(0, (Number(s.kana[x.ch]) || 0) - x.need);
  }
  s.blueprints = s.blueprints.filter(function (x) { return x !== id; });
  s.wordsOwned = s.wordsOwned.concat(id);
  return { ok: true, reason: 'crafted', save: s, word: bp };
}

// 击败小怪掉落：70% 掉「未拼词图所缺的假名」，30% 随机
export function rollKanaDrop(save, shop, rng) {
  const s = ecoSave(save);
  const data = shopData(shop);
  const roll = Math.min(0.999999, Math.max(0, num(rng ? rng() : Math.random(), 0)));
  const missing = [];
  for (const id of s.blueprints) {
    const bp = data.blueprintById.get(id);
    if (!bp) continue;
    for (const x of kanaNeeded(s, bp)) {
      for (let i = 0; i < x.short; i += 1) missing.push(x.ch);
    }
  }
  if (roll < 0.7 && missing.length) {
    const pick = missing[Math.min(missing.length - 1, Math.floor(roll * missing.length))];
    return { ok: true, ch: pick, fromMissing: true };
  }
  const pool = [];
  for (const bp of data.blueprints) {
    if (!bp || !Array.isArray(bp.kana)) continue;
    for (const ch of bp.kana) if (typeof ch === 'string' && ch) pool.push(ch);
  }
  if (!pool.length) return { ok: false, ch: '', fromMissing: false };
  const idx = Math.min(pool.length - 1, Math.floor(roll * pool.length));
  return { ok: true, ch: pool[idx], fromMissing: false };
}

// 语法卡按族分组（黑市 Tab2 用）
export function grammarByFamily(cards) {
  const map = new Map();
  for (const c of Array.isArray(cards) ? cards : []) {
    if (!c || !c.id) continue;
    const fam = c.family && c.family.id ? c.family : { id: 'f-other', name: 'その他' };
    if (!map.has(fam.id)) map.set(fam.id, { id: fam.id, name: fam.name || fam.id, cards: [] });
    map.get(fam.id).cards.push(c);
  }
  return Array.from(map.values());
}

// 背包视图：克制的纯函数（UI 只渲染）
export function kanaSummary(save) {
  const s = ecoSave(save);
  return Object.keys(s.kana)
    .filter(function (k) { return (Number(s.kana[k]) || 0) > 0; })
    .sort()
    .map(function (k) { return { ch: k, n: Number(s.kana[k]) || 0 }; });
}

export function bagBlueprints(save, shop) {
  const s = ecoSave(save);
  const data = shopData(shop);
  return s.blueprints
    .map(function (id) { return data.blueprintById.get(id); })
    .filter(Boolean)
    .map(function (bp) {
      const need = kanaNeeded(s, bp);
      return {
        id: bp.id, word: bp.word, reading: bp.reading, meaning: bp.meaning,
        need: need, canCraft: need.every(function (x) { return x.short === 0; })
      };
    });
}


// ---------- 铺子 / Boss 语法门槛 / 训练室（P4b） ----------
export function shopsOf(sub) {
  const list = sub && Array.isArray(sub.shops) ? sub.shops : [];
  return list.filter(function (s) {
    return s && typeof s.id === 'string' && s.rect &&
      typeof s.rect.x0 === 'number' && typeof s.rect.y0 === 'number' &&
      typeof s.rect.x1 === 'number' && typeof s.rect.y1 === 'number' &&
      typeof s.name === 'string' && s.name;
  }).map(function (s) {
    return Object.assign({}, s, { npc: s.npc || s.id.replace(/^shop-/, '') });
  });
}

// Boss 语法门槛：grammarOwned 必须「全含」requireGrammars（严格按 id）
export function bossGateOf(save, boss) {
  const need = (boss && Array.isArray(boss.requireGrammars)) ? boss.requireGrammars : [];
  const owned = save && Array.isArray(save.grammarOwned) ? save.grammarOwned : [];
  const set = new Set(owned);
  const missing = need.filter(function (id) { return !set.has(id); });
  return {
    ok: missing.length === 0,
    need: need.length,
    have: need.length - missing.length,
    missing: missing,
    label: (boss && boss.gateLabel) || ''
  };
}

export function trainerOf(sub) {
  const t = sub && sub.trainer;
  if (!t || !t.at || typeof t.at.x !== 'number' || typeof t.at.y !== 'number') return null;
  return {
    id: t.id || 'trainer',
    name: t.name || '訓練室',
    desc: t.desc || '',
    at: { x: t.at.x, y: t.at.y }
  };
}


// ---------- 卡牌战斗（P5a）：卡组 / 抽牌 / 组合判定 ----------
export const ROLE_MAP = {
  // 助词
  g077: 'particle', g016: 'particle', g061: 'particle', g051: 'particle', g006: 'particle',
  g011: 'particle', g058: 'particle', g040: 'particle', g082: 'particle',
  // 助动词
  g039: 'aux', g036: 'aux', g033: 'aux', g063: 'aux', g044: 'aux', g067: 'aux', g068: 'aux'
};

export function roleOf(grammarId) {
  return ROLE_MAP[grammarId] || 'other';
}

const INITIAL_GRAMMAR = ['g077', 'g061', 'g011'];   // は / を / へ
const HAND_MAX = 10;

export function handMax() { return HAND_MAX; }

// 从存档生成卡组
export function buildDeck(save, level) {
  const s = save || {};
  const wordsById = (level && level.wordsById) || new Map();
  const cards = [];
  const wordIds = Array.isArray(s.words) ? s.words : [];
  for (const id of wordIds) {
    const w = wordsById.get(id);
    if (!w) continue;
    cards.push({ kind: 'word', id: w.id, word: w.word, reading: w.reading, pos: Array.isArray(w.pos) ? w.pos.slice() : [] });
  }
  const grammarIds = Array.isArray(s.grammarOwned) ? s.grammarOwned : [];
  const grammarById = (level && level.grammarById) || new Map();
  for (const id of grammarIds) {
    const g = grammarById.get(id);
    cards.push({ kind: 'grammar', id: id, pattern: g ? g.pattern : id, role: roleOf(id) });
  }
  const byKind = { word: [], grammar: [] };
  for (const c of cards) byKind[c.kind].push(c);
  return byKind;
}

// 新档初始卡组：5 个 tier1 词 + 3 条基础助词
export function initialCards(words, grammarCards, rng) {
  // P14a：取消初始词卡，词库完全靠玩家自己拼
  const pick = [];
  const gs = (Array.isArray(grammarCards) ? grammarCards : []);
  const grammar = INITIAL_PARTICLES.filter(function (id) {
    return gs.length === 0 || gs.some(function (g) { return g.id === id; });
  });
  return { words: pick, grammarOwned: grammar };
}

// 抽牌：牌堆不足时把弃牌堆洗回（不会卡死）
export function drawCards(pile, hand, n, rng, discard) {
  const rand = rng || Math.random;
  let deck = Array.isArray(pile) ? pile.slice() : [];
  let hand2 = Array.isArray(hand) ? hand.slice() : [];
  let disc = Array.isArray(discard) ? discard.slice() : [];
  let reshuffled = 0;
  for (let i = 0; i < n; i += 1) {
    if (hand2.length >= HAND_MAX) break;
    if (!deck.length) {
      if (!disc.length) break;          // 两堆都空：不出牌，但不报错
      deck = shuffleArr(disc, rand);
      disc = [];
      reshuffled += 1;
    }
    hand2.push(deck.shift());
  }
  return { pile: deck, hand: hand2, discard: disc, reshuffled: reshuffled };
}

function shuffleArr(list, rand) {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i -= 1) {
    const r = Math.min(0.999999, Math.max(0, num(rand ? rand() : Math.random(), 0)));
    const j = Math.floor(r * (i + 1));
    const t = out[i];
    out[i] = out[j];
    out[j] = t;
  }
  return out;
}

// 组合判定
const WORD_PAIRS = [['n', 'n'], ['n', 'n-suf'], ['adj', 'n'], ['n', 'adj-i']];
function posHas(card, tag) {
  return Array.isArray(card.pos) && card.pos.indexOf(tag) !== -1;
}
function isNounLike(c) { return posHas(c, 'n') || posHas(c, 'n-suf') || posHas(c, 'pn'); }
function isAdjLike(c) { return (c.pos || []).some(function (p) { return p.indexOf('adj') === 0; }); }
function isVerbLike(c) { return (c.pos || []).some(function (p) { return p.indexOf('v') === 0; }); }
function isAdvLike(c) {
  return (c.pos || []).some(function (p) { return p === 'adv' || p === 'adv-to' || p === 'n-t' || p === 'rn'; });
}

export function judgeCombo(cards, semantics) {
  const list = Array.isArray(cards) ? cards.filter(Boolean) : [];
  // 1 主 + 1 助 + 1 谓：语义判定（唯一真源，界面与结算同源）
  if (semantics && list.length === 3) {
    const mainCard = list.filter(function (c) {
      return c.kind === 'word' && c.sem && SEM_GROUPS.predicate.indexOf(c.sem) === -1;
    })[0] || null;
    const partCard = list.filter(function (c) { return c.kind === 'grammar'; })[0] || null;
    const predCard = list.filter(function (c) {
      return c.kind === 'word' && c.sem && SEM_GROUPS.predicate.indexOf(c.sem) !== -1;
    })[0] || null;
    if (mainCard && predCard) {
      const r = judgeSemantics(mainCard, partCard, predCard, semantics);
      return { ok: r.ok, type: r.ok ? '简单句' : null, base: r.points, damage: r.points, reason: r.reason };
    }
    return { ok: false, type: null, base: 0, damage: 0, reason: '主語と述語が必要です' };
  }
  if (semantics && list.length === 2) {
    const mainCard = list.filter(function (c) {
      return c.kind === 'word' && c.sem && SEM_GROUPS.predicate.indexOf(c.sem) === -1;
    })[0] || null;
    const predCard = list.filter(function (c) {
      return c.kind === 'word' && c.sem && SEM_GROUPS.predicate.indexOf(c.sem) !== -1;
    })[0] || null;
    if (mainCard && predCard) {
      const r = judgeSemantics(mainCard, null, predCard, semantics);
      return { ok: r.ok, type: r.ok ? '词' : null, base: r.points, damage: r.points, reason: r.reason };
    }
  }
  if (list.length === 2) {
    const [a, b] = list;
    if (a.kind === 'word' && b.kind === 'word') {
      const ok = WORD_PAIRS.some(function (pair) {
        return (posHas(a, pair[0]) && posHas(b, pair[1])) || (posHas(b, pair[0]) && posHas(a, pair[1])) ||
          (pair[0] === 'adj' && isAdjLike(a) && posHas(b, pair[1]) && isNounLike(b)) ||
          (pair[1] === 'adj' && isAdjLike(b) && posHas(a, pair[0]) && isNounLike(a));
      });
      if (ok) return { ok: true, type: '词', base: 10, damage: 10, reason: '' };
    }
    return { ok: false, type: null, base: 0, damage: 0, reason: '語の組み合わせが不自然です' };
  }
  if (list.length === 3) {
    const g = list.filter(function (c) { return c.kind === 'grammar'; });
    const w = list.filter(function (c) { return c.kind === 'word'; });
    if (g.length === 1 && w.length === 2) {
      const noun = w.filter(function (c) { return isNounLike(c) || isAdjLike(c); });
      const verb = w.filter(function (c) { return isVerbLike(c); });
      if (noun.length === 1 && verb.length === 1) return { ok: true, type: '简单句', base: 15, damage: 15, reason: '' };
    }
    return { ok: false, type: null, base: 0, damage: 0, reason: '助詞1枚＋名詞＋動詞が必要です' };
  }
  if (list.length === 5) {
    const g = list.filter(function (c) { return c.kind === 'grammar'; });
    const w = list.filter(function (c) { return c.kind === 'word'; });
    if (g.length === 2 && w.length === 3) {
      const noun = w.filter(function (c) { return isNounLike(c); });
      const adv = w.filter(function (c) { return isAdvLike(c); });
      const verb = w.filter(function (c) { return isVerbLike(c); });
      if (noun.length === 1 && adv.length === 1 && verb.length === 1) return { ok: true, type: '复杂句', base: 20, damage: 20, reason: '' };
      // 副词缺失时允许「名词+形容词+动词」
      const adj = w.filter(function (c) { return isAdjLike(c); });
      if (noun.length === 1 && adv.length === 0 && (adj.length >= 1) && verb.length === 1) {
        return { ok: true, type: '复杂句', base: 20, damage: 20, reason: '' };
      }
    }
    return { ok: false, type: null, base: 0, damage: 0, reason: '助詞2枚＋名詞＋副詞＋動詞が必要です' };
  }
  return { ok: false, type: null, base: 0, damage: 0, reason: 'カード枚数が違います' };
}

export function comboSignature(cards) {
  return (Array.isArray(cards) ? cards : []).map(function (c) { return c.id; }).slice().sort().join('+');
}

// 伤害递减：同签名第 2 次 ×0.7、第 3 次 ×0.5、第 4 次起 0
export function decayOf(history, signature) {
  const h = history && typeof history === 'object' ? history : {};
  const n = Math.max(0, Number(h[signature]) || 0);
  if (n <= 0) return 1;
  if (n === 1) return 0.7;
  if (n === 2) return 0.5;
  return 0;
}

// 玩家面板数值
// P15 九节（「旧 playerStats() 的 HP/defense 公式跟 heroHpMax 统一，别两套并存」）：
//   原文：hpMax = 100 + 词数×2 + 语法×3；defense = 语法×0.3
//   新文：hpMax = heroHpMax(save, sub)（30 + (L-1)×20）；defense = 防具 4 件等级合计（armorTotal）；attack 不变
//   sub 只用来取 progression（战斗里传 battleSubOf(battle)）；不传 = 默认数值
export function playerStats(save, sub) {
  const words = Array.isArray(save && save.words) ? save.words.length : 0;
  return {
    hpMax: heroHpMax(save, sub),
    attack: words * 0.5,
    defense: armorTotal(save)
  };
}

// BOSS 弱点族 → 语法 id 列表（用 families.json 的 families[].grammar）
export function bossFamilyIds(boss, familiesData) {
  if (!boss) return [];
  if (Array.isArray(boss.weakFamily)) return boss.weakFamily.slice();
  const fams = (familiesData && Array.isArray(familiesData.families)) ? familiesData.families : [];
  const key = boss.weakFamily || boss.family || '';
  const hit = fams.filter(function (f) { return f && (f.id === key || f.bossId === key); })[0];
  return hit && Array.isArray(hit.grammar) ? hit.grammar.slice() : [];
}

// 计算伤害：{damage, decay, armored, base}
export function damageOf(combo, save, boss, history, familyIds) {
  if (!combo || !combo.ok) return { damage: 0, decay: 1, armored: false, base: 0, ineffective: true };
  const sig = comboSignature(combo.cards || []);
  const decay = decayOf(history, sig);
  const stats = playerStats(save);
  let dmg = combo.base + stats.attack;
  let armored = false;
  if (boss && Array.isArray(familyIds) && familyIds.length) {
    const cards = combo.cards || [];
    const hitFamily = cards.some(function (c) {
      return c.kind === 'grammar' && familyIds.indexOf(c.id) !== -1;
    });
    if (!hitFamily) { dmg *= 0.3; armored = true; }
  }
  dmg *= decay;
  return { damage: Math.max(0, Math.round(dmg * 10) / 10), decay: decay, armored: armored, base: combo.base, ineffective: decay === 0 };
}

// 怪物反击：组合不合规时 ×2 惩罚
export function counterOf(combo, turn, save, isBoss) {
  const base = monsterTurn(turn, isBoss);
  const mult = (combo && combo.ok) ? 1 : 2;
  return Math.round(base * mult * 10) / 10;
}

// 怪物攻击：普通 8+回合；BOSS 额外 +2，第 10 回合起再 +5
export function monsterTurn(turn, isBoss) {
  const t = Math.max(1, Math.floor(Number(turn) || 1));
  let dmg = 8 + t;
  if (isBoss) {
    dmg += 2;
    if (t >= 10) dmg += 5;
  }
  return dmg;
}

// 受击：防御减半，再减去玩家防御值，至少 1
export function incomingDamage(raw, save, defending) {
  const stats = playerStats(save);
  let d = raw * (defending ? 0.5 : 1);
  d = d - stats.defense;
  return Math.max(1, Math.round(d * 10) / 10);
}

// 失败惩罚（数据缺省时用文档默认值）
export const DEFAULT_PENALTY = {
  normal: { respawn: true, coinPct: 0.05, cardsLost: 1 },
  boss: { respawn: true, coinPct: 0.10, cardsLost: 2 }
};

export function penaltyOf(sub, kind) {
  const p = (sub && sub.penalty) || {};
  const src = p[kind] || DEFAULT_PENALTY[kind] || DEFAULT_PENALTY.normal;
  return {
    respawn: src.respawn !== false,
    coinPct: typeof src.coinPct === 'number' ? src.coinPct : DEFAULT_PENALTY[kind].coinPct,
    cardsLost: typeof src.cardsLost === 'number' ? src.cardsLost : DEFAULT_PENALTY[kind].cardsLost
  };
}

export function applyBattleLoss(save, penalty, rng, sub) {
  const s = ecoSave(save);
  const p = penalty || DEFAULT_PENALTY.normal;
  const rand = rng || Math.random;
  const before = s.coins;
  const lostCoins = Math.floor(Math.max(0, before) * Math.max(0, Math.min(1, p.coinPct || 0)));
  s.coins = Math.max(0, before - lostCoins);
  const words = Array.isArray(s.words) ? s.words.slice() : [];
  const lostWords = [];
  const n = Math.max(0, Math.floor(p.cardsLost || 0));
  for (let i = 0; i < n && words.length; i += 1) {
    const idx = Math.min(words.length - 1, Math.floor(Math.min(0.999999, Math.max(0, rand())) * words.length));
    lostWords.push(words.splice(idx, 1)[0]);
  }
  s.words = words;
  if (p.respawn && sub && sub.spawn) {
    s.x = sub.spawn.x;
    s.y = sub.spawn.y;
  }
  s.hp = null;
  return { save: s, lostCoins: lostCoins, lostWords: lostWords };
}

// BOSS 房前立牌
export function bossSignOf(boss) {
  if (!boss || !boss.signAt || typeof boss.signAt.x !== 'number') return null;
  return { at: { x: boss.signAt.x, y: boss.signAt.y }, text: boss.weakText || '' };
}


// ---------- 三牌堆 + 语义判定（P6b） ----------
export const SEM_GROUPS = {
  main: ['place', 'food', 'person', 'thing', 'nature', 'body', 'abstract', 'time'],
  predicate: ['action', 'property']
};

export function buildDecks(save, level, semantics) {
  const sem = semantics || {};
  const cats = sem.categories || {};
  const parts = sem.particles || {};
  const wordsById = (level && level.wordsById) || new Map();
  const main = [];
  const predicate = [];
  const particle = [];
  for (const id of (Array.isArray(save && save.words) ? save.words : [])) {
    const w = wordsById.get(id);
    if (!w) continue;
    const cat = cats[id] || 'thing';
    const card = { kind: 'word', id: id, word: w.word, reading: w.reading, sem: cat, pos: (w.pos || []).slice() };
    if (SEM_GROUPS.predicate.indexOf(cat) !== -1) predicate.push(card);
    else main.push(card);
  }
  for (const gid of (Array.isArray(save && save.grammarOwned) ? save.grammarOwned : [])) {
    const p = parts[gid];
    if (!p) continue;
    particle.push({ kind: 'grammar', id: gid, pattern: p.jp, role: 'particle', need: p.need || null, semKind: p.kind });
  }
  return { main: main, predicate: predicate, particle: particle };
}

export function drawThree(piles, hand, rng) {
  const rand = rng || Math.random;
  const piles2 = {
    main: (piles.main || []).slice(),
    predicate: (piles.predicate || []).slice(),
    particle: (piles.particle || []).slice()
  };
  let hand2 = (hand || []).slice();
  const plan = [['main', 5], ['particle', 2], ['predicate', 2]];
  for (const [key, n] of plan) {
    for (let k = 0; k < n; k += 1) {
      if (hand2.length >= HAND_MAX) break;
      if (!piles2[key].length) break;
      const idx = Math.min(piles2[key].length - 1, Math.floor(Math.min(0.999999, Math.max(0, rand())) * piles2[key].length));
      hand2 = hand2.concat([piles2[key][idx]]);
      piles2[key] = piles2[key].slice(0, idx).concat(piles2[key].slice(idx + 1));
    }
  }
  return { piles: piles2, hand: hand2 };
}

export function judgeSemantics(mainCard, particleCard, predCard, semantics) {
  const sem = semantics || {};
  const cats = sem.categories || {};
  const verbs = sem.verbs || {};
  const parts = sem.particles || {};
  if (!mainCard || !predCard) return { ok: false, points: 0, reason: '' };
  const cat = mainCard.sem || cats[mainCard.id] || 'thing';
  const predWord = predCard.word || '';
  const isTransitive = (predCard.pos || []).indexOf('vt') !== -1;
  const allowed = verbs[predWord];
  if (!particleCard) {
    if (allowed && allowed.length && allowed.indexOf(cat) === -1) {
      return { ok: false, points: 0, reason: cat + 'は' + predWord + 'の対象にならない' };
    }
    return { ok: true, points: 10, reason: '' };
  }
  const pdef = parts[particleCard.id] || { jp: particleCard.pattern, need: particleCard.need || null };
  if (pdef.need === 'transitive' && !isTransitive) {
    return { ok: false, points: 0, reason: pdef.jp + 'は他動詞が必要です' };
  }
  if (pdef.need === 'place' && cat !== 'place') {
    return { ok: false, points: 0, reason: pdef.jp + 'は場所の名詞が必要です' };
  }
  if (allowed && allowed.length && allowed.indexOf(cat) === -1) {
    return { ok: false, points: 0, reason: cat + 'は' + predWord + 'の対象にならない' };
  }
  return { ok: true, points: 20, reason: '' };
}


// ---------- 背包：假名拼词（P7a） ----------
export function kanaOf(save) {
  const s = ecoSave(save);
  const out = {};
  for (const k of Object.keys(s.kana)) {
    const n = Number(s.kana[k]) || 0;
    if (n > 0) out[k] = n;
  }
  return out;
}

function kanaIndexMap(idx) {
  if (!idx) return new Map();
  if (idx instanceof Map) return idx;
  if (idx.index && typeof idx.index === 'object') return new Map(Object.entries(idx.index));
  return new Map(Object.entries(idx));
}

export function tryCraft(save, idx, kanaStr, opts) {
  const s = ecoSave(save);
  const ignoreStock = !!(opts && opts.ignoreStock);
  const str = typeof kanaStr === 'string' ? kanaStr : '';
  if (!str) return { ok: false, entry: null, reason: 'まだ なにも えらんでいない', save: s };
  const map = kanaIndexMap(idx);
  const entry = map.get(str) || null;
  if (!entry) return { ok: false, entry: null, reason: 'まだ ことばに ならない', save: s };
  const need = {};
  for (const ch of str) need[ch] = (need[ch] || 0) + 1;
  if (!ignoreStock) {
    for (const ch of Object.keys(need)) {
      if ((Number(s.kana[ch]) || 0) < need[ch]) {
        return { ok: false, entry: entry, reason: 'かな が たりない', save: s, need: need };
      }
    }
  }
  return { ok: true, entry: entry, reason: '', save: s, need: need };
}

// 等级门槛：N5 全程可用；N4 需击败 ≥3 个 Boss（N5 毕业考之后）
export const LEVEL_REQ = { n5: 0, n4: 3 };

export function canUseLevel(save, lv) {
  const s = ecoSave(save);
  const need = LEVEL_REQ[String(lv || 'n5').toLowerCase()];
  if (need === undefined) return { ok: false, need: 999, have: 0, reason: 'まだ この レベルでは つかえない' };
  const have = Array.isArray(s.bossesBeaten) ? s.bossesBeaten.length : 0;
  if (have >= need) return { ok: true, need: need, have: have, reason: '' };
  return { ok: false, need: need, have: have,
    reason: 'まだ この レベルでは つかえない（' + String(lv).toUpperCase() + ' 需要击败 ' + need + ' 个 Boss，当前 ' + have + '）' };
}

export function craftWordByKana(save, idx, kanaStr) {
  // 拼出新词 = 学习有回报：+10 HP（不超过上限 100+词数*2）

  const s = ecoSave(save);
  // 先判重复（不扣假名），再查库存
  const pre = kanaIndexMap(idx).get(typeof kanaStr === 'string' ? kanaStr : '') || null;
  if (pre && pre.id && Array.isArray(s.words) && s.words.indexOf(pre.id) !== -1) {
    return { ok: false, reason: 'もう おぼえた', entry: pre, save: s };
  }
  const r = tryCraft(s, idx, kanaStr);
  if (!r.ok) return { ok: false, reason: r.reason, entry: r.entry || null, save: s };
  const lv = canUseLevel(s, r.entry.lv);
  if (!lv.ok) return { ok: false, reason: lv.reason, entry: r.entry, save: s, needBoss: lv.need, haveBoss: lv.have };
  for (const ch of Object.keys(r.need)) {
    s.kana[ch] = Math.max(0, (Number(s.kana[ch]) || 0) - r.need[ch]);
    if (s.kana[ch] === 0) delete s.kana[ch];
  }
  const id = r.entry.id;
  if (s.words.indexOf(id) === -1) s.words = s.words.concat(id);
  s.coins = (Number(s.coins) || 0) + 1;
  // 学习有回报：首次拼出该词 +10 HP（上限 = 100 + 词数*2）
  const _cap = 100 + s.words.length * 2;
  const _cur = typeof s.hp === 'number' ? s.hp : _cap;
  s.hp = Math.min(_cap, _cur + 10);
  return { ok: true, reason: 'crafted', entry: r.entry, save: s, coin: 1, healed: 10 };
}


// ---------- 保证有解的手牌（P7b） ----------
export const INITIAL_WORDS = ['w191', 'w096', 'w136'];   // 学校 / 本 / 行く
export const INITIAL_PARTICLES = ['g011', 'g061'];       // へ / を
export const FALLBACK_TRIPLE = { main: 'w191', particle: 'g011', pred: 'w136' };  // 学校 / へ / 行く

function isMainCard(c) {
  return c && c.kind === 'word' && c.sem && SEM_GROUPS.predicate.indexOf(c.sem) === -1;
}
function isPredCard(c) {
  return c && c.kind === 'word' && c.sem && SEM_GROUPS.predicate.indexOf(c.sem) !== -1;
}

// 手牌里是否存在至少一个 ok=true 的组合
export function hasSolvableCombo(hand, semantics) {
  const list = Array.isArray(hand) ? hand.filter(Boolean) : [];
  const mains = list.filter(isMainCard);
  const preds = list.filter(isPredCard);
  const parts = list.filter(function (c) { return c.kind === 'grammar'; });
  for (const m of mains) {
    for (const p of preds) {
      if (judgeCombo([m, p], semantics).ok) return true;
      for (const pt of parts) {
        if (judgeCombo([m, pt, p], semantics).ok) return true;
      }
    }
  }
  return false;
}

function fallbackCard(kind, id) {
  if (kind === 'particle') {
    return { kind: 'grammar', id: id, pattern: id === 'g011' ? 'へ' : 'を', role: 'particle',
      need: id === 'g011' ? 'place' : 'transitive' };
  }
  if (id === 'w191') return { kind: 'word', id: id, word: '学校', reading: 'がっこう', sem: 'place', pos: ['n'] };
  return { kind: 'word', id: id, word: '行く', reading: 'いく', sem: 'action', pos: ['v5k-s', 'vi'] };
}

// 抽完牌后校正：最多替换 3 次，仍无解则塞入固定兜底牌
export function ensureSolvable(hand, piles, semantics, rng) {
  const rand = rng || Math.random;
  let hand2 = (Array.isArray(hand) ? hand : []).slice();
  const piles2 = {
    main: ((piles && piles.main) || []).slice(),
    predicate: ((piles && piles.predicate) || []).slice(),
    particle: ((piles && piles.particle) || []).slice()
  };
  let replaced = 0;
  if (hasSolvableCombo(hand2, semantics)) return { hand: hand2, piles: piles2, replaced: 0, fallback: false };

  // 找一个合法三元组，优先从牌堆里取
  function pickTriple() {
    for (const m of piles2.main) {
      for (const p of piles2.predicate) {
        for (const pt of piles2.particle) {
          if (judgeCombo([m, pt, p], semantics).ok) return { main: m, particle: pt, pred: p };
        }
        if (judgeCombo([m, p], semantics).ok) return { main: m, particle: null, pred: p };
      }
    }
    return null;
  }

  for (let i = 0; i < 3; i += 1) {
    const triple = pickTriple();
    if (!triple) break;
    const adds = [triple.main, triple.pred].concat(triple.particle ? [triple.particle] : []);
    // 按 名词 → 助词 → 动词 顺序补
    for (const card of adds) {
      if (hand2.some(function (c) { return c.id === card.id; })) continue;
      if (hand2.length >= HAND_MAX) hand2.pop();
      hand2 = hand2.concat([card]);
      const key = SEM_GROUPS.predicate.indexOf(card.sem) !== -1 ? 'predicate'
        : card.kind === 'grammar' ? 'particle' : 'main';
      piles2[key] = piles2[key].filter(function (c) { return c.id !== card.id; });
    }
    replaced += 1;
    if (hasSolvableCombo(hand2, semantics)) return { hand: hand2, piles: piles2, replaced: replaced, fallback: false };
  }

  // 兜底：固定 学校 / へ / 行く
  const forced = [fallbackCard('main', FALLBACK_TRIPLE.main), fallbackCard('particle', FALLBACK_TRIPLE.particle),
    fallbackCard('pred', FALLBACK_TRIPLE.pred)];
  for (const card of forced) {
    if (hand2.some(function (c) { return c.id === card.id; })) continue;
    if (hand2.length >= HAND_MAX) hand2.pop();
    hand2 = hand2.concat([card]);
  }
  return { hand: hand2, piles: piles2, replaced: replaced + 1, fallback: true };
}


// 背包・单词区：已拼出的词（按 N5 / N4 分组，不重复）
export function wordsBag(save, idx) {
  const s = ecoSave(save);
  const map = kanaIndexMap(idx);
  const byId = new Map();
  for (const e of map.values()) if (e && e.id && !byId.has(e.id)) byId.set(e.id, e);
  const seen = new Set();
  const list = [];
  for (const id of (Array.isArray(s.words) ? s.words : [])) {
    if (seen.has(id)) continue;
    seen.add(id);
    const e = byId.get(id);
    if (!e) continue;
    list.push({ id: id, word: e.word, reading: e.reading, meanings: e.meanings || [], lv: e.lv || 'n5' });
  }
  return list;
}

// ---------- 假名牌堆（P7c） ----------
export const KANA_POOL = 'あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみむめもやよらりるれろわをん'.split('');

function seededRng(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// X-16（P4-3）：旧假名牌堆（save 里的 20 张牌组）已废止，假名统一走 save.kana

// 抽假名：牌堆空了自动把弃牌堆洗回来（永久可玩）
export function drawKana(deck, hand, discard, n, rng) {
  const rand = rng || Math.random;
  let d = (Array.isArray(deck) ? deck : []).slice();
  let h = (Array.isArray(hand) ? hand : []).slice();
  let disc = (Array.isArray(discard) ? discard : []).slice();
  let reshuffled = 0;
  for (let i = 0; i < n; i += 1) {
    if (!d.length) {
      if (!disc.length) break;
      d = shuffleArr(disc, rand);
      disc = [];
      reshuffled += 1;
    }
    h.push(d.shift());
  }
  return { deck: d, hand: h, discard: disc, reshuffled: reshuffled };
}

// 假名数 → 伤害：2=10 / 3=15 / 4+=20
export function damageForKanaWord(str) {
  const n = typeof str === 'string' ? str.length : 0;
  if (n === 1) return 10;      // 单假名词（手・目・柄）也给最低伤害
  if (n === 2) return 10;
  if (n === 3) return 15;
  if (n >= 4) return 20;
  return 0;
}


// ---------- 假名战斗伤害 + 掉落（P9b） ----------
// 伤害 = 假名数基础（2=10 / 3=15 / 4+=20）+ floor(词库数 / LIBRARY_BONUS_DIV)
// P5-2 P2-4：除数单独成常量 —— 面板的「あと N 語」与伤害共用，P2-5（N1）只改这一个数
export const LIBRARY_BONUS_DIV = 25;   // P5-2 P2-5（N1，用户批准）：100 → 25（47 词 +1 / 100 词 +4 / 200 词 +8）
function libraryWordCount(save) {
  const s = ecoSave(save);
  return Array.isArray(s.words) ? s.words.length : 0;
}
export function libraryBonus(save) {
  return Math.floor(libraryWordCount(save) / LIBRARY_BONUS_DIV);
}

// P5-2 P2-4：战斗顶部「ことばの力」面板。数字全部来自 libraryBonus，不另写公式；
//   加成为 0 时给出「下一个 +1 还差几词」（不改任何战斗数值）
export function wordPowerInfo(save) {
  const words = libraryWordCount(save);
  const bonus = libraryBonus(save);
  const toNext = bonus === 0 ? LIBRARY_BONUS_DIV - (words % LIBRARY_BONUS_DIV) : 0;
  return { words: words, bonus: bonus, toNext: toNext };
}
// P39-2（用户 12-18「后台信息不要出现」）：拼词战顶部不再露词数 / 加成 / 还差几词，只留一句方向性的提示；wordPowerInfo 照算（数值逻辑不动）
export function wordPowerText(save) {
  return 'ことばの力：覚えた ことばが 多いほど 強く なる';
}

export function kanaDamage(str, save) {
  return damageForKanaWord(str) + libraryBonus(save);
}

// 打死小怪：10 金币 + 1 假名；10% 再 +1 假名
export function killDrop(rng, save, count) {
  const rand = rng || Math.random;
  let s = ecoSave(save || {});
  function pick() {
    const r = pickWeightedKana(s, rand);
    s = r.save;
    return r.ch;
  }
  const kana = [pick()];
  // P12a：50% 一张 / 50% 两张；P17a：等级越高掉得越多
  const want = Math.max(1, Math.trunc(Number(count) || 0) || ((rand() < 0.5) ? 2 : 1));
  while (kana.length < want) kana.push(pick());
  return { coins: 10, kana: kana, extra: kana.length > 1, save: s };
}

// ---------- 词卡 / 句子卡 / 掉落（P9a） ----------
export const WORD_CARD_BONUS = 5;
export const SENTENCE_BASE = 20;
export const PARTICLE_BONUS = { n5: 8, n4: 12 };

export function wordCardDamage(card) {
  if (!card) return 0;
  const reading = card.reading || '';
  return damageForKanaWord(reading) + WORD_CARD_BONUS;
}

export function sentenceCardDamage(particleLv) {
  const lv = String(particleLv || 'n5').toLowerCase();
  const bonus = PARTICLE_BONUS[lv];
  return SENTENCE_BASE + (typeof bonus === 'number' ? bonus : PARTICLE_BONUS.n5);
}

// 组句：1 个词（或词卡）+ 1 个助词（需已拥有该语法卡）
export function composeSentence(save, wordEntry, particleId, idx) {
  const s = ecoSave(save);
  if (!wordEntry) return { ok: false, reason: '詞を えらんでください', save: s };
  if (!particleId) return { ok: false, reason: '助詞を えらんでください', save: s };
  const owned = Array.isArray(s.grammarOwned) ? s.grammarOwned : [];
  if (owned.indexOf(particleId) === -1) {
    return { ok: false, reason: '文法カードが 必要です', save: s };
  }
  const map = kanaIndexMap(idx);
  const particles = { g077: 'は', g016: 'が', g061: 'を', g051: 'に', g006: 'で', g011: 'へ',
    g058: 'の', g040: 'も', g082: 'まで' };
  const jp = particles[particleId] || '';
  const sentence = {
    word: wordEntry.word,
    reading: wordEntry.reading,
    mean: (wordEntry.meanings || []).join('、'),
    particle: jp,
    text: wordEntry.word + jp,
    damage: sentenceCardDamage(wordEntry.lv)
  };
  void map;
  return { ok: true, reason: '', save: s, sentence: sentence, damage: sentence.damage };
}

// 击败小怪掉落：10 金币 + 1 假名；10% 额外再掉 1 个假名；新词额外 +1 金币
export function rollKillDrop(save, shop, rng, isNewWord) {
  const s = ecoSave(save);
  const rand = rng || Math.random;
  const base = rollKanaDrop(s, shop, () => Math.min(0.999999, Math.max(0, (rand() * 0.99))));
  const drops = [];
  if (base && base.ok && base.ch) {
    drops.push(base.ch);
  } else {
    // 保底：至少掉 1 个假名
    const idx0 = Math.min(KANA_POOL.length - 1, Math.floor(Math.min(0.999999, Math.max(0, rand())) * KANA_POOL.length));
    drops.push(KANA_POOL[idx0]);
  }
  const extraRoll = Math.min(0.999999, Math.max(0, rand()));
  const extra = extraRoll < 0.1;
  if (extra) {
    const pool = KANA_POOL;
    const idx = Math.min(pool.length - 1, Math.floor(Math.min(0.999999, Math.max(0, rand())) * pool.length));
    drops.push(pool[idx]);
  }
  const coinExtra = isNewWord ? 1 : 0;
  return { ok: true, coins: 10 + coinExtra, kana: drops, extra: extra, coinExtra: coinExtra, fromMissing: !!(base && base.fromMissing) };
}


// ---------- 词卡耐久 + 复习（P11a） ----------
export const DURABILITY_MAX = 3;
export const BATTLE_USE_MAX = 2;

export function durabilityOf(save, wordId) {
  const s = ecoSave(save);
  const table = s.wordDurability || {};
  const v = table[wordId];
  return typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(DURABILITY_MAX, Math.trunc(v))) : DURABILITY_MAX;
}

// 战斗中使用一次：耐久 -1（不销毁）
export function spendDurability(save, wordId) {
  const s = ecoSave(save);
  const cur = durabilityOf(s, wordId);
  if (cur <= 0) {
    return { ok: false, reason: '復習が必要です', save: s };
  }
  const table = Object.assign({}, s.wordDurability);
  table[wordId] = cur - 1;
  s.wordDurability = table;
  return { ok: true, reason: '', save: s, durability: table[wordId] };
}

// 复习：消耗读音所需假名，耐久回满
export function reviewWord(save, wordId, entry) {
  const s = ecoSave(save);
  const e = entry || null;
  const reading = e && e.reading ? e.reading : '';
  if (!reading) return { ok: false, reason: 'ことばが わからない', save: s };
  const need = {};
  for (const ch of reading) need[ch] = (need[ch] || 0) + 1;
  for (const ch of Object.keys(need)) {
    if ((Number(s.kana[ch]) || 0) < need[ch]) {
      return { ok: false, reason: 'かな が たりない', save: s, need: need };
    }
  }
  for (const ch of Object.keys(need)) {
    s.kana[ch] = Math.max(0, (Number(s.kana[ch]) || 0) - need[ch]);
    if (s.kana[ch] === 0) delete s.kana[ch];
  }
  const table = Object.assign({}, s.wordDurability);
  table[wordId] = DURABILITY_MAX;
  s.wordDurability = table;
  return { ok: true, reason: 'reviewed', save: s, durability: DURABILITY_MAX };
}

// 战斗内使用计数
export function markBattleUsed(battle, wordId) {
  if (!battle) return { ok: false, reason: 'no-battle', used: 0 };
  const used = battle.battleUsed || (battle.battleUsed = {});
  const n = Number(used[wordId]) || 0;
  if (n >= BATTLE_USE_MAX) {
    return { ok: false, reason: 'この たんごは もう つかえない', used: n };
  }
  used[wordId] = n + 1;
  return { ok: true, reason: '', used: used[wordId] };
}

export function durabilityHearts(n) {
  const v = Math.max(0, Math.min(DURABILITY_MAX, Math.trunc(Number(n) || 0)));
  let out = '';
  for (let i = 0; i < DURABILITY_MAX; i += 1) out += i < v ? '♥' : '♡';
  return out;
}


// ---------- 复习代价 / 小怪缩放 / 抽牌保底（P12a） ----------
export const REVIEW_MAX = 3;

export function reviewCountOf(save, wordId) {
  const s = ecoSave(save);
  const t = s.wordReviewCount || {};
  const v = Number(t[wordId]);
  return Number.isFinite(v) && v > 0 ? Math.trunc(v) : 0;
}

export function durabilityCapOf(save, wordId) {
  return Math.max(1, DURABILITY_MAX - reviewCountOf(save, wordId));
}

// 复习：读音假名 + reviewCount 个随机假名；耐久上限 = max(1, 3 - reviewCount)
export function reviewWordPaid(save, wordId, entry, rng) {
  const s = ecoSave(save);
  const rand = rng || Math.random;
  const cnt = reviewCountOf(s, wordId);
  if (cnt >= REVIEW_MAX) {
    return { ok: false, reason: 'この たんごは もう おぼえられない', save: s };
  }
  const reading = (entry && entry.reading) ? entry.reading : '';
  if (!reading) return { ok: false, reason: 'ことばが わからない', save: s };
  const need = {};
  for (const ch of reading) need[ch] = (need[ch] || 0) + 1;
  // 额外代价：cnt 个随机假名（从库存里已有的假名挑）
  const extra = [];
  const owned = Object.keys(s.kana).filter(function (k) { return (Number(s.kana[k]) || 0) > 0; }).sort();
  for (let i = 0; i < cnt; i += 1) {
    const pool = owned.filter(function (k) { return (Number(s.kana[k]) || 0) > (need[k] || 0) + extra.filter(function (x) { return x === k; }).length; });
    if (!pool.length) break;
    const idx = Math.min(pool.length - 1, Math.floor(Math.min(0.999999, Math.max(0, rand())) * pool.length));
    extra.push(pool[idx]);
  }
  const total = Object.assign({}, need);
  for (const ch of extra) total[ch] = (total[ch] || 0) + 1;
  for (const ch of Object.keys(need)) {
    if ((Number(s.kana[ch]) || 0) < (total[ch] || 0)) {
      return { ok: false, reason: 'かな が たりない', save: s, need: total };
    }
  }
  for (const ch of Object.keys(total)) {
    s.kana[ch] = Math.max(0, (Number(s.kana[ch]) || 0) - total[ch]);
    if (s.kana[ch] === 0) delete s.kana[ch];
  }
  const nextCnt = cnt + 1;
  s.wordReviewCount = Object.assign({}, s.wordReviewCount, { [wordId]: nextCnt });
  const cap = Math.max(1, DURABILITY_MAX - nextCnt);
  s.wordDurability = Object.assign({}, s.wordDurability, { [wordId]: cap });
  return { ok: true, reason: 'reviewed', save: s, durability: cap, cap: cap, extra: extra, reviewCount: nextCnt };
}

// 免费复习（全灰兜底）：不消耗假名
export function reviewWordFree(save, wordId) {
  const s = ecoSave(save);
  const cnt = reviewCountOf(s, wordId);
  const cap = Math.max(1, DURABILITY_MAX - cnt);
  s.wordDurability = Object.assign({}, s.wordDurability, { [wordId]: cap });
  return { ok: true, reason: 'free', save: s, durability: cap };
}

// 小怪 HP 随词库缩放：round(40 * (1 + 词数/200))
export function monsterHpFor(save) {
  const s = ecoSave(save);
  const n = Array.isArray(s.words) ? s.words.length : 0;
  return Math.round(40 * (1 + n / 200));
}

// 抽牌保底：优先耐久 > 0 的词
export function pickPlayableCards(cards, save, n, rng) {
  const rand = rng || Math.random;
  const live = [];
  const dead = [];
  for (const c of (Array.isArray(cards) ? cards : [])) {
    if (durabilityOf(save, c.id) > 0) live.push(c); else dead.push(c);
  }
  const out = live.slice(0, Math.max(0, n));
  if (out.length < n) out.push.apply(out, dead.slice(0, n - out.length));
  void rand;
  return { cards: out, allDead: live.length === 0 && dead.length > 0 };
}


// ---------- 音节化（P13a）：拗音/浊音按音节切分 ----------
let KANA_POOL_DATA = null;

export function setKanaPool(data) {
  KANA_POOL_DATA = data || null;
}

// 音节池：优先用 kana-pool.json，缺省退回内置 46 音
export function kanaPool() {
  const d = KANA_POOL_DATA;
  if (d && Array.isArray(d.pool) && d.pool.length) return d.pool.slice();
  return KANA_POOL.slice();
}

export function kanaGroups() {
  const d = KANA_POOL_DATA;
  return (d && d.groups) ? d.groups : null;
}

// 长音节表：拗音 2 字符 + 后续小假名
const SMALL_YOUON = ['ゃ', 'ゅ', 'ょ', 'ぁ', 'ぃ', 'ぅ', 'ぇ', 'ぉ'];

export function syllSplit(str) {
  const s = typeof str === 'string' ? str : '';
  const out = [];
  for (let i = 0; i < s.length; i += 1) {
    const ch = s[i];
    const next = s[i + 1];
    // い段 + 小假名 = 拗音（きゃ / しゅ / きょ）
    if (next && SMALL_YOUON.indexOf(next) !== -1) {
      out.push(ch + next);
      i += 1;
      continue;
    }
    out.push(ch);
  }
  return out;
}

export function syllCount(str) {
  return syllSplit(str).length;
}

// 开局假名包：20 音节（固定 seed，含 あお/あか/いぬ/ねこ/ほん + がっこう 所需音节）
// 背包「领取开局假名」用，直接加进 save.kana（X-16 后不再有牌堆）
export function starterKanaPack() {
  const must = ['あ', 'お', 'あ', 'か', 'い', 'ぬ', 'ね', 'こ', 'ほ', 'ん', 'が', 'っ', 'こ', 'う'];
  const pool = kanaPool();
  const rand = seededRng(0x9E3779B9);
  const out = must.slice();
  while (out.length < 20) {
    out.push(pool[Math.min(pool.length - 1, Math.floor(rand() * pool.length))]);
  }
  return out.slice(0, 20);
}


// ---------- 开局假名包 / 盲合 / 连错线索（P14a） ----------
export const STARTER_KANA = { 'あ': 2, 'お': 1, 'か': 1, 'い': 1, 'ぬ': 1 };   // あお / あか / いぬ

export function starterKana() {
  return Object.assign({}, STARTER_KANA);
}

// 盲合：不知道结果，只有合成才知道
export function craftBlind(save, idx, syllList, rng) {
  const s = ecoSave(save);
  const sylls = Array.isArray(syllList) ? syllList.filter(function (x) { return typeof x === 'string' && x; }) : [];
  const str = sylls.join('');
  if (sylls.length < 2) {
    return { ok: false, reason: 'シラブルが たりない', save: s, destroyed: false };
  }
  // 扣音节（无论成败都销毁）
  const need = {};
  for (const sy of sylls) need[sy] = (need[sy] || 0) + 1;
  for (const sy of Object.keys(need)) {
    if ((Number(s.kana[sy]) || 0) < need[sy]) {
      return { ok: false, reason: 'かな が たりない', save: s, destroyed: false };
    }
  }
  for (const sy of Object.keys(need)) {
    s.kana[sy] = Math.max(0, (Number(s.kana[sy]) || 0) - need[sy]);
    if (s.kana[sy] === 0) delete s.kana[sy];
  }
  const map = kanaIndexMap(idx);
  const entry = map.get(str) || null;
  if (!entry) {
    // P15a：销毁的音节返还金币（1 音节 = 1 币，单次上限 5）
    const refund = Math.min(5, sylls.length);
    s.coins = (Number(s.coins) || 0) + refund;
    return { ok: false, reason: 'ちがう ことばだった…', save: s, destroyed: true,
      refund: refund, refunded: true };
  }
  if (Array.isArray(s.words) && s.words.indexOf(entry.id) !== -1) {
    return { ok: false, reason: 'もう おぼえた', save: s, destroyed: true, entry: entry };
  }
  s.words = (Array.isArray(s.words) ? s.words : []).concat([entry.id]);
  s.coins = (Number(s.coins) || 0) + 1;
  s.hp = (typeof s.hp === 'number' ? s.hp : 100) + 10;
  s.wordDurability = Object.assign({}, s.wordDurability, { [entry.id]: DURABILITY_MAX });
  s.wordReviewCount = Object.assign({}, s.wordReviewCount, { [entry.id]: 0 });
  return { ok: true, reason: 'crafted', save: s, entry: entry, destroyed: true, coin: 1, hp: 10 };
}


// P4-7 A1（用户 2026-12-04 定）：假名无限用 —— 拼词不查、不扣 save.kana，拼错也不销毁（所以不再返还金币）。
// A9：单音节词（て / め / き …）填 1 格即可提交。成功的奖励与 craftBlind 相同（+1 コイン / HP +10 / 入 words）。
// craftBlind 原样保留（旧断言与 Boss 战之外的调用不受影响）；背包拼词改走本函数。
export function spellCraft(save, idx, syllList) {
  const s = ecoSave(save);
  const sylls = Array.isArray(syllList) ? syllList.filter(function (x) { return typeof x === 'string' && x; }) : [];
  if (!sylls.length) return { ok: false, reason: 'かなを えらぶ', save: s };
  if (sylls.length > 5) return { ok: false, reason: '5 つ まで', save: s };
  const entry = kanaIndexMap(idx).get(sylls.join('')) || null;
  if (!entry) return { ok: false, reason: 'ちがう ことばだった…', save: s };
  if (Array.isArray(s.words) && s.words.indexOf(entry.id) !== -1) {
    return { ok: false, reason: 'もう おぼえた', save: s, entry: entry };
  }
  s.words = (Array.isArray(s.words) ? s.words : []).concat([entry.id]);
  s.coins = (Number(s.coins) || 0) + 1;
  s.hp = (typeof s.hp === 'number' ? s.hp : 100) + 10;
  s.wordDurability = Object.assign({}, s.wordDurability, { [entry.id]: DURABILITY_MAX });
  s.wordReviewCount = Object.assign({}, s.wordReviewCount, { [entry.id]: 0 });
  return { ok: true, reason: 'crafted', save: s, entry: entry, coin: 1, hp: 10 };
}

// P4-7 A6：词卡分类（背包筛选用）—— 按 words.json 的 pos 粗分四类
export const WORD_CATS = [['all', 'すべて'], ['noun', '名詞'], ['verb', '動詞'], ['adj', '形容詞'], ['other', 'その他']];
export function wordCatOf(pos) {
  const p = Array.isArray(pos) ? pos : (typeof pos === 'string' ? [pos] : []);
  if (p.some(function (x) { return /^v/.test(x); })) return 'verb';
  if (p.some(function (x) { return /^adj/.test(x); }) && !p.some(function (x) { return x === 'adj-no' || x === 'adj-pn'; })) return 'adj';
  if (p.some(function (x) { return x === 'n' || x === 'num' || x === 'pn' || /^n-/.test(x); })) return 'noun';
  return 'other';
}


// ---------- 掉落权重递减（P15a） ----------
const RARE_RE = /[っーゃゅょがぎぐげござじずぜぞだぢづでどばびぶべぼぱぴぷぺぽゔ]/;

export function isRareKana(ch) {
  if (typeof ch !== 'string' || !ch) return false;
  for (const c of ch) if (RARE_RE.test(c)) return true;
  return false;
}

export function dropWeight(save, ch) {
  if (isRareKana(ch)) return 1;                       // 稀有音节不递减
  const s = ecoSave(save);
  const n = Number((s.kanaDropped || {})[ch]) || 0;
  if (n <= 0) return 1;
  return Math.max(0.3, 1 - 0.5 * n);
}

// 按权重抽一个音节（rng 可注入），并记录 dropped+1
export function pickWeightedKana(save, rng) {
  const s = ecoSave(save);
  const rand = rng || Math.random;
  const pool = kanaPool();
  const weights = pool.map(function (ch) { return dropWeight(s, ch); });
  const total = weights.reduce(function (a, b) { return a + b; }, 0);
  let roll = Math.min(0.999999, Math.max(0, rand())) * total;
  let idx = pool.length - 1;
  for (let i = 0; i < pool.length; i += 1) {
    roll -= weights[i];
    if (roll <= 0) { idx = i; break; }
  }
  const ch = pool[idx];
  const dropped = Object.assign({}, s.kanaDropped);
  dropped[ch] = (Number(dropped[ch]) || 0) + 1;
  s.kanaDropped = dropped;
  return { ch: ch, save: s, weight: weights[idx] };
}


// ---------- 假名商店 + Boss 钥匙（P16a） ----------
export const KANA_BUY_PRICE = 5;
export const KANA_SELL_PRICE = 2;

export function buyKana(save, ch, n) {
  const s = ecoSave(save);
  const cnt = Math.max(1, Math.floor(Number(n) || 1));
  if (typeof ch !== 'string' || !ch) return { ok: false, reason: 'bad-kana', save: s };
  const cost = KANA_BUY_PRICE * cnt;
  if ((Number(s.coins) || 0) < cost) {
    return { ok: false, reason: 'コインが たりない', save: s, need: cost, have: Number(s.coins) || 0 };
  }
  s.coins = (Number(s.coins) || 0) - cost;
  s.kana[ch] = (Number(s.kana[ch]) || 0) + cnt;
  return { ok: true, reason: 'bought', save: s, ch: ch, n: cnt, cost: cost };
}

export function sellKana(save, ch, n) {
  const s = ecoSave(save);
  const cnt = Math.max(1, Math.floor(Number(n) || 1));
  const have = Number(s.kana[ch]) || 0;
  if (have < cnt) {
    return { ok: false, reason: 'かな が たりない', save: s, need: cnt, have: have };
  }
  s.kana[ch] = have - cnt;
  if (s.kana[ch] === 0) delete s.kana[ch];
  const gain = KANA_SELL_PRICE * cnt;
  s.coins = (Number(s.coins) || 0) + gain;
  return { ok: true, reason: 'sold', save: s, ch: ch, n: cnt, gain: gain };
}

export function hasKey(save, keyId) {
  const s = ecoSave(save);
  return Array.isArray(s.keys) && s.keys.indexOf(keyId) !== -1;
}

// Boss 房准入：requireKey 检查
// P4-3（A-02 方案 A）：进 Boss 战前检查词卡数，不足则拦住（不加轻攻击、不加撤退）
export const BOSS_MIN_WORDS = 6;
// P4-7 A3：门槛逐关递增 L1=6 … L7=18（关卡不明 → 6）
export const BOSS_MIN_WORDS_BY_STAGE = { L1: 6, L2: 8, L3: 10, L4: 12, L5: 14, L6: 16, L7: 18 };
export function bossMinWords(stage) {
  const m = /^L(\d+)/.exec(String(stage || ''));
  const n = m ? BOSS_MIN_WORDS_BY_STAGE['L' + Number(m[1])] : null;
  return typeof n === 'number' ? n : BOSS_MIN_WORDS;
}
export const BOSS_WORD_GATE_TEXT = 'カードが たりない。かなで ことばを つくろう';
export function bossWordGate(save, stage) {
  const s = save || {};
  const need = bossMinWords(stage);
  const have = Array.isArray(s.words) ? s.words.length : 0;
  const ok = have >= need;
  return { ok: ok, have: have, need: need, reason: ok ? '' : BOSS_WORD_GATE_TEXT };
}

export function keyGateOf(save, boss, bosses) {
  const s = ecoSave(save);
  const need = boss && boss.requireKey ? boss.requireKey : null;
  if (!need) return { ok: true, need: null, reason: '' };
  if (hasKey(s, need)) return { ok: true, need: need, reason: '' };
  const src = (Array.isArray(bosses) ? bosses : []).filter(function (b) {
    return b && b.dropKey && b.dropKey.id === need;
  })[0];
  const from = src ? src.id : '?';
  const name = src && src.dropKey ? src.dropKey.name : need;
  return { ok: false, need: need, from: from, name: name,
    reason: 'かぎが ない（' + name + ' が必要 / ' + from + ' を たおす）' };
}

// Boss 胜利 → 掉钥匙（已击败不重复）
export function grantKey(save, boss) {
  const s = ecoSave(save);
  if (!boss || !boss.dropKey || !boss.dropKey.id) return { ok: false, reason: 'no-key', save: s };
  const id = boss.dropKey.id;
  const keys = Array.isArray(s.keys) ? s.keys.slice() : [];
  if (keys.indexOf(id) !== -1) return { ok: false, reason: 'already', save: s, key: boss.dropKey };
  keys.push(id);
  s.keys = keys;
  return { ok: true, reason: 'got', save: s, key: boss.dropKey };
}


// ---------- 等级 / 村庄安全区 / 伤害（P17a） ----------
export const DEFAULT_PROGRESSION = {
  heroLvPerKills: 10, heroHpPerLv: 20,
  atkBase: { 1: 6, 2: 9, 3: 12 },
  monsterHpBase: 40, monsterHpPerLv: 0.35,   // monsterHpBase 是旧口径（monsterHpByLevel，保留导出）；monsterHpPerLv P41-1 起杂兵 HP 每级 +35%（monsterHpForStar）
  dropKanaPerLv: 3, dropCoins: 10,
  // P10-1 数值连动（docs/tasks/P10 1.2）：击杀次数恒定、挨打次数恒定
  heroHpBase: 30,                               // 玩家 HP 上限 = heroHpBase + (L-1) × heroHpPerLv（P15 一节：100 → 30，L1 = 30，每级 +20）
  dmgBaseSylls: 2,                              // 标准命中口径 = dmg(2)
  tierK: { normal: 3, elite: 6, boss: 8 },      // 杂兵 HP = tierK × dmg(2) × tierHitMul
  tierHitMul: 3,                                // = SPELL_HITS（selftest 断言两者相等）
  enemyAtkDiv: { normal: 12, elite: 9, boss: 7 }, // 敌人攻击 = ceil(玩家 HP 上限 / enemyAtkDiv)
  finalBoss: 'boss7',                           // P13-4：打赢它 = 一周目（第 7 关 BOSS）
  // P13-2（用户 12-14 定）：7 色按稀有度调概率 —— 色号 1~7 = 灰 緑 黄 赤 紫 白 黒，权重合计 100；cards.json 的 colorWeights 可覆盖
  colorWeights: { 1: 40, 2: 25, 3: 15, 4: 10, 5: 6, 6: 3, 7: 1 }
};

export function progressionOf(sub) {
  const p = (sub && sub.progression) || {};
  return Object.assign({}, DEFAULT_PROGRESSION, p, {
    atkBase: Object.assign({}, DEFAULT_PROGRESSION.atkBase, p.atkBase || {}),
    tierK: Object.assign({}, DEFAULT_PROGRESSION.tierK, p.tierK || {}),
    enemyAtkDiv: Object.assign({}, DEFAULT_PROGRESSION.enemyAtkDiv, p.enemyAtkDiv || {})
  });
}

export function heroLevel(save, sub) {
  const s = ecoSave(save);
  const cfg = progressionOf(sub);
  const kills = Math.max(0, Number(s.kills) || 0);
  return 1 + Math.floor(kills / Math.max(1, cfg.heroLvPerKills));
}

export function heroHpMax(save, sub) {
  const cfg = progressionOf(sub);
  return (Number(cfg.heroHpBase) || DEFAULT_PROGRESSION.heroHpBase) + (heroLevel(save, sub) - 1) * cfg.heroHpPerLv;
}

// ---------- P10-1 数值连动（单一真相：战斗 / 词力面板 / 信息页都只调这一组）----------
export const MONSTER_TIERS = ['normal', 'elite', 'boss'];
function tierKey(tier) { return MONSTER_TIERS.indexOf(tier) !== -1 ? tier : 'normal'; }
// dmg(n) = atkBase[n] + floor(W / LIBRARY_BONUS_DIV)；n = 音节数（1 / 2 / 3 及以上按 3）
export function dmgOf(save, sylls, sub) {
  const cfg = progressionOf(sub);
  const n = Math.min(3, Math.max(1, Math.trunc(Number(sylls)) || 1));
  return (Number(cfg.atkBase[n]) || Number(cfg.atkBase[String(n)]) || 0) + libraryBonus(save);
}
// 拼词战一次拼对的伤害（读音按音节切：きゃく = 2 音节）
export function spellHitDamage(reading, save, sub) {
  return dmgOf(save, syllSplit(toHiragana(reading || '')).length, sub);
}
// 杂兵 HP = tierK × dmg(2) × tierHitMul
export function monsterHpForTier(save, sub, tier) {
  const cfg = progressionOf(sub);
  const k = Number(cfg.tierK[tierKey(tier)]) || 0;
  return Math.max(1, k * dmgOf(save, cfg.dmgBaseSylls, sub) * (Number(cfg.tierHitMul) || 1));
}
// P15 二节：杂兵 HP = K(星级) × dmg(2)（K = 3/3/4/4/5：1★ 也要拼对 3 次）。野怪 / 守节小怪按星级走这条；Boss 仍走 monsterHpForTier
// P41-1 A（用户 12-21 定）：再乘等级系数 (1 + (Lv-1) × monsterHpPerLv)，四舍五入 —— L1 = K 次，每升一级怪多 35% 血（词多了伤害涨，怪也跟着涨）
export function monsterLvMul(save, sub) {
  const cfg = progressionOf(sub);
  const per = Number(cfg.monsterHpPerLv);
  return 1 + (heroLevel(save, sub) - 1) * (Number.isFinite(per) && per > 0 ? per : 0);
}
export function monsterHpForStar(save, sub, star) {
  const cfg = progressionOf(sub);
  return Math.max(1, Math.round(starKillHits(star) * dmgOf(save, cfg.dmgBaseSylls, sub) * monsterLvMul(save, sub)));
}
// 敌人攻击 = ceil(玩家 HP 上限 / enemyAtkDiv[tier])
export function enemyAtkFor(save, sub, tier) {
  const cfg = progressionOf(sub);
  return Math.ceil(heroHpMax(save, sub) / Math.max(1, Number(cfg.enemyAtkDiv[tierKey(tier)]) || 1));
}
// 验收口径：击杀所需拼对次数 / 挨打致死次数
export function hitsToKill(save, sub, tier, sylls) {
  return Math.ceil(monsterHpForTier(save, sub, tier) / Math.max(1, dmgOf(save, sylls, sub)));
}
export function hitsToDie(save, sub, tier) {
  return Math.ceil(heroHpMax(save, sub) / Math.max(1, enemyAtkFor(save, sub, tier)));
}
// 战斗对象只带 progression（不挂整张小关）：battle-flow 开战时写 battle.progression
export function battleSubOf(battle) {
  return { progression: (battle && battle.progression) || null };
}

// ---------- P10-2 角色面板（只读存档 / 地图数据，口径与战斗同源）----------
// 掌握：save.lessons[stage].mastery[wid] = {c,w}，c ≥ 2 且 c > w（用户 2026-12-12 拍板「15 印 = 掌握 15 个词」）
//   stage 给了 → 只数那一关；不给 → 所有关去重
export function isMasteredRec(m) {
  const c = m ? Number(m.c) || 0 : 0;
  const w = m ? Number(m.w) || 0 : 0;
  return c >= 2 && c > w;
}
export function masteredWordCount(save, stage) {
  const lessons = save && save.lessons && typeof save.lessons === 'object' ? save.lessons : {};
  const stages = stage ? [stage] : Object.keys(lessons);
  const seen = new Set();
  for (const st of stages) {
    const ms = lessons[st] && lessons[st].mastery && typeof lessons[st].mastery === 'object' ? lessons[st].mastery : {};
    for (const id of Object.keys(ms)) if (isMasteredRec(ms[id])) seen.add(id);
  }
  return seen.size;
}
// P19-3：标题页「覚えた単語 / 覚えた文法」按新学习系统算（用户 12-16）——
//   単語 = 课程教过的（lessons[*].taught 全集）∪ 掌握的（mastery c ≥ 2 且 c > w，同 isMasteredRec），去重；
//   文法 = 得证奖励拿到的语法卡（grammarOwned，P4-7 起语法只从这里来）。旧字段 learned.words / learned.grammar 不计（旧学习中心口径）
export function learnedStatsOf(save) {
  const s = save && typeof save === 'object' ? save : {};
  const words = new Set(taughtWordIds(normalizeLessons(s.lessons)));
  const lessons = s.lessons && typeof s.lessons === 'object' && !Array.isArray(s.lessons) ? s.lessons : {};
  for (const st of Object.keys(lessons)) {
    const ms = lessons[st] && lessons[st].mastery && typeof lessons[st].mastery === 'object' ? lessons[st].mastery : {};
    for (const id of Object.keys(ms)) if (isMasteredRec(ms[id])) words.add(id);
  }
  const grammar = new Set((Array.isArray(s.grammarOwned) ? s.grammarOwned : []).filter(function (g) { return typeof g === 'string' && g; }));
  return { words: words.size, grammar: grammar.size, wordIds: Array.from(words), grammarIds: Array.from(grammar) };
}
// 出村要几印：本图出口 require.stamps 的最大值（数据驱动，L1 = 15）；本图没有 → 0
export function villageExitNeed(sub) {
  let need = 0;
  for (const e of (sub && Array.isArray(sub.exits) ? sub.exits : [])) {
    const n = e && e.require ? Math.trunc(Number(e.require.stamps)) || 0 : 0;
    if (n > need) need = n;
  }
  return need;
}

// 词攻击伤害：按音节数取 atkBase + 词库加成
export function atkBaseOf(syllCount, sub) {
  const cfg = progressionOf(sub);
  const b = cfg.atkBase;
  const n = Math.max(1, Math.trunc(Number(syllCount) || 1));
  const key = n >= 4 ? 3 : n >= 3 ? 2 : 1;
  return Number(b[key]) || Number(b[String(key)]) || 0;
}

export function wordAttackDamage(save, syllCount, sub) {
  return atkBaseOf(syllCount, sub) + libraryBonus(save);   // P5-2 P2-4：不再手抄词库加成公式，与拼词战同源
}

export function monsterHpByLevel(save, sub) {
  const cfg = progressionOf(sub);
  const lv = heroLevel(save, sub);
  return Math.round(cfg.monsterHpBase * (1 + (lv - 1) * cfg.monsterHpPerLv));
}

export function dropKanaCount(save, sub) {
  const cfg = progressionOf(sub);
  const lv = heroLevel(save, sub);
  return 1 + Math.floor((lv - 1) / Math.max(1, cfg.dropKanaPerLv));
}

export function inVillage(sub, pos) {
  const v = sub && sub.village;
  if (!v || !pos) return false;
  return pos.x >= v.x0 && pos.x <= v.x1 && pos.y >= v.y0 && pos.y <= v.y1;
}



// ---------- 学习中心（P18a） ----------
export function learnedOf(save) {
  const s = ecoSave(save);
  const l = s.learned || {};
  return {
    words: Array.isArray(l.words) ? l.words.slice() : [],
    grammar: Array.isArray(l.grammar) ? l.grammar.slice() : []
  };
}

export function isLearned(save, kind, id) {
  const l = learnedOf(save);
  return (kind === 'grammar' ? l.grammar : l.words).indexOf(id) !== -1;
}

export function markLearned(save, kind, id) {
  const s = ecoSave(save);
  const l = learnedOf(s);
  if (kind === 'grammar') {
    if (l.grammar.indexOf(id) === -1) l.grammar.push(id);
  } else if (l.words.indexOf(id) === -1) l.words.push(id);
  s.learned = l;
  return { ok: true, reason: 'learned', save: s };
}

export function unmarkLearned(save, kind, id) {
  const s = ecoSave(save);
  const l = learnedOf(s);
  if (kind === 'grammar') l.grammar = l.grammar.filter(function (x) { return x !== id; });
  else l.words = l.words.filter(function (x) { return x !== id; });
  s.learned = l;
  return { ok: true, reason: 'forgotten', save: s };
}

// 学习中心列表：全部 - 已学会
export function learnableWords(save, words) {
  const l = learnedOf(save);
  return (Array.isArray(words) ? words : []).filter(function (w) { return l.words.indexOf(w.id) === -1; });
}

export function learnableGrammar(save, points) {
  const l = learnedOf(save);
  return (Array.isArray(points) ? points : []).filter(function (g) { return l.grammar.indexOf(g.id) === -1; });
}

export function learnedWords(save, words) {
  const l = learnedOf(save);
  const byId = new Map((Array.isArray(words) ? words : []).map(function (w) { return [w.id, w]; }));
  return l.words.map(function (id) { return byId.get(id); }).filter(Boolean);
}

export function learnedGrammar(save, points) {
  const l = learnedOf(save);
  const byId = new Map((Array.isArray(points) ? points : []).map(function (g) { return [g.id, g]; }));
  return l.grammar.map(function (id) { return byId.get(id); }).filter(Boolean);
}

export function learnProgress(save, total, kind) {
  const l = learnedOf(save);
  const n = kind === 'grammar' ? l.grammar.length : l.words.length;
  return { learned: n, total: Math.max(0, Number(total) || 0) };
}

// 練習：答错 → 回炉；答对 → 计数
export function practiceResult(save, state, correct, kind, id) {
  let s = ecoSave(save);
  const st = state || { right: 0, wrong: 0 };
  if (correct) {
    st.right = (Number(st.right) || 0) + 1;
    return { ok: true, save: s, state: st, forgotten: false };
  }
  st.wrong = (Number(st.wrong) || 0) + 1;
  const r = unmarkLearned(s, kind, id);
  return { ok: true, save: r.save, state: st, forgotten: true, reason: 'わすれた！ 学習センターに もどった' };
}


// ---------- 小屋回血 + 安全区（P19a） ----------
export function hutsOf(sub) {
  const list = sub && Array.isArray(sub.huts) ? sub.huts : [];
  return list.filter(function (h) {
    return h && h.id && h.door && typeof h.door.x === 'number';
  }).map(function (h) {
    return { id: h.id, at: h.at || null, door: { x: h.door.x, y: h.door.y }, heal: typeof h.heal === 'number' ? h.heal : 30,
      name: typeof h.name === 'string' ? h.name : '', role: typeof h.role === 'string' ? h.role : '',   // P11-5：认医疗屋要用
      sprite: typeof h.sprite === 'string' ? h.sprite : '', full: h.full === true };   // P16-1 full = 回满（室内医者旁）；12-14 裁决 3：有 sprite 的小屋（hut3 医療屋 = shop-scribe）门口画铺子立绘
  });
}

// 玩家在门的相邻格（或门本身）→ 返回该小屋
// P11-5：本图的医疗屋（战死复活点）。认法按优先级：
//   ① 数据标了 role:'infirmary'（请甜心在 build_map.py 给 hut3 加上，之后以数据为准）
//   ② 名字是「医療屋 / 医疗屋」（甜心改 hut3 名字后命中）
//   ③ 2026-12-14 用户拍板的默认：L1 = hut3（黑市右侧 (18,44) 那间）—— 数据还没改时的兜底
//   ④ 名字带「医」（老数据里的「医務室」，给别的图用）
//   都没有 → null（applyDeath 回 spawn）
export const INFIRMARY_DEFAULT = { L1: 'hut3' };
export function infirmaryOf(sub) {
  const list = hutsOf(sub);
  const by = function (f) { return list.filter(f)[0] || null; };
  const def = sub && sub.id ? INFIRMARY_DEFAULT[sub.id] : null;
  return by(function (h) { return h.role === 'infirmary'; }) ||
    by(function (h) { return /医療屋|医疗屋/.test(h.name); }) ||
    (def ? by(function (h) { return h.id === def; }) : null) ||
    by(function (h) { return /医/.test(h.name); });
}
// 医疗屋门口站哪一格：门的正下方优先（门朝下开），再左 / 右 / 上，最后门格本身；都不可走 → null
export function hutStandCell(sub, hut) {
  if (!hut || !hut.door) return null;
  const d = hut.door;
  const map = sub && sub.map ? sub.map : null;
  const cand = [[0, 1], [-1, 1], [1, 1], [-1, 0], [1, 0], [0, -1], [0, 0]];
  for (const c of cand) {
    const x = d.x + c[0], y = d.y + c[1];
    if (!map) return { x: d.x, y: d.y + 1 };
    let ok = false;
    try { ok = isWalkable(map, x, y); } catch (e) { ok = false; }
    if (ok) return { x: x, y: y };
  }
  return null;
}
export function hutAt(sub, pos) {
  if (!pos) return null;
  for (const h of hutsOf(sub)) {
    const d = Math.abs(h.door.x - pos.x) + Math.abs(h.door.y - pos.y);
    if (d <= 1) return h;
  }
  return null;
}

// 小屋附近（半径 2）→ 安全，不遇敌
export function nearHut(sub, pos, radius) {
  if (!pos) return false;
  const r = typeof radius === 'number' ? radius : 2;
  for (const h of hutsOf(sub)) {
    const d = Math.abs(h.door.x - pos.x) + Math.abs(h.door.y - pos.y);
    if (d <= r) return true;
  }
  return false;
}

// P16-1：医疗屋（role:'infirmary' / 名字「医療屋」/ 室内医者旁的 full:true）休息 = 回满；普通小屋按 heal 数值
export function hutHealsFull(hut) {
  return !!hut && (hut.role === 'infirmary' || hut.full === true || /医療屋|医疗屋/.test(hut.name || ''));
}
export function restAtHut(save, hut, hpMax) {
  const s = ecoSave(save);
  const cap = typeof hpMax === 'number' && hpMax > 0 ? hpMax : 100;
  const cur = typeof s.hp === 'number' ? s.hp : cap;
  if (cur >= cap) return { ok: false, reason: 'HP は まんたん だ', save: s, healed: 0 };
  const full = hutHealsFull(hut);
  const heal = (hut && typeof hut.heal === 'number') ? hut.heal : 30;
  const next = full ? cap : Math.min(cap, cur + heal);   // 原来医疗屋也是 cur + heal（hut3 heal:60 > 上限 30，提示「+60」离谱）
  s.hp = next;
  return { ok: true, reason: '', save: s, healed: next - cur, full: full };
}
// P16.5-2：医疗屋（hutHealsFull）不再能「休む」回血 —— 回血只靠道具屋；战死复活（applyDeath → 医疗屋门口回满）不受影响。restAtHut 本身保持纯算式
export function hutRestable(hut) {
  return !!hut && !hutHealsFull(hut);
}


// ---------- NPC 奖励（P20a） ----------
export function npcRewardedOf(save) {
  const s = ecoSave(save);
  return Array.isArray(s.npcRewarded) ? s.npcRewarded.slice() : [];
}

export function hasNpcReward(save, npcId) {
  return npcRewardedOf(save).indexOf(npcId) !== -1;
}

// 对话完给一次奖励：かな 1~2 + 5 币
export function grantNpcReward(save, npcId, rng, level) {
  const s = ecoSave(save);
  const rand = rng || Math.random;
  if (!npcId) return { ok: false, reason: 'no-npc', save: s };
  if (hasNpcReward(s, npcId)) return { ok: false, reason: 'already', save: s };
  const list = npcRewardedOf(s);
  list.push(npcId);
  s.npcRewarded = list;
  const lv = Math.max(1, Math.floor(Number(level) || 1));
  const many = Math.min(2, dropKanaCount(lv, null) > 1 ? 2 : (rand() < 0.5 ? 2 : 1));
  const got = [];
  for (let i = 0; i < many; i += 1) {
    const r = pickWeightedKana(s, rand);
    got.push(r.ch);
    s.kana = Object.assign({}, r.save.kana, { [r.ch]: (Number(s.kana[r.ch]) || 0) + 1 });
    s.kanaDropped = r.save.kanaDropped;
  }
  s.coins = (Number(s.coins) || 0) + 5;
  return { ok: true, reason: 'rewarded', save: s, kana: got, coins: 5 };
}


// ---------- 解锁阶梯（P21a） ----------
export const UNLOCK_KEYS = ['sentence', 'conjugation', 'compound', 'tense', 'volition', 'conditional'];
export const UNLOCK_BY_BOSS = { boss1: 'sentence', boss2: 'conjugation', boss3: 'compound',
  boss4: 'tense', boss5: 'volition', boss6: 'conditional' };

export function unlockedOf(save) {
  const s = ecoSave(save);
  const u = s.unlocked || {};
  const out = {};
  for (const k of UNLOCK_KEYS) out[k] = !!u[k];
  return out;
}

export function isUnlocked(save, key) {
  return !!unlockedOf(save)[key];
}

export function applyBossUnlock(save, bossId) {
  const next = ecoSave(save);
  const key = UNLOCK_BY_BOSS[bossId];
  if (!key) return { ok: false, save: next, key: null };
  if (next.unlocked[key]) return { ok: false, save: next, key: key };
  next.unlocked = Object.assign({}, unlockedOf(next), { [key]: true });
  return { ok: true, save: next, key: key };
}

// 组句判定：2 张（主+助）= 15 点；3 张（主+助+谓）= 20 点
export function judgeSentence(cards, semantics) {
  const list = Array.isArray(cards) ? cards.filter(Boolean) : [];
  const sem = semantics || {};
  const parts = sem.particles || {};
  const verbs = sem.verbs || {};
  const part = list.filter(function (c) { return c.kind === 'grammar'; })[0] || null;
  const words = list.filter(function (c) { return c.kind === 'word'; });
  if (!part) return { ok: false, damage: 0, reason: '助詞が ない', text: '' };
  const pdef = parts[part.id] || { jp: part.pattern, need: part.need || null };
  const main = words[0] || null;
  const pred = words[1] || null;
  if (!main) return { ok: false, damage: 0, reason: '名詞が ない', text: '' };
  const cat = main.sem || 'thing';
  if (list.length === 2) {
    // 短语：名词 + 助词
    if (pdef.need === 'place' && cat !== 'place') {
      return { ok: false, damage: 0, reason: '「' + (main.word || '') + '」は' + pdef.jp + 'の 対象にならない', text: '' };
    }
    if (pdef.need === 'transitive') {
      return { ok: false, damage: 0, reason: pdef.jp + 'は 他動詞が 必要です', text: '' };
    }
    return { ok: true, damage: 15, reason: '', text: (main.word || '') + pdef.jp, type: '短语' };
  }
  if (list.length === 3) {
    if (!pred) return { ok: false, damage: 0, reason: '動詞が ない', text: '' };
    const isT = (pred.pos || []).indexOf('vt') !== -1;
    if (pdef.need === 'transitive' && !isT) {
      return { ok: false, damage: 0, reason: pdef.jp + 'は 他動詞が 必要です', text: '' };
    }
    if (pdef.need === 'place' && cat !== 'place') {
      return { ok: false, damage: 0, reason: pdef.jp + 'は 場所の 名詞が 必要です', text: '' };
    }
    const allowed = verbs[pred.word || ''];
    if (allowed && allowed.length && allowed.indexOf(cat) === -1) {
      return { ok: false, damage: 0,
        reason: '「' + (main.word || '') + '」は「' + (pred.word || '') + '」の 対象にならない', text: '' };
    }
    return { ok: true, damage: 20, reason: '',
      text: (main.word || '') + pdef.jp + (pred.word || ''), type: '句' };
  }
  return { ok: false, damage: 0, reason: 'カードの 枚数が 違う', text: '' };
}


// ---------- Boss 三阶段（P22a） ----------
export const BOSS_HP_BASE = 150;
export const BOSS_HP_STEP = 50;
export const SHIELD_LAYERS = 3;
export const SHIELD_SECONDS = 10;
export const PHASE_HEAL = 1.2;
export const PHASE3_ATK = 1.5;

export function bossHpOf(index) {
  const i = Math.max(1, Math.floor(Number(index) || 1));
  return BOSS_HP_BASE + BOSS_HP_STEP * i;      // boss1=200 … boss7=500
}

// P5-1：音量设置（save.settings.bgm / sfx，0~1；没存过 = 默认 0.5 / 0.7）
export const AUDIO_VOLUME_DEFAULT = Object.freeze({ bgm: 0.5, sfx: 0.7 });
export function audioVolumes(save) {
  const st = (save && save.settings && typeof save.settings === 'object') ? save.settings : {};
  const pick = function (k) {
    const v = Number(st[k]);
    return st[k] !== undefined && st[k] !== null && st[k] !== '' && Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : AUDIO_VOLUME_DEFAULT[k];
  };
  return { bgm: pick('bgm'), sfx: pick('sfx') };
}
// 返回新存档（不改原对象）；kind 只认 'bgm' / 'sfx'，值夹到 0~1
export function setAudioVolume(save, kind, value) {
  if (kind !== 'bgm' && kind !== 'sfx') return save;
  const v = Number(value);
  if (!Number.isFinite(v)) return save;
  const s = save || {};
  const settings = Object.assign({}, s.settings || {});
  settings[kind] = Math.max(0, Math.min(1, v));
  return Object.assign({}, s, { settings: settings });
}

// P22-4：对话打字机开关（save.settings.typewriter；没存过 = 开）。音效开关 = sfx 音量 0 / 默认值（audioVolumes 那一套）
export function typewriterOn(save) {
  const st = save && save.settings && typeof save.settings === 'object' ? save.settings : {};
  return st.typewriter !== false;
}
export function setTypewriter(save, on) {
  const s = save || {};
  return Object.assign({}, s, { settings: Object.assign({}, s.settings || {}, { typewriter: !!on }) });
}
export function sfxOn(save) { return audioVolumes(save).sfx > 0; }
export function setSfxOn(save, on) { return setAudioVolume(save, 'sfx', on ? AUDIO_VOLUME_DEFAULT.sfx : 0); }

// P5-1：开场动画；P5-2 C1：只在「新游戏」播，读档一律不播（不论 seenIntro）。看完 / 跳过仍记 seenIntro（留作记录）
export function introNeeded(save, o) { return !!(o && o.isNew === true); }
export function markIntroSeen(save) { return Object.assign({}, save || {}, { seenIntro: true }); }

export function timerOn(save) {
  const s = ecoSave(save);
  const st = s.settings || {};
  return st.timer !== false;
}

// 破盾题：从 candidates（{id,word,reading}）里出 1 题 + 3 个干扰项
export function buildShieldQuestion(candidates, rng, opts) {
  const rand = rng || Math.random;
  const pool = (Array.isArray(candidates) ? candidates : []).filter(function (c) {
    return c && c.word && c.reading;
  });
  if (!pool.length) return null;
  const o = opts || {};
  const pickIdx = Math.min(pool.length - 1, Math.floor(Math.min(0.999999, Math.max(0, rand())) * pool.length));
  const answer = pool[pickIdx];
  const wantLen = answer.reading.length;
  // 同音词去重 + 长度接近优先
  const seen = new Set([answer.reading]);
  const same = [];
  const near = [];
  const far = [];
  for (const c of pool) {
    if (c.id === answer.id) continue;
    if (seen.has(c.reading)) continue;
    seen.add(c.reading);
    const d = Math.abs(c.reading.length - wantLen);
    if (d <= 1) near.push(c); else far.push(c);
  }
  const pickFrom = (arr, n) => {
    const out = [];
    const bag = arr.slice();
    for (let i = 0; i < n && bag.length; i += 1) {
      const k = Math.min(bag.length - 1, Math.floor(Math.min(0.999999, Math.max(0, rand())) * bag.length));
      out.push(bag.splice(k, 1)[0]);
    }
    return out;
  };
  const distract = pickFrom(near, 3);
  if (distract.length < 3) distract.push.apply(distract, pickFrom(far, 3 - distract.length));
  const options = [{ reading: answer.reading, word: answer.word }].concat(
    distract.map(function (c) { return { reading: c.reading, word: c.word }; })
  );
  // 打乱（answer 位置随 rng）
  for (let i = options.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.min(0.999999, Math.max(0, rand())) * (i + 1));
    const t = options[i]; options[i] = options[j]; options[j] = t;
  }
  return {
    answer: answer.reading,
    word: answer.word,
    options: options.map(function (x) { return x.reading; }),
    count: o.count || options.length
  };
}

// Phase 1 判定
export const SHIELD_ROUNDS = 3;      // P23a：共 3 轮，每轮 3 题

export function shieldInit(round) {
  return { left: SHIELD_LAYERS, correct: 0, round: Math.max(1, Math.floor(Number(round) || 1)), question: null, timer: true };
}

// 每轮的输出下限：HP 必须降到 H*2/3 → H*1/3 → 0
export function roundFloor(battle) {
  const max = battle && (battle.monsterMaxHp || battle.monsterHp) || 0;
  const round = (battle && battle.shield && battle.shield.round) || 1;
  if (round >= 3) return 0;
  if (round === 2) return Math.round(max / 3);
  return Math.round((max * 2) / 3);
}

// 破盾题判定：答对累计 +1（不清零），答错/超时只掉血
export function shieldAnswer(battle, chosen, opts) {
  if (!battle || !battle.shield) return { ok: false, reason: 'no-shield' };
  const q = battle.shield.question;
  if (!q) return { ok: false, reason: 'no-question' };
  const timeout = !!(opts && opts.timeout);
  const correct = !timeout && chosen === q.answer;
  const sh = battle.shield;
  if (correct) {
    sh.correct = (Number(sh.correct) || 0) + 1;
    sh.left = Math.max(0, SHIELD_LAYERS - sh.correct);
    return { ok: true, reason: '', left: sh.left, correct: sh.correct,
      phaseDone: sh.correct >= SHIELD_LAYERS };
  }
  return { ok: false, reason: timeout ? 'タイムアップ' : 'ちがう 読み方',
    left: sh.left, correct: sh.correct };
}

// 输出阶段是否该进入下一轮（血量跨过阈值）
export function advanceRound(battle) {
  if (!battle || !battle.shield) return { advanced: false };
  const sh = battle.shield;
  if (battle.monsterHp > roundFloor(battle)) return { advanced: false };
  if (sh.round >= SHIELD_ROUNDS) return { advanced: false, final: true };
  sh.round += 1;
  sh.correct = 0;
  sh.left = SHIELD_LAYERS;
  sh.question = null;
  battle.phase = 1;
  return { advanced: true, round: sh.round, floor: roundFloor(battle) };
}

// 阶段切换回血
export function healPhase(battle) {
  if (!battle) return 0;
  const max = battle.monsterMaxHp || battle.monsterHp || 0;
  const cur = battle.monsterHp || 0;
  const next = Math.min(max, Math.round(cur * PHASE_HEAL));
  battle.monsterHp = next;
  return next - cur;
}

export function phase3Attack(battle, raw) {
  return battle && battle.phase === 3 ? Math.round(raw * PHASE3_ATK * 10) / 10 : raw;
}


// ---------- 句型模板（P24a） ----------
export const POS_GROUP_LABEL = {
  N: '名词', PN: '指示词', NUM: '数字', VT: '他动词', VI: '自动词',
  V: '动词', AI: '形容词', AN: 'な形容词', ADV: '副词'
};

export function templatesOf(data) {
  return (data && Array.isArray(data.templates)) ? data.templates : [];
}

// 可用模板 = save.grammarOwned ∩ templates[].grammarId
export function templatesForSave(data, save) {
  const s = save || {};
  const owned = Array.isArray(s.grammarOwned) ? s.grammarOwned : [];
  return templatesOf(data).filter(function (t) {
    return t && t.grammarId && owned.indexOf(t.grammarId) !== -1;
  });
}

// 词卡能否放入槽位：pos 数组有交集
export function canPlace(card, slot) {
  if (!card || !slot || !Array.isArray(slot.pos)) return false;
  const pos = Array.isArray(card.pos) ? card.pos : [];
  for (const p of slot.pos) if (pos.indexOf(p) !== -1) return true;
  return false;
}

export function slotLabel(slot) {
  if (!slot) return '—';
  return POS_GROUP_LABEL[slot.posGroup] || slot.posGroup || '—';
}

export function slotsOf(tpl) {
  if (!tpl || !Array.isArray(tpl.slots)) return [];
  return tpl.slots.slice().sort(function (a, b) { return (a.index || 0) - (b.index || 0); });
}

// 组句：cards 与 slots 一一对应
export function composeFromTemplate(tpl, cards) {
  if (!tpl) return { ok: false, reason: 'テンプレートが ない', sentence: '', damage: 0 };
  const slots = slotsOf(tpl);
  const list = Array.isArray(cards) ? cards : [];
  if (list.length !== slots.length || list.some(function (c) { return !c; })) {
    return { ok: false, reason: 'スロットが 埋まっていない', sentence: '', damage: 0 };
  }
  for (let i = 0; i < slots.length; i += 1) {
    if (!canPlace(list[i], slots[i])) {
      return { ok: false, reason: '「' + (list[i].word || '') + '」は ' + slotLabel(slots[i]) + ' では ない', sentence: '', damage: 0 };
    }
  }
  let sentence = String(tpl.pattern || '');
  for (let i = 0; i < list.length; i += 1) {
    sentence = sentence.split('{' + i + '}').join(list[i].word || '');
  }
  return { ok: true, reason: '', sentence: sentence, zh: tpl.zh || '', damage: Number(tpl.damage) || 20 };
}

// ---------- 存档（纯序列化；localStorage 在 save.js） ----------
export function defaultSave(levelId, subId, spawn, coins) {
  return {
    v: SAVE_VERSION,
    levelId: levelId || 'n5',
    subId: subId || '1-1',
    x: spawn ? spawn.x : 0,
    y: spawn ? spawn.y : 0,
    dir: (spawn && spawn.dir) || 'down',
    coins: typeof coins === 'number' ? coins : 0,
    hp: null,          // null = 用 battle.player.hp 初始化
    defeated: [],      // '1-1:slime' 形式
    words: [],         // 武器库：答对拿到的小怪词 id（去重、保序）
    bossesBeaten: [],  // 已击败 boss id
    kills: 0,          // 累计击败小怪数（Boss 门槛）
    kana: { '\u3042': 2, '\u304a': 1, '\u304b': 1, '\u3044': 1, '\u306c': 1, '\u306d': 1, '\u3053': 1, '\u307b': 1, '\u3093': 1 },  // 开局赠送：可拼 あお/あか/いぬ/ねこ/ほん
    blueprints: [],    // 已买未拼的词图 id
    wordsOwned: [],    // 已拼成、可出售的词 id
    grammarOwned: [],  // 已买语法卡 id
    stepsSinceBattle: 0, // 距上次战斗走了多少步（遇敌冷却）
    playedScenes: []   // 已自动播放过的剧情场景 id
  };
}

export function normalizeSave(raw0) {
  const base = defaultSave();
  if (!raw0 || typeof raw0 !== 'object' || Array.isArray(raw0)) return base;
  const raw = migrateTaught(raw0);
  const num = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? Math.trunc(v) : d);
  // P11-4：打赢过的守节小怪 id（空就不写进存档，老档 / 新档形状不变）
  const stampBeaten = Array.isArray(raw.stampBeaten) ? Array.from(new Set(raw.stampBeaten.filter(function (t) { return typeof t === 'string' && t; }))) : [];
  // P23-2：遇到过的小怪立绘 id（monsterId，如 'm05'）—— 遇敌去重用；空就不写进存档（老档没有 = []）
  const seenArt = seenArtOf(raw);
  const items = itemBagOf(raw);   // P11-7：背包道具 { id: 个数 }（空就不写进存档）
  const clues = normalizeClues(raw.clues);   // P12-8：听过的方位线索 / 见过的先生（空就不写进存档）
  return {
    ...(stampBeaten.length ? { stampBeaten: stampBeaten } : {}),
    ...(seenArt.length ? { seenArt: seenArt } : {}),
    ...(Object.keys(items).length ? { items: items } : {}),
    ...(clues ? { clues: clues } : {}),
    ...(cycleSaveHas(raw.cycle) ? { cycle: normalizeCycle(raw.cycle) } : {}),   // P13-4：周目记录（没通关过就不写字段）
    ...(shelfHas(raw.cardShelf) ? { cardShelf: normalizeShelf(raw.cardShelf) } : {}),   // P14-4：黑市货架（没开过店就不写字段）
    ...(armorHas(raw.armor) ? { armor: normalizeArmor(raw.armor) } : {}),   // P15 五节：防具 { head|body|legs|hand: 等级 }（没掉过就不写字段）
    v: SAVE_VERSION,
    levelId: typeof raw.levelId === 'string' ? raw.levelId : base.levelId,
    subId: typeof raw.subId === 'string' ? raw.subId : base.subId,
    x: num(raw.x, base.x),
    y: num(raw.y, base.y),
    dir: ['down', 'up', 'left', 'right'].includes(raw.dir) ? raw.dir : 'down',
    coins: Math.max(0, num(raw.coins, base.coins)),
    hp: typeof raw.hp === 'number' && Number.isFinite(raw.hp) ? Math.max(0, Math.trunc(raw.hp)) : null,
    defeated: Array.isArray(raw.defeated)
      ? Array.from(new Set(raw.defeated.filter(function (t) { return typeof t === 'string' && t; })))
      : [],
    words: Array.isArray(raw.words)
      ? Array.from(new Set(raw.words.filter(function (t) { return typeof t === 'string' && t; })))
      : [],
    bossesBeaten: Array.isArray(raw.bossesBeaten)
      ? Array.from(new Set(raw.bossesBeaten.filter(function (t) { return typeof t === 'string' && t; })))
      : [],
    kills: Math.max(0, num(raw.kills, 0)),
    kana: (raw.kana && typeof raw.kana === 'object' && !Array.isArray(raw.kana))
      ? Object.keys(raw.kana).reduce(function (acc, k) {
        const v = Math.max(0, Math.trunc(num(raw.kana[k], 0)));
        if (v > 0) acc[k] = v;
        return acc;
      }, {})
      : {},
    blueprints: Array.isArray(raw.blueprints) ? Array.from(new Set(raw.blueprints.filter(function (x) { return typeof x === 'string' && x; }))) : [],
    wordsOwned: Array.isArray(raw.wordsOwned) ? Array.from(new Set(raw.wordsOwned.filter(function (x) { return typeof x === 'string' && x; }))) : [],
    grammarOwned: Array.isArray(raw.grammarOwned) ? Array.from(new Set(raw.grammarOwned.filter(function (x) { return typeof x === 'string' && x; }))) : [],
    wordDurability: (function () {
      const src = (raw.wordDurability && typeof raw.wordDurability === 'object' && !Array.isArray(raw.wordDurability))
        ? raw.wordDurability : {};
      const out = {};
      const words = Array.isArray(raw.words) ? raw.words : [];
      for (const id of words) {
        const v = Object.prototype.hasOwnProperty.call(src, id) ? num(src[id], 3) : 3;
        out[id] = Math.max(0, Math.min(3, v));
      }
      return out;
    })(),
    battleUsed: {},
    settings: (function () {
      const src = (raw.settings && typeof raw.settings === 'object' && !Array.isArray(raw.settings)) ? raw.settings : {};
      const out = { timer: src.timer !== false };
      if (src.durability === true) out.durability = true;   // P4-3：耐久模块开关，默认关（缺省不写字段）
      if (src.memoryFlip === false) out.memoryFlip = false; // P4-3b：记忆翻面开关，默认开（只有关掉才写字段）
      if (src.shipHome === true) out.shipHome = true;       // P4-4c：飞船回血存档模块开关，默认关（缺省不写字段）
      // P10-4：界面语言 ja / zh / en（缺省 = 'ja'，不写字段）；English 时中文副行可关（zhSub:false 才写）
      if (src.lang === 'zh' || src.lang === 'en') out.lang = src.lang;
      if (src.zhSub === false) out.zhSub = false;
      // P5-1：音量（0~1）。只有存过才写字段 —— 缺省读的时候补默认 bgm 0.5 / sfx 0.7（audioVolumes）
      for (const k of ['bgm', 'sfx']) {
        const v = Number(src[k]);
        if (src[k] !== undefined && src[k] !== null && src[k] !== '' && Number.isFinite(v)) out[k] = Math.max(0, Math.min(1, v));
      }
      return out;
    })(),
    unlocked: (function () {
      const src = (raw.unlocked && typeof raw.unlocked === 'object' && !Array.isArray(raw.unlocked)) ? raw.unlocked : {};
      const out = {};
      for (const k of UNLOCK_KEYS) out[k] = !!src[k];
      const beaten = Array.isArray(raw.bossesBeaten) ? raw.bossesBeaten : [];
      for (const bid of beaten) {
        const key = UNLOCK_BY_BOSS[bid];
        if (key) out[key] = true;      // P21a：旧档兼容
      }
      return out;
    })(),
    npcRewarded: Array.isArray(raw.npcRewarded) ? Array.from(new Set(raw.npcRewarded.filter(function (x) { return typeof x === 'string' && x; }))) : [],
    learned: (function () {
      const src = (raw.learned && typeof raw.learned === 'object' && !Array.isArray(raw.learned)) ? raw.learned : {};
      const w = Array.isArray(src.words) ? src.words.filter(function (x) { return typeof x === 'string' && x; }) : [];
      const g = Array.isArray(src.grammar) ? src.grammar.filter(function (x) { return typeof x === 'string' && x; }) : [];
      return { words: Array.from(new Set(w)), grammar: Array.from(new Set(g)) };
    })(),
    keys: Array.isArray(raw.keys) ? Array.from(new Set(raw.keys.filter(function (x) { return typeof x === 'string' && x; }))) : [],
    kanaDropped: (function () {
      const src = (raw.kanaDropped && typeof raw.kanaDropped === 'object' && !Array.isArray(raw.kanaDropped))
        ? raw.kanaDropped : {};
      const out = {};
      for (const k of Object.keys(src)) {
        const v = Math.max(0, num(src[k], 0));
        if (v > 0) out[k] = v;
      }
      return out;
    })(),
    wordReviewCount: (function () {
      const src = (raw.wordReviewCount && typeof raw.wordReviewCount === 'object' && !Array.isArray(raw.wordReviewCount))
        ? raw.wordReviewCount : {};
      const out = {};
      for (const id of (Array.isArray(raw.words) ? raw.words : [])) {
        const v = Object.prototype.hasOwnProperty.call(src, id) ? num(src[id], 0) : 0;
        out[id] = Math.max(0, Math.min(3, v));
      }
      return out;
    })(),
    stepsSinceBattle: Math.max(0, num(raw.stepsSinceBattle, 0)),
    ...(raw.seenSpellTutorial === true ? { seenSpellTutorial: true } : {}),
    ...(raw.seenIntro === true ? { seenIntro: true } : {}),                   // P5-1：开场动画看过（缺省不写字段）   // P4-3b：首次拼词战教学已看过（缺省不写字段）
    // P4-6：小怪卡收集 —— 有进度才写 cards（旧档 / 新档形状不变；读的时候一律经 cardSaveOf 补默认 { owned: [], seen: [] }）
    ...(cardSaveHas(raw.cards) ? { cards: normalizeCardSave(raw.cards) } : {}),
    ...(normalizeLessons(raw.lessons) ? { lessons: normalizeLessons(raw.lessons) } : {}),
    ...(typeof raw.weapon === 'string' && raw.weapon ? { weapon: raw.weapon } : {}),
    ...(Array.isArray(raw.weaponsBroken) && raw.weaponsBroken.some(function (t) { return typeof t === 'string' && t; })
      ? { weaponsBroken: Array.from(new Set(raw.weaponsBroken.filter(function (t) { return typeof t === 'string' && t; }))) } : {}),   // P43-B：碎掉的武器 id（没有就不写字段）   // P7：当前装备的武器 id（没有就不写字段；有没有拿到看 lessons.tokens）   // P4-4e：三段课程进度（没有就不写字段）
    playedScenes: Array.isArray(raw.playedScenes)
      ? Array.from(new Set(raw.playedScenes.filter(function (t) { return typeof t === 'string' && t; })))
      : []
  };
}

// P9-1 老档迁移：lessons[*].taught[*] 全集合并进 words 与 learned.words（幂等、只加不删；不改入参）
function migrateTaught(raw) {
  const ids = taughtWordIds(normalizeLessons(raw.lessons));
  if (!ids.length) return raw;
  const words = Array.isArray(raw.words) ? raw.words.slice() : [];
  const l = raw.learned && typeof raw.learned === 'object' && !Array.isArray(raw.learned) ? raw.learned : {};
  const lw = Array.isArray(l.words) ? l.words.slice() : [];
  for (const id of ids) {
    if (words.indexOf(id) === -1) words.push(id);
    if (lw.indexOf(id) === -1) lw.push(id);
  }
  return Object.assign({}, raw, { words: words, learned: Object.assign({}, l, { words: lw }) });
}

export function encodeSave(state) {
  return JSON.stringify(normalizeSave(state));
}

// 坏 JSON / 坏结构 → 回退默认值，绝不抛异常
export function decodeSave(text) {
  if (typeof text !== 'string' || !text.trim()) return defaultSave();
  try {
    const parsed = JSON.parse(text);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return defaultSave();
    return normalizeSave(parsed);
  } catch (err) {
    return defaultSave();
  }
}

/* ---------- 切图（场景切换）：纯逻辑，node 可测 ---------- */

/** 按 id 取小关 */
export function subById(level, subId) {
  const subs = (level && Array.isArray(level.subLevels)) ? level.subLevels : [];
  for (let i = 0; i < subs.length; i += 1) {
    if (subs[i] && subs[i].id === subId) return subs[i];
  }
  return null;
}

/** 该格是否有出口 */
export function exitAt(sub, x, y) {
  const list = (sub && Array.isArray(sub.exits)) ? sub.exits : [];
  for (let i = 0; i < list.length; i += 1) {
    const e = list[i];
    if (e && e.at && e.at.x === x && e.at.y === y) return e;
  }
  return null;
}

// P11-6：点到「门上挂着出口」的那栋建筑（对象矩形）任意一格 → 返回那个出口（黑市 / 学習所：点房子、点招牌都算点门）
//   只认运行时 sub.exits（黑市门 9,44→S1 是装配时从室内图补的，L1.json 里没有）；NPC 对象不算建筑
export function exitOfBuildingAt(sub, cell) {
  if (!sub || !cell) return null;
  const objs = Array.isArray(sub.objects) ? sub.objects : [];
  const exits = Array.isArray(sub.exits) ? sub.exits : [];
  for (const o of objs) {
    if (!o || String(o.type).indexOf('npc_') === 0) continue;
    const w = o.w || 1, h = o.h || 1;
    if (cell.x < o.x || cell.x >= o.x + w || cell.y < o.y || cell.y >= o.y + h) continue;
    for (const e of exits) if (e && e.at && e.at.x >= o.x && e.at.x < o.x + w && e.at.y >= o.y && e.at.y < o.y + h) return e;
  }
  return null;
}

/** 出口条件是否满足（P4-4 / X-04：只认钥匙 keys；旧的道具条件 require.item 已废止，不再拦）
 *  12-14 裁决：require.stamps（掌握词数）也真拦 —— 传了 sub 才查（按本图课程算掌握数；不传 = 旧调用，不变）
 *  P44：require.lessonDone（课程三层全学完）、require.key（钥匙 / 登山靴）也拦；拒绝句见 core.exitDenyOf */
export function canPassExit(exit, save, sub) {
  if (!exit) return false;
  const req = exit.require;
  if (!req) return true;
  const st = save || {};
  if (sub && !exitStampsOk(exit, st, sub)) return false;
  if (!exitBossOk(exit, st)) return false;            // P42-2：require.boss（'boss1' 或数组）→ 都打赢过才放行
  if (!exitLessonOk(exit, st)) return false;          // P44 §3：require.lessonDone（'L1'）→ 三层全学完（7 证齐）才放行
  if (req.key) {
    const keys = Array.isArray(st.keys) ? st.keys : [];
    if (keys.indexOf(req.key) === -1) return false;
  }
  return true;
}

/** 室内图？（不遇敌、无野外遭遇） */
export function isInterior(sub) {
  if (!sub) return false;
  if (sub.interior === true) return true;
  const id = String(sub.id || '');
  return id.charAt(0) === 'I';
}

// ===== P0-3：地图对象 NPC 的「靠近 → 对话」（mapdemo3d 伪3D 地图用；纯逻辑，渲染在页面里）=====
// 台词先放这里做占位；正式内容（39.3 教学闭环）出来后可迁到 levels/ 数据里。
export const NPC_TALK = {
  npc_shrine: {
    name: '大祭司',
    role: 'teacher',
    lines: [
      { jp: 'ようこそ、学習センターへ。', zh: '欢迎来到学习中心。' },
      { jp: 'わたしは ここの 先生です。', zh: '我是这里的老师。' },
      { who: 'hero', jp: '……ここは？ わたしは だれだ？', zh: '……这里是哪？我是谁？' },
      { jp: 'あなたは テイサン。ことばを なくした 騎士です。', zh: '你是程师父。一个失去了语言的骑士。' },
      { jp: 'ことばを わすれたら、いつでも ここへ 来てください。', zh: '忘了的词，随时回来找我复习。' }
    ]
  }
};

// 主角所在格（与 mapdemo3d 的 findExit 一致：四舍五入）到对象占地矩形的切比雪夫距离 ≤ reach → 可对话
// 只认 NPC_TALK 里登记过的类型；多个命中时取最近的
export function npcInReach(objects, hx, hy, reach) {
  const r = reach == null ? 1 : reach;
  const cx = Math.round(hx), cy = Math.round(hy);
  let best = null, bestD = Infinity;
  for (const o of objects || []) {
    if (!o || !NPC_TALK[o.type]) continue;
    const w = o.w || 1, h = o.h || 1;
    const dx = cx < o.x ? o.x - cx : (cx > o.x + w - 1 ? cx - (o.x + w - 1) : 0);
    const dy = cy < o.y ? o.y - cy : (cy > o.y + h - 1 ? cy - (o.y + h - 1) : 0);
    const d = Math.max(dx, dy);
    if (d <= r && d < bestD) { best = o; bestD = d; }
  }
  return best;
}

// 对话状态：{ open, type, line, lastNear }
export function newTalk() { return { open: false, type: null, line: 0, lastNear: null }; }

// 每帧调用：刚走进某 NPC 范围（上一帧不在）→ 自动开对话；离开范围 → 关闭并重新布防
export function talkUpdate(st, nearObj) {
  const t = nearObj ? nearObj.type : null;
  if (!t) { st.open = false; st.type = null; st.line = 0; st.lastNear = null; return st; }
  if (!st.open && st.lastNear !== t) { st.open = true; st.type = t; st.line = 0; }
  st.lastNear = t;
  return st;
}

// 按确认键：对话中 → 下一句（说完关闭）；未对话但在范围内 → 重新开始说
export function talkPress(st, nearObj) {
  if (st.open) {
    const n = NPC_TALK[st.type] ? NPC_TALK[st.type].lines.length : 0;
    st.line += 1;
    if (st.line >= n) { st.open = false; st.line = 0; }
    return st;
  }
  if (nearObj && NPC_TALK[nearObj.type]) { st.open = true; st.type = nearObj.type; st.line = 0; st.lastNear = nearObj.type; }
  return st;
}

export function talkCurrent(st) {
  if (!st.open || !NPC_TALK[st.type]) return null;
  const d = NPC_TALK[st.type];
  const line = d.lines[st.line];
  // P2：每句可写 who:'hero' 表示主角说；默认是该 NPC。speaker 用于取立绘（talk-portrait.js NPC_DIALOG）
  const hero = line.who === 'hero';
  return {
    name: hero ? HERO_TALK_NAME : d.name, role: hero ? 'hero' : d.role,
    speaker: hero ? 'hero' : st.type, npc: st.type,
    line: line, index: st.line, total: d.lines.length
  };
}
export const HERO_TALK_NAME = '主角';

// =====================================================================
// P3：小怪战「语言攻防」——拼词攻击（第 1 步）
// 决策见 docs：出题用 learned.words → 空则 save.words → 都空走旧点卡；HP ≈ 平均伤害×3.5
// =====================================================================
export const SPELL_TIME_MS = 12000;         // 拼词限时（P19-1 用户 12-16：8 → 12 秒）
export const SPELL_TIME_MOBILE_MS = 15000;  // 触屏放宽（P19-1：10 → 15 秒）
export const SPELL_HITS = 3;                // P5-2 P2-5：普通小怪 HP = 3 × 单次有效伤害（词池平均 kanaDamage，含词库加成）→ 恒定 3 次；精英 6 / 头目 8 随 P7

// P4-3b（P3-2 第四节）：首次进小怪拼词战的教学提示；菜单「遊び方」可重看
export const SPELL_TUTORIAL_TITLE = 'あそびかた';
export const SPELL_TUTORIAL_LINES = ['「青」的读音是 あお', '点下面的假名拼出来 → 攻击', '拼错不扣血，但小怪会还手'];
// P10-4：同三句在文案表里的 key（显示走 texts.json：日文主行 + 中文副行；上面的中文原句留作中文副行的对照）
export const SPELL_TUTORIAL_TITLE_KEY = 'howto.title';
export const SPELL_TUTORIAL_KEYS = ['howto.line1', 'howto.line2', 'howto.line3'];

// 片假名 → 平假名（ー 等非片假名字符原样保留）；拼词一律按平假名判定
export function toHiragana(str) {
  return String(str || '').replace(/[ァ-ヶ]/g, function (ch) {
    return String.fromCharCode(ch.charCodeAt(0) - 0x60);
  });
}

// 出题词池：{ source:'learned'|'words'|'none', words:[{id, word, reading(平假名), sylls, zh}] }
export function spellPool(save, wordsById) {
  const s = ecoSave(save);
  const map = wordsById instanceof Map ? wordsById : new Map();
  const learned = learnedOf(s).words;
  const owned = Array.isArray(s.words) ? s.words : [];
  function build(ids) {
    const seen = new Set();
    const out = [];
    for (const id of ids) {
      if (seen.has(id)) continue;
      seen.add(id);
      const w = map.get(id);
      if (!w || !w.reading) continue;
      const reading = toHiragana(w.reading);
      out.push({ id: w.id, word: w.word || reading, reading: reading, sylls: syllSplit(reading),
        zh: Array.isArray(w.meanings) ? w.meanings.join('、') : '',
        en: Array.isArray(w.en) && w.en.length ? String(w.en[0]) : '' });   // P12-3：英文副行时头顶出英文
    }
    return out;
  }
  const a = build(learned);
  if (a.length) return { source: 'learned', words: a };
  const b = build(owned);
  if (b.length) return { source: 'words', words: b };
  return { source: 'none', words: [] };
}

// 抽攻击目标：词池里随机一个，池子 ≥2 时不与上一题重复
// P12-3（12-14 用户：「小怪头上出现的是中文或英文，用户拼学过的日文对应词」）：拼词战的题面 = 副行语言的释义
//   副行 = 英文 → 英文（没有就中文）；否则 → 中文（没有就英文）。只取第一个义项（「、」前），
//   words.json 有几条释义写成「嫌い|讨厌的」→ 取「|」后面；残留假名一律换 ○，题面绝不漏答案；都没有 → 「？」
export const SPELL_CUE_MASK = '○';
export function spellCueOf(t) {
  if (!t) return '';
  const zh = String(t.zh || ''), en = String(t.en || '');
  const g = subLang() === 'en' ? (en || zh) : (zh || en);
  const one = g.split(/[、,;；]/)[0].split('|').pop().replace(/[\u3041-\u309f\u30a0-\u30ffｦ-ﾟ]/g, SPELL_CUE_MASK).trim();
  return one || '？';
}
export function spellCueLang() { return subLang() === 'en' ? 'en' : 'zh-Hans'; }

// P47 §3b（用户 12-26「现在抽的错词频率太高了」）：抽词优先级 没考过的 > 错的 > 对的 —— 取代 P41-3 B 的「35% 先抽错词」
//   候选 = 去掉上一题后的池子，分三组（mastery 口径同 spellMasteryIds：任一关 save.lessons[*].mastery）：
//     A 没考过 = 不在 pool.tested 里（tested = 考过的词：c + w > 0；pool.wrong 也算考过）
//     B 错的   = 在 pool.wrong 里（w > 0）
//     C 对的   = 考过、w === 0
//   A 非空 → 只在 A 里均匀；A 空 → B；B 空 → C。没有 tested / wrong（没有 mastery 数据）→ 全部算没考过 = 全池均匀（与原来同一串 rng 出同一串题）
//   原文常量 SPELL_WRONG_BIAS（0.35）不再参与抽词，只留导出（老档 / 老断言参考）
export const SPELL_WRONG_BIAS = 0.35;
export function pickSpellTarget(pool, rng, lastId) {
  const list = (pool && Array.isArray(pool.words)) ? pool.words : (Array.isArray(pool) ? pool : []);
  if (!list.length) return null;
  const rand = rng || Math.random;
  const cand = list.length > 1 ? list.filter(function (w) { return w.id !== lastId; }) : list;
  const wrong = pool && Array.isArray(pool.wrong) ? pool.wrong : [];
  const tested = (pool && Array.isArray(pool.tested) ? pool.tested : []).concat(wrong);
  const groupA = cand.filter(function (w) { return tested.indexOf(w.id) === -1; });
  const groupB = cand.filter(function (w) { return wrong.indexOf(w.id) !== -1; });
  const from = groupA.length ? groupA : groupB.length ? groupB : cand;
  return from[Math.min(from.length - 1, Math.floor(Math.max(0, Math.min(0.999999, rand())) * from.length))];
}
// P47 §3b：考过的词（c + w > 0）/ 错过的词（w > 0）—— 任一关 save.lessons[stage].mastery
export function spellMasteryIds(save) {
  const lessons = save && save.lessons && typeof save.lessons === 'object' ? save.lessons : {};
  const tested = [], wrong = [];
  for (const st of Object.keys(lessons)) {
    const m = lessons[st] && lessons[st].mastery && typeof lessons[st].mastery === 'object' ? lessons[st].mastery : {};
    for (const id of Object.keys(m)) {
      const c = Number(m[id] && m[id].c) || 0, w = Number(m[id] && m[id].w) || 0;
      if (c + w > 0 && tested.indexOf(id) === -1) tested.push(id);
      if (w > 0 && wrong.indexOf(id) === -1) wrong.push(id);
    }
  }
  return { tested: tested, wrong: wrong };
}
// 错过的词：任一关 save.lessons[stage].mastery[wid].w > 0（考试 / 训练 / 战斗答错记的）
export function spellWrongIds(save) {
  const lessons = save && save.lessons && typeof save.lessons === 'object' ? save.lessons : {};
  const out = [];
  for (const st of Object.keys(lessons)) {
    const m = lessons[st] && lessons[st].mastery && typeof lessons[st].mastery === 'object' ? lessons[st].mastery : {};
    for (const id of Object.keys(m)) if (m[id] && Number(m[id].w) > 0 && out.indexOf(id) === -1) out.push(id);
  }
  return out;
}

// 拼词判定：input 为音节数组或字符串；返回 { ok, typed, expect, reason }
export function judgeSpell(input, target) {
  const typed = toHiragana(Array.isArray(input) ? input.join('') : String(input || ''));
  const expect = target ? toHiragana(target.reading) : '';
  if (!expect) return { ok: false, typed: typed, expect: '', reason: 'もくひょうが ない' };
  if (!typed) return { ok: false, typed: typed, expect: expect, reason: 'まだ なにも うっていない' };
  if (typed === expect) return { ok: true, typed: typed, expect: expect, reason: '' };
  return { ok: false, typed: typed, expect: expect,
    reason: typed.length < expect.length ? 'たりない' : typed.length > expect.length ? 'おおすぎる' : 'ちがう' };
}

// 小怪战 HP：词池平均拼词伤害 × 3.5（补 1：保证 3~4 次拼对击杀）
export function spellMonsterHp(pool, save) {
  const list = (pool && Array.isArray(pool.words)) ? pool.words : [];
  if (!list.length) return 0;
  let sum = 0;
  for (const w of list) sum += kanaDamage(w.reading, save);
  return Math.max(1, Math.round((sum / list.length) * SPELL_HITS));
}

export function spellLimitMs(mobile, penaltyMs) {
  const base = mobile ? SPELL_TIME_MOBILE_MS : SPELL_TIME_MS;
  return Math.max(1000, base - Math.max(0, Number(penaltyMs) || 0));
}

// 小怪战状态（挂在 battle.spell）
export function newSpellState(pool, rng, opts) {
  const o = opts || {};
  return {
    phase: 'attack', round: 1, target: pickSpellTarget(pool, rng, null),
    input: [], row: null, locked: [], penaltyMs: 0, stun: 0,
    mobile: !!o.mobile, limitMs: spellLimitMs(!!o.mobile, 0), last: null, result: null
  };
}

// 攻击结算：拼对按 kanaDamage 扣怪血；拼错/超时不扣血，但必须给出正确读音（补 2）
export function resolveSpellAttack(battle, input, save, opts) {
  const sp = battle.spell;
  const t = sp.target;
  const j = judgeSpell(input, t);
  const timeout = !!(opts && opts.timeout);
  const ok = j.ok && !timeout;
  const damage = ok ? spellHitDamage(t.reading, save, battleSubOf(battle)) : 0;   // P10-1：dmg(音节数)，与杂兵 HP 同源
  if (ok) battle.monsterHp = Math.max(0, Math.round((battle.monsterHp - damage) * 10) / 10);
  sp.last = { ok: ok, timeout: timeout, damage: damage, word: t.word, reading: t.reading, zh: t.zh,
    typed: j.typed, reason: timeout ? 'じかんぎれ' : j.reason };
  sp.input = []; sp.row = null;
  if (battle.monsterHp <= 0) { sp.phase = 'result'; sp.result = 'win'; }
  return sp.last;
}

// 小怪回合（非审判回合）：轻攻击 = 现伤害的 1/2（决策 4）
export function spellMonsterHit(turn) {
  return Math.round(monsterTurn(turn, false) / 2 * 10) / 10;
}

// 回到玩家回合：下一题（不重复上一题）、轮次 +1、按罚时重算限时（罚时用一次即清）
export function nextSpellRound(battle, pool, rng) {
  const sp = battle.spell;
  sp.round += 1;
  // P46-2（用户 12-25「守节小怪一定要答对才能下一题」）：守节小怪战上一题拼错 / 超时 → 留在同一个词；答对才换。野怪 / Boss 照旧换
  const stay = !!(battle.stampMob && sp.target && sp.last && !sp.last.ok);
  if (!stay) sp.target = pickSpellTarget(pool, rng, sp.target ? sp.target.id : null);
  sp.limitMs = spellLimitMs(sp.mobile, sp.penaltyMs);
  sp.penaltyMs = 0;
  sp.input = []; sp.row = null;
  sp.phase = 'attack';
  return sp;
}
