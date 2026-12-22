// teisan · rule/weapons（P7：武器 —— 任务书 docs/tasks/P6-假名雨-武器-解锁.md 第三节）
// 纯逻辑：不碰 DOM、不改 save。由 mode/spell.js 在拼词战里调用。
//
// 设计铁律（用户定）：武器【不加减伤害数字】，只改变战斗行为（否则会和 P2-5「击杀次数」打架）。
//   木の刀 combo   ：拼对 3 假名以上的词 → 这一击打 2 下（第 2 下 = 同一击原样再来一次，不改单击伤害）
//   鉄の扇 stun    ：拼对时 30% 让敌人停 1 回合（下一次敌人回合不出手）
//   お守り forgive ：开战自带 1 层护盾，挡掉一次敌人伤害
//   火縄銃 dot     ：命中后敌人每回合掉 1 层，持续 2 回合（再命中 → 重新计 2 回合，不叠加）
//   「1 层」= 敌人最大 HP / SPELL_HITS（= 一次标准命中；普通小怪 3 层）
//
// ★ 动画钩子（P5-3 战斗动画只填这一个函数，战斗逻辑一行都不用改）：
//   每个武器效果【触发时】都必须调用统一的 fx(type, payload)：
//     type    = 效果名（'combo' | 'stun' | 'forgive' | 'dot'）
//     payload = { weapon: <武器 id>, at: <时机>, ...细节 }
//       combo   { at:'hit',   hits:2, damage }
//       stun    { at:'apply', turns:1 } / { at:'skip' }（敌人这回合被定住）
//       forgive { at:'open',  layers:1 } / { at:'block', blocked:<挡掉的伤害> }
//       dot     { at:'apply', turns:2 } / { at:'tick', damage, left:<还剩几回合> }
//   mode/spell.js 传进来的 fx = host.fx（battle.js 定义；现在只 console 一次）。新加效果也必须走这里。
import { BOSS_KILL_HITS, SPELL_HITS, tMain, tSub } from '../core.js';

export const WEAPON_EFFECTS = ['combo', 'stun', 'forgive', 'dot'];
export const COMBO_MIN_SYLLS = 3;     // 3 假名以上
export const COMBO_HITS = 2;          // 打 2 下
export const STUN_CHANCE = 0.3;       // 30%
export const STUN_TURNS = 1;          // 停 1 回合
export const FORGIVE_LAYERS = 1;      // 护盾 1 层（挡一次）
export const DOT_TURNS = 2;           // 持续 2 回合
export const DOT_LAYERS = 1;          // 每回合 1 层

function weaponStr(v) { return typeof v === 'string' && v.trim() ? v : ''; }

// weapons.json 校验：id / name / effect / desc 非空字符串；id / name / effect 各自唯一；effect ∈ WEAPON_EFFECTS
export function normalizeWeapons(raw) {
  const list = raw && Array.isArray(raw.weapons) ? raw.weapons : null;
  const errors = [];
  if (!list || !list.length) return { ok: false, errors: ['weapons 为空'], list: [] };
  const seen = { id: {}, name: {}, effect: {} };
  const out = [];
  list.forEach(function (w, i) {
    const o = w && typeof w === 'object' ? w : {};
    for (const k of ['id', 'name', 'effect', 'desc']) if (!weaponStr(o[k])) errors.push('#' + i + ' 缺 ' + k);
    if (weaponStr(o.effect) && WEAPON_EFFECTS.indexOf(o.effect) === -1) errors.push('#' + i + ' 未知 effect ' + o.effect);
    for (const k of ['id', 'name', 'effect']) {
      if (!weaponStr(o[k])) continue;
      if (seen[k][o[k]]) errors.push(k + ' 重复：' + o[k]);
      seen[k][o[k]] = true;
    }
    const exam = o.exam && typeof o.exam === 'object' ? o.exam : {};
    out.push({ id: o.id, name: o.name, effect: o.effect, desc: o.desc, npc: weaponStr(o.npc) || null,
      exam: { pick: Math.max(1, Math.trunc(Number(exam.pick)) || 3), words: Array.isArray(exam.words) ? exam.words.filter(weaponStr) : [] } });
  });
  return { ok: errors.length === 0, errors: errors, list: errors.length ? [] : out };
}

// ---- P16-4 C-1：背包「武器」页 —— 拿到过哪些（任一关课程记录 tokens[id] === true，按 weapons.json 顺序）+ 换装 / 卸下 ----
export function weaponsOwnedAll(save, list) {
  const lessons = save && save.lessons && typeof save.lessons === 'object' ? save.lessons : {};
  const has = function (id) {
    return Object.keys(lessons).some(function (st) { return !!(lessons[st] && lessons[st].tokens && lessons[st].tokens[id] === true); });
  };
  // P43-B：打赢 BOSS 碎掉的武器（save.weaponsBroken）不再算「拿到过」—— 背包不列、装不回来
  const broken = save && Array.isArray(save.weaponsBroken) ? save.weaponsBroken : [];
  return (Array.isArray(list) ? list : []).filter(function (w) { return w && w.id && has(w.id) && broken.indexOf(w.id) === -1; });
}
// id = 武器 id → 装备（必须拿到过）；id = null → 卸下（不写 weapon 字段）。不改入参
export function weaponEquip(save, list, id) {
  const s = Object.assign({}, save || {});
  if (id === null || id === undefined || id === '') { delete s.weapon; return { ok: true, save: s, weapon: null }; }
  const w = weaponsOwnedAll(save, list).filter(function (x) { return x.id === id; })[0];
  if (!w) return { ok: false, reason: 'notOwned', save: s, weapon: null };
  s.weapon = w.id;
  return { ok: true, save: s, weapon: w };
}

// ---- 战斗内状态：battle.weapon = weaponBattleState(def, battle, fx)（开战时建一次）----
export function weaponLayer(battle) {
  // P43-B：BOSS 的「1 层」= 本体 HP / 8（一次标准命中）；原来一律 / SPELL_HITS(3) —— 火枪两跳就削掉 BOSS 2/3 血
  const per = battle && battle.kind === 'boss' ? BOSS_KILL_HITS : SPELL_HITS;
  return Math.max(1, Math.round((Number(battle && battle.monsterMaxHp) || 0) / per * 10) / 10);
}

export function weaponBattleState(def, battle, fx) {
  if (!def || WEAPON_EFFECTS.indexOf(def.effect) === -1) return null;
  const st = { id: def.id, name: def.name, effect: def.effect, guard: 0, stun: 0, dot: 0, note: '' };
  if (def.effect === 'forgive') {
    st.guard = FORGIVE_LAYERS;
    st.note = tMain('weapon.guard', { name: def.name }); st.noteZh = tSub('weapon.guard', { name: def.name });
    weaponFx(fx, 'forgive', { weapon: def.id, at: 'open', layers: FORGIVE_LAYERS });
  }
  void battle;
  return st;
}

function weaponFx(fx, type, payload) { if (typeof fx === 'function') fx(type, payload); }

function weaponHurt(battle, dmg) {
  battle.monsterHp = Math.max(0, Math.round((battle.monsterHp - dmg) * 10) / 10);
}

// 玩家这一击结算之后调用（last = resolveSpellAttack / resolveRecall 的返回）。只在拼对时起作用。
//   返回本次触发的效果名列表（没触发 = []）
export function weaponOnHit(battle, last, rng, fx) {
  const w = battle && battle.weapon;
  if (!w || !last || !last.ok) return [];
  const out = [];
  if (w.effect === 'combo') {
    const n = last.sylls != null ? last.sylls : 0;
    if (n >= COMBO_MIN_SYLLS && battle.monsterHp > 0) {
      for (let i = 1; i < COMBO_HITS; i += 1) weaponHurt(battle, last.damage);
      w.note = tMain('weapon.combo', { name: w.name, n: COMBO_HITS }); w.noteZh = tSub('weapon.combo', { name: w.name, n: COMBO_HITS });
      out.push('combo');
      weaponFx(fx, 'combo', { weapon: w.id, at: 'hit', hits: COMBO_HITS, damage: last.damage });
    }
  } else if (w.effect === 'stun') {
    const r = typeof rng === 'function' ? Number(rng()) : Math.random();
    if (r < STUN_CHANCE && battle.monsterHp > 0) {
      w.stun = STUN_TURNS;
      w.note = tMain('weapon.stun', { name: w.name }); w.noteZh = tSub('weapon.stun', { name: w.name });
      out.push('stun');
      weaponFx(fx, 'stun', { weapon: w.id, at: 'apply', turns: STUN_TURNS });
    }
  } else if (w.effect === 'dot') {
    if (battle.monsterHp > 0) {
      w.dot = DOT_TURNS;
      w.note = tMain('weapon.burn', { name: w.name }); w.noteZh = tSub('weapon.burn', { name: w.name });
      out.push('dot');
      weaponFx(fx, 'dot', { weapon: w.id, at: 'apply', turns: DOT_TURNS });
    }
  }
  return out;
}

// 敌人回合开始时调用：先结持续伤（可能直接打死 → dead:true，敌人不出手），再看定身，再看护盾挡伤害。
//   dmg = 敌人这一下本来要打的伤害；返回 { dmg: 实际伤害, skip: 被定住, dead: 被持续伤打死 }
export function weaponOnMonsterTurn(battle, dmg, fx) {
  const w = battle && battle.weapon;
  const res = { dmg: dmg, skip: false, dead: false };
  if (!w) return res;
  if (w.dot > 0) {
    const d = weaponLayer(battle) * DOT_LAYERS;
    weaponHurt(battle, d);
    w.dot -= 1;
    w.note = tMain('weapon.burnTick', { name: w.name, n: DOT_LAYERS }); w.noteZh = tSub('weapon.burnTick', { name: w.name, n: DOT_LAYERS });
    weaponFx(fx, 'dot', { weapon: w.id, at: 'tick', damage: d, left: w.dot });
    if (battle.monsterHp <= 0) { res.dmg = 0; res.dead = true; return res; }
  }
  if (w.stun > 0) {
    w.stun -= 1;
    res.dmg = 0; res.skip = true;
    w.note = tMain('weapon.stunned', { name: w.name }); w.noteZh = tSub('weapon.stunned', { name: w.name });
    weaponFx(fx, 'stun', { weapon: w.id, at: 'skip' });
    return res;
  }
  if (w.guard > 0 && dmg > 0) {
    w.guard -= 1;
    res.dmg = 0;
    w.note = tMain('weapon.blocked', { name: w.name }); w.noteZh = tSub('weapon.blocked', { name: w.name });
    weaponFx(fx, 'forgive', { weapon: w.id, at: 'block', blocked: dmg });
  }
  return res;
}
