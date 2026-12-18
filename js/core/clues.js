// teisan · core/clues（P12-8：三位先生不进村 —— 村民给方位线索，听过后先生头顶出「！」，见到先生就熄）
// 纯逻辑，零 DOM。用户原话：「三位先生不要进村，给线索，让主角去找，这样能被动打怪。」
//   谁指向谁：NPC 数据有 clue:{ teacher, key } 就用数据；没有 → 下面的默认表（甜心任务书 P12-8 第 2 条的三句）
//   存档：save.clues = { heard: [先生 id…], met: [先生 id…] }（空就不写进存档，老档形状不变）
//   规则：同一位先生「听过线索且还没见到」→ 头顶「！」；和他说过话 = 见到 → 熄；见到之后再找村民不再讲这句线索
export const CLUE_DEFAULT = Object.freeze({
  L1: Object.freeze({
    'n-wrench-1': Object.freeze({ teacher: 'n-sprout-2', key: 'clue.kotoba' }),   // 道具屋の親方 → ことばの先生（村の北東、古い社のそば）
    'n-sprout-1': Object.freeze({ teacher: 'n-wrench-2', key: 'clue.kazu' }),     // 温室番 → かずの先生（村の南東、畑のはずれ）
    'n-vinyl-1': Object.freeze({ teacher: 'n-vinyl-2', key: 'clue.ugoki' })       // 情報屋 → うごきの先生（東の道ぞい、レコード屋の手前）
  })
});

function clList(v) {
  return Array.isArray(v) ? Array.from(new Set(v.filter(function (x) { return typeof x === 'string' && x; }))) : [];
}
// 存档字段规整：两张表都空 → null（调用方不写这个键）
export function normalizeClues(raw) {
  const r = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const heard = clList(r.heard), met = clList(r.met);
  return heard.length || met.length ? { heard: heard, met: met } : null;
}
export function cluesOf(save) { return normalizeClues(save && save.clues) || { heard: [], met: [] }; }

// P18-0：默认表按「这张图属于哪一关的课程」查（室内图 T1 道具屋 lessonStage = 宿主 L1；没有课程 → 按图 id）
//   原来按 sub.id 查 —— 道具屋の親方 搬进 T1 后，T1 里跟他说话就没有线索了
function clueTableOf(sub) {
  const k = sub ? (sub.lessonStage || sub.id) : null;
  return k ? CLUE_DEFAULT[k] || null : null;
}
// 这位 NPC 的线索（指向哪位先生、文案 key）；不是线索 NPC → null
export function clueOf(sub, npc) {
  if (!npc) return null;
  const id = npc.id || npc.npcId;
  const d = npc.clue && typeof npc.clue === 'object' && typeof npc.clue.teacher === 'string' && typeof npc.clue.key === 'string' ? npc.clue : null;
  if (d) return { teacher: d.teacher, key: d.key };
  const tbl = clueTableOf(sub);
  const c = tbl && id ? tbl[id] : null;
  return c ? { teacher: c.teacher, key: c.key } : null;
}
// 本图所有被线索指向的先生 id
export function clueTeachers(sub) {
  const out = [];
  const tbl = clueTableOf(sub) || {};
  for (const id of Object.keys(tbl)) if (out.indexOf(tbl[id].teacher) === -1) out.push(tbl[id].teacher);
  for (const n of (sub && Array.isArray(sub.npcs) ? sub.npcs : [])) {
    const c = clueOf(sub, n);
    if (c && out.indexOf(c.teacher) === -1) out.push(c.teacher);
  }
  return out;
}
function clWith(save, c) {
  const next = Object.assign({}, save || {});
  const n = normalizeClues(c);
  if (n) next.clues = n; else delete next.clues;
  return next;
}
// 听到线索：记 heard（已见到的先生不再记）。不改入参
export function hearClue(save, teacherId) {
  const c = cluesOf(save);
  if (!teacherId || c.met.indexOf(teacherId) !== -1 || c.heard.indexOf(teacherId) !== -1) return clWith(save, c);
  return clWith(save, { heard: c.heard.concat([teacherId]), met: c.met });
}
// 见到先生（和他说话）：记 met（没听过线索也算见到 —— 自己找到的也不再出「！」）
export function meetTeacher(save, teacherId) {
  const c = cluesOf(save);
  if (!teacherId || c.met.indexOf(teacherId) !== -1) return clWith(save, c);
  return clWith(save, { heard: c.heard, met: c.met.concat([teacherId]) });
}
// 这次和村民说话要不要先讲线索：是线索 NPC 且那位先生还没见到
export function clueToTell(sub, npc, save) {
  const c = clueOf(sub, npc);
  if (!c) return null;
  return cluesOf(save).met.indexOf(c.teacher) !== -1 ? null : c;
}
// 头顶要画「！」的先生 id（听过、还没见到）
export function clueMarkIds(save) {
  const c = cluesOf(save);
  return c.heard.filter(function (id) { return c.met.indexOf(id) === -1; });
}
