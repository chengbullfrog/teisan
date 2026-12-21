// teisan · core/scene（P4 步 2：场景快照，纯逻辑，零 DOM）
// app 层每帧调用 buildScene(art, now) 得到只读快照；view 层的 render(scene) 只吃这个快照，
// 不再直接读游戏状态，也不 import core。快照是新建对象，深冻结：view 一旦写入就会抛错。
import {
  TILE_SIZE, SUB_COLS, SUB_ROWS, bossesOf, bossPlayable, bossVisible, isBossDefeated, bossRoomOf,
  savePointsOf, savePointRect, shopsOf, trainerOf, npcsOf, hutsOf, heroHpMax,
  stampOccupants, hasText, tMain, clueMarkIds, isInterior
} from '../core.js';
import { villagePetals } from './village-restore.js';

// P6 P4b：stampMob = 已解锁的守节小怪；stele = 未解锁时立在原地的灰石碑（不是小怪，不可打）
export const SCENE_KINDS = ['npc', 'shop', 'boss', 'save', 'hut', 'trainer', 'stampMob', 'stele'];

export function deepFreeze(o) {
  if (o && typeof o === 'object' && !Object.isFrozen(o)) {
    Object.freeze(o);
    for (const k of Object.keys(o)) deepFreeze(o[k]);
  }
  return o;
}

function rectCopy(r) {
  return r ? { x0: r.x0, y0: r.y0, x1: r.x1, y1: r.y1 } : null;
}

// state = 运行期状态对象（app/state 的 art）；now = 帧时间戳（ms）
// opts.stepMs：每格动画时长（帧序号用）；opts.scale：画布倍率（相机按像素取整用）；opts.freeze：默认 true
export function buildScene(state, now, opts) {
  const art = state || {};
  const o = opts || {};
  const stepMs = o.stepMs || 140;
  const s = o.scale || 1;

  // —— 以下两个函数体原样来自 engine.js（P4 步 1 的 view/world.js），只是改为闭包读 art ——
  function heroPos(now) {
    const p = art.player;
    if (!art.anim) return { x: p.x, y: p.y };
    const t = Math.min(1, (now - art.anim.t0) / art.anim.dur);
    return {
      x: art.anim.fx + (art.anim.tx - art.anim.fx) * t,
      y: art.anim.fy + (art.anim.ty - art.anim.fy) * t
    };
  }

  // 浮点相机：以主角插值位置为中心，夹在地图边界内（不取整到格，避免一跳一跳）
  // P41-8：视口格数 = art.view（按屏幕比例，可带小数格；没有 → 25×14）。地图比视口小的那一维 → 居中（相机为负，两边空出来）
  const VC = art.view && art.view.cols > 0 ? art.view.cols : SUB_COLS;
  const VR = art.view && art.view.rows > 0 ? art.view.rows : SUB_ROWS;
  function camAxis(p, view, size) {
    if (size < view) return (size - view) / 2;
    return Math.min(size - view, Math.max(0, p - Math.floor(view / 2)));
  }
  function camFor(pos) {
    return {
      x: camAxis(pos.x, VC, art.map.width),
      y: camAxis(pos.y, VR, art.map.height),
      cols: VC,
      rows: VR
    };
  }

  // P4-4：主图有独立显示层（viewRows：对象占地画草地、m 画山）与对象层（166 个多格对象）；旧图两者都没有
  const sub0 = art.sub || null;
  const viewRows = sub0 && Array.isArray(sub0.viewRows) && sub0.viewRows.length === (art.map ? art.map.height : -1) ? sub0.viewRows : null;
  const objects = sub0 && Array.isArray(sub0.objects)
    ? sub0.objects.map(function (o) {
      const out = { type: o.type, x: o.x, y: o.y, w: o.w, h: o.h, npcId: o.npcId || null };
      if (o.dir) out.dir = o.dir;   // P5-1：演出里 NPC 会转身 / 走动（没设就不写字段，view 默认朝下）
      return out;
    })
    : [];
  const map = art.map
    ? { cols: art.map.width, rows: art.map.height, tiles: (viewRows || art.map.rows).slice(),
        mountains: sub0 && Array.isArray(sub0.mountains) ? sub0.mountains.slice() : null, objects: objects }
    : null;

  let hero = null;
  let cam = { x: 0, y: 0, cols: VC, rows: VR };
  if (art.player) {
    const pos = heroPos(now);
    const moving = !!art.anim || (Array.isArray(art.steps) && art.steps.length > 0);
    hero = {
      x: pos.x, y: pos.y, tileX: art.player.x, tileY: art.player.y,
      dir: art.player.dir || 'down', moving: moving,
      frame: moving ? Math.floor(now / (stepMs / 2)) : 0    // view 侧再对帧数取模
    };
    if (art.heroHidden === true) hero.hidden = true;        // 1211：开场主角还在飞船里（相机照常跟着这个位置）
    if (art.map) {
      const c = camFor(pos);
      // 与原 render 相同：相机按画布像素对齐（点击换算与绘制用同一个值）
      const px = TILE_SIZE * s;
      cam = { x: Math.round(c.x * px) / px, y: Math.round(c.y * px) / px, cols: c.cols, rows: c.rows };
    }
  }

  const sub = art.sub;
  const entities = [];
  const rooms = [];
  if (sub) {
    // X-14（P4-3）：存档点已取消。savePoints 数据里只取飞船摆位置（7.5：飞船定位不能丢），水晶不再输出
    for (const p of savePointsOf(sub)) {
      if (p.type !== 'ship') continue;
      const r = savePointRect(p);
      if (!r) continue;
      const onIt = !!art.player && art.player.x === r.x0 && art.player.y === r.y0;
      const ent = { id: p.id, kind: 'save', x: r.x0, y: r.y0, sprite: p.type === 'ship' ? 'ship' : 'crystal',
        state: onIt ? 'occupied' : 'idle', rect: rectCopy(r), name: p.name || '' };
      if (art.shipFly && typeof art.shipFly === 'object') ent.fly = Object.assign({}, art.shipFly);   // 1211：演出 shipDrop（只有演出期间有）
      entities.push(ent);
    }
    for (const shop of shopsOf(sub)) {
      entities.push({ id: shop.id, kind: 'shop', x: shop.rect.x0, y: shop.rect.y0, sprite: shop.id,
        state: 'open', rect: rectCopy(shop.rect), name: shop.name || '' });
    }
    const t = trainerOf(sub);
    if (t) entities.push({ id: t.id || 'trainer', kind: 'trainer', x: t.at.x, y: t.at.y, sprite: 'crystal', state: 'idle', name: t.name || '' });
    for (const npc of npcsOf(sub)) {
      // fromObject：主图 NPC 由对象层画（带走路帧），view 不再叠一个旧 NPC 精灵
      entities.push({ id: npc.id, kind: 'npc', x: npc.at.x, y: npc.at.y, sprite: npc.sprite, state: 'idle', fromObject: npc.fromObject === true });
    }
    for (const boss of bossesOf(sub)) {
      const r = bossRoomOf(boss);
      if (r) rooms.push(rectCopy(r));
      if (!bossPlayable(sub, boss)) continue;
      if (!bossVisible(art.save, boss)) continue;   // P14-1：一周目打完的 BOSS 消失（二周目起淡显、可重打）
      const beaten = isBossDefeated(art.save, boss.id);
      entities.push({ id: boss.id, kind: 'boss', x: boss.at.x, y: boss.at.y, sprite: boss.sprite || boss.id,
        state: beaten ? 'beaten' : 'alive', color: boss.color || null });
    }
    for (const h of hutsOf(sub)) {
      // 12-14 裁决 3：数据给了 sprite（hut3 医療屋 = shop-scribe）→ view 在门口画这张铺子立绘 + 名字；没给 → null（照旧不画）
      entities.push({ id: h.id, kind: 'hut', x: h.door.x, y: h.door.y, sprite: h.sprite || null, state: 'idle', name: h.sprite ? h.name : '' });
    }
    // P6 P4b：守节小怪 —— 该节学完才进实体列表；没学完只给一块灰石碑（id 带 stele: 前缀，kind 不同）
    // P8 T3：与地图阻挡共用 stampOccupants（core.installLiveBlocks）—— 画出来的格子就是挡路的格子
    for (const oc of stampOccupants(sub, art.save)) {
      const mob = oc.mob;
      if (oc.kind === 'stampMob') {
        entities.push({ id: mob.id, kind: 'stampMob', x: mob.at.x, y: mob.at.y, sprite: 'zako', state: 'alive',
          name: mob.name || '', section: mob.section || '' });
      } else {
        entities.push({ id: 'stele:' + mob.id, kind: 'stele', x: mob.at.x, y: mob.at.y, sprite: null, state: 'locked' });
      }
    }
  }

  let hpMax = 0;
  if (art.save && sub) hpMax = heroHpMax(art.save, sub);
  const hp = art.save && typeof art.save.hp === 'number' ? art.save.hp : hpMax;
  const hud = {
    hp: hp, hpMax: hpMax, coins: art.coins || 0,
    words: art.save && Array.isArray(art.save.words) ? art.save.words.length : 0
  };

  let prompt = null;
  if (art.pendingExit) {
    const to = (art.pendingExit.to && art.pendingExit.to.sub) || '';
    prompt = { id: 'exit:' + to, text: to, kind: 'exit' };
  }

  // P8 T4：贩卖机提示 —— app 层每帧把「主角相邻的贩卖机」写进 art.hint（判定在 rule/kana-rain.vendingNear）；这里只转成快照
  const hv = art.hint && typeof art.hint === 'object' && Number.isFinite(art.hint.x) ? art.hint : null;
  // A-2：提示扩到 NPC / 石碑 / 门（app/interact.js），键帽文字从「E」改成通用的「しらべる」（文案表 hint.inspect；日文主行）
  const hint = hv ? { kind: hv.kind || 'vending', x: hv.x, y: hv.y, w: hv.w || 1, h: hv.h || 1, key: hasText('hint.inspect') ? tMain('hint.inspect') : 'しらべる' } : null;

  // P11-4.3：村子变亮 —— app/village.js 每帧算好挂在 art.restore；这里只拷贝（rects / at 都是新对象）
  const restore = (Array.isArray(art.restore) ? art.restore : []).map(function (r) {
    return { id: r.id, kind: r.kind, stamp: r.stamp, on: !!r.on, level: Math.max(0, Math.min(1, Number(r.level) || 0)),
      at: { x: r.at.x, y: r.at.y }, rects: (r.rects || []).map(function (q) { return { x: q.x, y: q.y, w: q.w, h: q.h }; }),
      petals: r.kind === 'sakura' ? villagePetals(r.rects, now, r.level) : null };
  });
  // P12-8：听过方位线索、还没见到的先生 → 头顶「！」（位置 = NPC 占地的顶格）
  const markIds = clueMarkIds(art.save);
  const marks = markIds.length ? npcsOf(sub).filter(function (n) { return markIds.indexOf(n.id) !== -1; })
    .map(function (n) { return { id: n.id, x: n.at.x, y: n.at.y }; }) : [];
  // P26-4：先生住在室内（野外 6 小屋 K1~K6）→ 在外面图上，通往那间屋的门口格也画「！」（进屋前就看得到）
  if (markIds.length && !isInterior(sub)) {
    const subs = art.level && Array.isArray(art.level.subLevels) ? art.level.subLevels : [];
    for (const e of (sub.exits || [])) {
      if (!e || !e.at || !e.to || !e.to.sub) continue;
      const room = subs.filter(function (o) { return o && o.id === e.to.sub; })[0];
      if (!room || !isInterior(room)) continue;
      for (const n of (Array.isArray(room.npcs) ? room.npcs : [])) {   // 只认 id（屋里的站位不用；没装配 at 的也算）
        if (n && markIds.indexOf(n.id) !== -1) marks.push({ id: n.id, x: e.at.x, y: e.at.y });
      }
    }
  }
  // P18-0：进室内的门（L1→T1 道具屋等）—— 渲染层按目标图换房子立绘（门楣写店名）
  const doors = sub0 && Array.isArray(sub0.exits) ? sub0.exits.filter(function (e) { return e && e.kind === 'door' && e.at && e.to && e.to.sub; })
    .map(function (e) { return { id: e.id, x: e.at.x, y: e.at.y, to: e.to.sub }; }) : [];
  const scene = {
    time: now, tileSize: TILE_SIZE, scale: s,
    map: map, rooms: rooms, entities: entities, hero: hero, cam: cam, hud: hud, prompt: prompt, hint: hint, restore: restore, marks: marks, doors: doors,
    fx: { shake: now < (art.shakeUntil || 0) }
  };
  return o.freeze === false ? scene : deepFreeze(scene);
}
