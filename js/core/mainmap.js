// teisan · core/mainmap（P4-4：主图 L1.json → 运行期关卡。纯逻辑，零 DOM，node 可直接 import）
//
// 数据源切换（X-02）：优先 levels/n5/maps/L1.json（96×72 + 166 对象），字段不全 → 回退 level.json。
// L1.json 只带「地形 + 对象 + 出口 + NPC」；玩法配置（遇敌/战斗/成长/剧情/Boss 数值）仍取 level.json 的首个小关。
// 实体坐标（飞船/黑市/小屋/石碑/村庄/Boss）L1.json 里还没有 → 先用本文件的 L1_PLACEMENT_DRAFT（夹具）；
// 甜心把同名字段（savePoints/shops/huts/signs/village/bosses）写进 L1.json 后，数据优先，夹具自动不再生效。

// ---------- 室内图清单（P41-7：从 app/main.js 挪来，存档链接校验 subId 也用）----------
// [id, 加载失败时的说明]；P4-4c 学习中心 I1 / P4-6 黑市 S1 / P13-5 医疗屋 H1 / 道具屋 T1 / P25-5 野外 6 小屋
export const L1_INTERIORS = [['I1', '学习中心的门先不挂'], ['S1', '黑市仍在门口直接开店'], ['H1', '医疗屋仍在门口休息'], ['T1', '道具屋的门先不挂'],
  ['K1', 'ことばの小屋'], ['K2', 'かずの小屋'], ['K3', 'うごきの小屋'], ['K4', '旅の道具屋の小屋'], ['K5', '苗の小屋'], ['K6', 'レコード屋の小屋'],
  ['K7', '情報屋の小屋'], ['K8', '温室番の小屋'], ['K9', '隠居の小屋'],   // P47（甜心 cc3a2cb）：原 K4 那栋 (56,57) → K9 隠居；K4 搬到守阁旁 (70,8)   // P45（甜心 26059de）：情報屋 / 温室番搬进屋；K5 改名苗の小屋（让名给 K8）
  ['G1', '守閣']];   // P43-A：守阁室内图（boss1 在里面；甜心挂 L1-to-G1 出口后生效）
export const L1_MAIN_ID = 'L1';
// 存档里合法的 subId：level.json 的小关 + 主图 L1 + 室内图（level.json 读不到 → 只认主图 + 室内）
export function knownSubIds(levelRaw) {
  const subs = levelRaw && Array.isArray(levelRaw.subLevels) ? levelRaw.subLevels : [];
  const ids = subs.map(function (s) { return s && s.id; }).filter(function (id) { return typeof id === 'string' && id; });
  return ids.concat([L1_MAIN_ID], L1_INTERIORS.map(function (p) { return p[0]; })).filter(function (id, i, a) { return a.indexOf(id) === i; });
}

// ---------- 地形字符 ----------
// L1.json 字符：. 草 , 土 = 路 ~ 水 R 铁道 D 对象的门 E 山口 X 对象占地 m 岩山
// 碰撞层（core 的 TILES 只认 . , = # ~ M 等）：可走的 R/D/E 记作路 '='，X 记作墙 '#'，m 记作山 'M'
// P4-4c：室内图（I1 学习中心）字符 f 木地板 / w 砖墙 —— 碰撞记作草 '.' / 墙 '#'
export const MAINMAP_WALK = { '.': '.', ',': ',', '=': '=', '~': '~', R: '=', D: '=', E: '=', X: '#', m: 'M', f: '.', w: '#' };
// 显示层（tiles3d 的键）：X/D 画草地当底（对象整体画在上面），m 画山，其余原样（f / w 是 tiles3d 现成的室内瓦片）
export const MAINMAP_VIEW = { X: '.', D: '.', m: 'M' };
// 室内图：对象底下铺木地板
export const INTERIOR_VIEW = { X: 'f', D: 'f', m: 'M' };
export const MAINMAP_CHARS = Object.keys(MAINMAP_WALK).join('');

function mapRows(rows, table, keepOthers) {
  return rows.map(function (line) {
    let out = '';
    for (let i = 0; i < line.length; i += 1) {
      const ch = line[i];
      out += Object.prototype.hasOwnProperty.call(table, ch) ? table[ch] : (keepOthers ? ch : '#');
    }
    return out;
  });
}
export function walkRowsOf(rows) { return mapRows(rows, MAINMAP_WALK, false); }
export function viewRowsOf(rows, interior) { return mapRows(rows, interior ? INTERIOR_VIEW : MAINMAP_VIEW, true); }
export function isInteriorMap(raw) { return !!(raw && (raw.type === 'interior' || String(raw.id || '').charAt(0) === 'I')); }

// ---------- 校验 ----------
// 返回 { ok, errors }：缺字段 / 尺寸不符 / 未知字符 / 出生点不可走 → 不用它，回退 level.json
export function validateMainMap(raw) {
  const errors = [];
  if (!raw || typeof raw !== 'object') return { ok: false, errors: ['L1 不是对象'] };
  if (typeof raw.id !== 'string' || !raw.id) errors.push('缺 id');
  if (typeof raw.cols !== 'number' || typeof raw.rows !== 'number') errors.push('缺 cols / rows');
  if (!Array.isArray(raw.map) || !raw.map.length) errors.push('缺 map');
  if (!Array.isArray(raw.objects)) errors.push('缺 objects');
  if (!Array.isArray(raw.exits)) errors.push('缺 exits');
  // P4-4c：主图 spawn 可缺省（出生点 = 飞船旁，夹具兜底）；室内图没有飞船，spawn 必须有
  const hasSpawn = !!(raw.spawn && typeof raw.spawn.x === 'number' && typeof raw.spawn.y === 'number');
  if (!hasSpawn && isInteriorMap(raw)) errors.push('缺 spawn');
  if (errors.length) return { ok: false, errors: errors };
  if (raw.map.length !== raw.rows) errors.push('map 行数 ' + raw.map.length + ' ≠ rows ' + raw.rows);
  let bad = 0;
  raw.map.forEach(function (line, y) {
    if (typeof line !== 'string' || line.length !== raw.cols) { errors.push('第 ' + y + ' 行宽度 ≠ cols ' + raw.cols); return; }
    for (let i = 0; i < line.length; i += 1) if (MAINMAP_CHARS.indexOf(line[i]) === -1) bad += 1;
  });
  if (bad) errors.push('未知地形字符 ' + bad + ' 个');
  if (!errors.length && hasSpawn) {
    const ch = raw.map[raw.spawn.y] && raw.map[raw.spawn.y][raw.spawn.x];
    if (!ch || MAINMAP_WALK[ch] === '#' || MAINMAP_WALK[ch] === 'M' || MAINMAP_WALK[ch] === '~') errors.push('spawn 落在不可走格');
  }
  return { ok: errors.length === 0, errors: errors };
}

// ---------- NPC：对象 → 可对话实体 ----------
// 立绘键：npcs[].portrait（'wrench'）→ talk-portrait 的 type（'npc_wrench'）
//   P44 §10：Boss 立绘 'boss-a' … 原样返回（assets/portraits/boss-a.png），不加 npc_ 前缀
export function portraitTypeOf(key) {
  const k = String(key || '');
  if (!k) return '';
  if (k === 'hero' || k.indexOf('npc_') === 0 || k.indexOf('boss-') === 0) return k;
  return 'npc_' + k;
}

// 对象 { type:'npc_*', x, y, w, h, npcId } + npcs[] → 运行期 NPC（at = 脚底格；cells = 整个占地，点任意一格都算点到）
export function mainMapNpcs(raw) {
  const objs = raw && Array.isArray(raw.objects) ? raw.objects : [];
  const data = raw && Array.isArray(raw.npcs) ? raw.npcs : [];
  const byId = {};
  data.forEach(function (n) { if (n && typeof n.id === 'string') byId[n.id] = n; });
  const out = [];
  objs.forEach(function (o) {
    if (!o || typeof o.type !== 'string' || o.type.indexOf('npc_') !== 0) return;
    const w = o.w || 1;
    const h = o.h || 1;
    const d = (o.npcId && byId[o.npcId]) || null;
    const cells = [];
    for (let yy = o.y; yy < o.y + h; yy += 1) for (let xx = o.x; xx < o.x + w; xx += 1) cells.push({ x: xx, y: yy });
    out.push({
      id: o.npcId || (o.type + '@' + o.x + ',' + o.y),
      npcId: o.npcId || null,
      sprite: o.type,
      fromObject: true,                         // 由对象层画（view 不再另画一个 NPC 精灵）
      at: { x: o.x + Math.floor(w / 2), y: o.y + h - 1 },
      cells: cells,
      name: d && d.name ? d.name : o.type,
      portrait: portraitTypeOf(d && d.portrait ? d.portrait : o.type.slice(4)),
      lines: d && Array.isArray(d.lines) ? d.lines : [],
      scene: '',
      // P4-4e：主线课程分工（L1.json 标的 role:'info' / role:'teacher' + layer）；没标 = 普通村民
      role: d && typeof d.role === 'string' ? d.role : '',
      layer: d && Number.isInteger(d.layer) ? d.layer : 0
    });
  });
  return out;
}

// 点到 / 站在旁边：NPC 占地任意一格与 cell 重合（或曼哈顿距离 ≤ reach）
export function npcDistance(npc, cell) {
  const cells = npc && Array.isArray(npc.cells) && npc.cells.length ? npc.cells : (npc && npc.at ? [npc.at] : []);
  let best = Infinity;
  for (const c of cells) {
    const d = Math.abs(c.x - cell.x) + Math.abs(c.y - cell.y);
    if (d < best) best = d;
  }
  return best;
}
export function npcOnCell(list, cell) {
  for (const n of list || []) if (npcDistance(n, cell) === 0) return n;
  return null;
}
export function npcNextTo(list, pos) {
  for (const n of list || []) if (npcDistance(n, pos) === 1) return n;
  return null;
}

// NPC → 对话场景（复用 story UI：{ id, lines, portrait }）。同类型多实例共用立绘，文本按实例 id 区分
export function npcTalkScene(npc) {
  if (!npc || !Array.isArray(npc.lines) || !npc.lines.length) return null;
  return { id: 'npc:' + npc.id, portrait: npc.portrait || '', lines: npc.lines };
}

// ---------- 石碑（P4-4c：normalizeLevel 保留 signs 后生效） ----------
// 相邻（曼哈顿 = 1）的第一块石碑；石碑本身占一格对象，站不上去
export function signNextTo(signs, pos) {
  if (!Array.isArray(signs) || !pos) return null;
  for (const sg of signs) {
    if (!sg || !sg.at) continue;
    if (Math.abs(sg.at.x - pos.x) + Math.abs(sg.at.y - pos.y) === 1) return sg;
  }
  return null;
}
// 显示文本：数据有 text 用 text（前缀名字），否则只显示名字
export function signText(sg) {
  if (!sg) return '';
  const name = sg.name || '石碑';
  return sg.text ? name + '：' + sg.text : '「' + name + '」';
}

// ---------- 出生点（P4-4c：出生点 = 飞船旁） ----------
// 数据优先：L1.json 的 spawn 可站 → 用它；否则取飞船（savePoints 里 type:'ship'，数据或夹具）四邻第一个可站格
export function spawnOf(raw, walkRows, savePoints) {
  const sp = raw && raw.spawn;
  if (sp && typeof sp.x === 'number' && typeof sp.y === 'number' && cellWalkable(walkRows, sp.x, sp.y)) {
    return { spawn: { x: sp.x, y: sp.y, dir: sp.dir || 'down' }, from: 'data' };
  }
  const ship = (savePoints || []).filter(function (p) { return p && p.type === 'ship'; })[0];
  const at = ship && (ship.at || (ship.rect && { x: ship.rect.x0, y: ship.rect.y0 }));
  if (at) {
    for (const d of [[0, 1], [1, 0], [-1, 0], [0, -1]]) {
      const x = at.x + d[0];
      const y = at.y + d[1];
      if (cellWalkable(walkRows, x, y)) return { spawn: { x: x, y: y, dir: 'down' }, from: 'ship' };
    }
  }
  // 最后兜底：第一个可站格（不会走到这里，除非地图与夹具都坏了）
  for (let y = 0; y < (walkRows || []).length; y += 1) {
    for (let x = 0; x < walkRows[y].length; x += 1) if (cellWalkable(walkRows, x, y)) return { spawn: { x: x, y: y, dir: 'down' }, from: 'scan' };
  }
  return { spawn: { x: 0, y: 0, dir: 'down' }, from: 'scan' };
}

// ---------- 室内图（P4-4c：I1 学习中心进关卡列表） ----------
// 室内不遇敌（core.isInterior 认 interior:true / id 以 I 开头），没有商店；Boss 只在数据带 bosses 时有（P43-A 守阁 G1）；对象层照画（祭司、讲台等）
// host = 主图小关：成长 / 战斗配置跟它走（进室内 HP 上限、等级不变 —— 不改玩法数值）
export function interiorSub(raw, host) {
  const walk = walkRowsOf(raw.map);
  const h = host || {};
  const sp = spawnOf(raw, walk, []).spawn;
  return {
    id: raw.id,
    name: raw.name || raw.id,
    interior: true,
    cols: raw.cols,
    rows: raw.rows,
    map: walk,
    spawn: sp,
    exits: raw.exits.slice(),
    npcs: mainMapNpcs(raw),             // P4-4e：I1 的 6 个 NPC（大祭司 + 5 人）像主图一样带进 sub，都能对话
    lessonStage: h.lessonStage || null, // 学习中心属于宿主关卡的课程（大祭司讲 L1）
    shops: [],
    // P43-A 原文：bosses: []（室内写死没 Boss）/ 新文：透传 raw.bosses / 理由：守阁 G1 里放 boss1
    // P43-2b 原文：raw.bosses 原样透传 / 新文：同 id 的 level.json 条目（经宿主主图带过来）垫底，地图里写了的字段优先
    //   理由：G1.json 的 boss1 只写了 id/name/at/sprite/family/grammar/skills，缺 rewardCoins / dropKey / requireGrammars / weakText 等 18 项 →
    //   打赢不给金币、不掉开 boss2 的钥匙；主图的规则本来就是「数值来自 level.json，坐标来自地图」
    bosses: (Array.isArray(raw.bosses) ? raw.bosses : []).map(function (b) {
      const base = (Array.isArray(h.bosses) ? h.bosses : []).filter(function (x) { return x && b && x.id === b.id; })[0];
      return base ? Object.assign({}, base, b, { room: b.room || null }) : b;
    }),
    savePoints: [],
    huts: [],
    signs: Array.isArray(raw.signs) ? raw.signs : [],
    encounter: { chance: 0, minSteps: 99, safeRadius: 99, tiles: [], monsters: [] },
    progression: h.progression || null,
    battle: h.battle || null
  };
}

// ---------- 实体落位夹具（P4-4 §5 建议坐标；甜心落数据后转真） ----------
// 规则：每个点都可站（不在对象占地内）、互不重叠、不压主路（y=36 东西大道 / x=60 天守参道）、从出生点可达。
// 门 D 格本身可站：黑市 / 小屋 / 天守 Boss 都挂在对象的门上。
export const L1_PLACEMENT_DRAFT = {
  savePoints: [
    { id: 'sp-ship', name: '宇宙船（ホーム／学習センター）', type: 'ship', rect: { x0: 8, y0: 32, x1: 8, y1: 32 }, at: { x: 8, y: 32 }, servesLearningCenter: true }
  ],
  shops: [
    { id: 'shop-merchant', npc: 'merchant', name: '闇市 カネクラ', rect: { x0: 9, y0: 44, x1: 9, y1: 44 }, at: { x: 9, y: 44 }, sellKana: true, tabs: ['blueprint', 'grammar', 'kana'] }
  ],
  // 町屋 7 栋：(6,40) 给黑市；(6,48)/(15,48) 的门 (9,52)/(18,52) 被 y=53 围栏堵死（已报甜心），先不用
  huts: [
    { id: 'hut1', at: { x: 18, y: 29 }, door: { x: 18, y: 30 }, heal: 30, name: '医務室' },
    { id: 'hut2', at: { x: 27, y: 29 }, door: { x: 27, y: 30 }, heal: 30 },
    { id: 'hut3', at: { x: 18, y: 43 }, door: { x: 18, y: 44 }, heal: 30 },
    { id: 'hut4', at: { x: 27, y: 43 }, door: { x: 27, y: 44 }, heal: 30 }
  ],
  signs: [
    { id: 'sign-1', name: '石碑', at: { x: 11, y: 31 }, scene: 's-1-2-a' }
  ],
  // 村庄 = 围栏内侧；东西两个门洞在 y=36（x=3 / x=33）
  village: { x0: 4, y0: 25, x1: 32, y1: 52, gate: { x: 33, y: 36 } },
  // 7 个 Boss 入口（X-03：一图一 Boss 在 P4-5 做；这里只让现有 7 个 Boss 在新图上可达、可打）
  // boss1 = 天守门（定稿：L1 的 Boss 在天守）；其余 6 个各占一块 3×3 空地，room = 那块空地
  bosses: [
    { id: 'boss1', at: { x: 60, y: 8 }, room: null },
    { id: 'boss2', at: { x: 62, y: 19 }, room: { x0: 61, y0: 18, x1: 63, y1: 20 } },
    { id: 'boss3', at: { x: 38, y: 48 }, room: { x0: 37, y0: 47, x1: 39, y1: 49 } },
    { id: 'boss4', at: { x: 48, y: 61 }, room: { x0: 47, y0: 60, x1: 49, y1: 62 } },
    { id: 'boss5', at: { x: 69, y: 57 }, room: { x0: 68, y0: 56, x1: 70, y1: 58 } },
    { id: 'boss6', at: { x: 77, y: 50 }, room: { x0: 76, y0: 49, x1: 78, y1: 51 } },
    { id: 'boss7', at: { x: 84, y: 14 }, room: { x0: 83, y0: 13, x1: 85, y1: 15 } }
  ]
};

// 「实体 → 建议坐标」清单（交付给甜心；断言 10 也用它）
export function placementList(draft) {
  const p = draft || L1_PLACEMENT_DRAFT;
  const out = [];
  p.savePoints.forEach(function (s) { out.push({ kind: 'ship', id: s.id, x: s.rect.x0, y: s.rect.y0 }); });
  p.shops.forEach(function (s) { out.push({ kind: 'shop', id: s.id, x: s.at.x, y: s.at.y }); });
  p.huts.forEach(function (h) { out.push({ kind: 'hut', id: h.id, x: h.door.x, y: h.door.y }); });
  p.signs.forEach(function (s) { out.push({ kind: 'sign', id: s.id, x: s.at.x, y: s.at.y, solid: true }); });
  p.bosses.forEach(function (b) { out.push({ kind: 'boss', id: b.id, x: b.at.x, y: b.at.y, room: b.room }); });
  return out;
}

// ---------- 装配 ----------
// raw = L1.json；base = level.json（原始 JSON，未 normalize）。返回可交给 normalizeLevel 的关卡原始数据 + 附加层：
//   { level, extras: { [subId]: { viewRows, objects, mountains } }, replaced: 被主图顶替的旧小关 id, dropped: 去掉的出口 }
//   interiors（可选，P4-4c）：室内图原始 JSON 数组（I1 …）→ 追加进关卡列表；不给 = 老行为（门不挂）
export function buildMainLevel(raw, base, interiors) {
  const baseSubs = base && Array.isArray(base.subLevels) ? base.subLevels : [];
  const head = baseSubs[0] || {};
  const pick = function (k) { return Array.isArray(raw[k]) || (raw[k] && typeof raw[k] === 'object') ? raw[k] : L1_PLACEMENT_DRAFT[k]; };
  // Boss：数值来自 level.json，坐标来自 L1.json（有的话）或夹具
  const rawBoss = Array.isArray(raw.bosses) ? raw.bosses : null;
  const bossPos = {};
  (rawBoss || L1_PLACEMENT_DRAFT.bosses).forEach(function (b) { if (b && b.id) bossPos[b.id] = b; });
  const bosses = (Array.isArray(head.bosses) ? head.bosses : []).map(function (b) {
    const p = bossPos[b.id];
    if (!p) return Object.assign({}, b, { at: { x: -1, y: -1 }, room: null });   // 新图上没位置 → bossPlayable=false，跳过
    return Object.assign({}, b, { at: { x: p.at.x, y: p.at.y }, room: p.room || null });
  });
  const walk = walkRowsOf(raw.map);
  const savePoints = pick('savePoints');
  const sp = spawnOf(raw, walk, savePoints);
  const sub = Object.assign({}, head, {
    id: raw.id,
    name: raw.name || head.name || raw.id,
    cols: raw.cols,
    rows: raw.rows,
    map: walk,
    spawn: sp.spawn,
    exits: raw.exits.slice(),
    npcs: mainMapNpcs(raw),
    shops: pick('shops'),
    savePoints: savePoints,
    huts: pick('huts'),
    signs: pick('signs'),
    village: pick('village'),
    trainer: raw.trainer || null,
    bosses: bosses,
    // P4-4e：本图有先生（role:'teacher'）→ 启用三段课程，Boss 门槛改看 save.lessons[本图 id]
    lessonStage: (Array.isArray(raw.npcs) ? raw.npcs : []).some(function (n) { return n && n.role === 'teacher'; }) ? raw.id : null,
    stampMobs: Array.isArray(raw.stampMobs) ? raw.stampMobs.slice() : [],   // P6 P4b：守节小怪（每条带 section）
    villageRestore: Array.isArray(raw.villageRestore) ? raw.villageRestore.slice() : []   // P11-4.3：村子变亮（以前没人读）
  });
  const replaced = head.id || null;
  // 其余小关（L2 等）原样保留；指向被顶替小关的出口改指主图
  const rest = baseSubs.slice(1).map(function (s) {
    if (!Array.isArray(s.exits)) return s;
    return Object.assign({}, s, {
      exits: s.exits.map(function (e) {
        if (!e || !e.to || e.to.sub !== replaced) return e;
        return Object.assign({}, e, { to: Object.assign({}, e.to, { sub: raw.id }) });
      })
    });
  });
  const inner = (Array.isArray(interiors) ? interiors : []).filter(function (r) {
    return r && r.id && r.id !== raw.id && !rest.some(function (s) { return s.id === r.id; });
  });
  const subs = [sub].concat(rest, inner.map(function (r) { return interiorSub(r, sub); }));
  // P4-6：室内图（S1 黑市）在主图上还没有入口 → 按「室内出口落回主图的那一格」找相邻的主图铺子门，补一条门出口
  //   （L1.json 归甜心不改；有了这条出口，主图点铺子 = 走到门上 → 进门提示，不再直接弹商店）
  const doors = [];
  inner.forEach(function (r) {
    if (sub.exits.some(function (e) { return e && e.to && e.to.sub === r.id; })) return;
    const back = (Array.isArray(r.exits) ? r.exits : []).filter(function (e) { return e && e.to && e.to.sub === raw.id && e.spawnAt; })[0];
    if (!back) return;
    const p = back.spawnAt;
    const adj = function (o) { return o && o.at && Math.abs(o.at.x - p.x) + Math.abs(o.at.y - p.y) === 1; };
    const shop = (Array.isArray(sub.shops) ? sub.shops : []).filter(adj)[0];
    // P13-5：医疗屋室内 H1 —— 出口落点 (18,45) 紧挨 hut3 的门 (18,44) → 门挂在小屋门上（铺子优先，老行为不变）
    const hut = shop ? null : (Array.isArray(sub.huts) ? sub.huts : []).filter(function (h) { return h && h.door && adj({ at: h.door }); })[0];
    if (!shop && !hut) return;
    const at = shop ? shop.at : hut.door;
    const door = {
      id: raw.id + '-to-' + r.id, kind: 'door', at: { x: at.x, y: at.y },
      to: { level: back.to.level || 'n5', sub: r.id },
      spawnAt: r.spawn ? { x: r.spawn.x, y: r.spawn.y, dir: r.spawn.dir || 'up' } : null,
      // P12-9：日文原句保留（数据形状不变），副行由文案表 door.askMarket / door.askInfirmary 反查（app/texts.js）
      promptText: '闇市へ 入りますか？', shop: shop ? (shop.id || null) : null
    };
    if (hut) {
      door.promptText = (hut.name || r.name || r.id) + 'へ 入りますか？';   // 医療屋へ 入りますか？（door.askInfirmary）
      door.hut = hut.id;
      // 室内的医者（npcs role:'healer'）旁边 = 一间「小屋」：靠近提示休息、菜单「休む」回血，回血量同外面那间；不带名字 → infirmaryOf 不会把室内当复活点
      const inSub = subs.filter(function (t) { return t.id === r.id; })[0];
      const healer = inSub ? inSub.npcs.filter(function (n) { return n.role === 'healer'; })[0] : null;
      if (healer) inSub.huts = [{ id: r.id + '-rest', name: '', door: { x: healer.at.x, y: healer.at.y }, heal: typeof hut.heal === 'number' ? hut.heal : 30,
        full: hut.role === 'infirmary' || /医療屋|医疗屋/.test(hut.name || '') }];   // P16-1：医疗屋里的医者 = 回满（不带 role，免得被 infirmaryOf 当复活点）
    }
    sub.exits.push(door);
    doors.push(Object.assign({ id: door.id, shop: door.shop, at: door.at, to: r.id }, hut ? { hut: hut.id } : {}));
  });
  // 出口：目标小关不存在 → 先不挂（例：L1-to-I1 学习中心室内还没做）；落点在目标图不可站 → 用目标出生点
  const dropped = [];
  subs.forEach(function (s, i) {
    if (!Array.isArray(s.exits)) return;
    const keep = [];
    s.exits.forEach(function (e) {
      const toId = e && e.to && e.to.sub;
      const target = subs.filter(function (t) { return t.id === toId; })[0];
      if (!target) { dropped.push({ from: s.id, id: e && e.id ? e.id : toId, to: toId }); return; }
      const sp = e.spawnAt;
      if (sp && !cellWalkable(target.map, sp.x, sp.y)) keep.push(Object.assign({}, e, { spawnAt: null }));
      else keep.push(e);
    });
    subs[i] = Object.assign({}, s, { exits: keep });
  });
  const level = {
    id: base && base.id ? base.id : 'n5',
    name: base && base.name ? base.name : raw.name,
    tileSize: base && base.tileSize ? base.tileSize : 48,
    startCoins: base && typeof base.startCoins === 'number' ? base.startCoins : 0,
    subLevels: subs
  };
  const extras = {};
  [raw].concat(inner).forEach(function (r) {
    extras[r.id] = {
      viewRows: viewRowsOf(r.map, r !== raw && isInteriorMap(r)),
      objects: r.objects.map(function (o) { return { type: o.type, x: o.x, y: o.y, w: o.w || 1, h: o.h || 1, npcId: o.npcId || null }; }),
      mountains: Array.isArray(r.mountains) ? r.mountains.slice() : []
    };
  });
  return { level: level, extras: extras, replaced: replaced, dropped: dropped, spawnFrom: sp.from, doors: doors };
}

// 行数组上的可走判断（只认 core 碰撞字符：. , =）
function cellWalkable(rows, x, y) {
  if (!Array.isArray(rows) || y < 0 || y >= rows.length) return false;
  const line = rows[y];
  if (typeof line !== 'string' || x < 0 || x >= line.length) return false;
  return line[x] === '.' || line[x] === ',' || line[x] === '=';
}

// 载入后打一行（验收肉眼确认）
export function mainMapLogLine(raw) {
  return raw.id + ' ' + raw.cols + 'x' + raw.rows + ' objects=' + raw.objects.length + ' exits=' + raw.exits.length;
}
