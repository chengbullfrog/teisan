// teisan · app/cutscene（P5-1）：演出执行器
// 一段演出 = 指令序列（levels/n5/cutscene-<id>.json），每步只有一个键：
//   { "fade": "in"|"out", "ms": 800 }                 黑屏淡入（黑→画面）/ 淡出（画面→黑）
//   { "place": { "who", "at":{x,y}, "dir", "sprite"?, "name"?, "portrait"? } }   瞬移 + 朝向；
//                                                        who 不在地图上且给了 sprite → 临时生成这个角色
//   { "say":   { …, "auto"? } }  auto>0（毫秒）= 字幕：不出对话框、不等按键，到点自动往下（P5-2 A）
//   { "spaceIn"/"spaceFly"/"flash"/"shipDrop": { …, "async"? } }  async:true = 照常开演但不等它（P5-2 A）
//   { "move":  { "who", "to":{x,y}, "ms", "async"? } } 直线走过去（线性插值）；async:true = 不等走完就往下（两人同时走）
//   { "say":   { "who", "ja", "zh", "jaRuby"?, "name"?, "portrait"? } }   对话框 + 立绘 + 打字机，玩家点击 / 空格继续
//   { "wait":  400 }                                    停顿
//   { "bgm":   "village" }                              切曲（场景 id 或曲目 id；null = 停）
//   { "sfx":   "shipLand" }                             （附加）放一个音效
//   { "end":   true }                                   结束
// 1211 第四 / 五部分追加（开场「太空 → 落地」）：
//   { "spaceIn":  { "ms": 1600, "planet": "#4a9ec8" } }  打开太空层：星海，后半段星球从下方升起（飞船是右上方一个小点）
//   { "spaceFly": { "ms": 1800, "shipFrom": {x,y}, "shipTo": {x,y}, "sizeFrom": 6, "sizeTo": 40 } }
//                                                        飞船放大并飞向星球（坐标 = 画面比例 0~1；大小 = 屏幕像素），星球逼近
//   { "flash":    { "color": "#ff8844", "ms": 500 } }    全屏闪光（入大气层）：升到 0.8 的那一刻撤掉太空层和黑幕，再淡出 → 看到地图
//   { "shipDrop": { "to": {x,y}, "ms": 1600, "fromY": -8 } }
//                                                        地图上的飞船从上方落到落点：fromY = 起点在落点上方几格（负数 = 上方）；
//                                                        to = 飞船左下角所在格，省略 = 飞船在地图上的原位置（L1 是 (1,36)）；
//                                                        下落中左右轻摆 ±2px；落地：震屏 2px/120ms + shipLand 音效（重击对准落地）+ 停 300ms
//                                                        脚本里有 shipDrop 时，开场先把地图上的飞船藏起来，落下来才出现
//   place 加 "hidden": true（只对 hero）：主角先不出现（还在飞船里）；下一次 place / move 主角时再出现
// who：'hero' = 主角；地图 NPC 的 id（如 n-vinyl-1）；或 place 时用 sprite 临时生成的角色 id。
//
// 分三层，方便 node 里测：
//   createCutscene(host)  只管按顺序执行 + 跳过（不碰 DOM）
//   host                  真正干活：createDomHost() = 黑幕层 + 舞台（改 art 里的坐标）+ 对话框
//   playIntro()           开场专用：只在新游戏（isNew）播，读档不播；播完 / 跳过都记 seenIntro，然后进游戏
import { introNeeded, markIntroSeen, resolveLine, rubyHtml, tMain } from '../core.js';
import { portraitTypeOf } from '../core/mainmap.js';
import { createStoryUI } from '../story.js';
import * as bgmMod from '../audio/bgm.js';
import { hit as sfxHit, footstep } from '../audio/sfx.js';
import { drawSpace, makeStars, makeRng, shipAt, SPACE_PIXEL } from '../view/space.js';
import { drawShip } from '../ship.js';

export const CUTSCENE_STEPS = Object.freeze(['fade', 'place', 'move', 'say', 'wait', 'bgm', 'sfx', 'end',
  'spaceIn', 'spaceFly', 'flash', 'shipDrop']);
export const TYPE_MS = 30;        // 打字机：每字 30ms
export const BLIP_EVERY = 3;      // 每 3 个字响一次「字幕走字」
export const HERO_NAME = '程師匠';   // 甜心 48c82be：主角改名程師匠（ていししょう）

function defaultSleep(ms) { return new Promise(function (r) { setTimeout(r, Math.max(0, ms || 0)); }); }
function num(v, d) { const n = Number(v); return Number.isFinite(n) ? n : d; }
function asyncOr(arg, p) { return arg && arg.async === true ? null : p; }
function isCell(p) { return !!p && Number.isFinite(Number(p.x)) && Number.isFinite(Number(p.y)); }

export function stepKind(step) {
  if (!step || typeof step !== 'object') return null;
  for (const k of CUTSCENE_STEPS) if (Object.prototype.hasOwnProperty.call(step, k)) return k;
  return null;
}

// 校验脚本：返回 { ok, errors, steps }（errors 带步号，甜心写脚本时看）
export function validateScript(script) {
  const errors = [];
  const steps = script && Array.isArray(script.steps) ? script.steps : null;
  if (!steps) return { ok: false, errors: ['缺少 steps 数组'], steps: [] };
  steps.forEach(function (st, i) {
    const k = stepKind(st);
    const at = '第 ' + (i + 1) + ' 步';
    if (!k) { errors.push(at + '：不认识的指令 ' + JSON.stringify(st)); return; }
    if (k === 'fade' && st.fade !== 'in' && st.fade !== 'out') errors.push(at + '：fade 只能是 in / out');
    if (k === 'place' && (!st.place || !st.place.who || !isCell(st.place.at))) errors.push(at + '：place 需要 who 和 at{x,y}');
    if (k === 'move' && (!st.move || !st.move.who || !isCell(st.move.to))) errors.push(at + '：move 需要 who 和 to{x,y}');
    if (k === 'say' && (!st.say || (!st.say.ja && !st.say.zh))) errors.push(at + '：say 需要 ja 或 zh');
    if (k === 'say' && st.say && st.say.auto !== undefined && !(Number(st.say.auto) >= 0)) errors.push(at + '：say.auto 要写毫秒数（≥0）');
    if (k === 'wait' && !Number.isFinite(Number(st.wait))) errors.push(at + '：wait 要写毫秒数');
    if ((k === 'spaceIn' || k === 'spaceFly' || k === 'flash' || k === 'shipDrop') && (st[k] === null || typeof st[k] !== 'object'))
      errors.push(at + '：' + k + ' 后面要跟一个对象，如 { "ms": 1600 }');
    if (k === 'shipDrop' && st.shipDrop && st.shipDrop.to !== undefined && !isCell(st.shipDrop.to)) errors.push(at + '：shipDrop.to 要写 {x,y}');
  });
  return { ok: errors.length === 0, errors: errors, steps: steps };
}

/* ---------------- 执行器（纯流程，不碰 DOM） ---------------- */
// host：{ begin(steps), fade(dir, ms), place(p), move(m), say(line), bgm(id), sfx(name), interrupt(), finish(result) }
// opts：{ sleep(ms) → Promise, onStep(i, total, kind, step), onEnd(result) }
export function createCutscene(host, opts) {
  const h = host || {};
  const o = opts || {};
  const sleep = typeof o.sleep === 'function' ? o.sleep : defaultSleep;
  let running = false;
  let skipped = false;
  let index = -1;
  let total = 0;
  let skipResolve = null;

  function exec(st, k) {
    switch (k) {
      case 'fade': return h.fade ? h.fade(st.fade === 'out' ? 'out' : 'in', num(st.ms, 600)) : null;
      case 'place': return h.place ? h.place(st.place) : null;
      case 'move': {
        const p = h.move ? h.move(Object.assign({}, st.move, { ms: num(st.move.ms, 600) })) : null;
        return st.move.async === true ? null : p;   // async：不等走完就执行下一步（两个人一起走）
      }
      case 'say': return h.say ? h.say(st.say) : null;
      case 'wait': return sleep(num(st.wait, 0));
      case 'bgm': return h.bgm ? h.bgm(st.bgm) : null;
      case 'sfx': return h.sfx ? h.sfx(st.sfx) : null;
      // P5-2 A：四个画面指令都支持 async:true —— 照常开演，但返回 null 不等它（与 move.async 同义）
      case 'spaceIn': return asyncOr(st.spaceIn, h.spaceIn ? h.spaceIn(Object.assign({}, st.spaceIn, { ms: num(st.spaceIn.ms, 1600) })) : null);
      case 'spaceFly': return asyncOr(st.spaceFly, h.spaceFly ? h.spaceFly(Object.assign({}, st.spaceFly, { ms: num(st.spaceFly.ms, 1800) })) : null);
      case 'flash': return asyncOr(st.flash, h.flash ? h.flash(Object.assign({ color: '#ff8844' }, st.flash, { ms: num(st.flash.ms, 500) })) : null);
      case 'shipDrop': return asyncOr(st.shipDrop, h.shipDrop ? h.shipDrop(Object.assign({}, st.shipDrop, { ms: num(st.shipDrop.ms, 1600), fromY: num(st.shipDrop.fromY, -8) })) : null);
      default: return null;
    }
  }

  async function run(script) {
    const v = validateScript(script);
    if (!v.ok) return { ok: false, errors: v.errors, completed: false, skipped: false, steps: 0, total: 0 };
    if (running) return { ok: false, errors: ['上一段演出还没结束'], completed: false, skipped: false, steps: 0, total: 0 };
    running = true;
    skipped = false;
    index = -1;
    total = v.steps.length;
    const skipP = new Promise(function (r) { skipResolve = r; });
    let done = 0;
    let crashed = null;
    try {
      if (h.begin) h.begin(v.steps);
      for (let i = 0; i < total; i += 1) {
        if (skipped) break;
        index = i;
        const st = v.steps[i];
        const k = stepKind(st);
        if (o.onStep) { try { o.onStep(i, total, k, st); } catch (err) { /* 面板出错不影响演出 */ } }
        if (k === 'end') { done += 1; break; }
        let p = null;
        try { p = exec(st, k); } catch (err) { console.warn('[cutscene] 第 ' + (i + 1) + ' 步出错', err); }
        await Promise.race([Promise.resolve(p).catch(function (err) { console.warn('[cutscene]', err); }), skipP]);
        if (!skipped) done += 1;
      }
    } catch (err) {
      crashed = err;                                  // P5-2 P2-5：宿主 begin / 运行中抛错 → 也要走 finish（恢复主角等兜底）
      console.warn('[cutscene] 演出中断', err);
    }
    running = false;
    skipResolve = null;
    const res = { ok: true, completed: !skipped && !crashed, skipped: skipped, steps: done, total: total };
    if (crashed) res.error = String(crashed && crashed.message || crashed);
    if (h.finish) { try { await h.finish(res); } catch (err) { console.warn('[cutscene] finish', err); } }
    if (o.onEnd) o.onEnd(res);
    return res;
  }

  function skip() {
    if (!running || skipped) return false;
    skipped = true;
    if (h.interrupt) { try { h.interrupt(); } catch (err) { /* ignore */ } }
    if (skipResolve) skipResolve();
    return true;
  }

  return {
    run: run,
    skip: skip,
    isRunning: function () { return running; },
    get index() { return index; },
    get total() { return total; }
  };
}

// 脚本里有没有「place 主角」：有 → 演出开头先藏主角，到那一步才出现（同 shipDrop 先藏飞船）
export function placesHero(steps) {
  return (steps || []).some(function (st) { return stepKind(st) === 'place' && st.place && st.place.who === 'hero'; });
}

// 开头先黑屏？—— 第一个「看得见」的步骤（fade / say / move / end）是 fade in
export function startsBlack(steps) {
  for (const st of steps || []) {
    const k = stepKind(st);
    if (k === 'place' || k === 'bgm' || k === 'sfx' || k === 'wait') continue;
    if (k === 'spaceIn') return true;                // 太空层盖在黑幕上：底下先黑着，闪光时才撤
    return k === 'fade' && st.fade === 'in';
  }
  return false;
}

/* ---------------- 黑幕层：全屏黑色遮罩，CSS transition 改 opacity ---------------- */
export function createFadeLayer(el, opts) {
  const sleep = (opts && opts.sleep) || defaultSleep;
  if (el && el.style) {
    el.style.background = '#000';
    el.style.pointerEvents = 'none';
    if (el.style.opacity === undefined || el.style.opacity === '') el.style.opacity = '0';
  }
  function set(op, ms) {
    if (!el || !el.style) return;
    // 先让浏览器把当前值落地（读一次布局）：否则「瞬间变黑 + 马上淡入」在同一帧里被合并，看不到淡入
    if (ms > 0 && typeof el.getBoundingClientRect === 'function') el.getBoundingClientRect();
    el.style.transition = 'opacity ' + Math.max(0, ms) + 'ms linear';
    el.style.opacity = String(op);
  }
  return {
    el: el,
    // out = 画面 → 黑；in = 黑 → 画面
    fade: function (dir, ms) { set(dir === 'out' ? 1 : 0, ms); return sleep(ms); },
    snap: function (op) { set(op, 0); },
    get opacity() { return el && el.style ? Number(el.style.opacity) : 0; }
  };
}

/* ---------------- 舞台：把 place / move 落到游戏状态（art 结构：player / anim / sub.npcs / sub.objects） ----------------
   主角：改 state.player；走动时写 state.anim（buildScene 现成的插值，走路帧也现成）
   NPC：改它在对象层里的那个对象（x/y 可以是小数 = 走动中）+ npc.at
   每帧调用 update(now) 推进 NPC 的插值；走完那一刻把坐标落成整数 */
// P38：飞船下落缓动（ease-out quad）；k ∈ [0,1] 是时间进度，返回位移进度
export function dropEase(k) { const x = Math.max(0, Math.min(1, k)); return 1 - (1 - x) * (1 - x); }

export function createStage(state, opts) {
  const o = opts || {};
  const now = typeof o.now === 'function' ? o.now : function () { return (typeof performance !== 'undefined' ? performance.now() : Date.now()); };
  const sleep = o.sleep || defaultSleep;
  const heroName = o.heroName || HERO_NAME;
  const onHeroStep = typeof o.onHeroStep === 'function' ? o.onHeroStep : null;   // 主角每走进 1 格调一次（脚步声）
  let drop = null;                  // 飞船下落 { fx/fy 起点偏移, gx/gy 落点偏移, t0, dur, resolve }
  const temps = [];                 // 临时生成的 { obj, npc }
  const originals = new Map();      // 被演出动过的 NPC：id → 原位置
  const tweens = new Map();         // who → { fx, fy, tx, ty, t0, dur }

  function sub() { return state.sub || (state.sub = {}); }
  function npcRec(who) { return (sub().npcs || []).find(function (n) { return n && (n.id === who || n.npcId === who); }) || null; }
  function objOf(who) { return (sub().objects || []).find(function (ob) { return ob && ob.npcId === who; }) || null; }

  function remember(who, obj, npc) {
    if (originals.has(who) || temps.some(function (t) { return t.npc.id === who; })) return;
    originals.set(who, {
      obj: obj ? { x: obj.x, y: obj.y, dir: obj.dir } : null,
      at: npc && npc.at ? { x: npc.at.x, y: npc.at.y } : null
    });
  }
  // 脚底格 (x,y) → 对象左上角（NPC 对象 1×2：脚在下面那格）
  function putNpc(obj, npc, x, y, final) {
    if (obj) {
      const w = obj.w || 1, hh = obj.h || 1;
      obj.x = x - Math.floor(w / 2);
      obj.y = y - (hh - 1);
    }
    if (npc && final) npc.at = { x: x, y: y };
  }
  function dirOf(fx, fy, tx, ty, fallback) {
    const dx = tx - fx, dy = ty - fy;
    if (!dx && !dy) return fallback || 'down';
    if (Math.abs(dx) >= Math.abs(dy)) return dx > 0 ? 'right' : 'left';
    return dy > 0 ? 'down' : 'up';
  }

  function posOf(who) {
    if (who === 'hero') return state.player ? { x: state.player.x, y: state.player.y, dir: state.player.dir } : null;
    const npc = npcRec(who), obj = objOf(who);
    if (npc && npc.at) return { x: npc.at.x, y: npc.at.y, dir: (obj && obj.dir) || 'down' };
    if (obj) return { x: obj.x + Math.floor((obj.w || 1) / 2), y: obj.y + (obj.h || 1) - 1, dir: obj.dir || 'down' };
    return null;
  }

  function place(p) {
    const who = p.who;
    const x = Number(p.at.x), y = Number(p.at.y);
    tweens.delete(who);
    if (who === 'hero') {
      const prev = state.player || {};
      state.player = { x: x, y: y, dir: p.dir || prev.dir || 'down' };
      state.anim = null;
      state.steps = [];
      if (p.hidden === true) state.heroHidden = true; else delete state.heroHidden;
      return null;
    }
    let npc = npcRec(who), obj = objOf(who);
    if (!npc && !obj) {
      if (!p.sprite) { console.warn('[cutscene] 找不到角色 ' + who + '（要临时生成请给 sprite，如 npc_shrine）'); return null; }
      obj = { type: p.sprite, x: 0, y: 0, w: 1, h: 2, npcId: who };
      npc = { id: who, npcId: who, sprite: p.sprite, fromObject: true, at: { x: x, y: y }, cells: [],
        name: p.name || who, portrait: portraitTypeOf(p.portrait || p.sprite), lines: [], scene: '', role: '', layer: 0, cutscene: true };
      sub().objects = (sub().objects || []).concat([obj]);
      sub().npcs = (sub().npcs || []).concat([npc]);
      temps.push({ obj: obj, npc: npc });
    } else {
      remember(who, obj, npc);
    }
    if (obj && p.dir) obj.dir = p.dir;
    putNpc(obj, npc, x, y, true);
    return null;
  }

  function settle(who) {
    const tw = tweens.get(who);
    if (!tw) return;
    tweens.delete(who);
    if (who === 'hero') {
      state.anim = null;
      state.player = { x: tw.tx, y: tw.ty, dir: tw.dir };
      return;
    }
    putNpc(objOf(who), npcRec(who), tw.tx, tw.ty, true);
  }

  function move(m) {
    const who = m.who;
    const from = posOf(who);
    if (!from) { console.warn('[cutscene] move：找不到角色 ' + who); return null; }
    const tx = Number(m.to.x), ty = Number(m.to.y);
    const dur = Math.max(1, num(m.ms, 600));
    const dir = m.dir || dirOf(from.x, from.y, tx, ty, from.dir);
    const tw = { fx: from.x, fy: from.y, tx: tx, ty: ty, t0: now(), dur: dur, dir: dir };
    if (who === 'hero') {
      delete state.heroHidden;
      state.player = { x: from.x, y: from.y, dir: dir };
      state.steps = [];
      state.anim = { t0: tw.t0, dur: dur, fx: from.x, fy: from.y, tx: tx, ty: ty };
      tw.cells = Math.max(Math.abs(tx - from.x), Math.abs(ty - from.y));
      tw.stepped = 0;
      heroStep(tw, tw.t0);
    } else {
      const obj = objOf(who), npc = npcRec(who);
      remember(who, obj, npc);
      if (obj) obj.dir = dir;
    }
    tweens.set(who, tw);
    return Promise.resolve(sleep(dur)).then(function () { if (tweens.get(who) === tw) settle(who); });
  }

  // 脚步：主角每「迈进」一格响一次（第 i 格在 k = i/cells 时迈出）；格数 = 横竖较大的那个
  function heroStep(tw, tt) {
    if (!onHeroStep || !tw.cells) return;
    const k = Math.max(0, Math.min(1, (tt - tw.t0) / tw.dur));
    const due = Math.min(tw.cells, Math.floor(k * tw.cells + 1e-9) + 1);
    while (tw.stepped < due && tw.stepped < tw.cells && k < 1) { tw.stepped += 1; onHeroStep(tt); }
  }

  // 每帧推进 NPC 插值（主角由 buildScene 读 state.anim 插值；这里只数脚步）+ 飞船下落
  function update(t) {
    const tt = typeof t === 'number' ? t : now();
    for (const [who, tw] of tweens) {
      if (who === 'hero') { heroStep(tw, tt); continue; }
      const k = Math.max(0, Math.min(1, (tt - tw.t0) / tw.dur));
      putNpc(objOf(who), npcRec(who), tw.fx + (tw.tx - tw.fx) * k, tw.fy + (tw.ty - tw.fy) * k, false);
    }
    if (drop) {
      const k = Math.max(0, Math.min(1, (tt - drop.t0) / drop.dur));
      const e = dropEase(k);
      state.shipFly = { ox: drop.gx, oy: drop.fy + (drop.gy - drop.fy) * e, gx: drop.gx, gy: drop.gy,
        wx: k < 1 ? Math.sin(k * Math.PI * 7) * 2 * (1 - e) : 0 };   // P38：先快后慢（ease-out）+ ±2px 正弦摆动，越近地面摆得越小
    }
  }

  // P38（用户 12-20「飞船降落要延长」）：下落位移 = 1 − (1 − k)²（先快后慢，落地前明显减速）；时长拉长后不再是匀速慢飘
  // 飞船：地图上 type=ship 的存档点（L1 = sp-ship）
  function shipRec() { return (sub().savePoints || []).find(function (p) { return p && p.type === 'ship'; }) || null; }
  function shipRect(p) {
    if (!p) return null;
    if (p.rect) return p.rect;
    return p.at ? { x0: p.at.x, y0: p.at.y, x1: p.at.x, y1: p.at.y } : null;
  }
  function hideShip() { if (shipRec()) state.shipFly = { hidden: true }; }
  // P5-2 P2-5：演出开头先藏主角（还在飞船里），脚本第一次 place 主角再出现；showHero = 兜底（finish / 跳过 / 出错都调）
  function hideHero() { state.heroHidden = true; }
  function showHero() { delete state.heroHidden; }
  function landShip() {
    if (!drop) return;
    const d = drop;
    drop = null;
    state.shipFly = { ox: d.gx, oy: d.gy, gx: d.gx, gy: d.gy, wx: 0, landed: true };
    if (d.resolve) d.resolve();
  }
  // shipDrop：返回「落地」时 resolve 的 Promise（震屏 / 音效 / 停顿由 host 接着做）
  function shipDrop(d) {
    const r = shipRect(shipRec());
    if (!r) { console.warn('[cutscene] shipDrop：地图上没有飞船（savePoints 里 type=ship）'); return null; }
    landShip();
    const to = isCell(d.to) ? { x: Number(d.to.x), y: Number(d.to.y) } : { x: r.x0, y: r.y1 };
    const gx = to.x - r.x0, gy = to.y - r.y1;
    const dur = Math.max(1, num(d.ms, 1600));
    const fy = gy + num(d.fromY, -8);
    return new Promise(function (resolve) {
      drop = { fy: fy, gx: gx, gy: gy, t0: now(), dur: dur, resolve: resolve };
      update(drop.t0);
      Promise.resolve(sleep(dur)).then(function () { if (drop && drop.resolve === resolve) landShip(); });
    });
  }

  // 跳过：所有走动立刻落到终点
  function interrupt() { for (const who of [...tweens.keys()]) settle(who); landShip(); }

  // 演出结束回游戏：临时角色删掉，被挪动的 NPC 放回原位
  function restore() {
    interrupt();
    if (temps.length) {
      const tObjs = new Set(temps.map(function (t) { return t.obj; }));
      const tNpcs = new Set(temps.map(function (t) { return t.npc; }));
      sub().objects = (sub().objects || []).filter(function (x) { return !tObjs.has(x); });
      sub().npcs = (sub().npcs || []).filter(function (x) { return !tNpcs.has(x); });
      temps.length = 0;
    }
    for (const [who, org] of originals) {
      const obj = objOf(who), npc = npcRec(who);
      if (obj && org.obj) { obj.x = org.obj.x; obj.y = org.obj.y; if (org.obj.dir) obj.dir = org.obj.dir; else delete obj.dir; }
      if (npc && org.at) npc.at = { x: org.at.x, y: org.at.y };
    }
    originals.clear();
    drop = null;
    delete state.shipFly;
    delete state.heroHidden;
  }

  function actorInfo(who) {
    if (who === 'hero') return { name: heroName, portrait: 'hero' };
    const npc = npcRec(who);
    return npc ? { name: npc.name || who, portrait: npc.portrait || '' } : null;
  }

  return { place: place, move: move, update: update, interrupt: interrupt, restore: restore, posOf: posOf, actorInfo: actorInfo,
    shipDrop: shipDrop, hideShip: hideShip, hideHero: hideHero, showHero: showHero,
    isMoving: function () { return tweens.size > 0 || !!drop; } };
}

/* ---------------- 太空层（1211 第五部分）：全屏 canvas，只在过场期间存在，结束 / 跳过 / 闪光峰值时移除 ----------------
   o：{ parent, before（插在它前面，默认最后）, fixed（true = position:fixed 盖整个视口）, zIndex（默认 42：高于地图和黑幕、低于对话框）,
        now, sleep, raf, caf, seed, shipImg }
   层级：黑幕 40 < 太空层 42 < 闪光 43 < 对话框 45（测试页 / index.html 同一套数）
   时间轴是纯函数 sample(t)（测试直接调），rAF 只负责按 sample 画 */
export function createSpaceLayer(o) {
  const opts = o || {};
  const now = typeof opts.now === 'function' ? opts.now : function () { return (typeof performance !== 'undefined' ? performance.now() : Date.now()); };
  const sleep = opts.sleep || defaultSleep;
  const raf = opts.raf || (typeof requestAnimationFrame === 'function' ? requestAnimationFrame : null);
  const caf = opts.caf || (typeof cancelAnimationFrame === 'function' ? cancelAnimationFrame : function () {});
  const stars = makeStars(undefined, makeRng(opts.seed || 20261211));
  let cv = null, g = null, rafId = 0, t0 = 0;
  let rise = null;     // { t0, dur }
  let fly = null;      // { t0, dur, from, to, sizeFrom, sizeTo }
  let planet = '#4a9ec8';
  let shipImg = opts.shipImg || null;
  let inEnd = 0;       // spaceIn 结束时刻：spaceFly 在它之前到（spaceIn 用了 async）就排队等它播完
  let gen = 0;         // remove() 一次 +1：排队中的 spaceFly 发现层已撤就不再开演

  function getShipImg(doc) {
    if (shipImg || !doc) return shipImg;
    try { const c = doc.createElement('canvas'); if (drawShip(c, 1) !== false) shipImg = c; } catch (err) { shipImg = null; }
    return shipImg;
  }
  function ensure() {
    if (cv) return cv;
    const parent = opts.parent;
    const doc = parent && parent.ownerDocument;
    if (!doc) return null;
    cv = doc.createElement('canvas');
    cv.className = 'space-layer';
    const st = cv.style;
    st.position = opts.fixed ? 'fixed' : 'absolute';
    st.left = '0'; st.top = '0'; st.width = '100%'; st.height = '100%';
    st.zIndex = String(opts.zIndex == null ? 42 : opts.zIndex);
    st.pointerEvents = 'none';
    st.imageRendering = 'pixelated';
    const bw = (opts.fixed && doc.defaultView ? doc.defaultView.innerWidth : parent.clientWidth) || 960;
    const bh = (opts.fixed && doc.defaultView ? doc.defaultView.innerHeight : parent.clientHeight) || 540;
    cv.width = Math.max(32, Math.round(bw / SPACE_PIXEL));
    cv.height = Math.max(18, Math.round(bh / SPACE_PIXEL));
    try { g = cv.getContext('2d'); } catch (err) { g = null; }
    if (g) g.imageSmoothingEnabled = false;
    if (opts.before && opts.before.parentNode === parent) parent.insertBefore(cv, opts.before); else parent.appendChild(cv);
    getShipImg(doc);
    t0 = now();
    if (raf) rafId = raf(frame);
    return cv;
  }

  // 时间轴（t = 绝对毫秒）→ 这一帧的画面状态
  //   spaceIn：前一半只有星海，后一半星球升起、远处出现飞船小点
  //   spaceFly：飞船 6px → 40px 飞向星球，星球同时逼近（zoom 0 → 1），带尾焰
  function sample(t) {
    const v = { t: t - t0, stars: stars, planet: planet, rise: 0, zoom: 0, ship: null, flame: false, pixel: SPACE_PIXEL, shipImg: shipImg };
    if (rise) {
      const k = Math.max(0, Math.min(1, (t - rise.t0) / rise.dur));
      v.rise = Math.max(0, (k - 0.5) / 0.5);
      if (k >= 0.5) v.ship = { x: rise.ship.x, y: rise.ship.y, size: rise.size };
    }
    if (fly) {
      const k = Math.max(0, Math.min(1, (t - fly.t0) / fly.dur));
      v.rise = 1;
      v.zoom = k;
      v.ship = shipAt(k, fly.from, fly.to, fly.sizeFrom, fly.sizeTo);
      v.shipDir = { x: fly.to.x - fly.from.x, y: fly.to.y - fly.from.y };
      v.flame = true;
      v.k = k;
    }
    return v;
  }
  function startFly(p) {
    ensure();
    if (!rise) rise = { t0: now() - 1, dur: 1, ship: { x: 0.72, y: 0.42 }, size: 6 };
    if (p && p.planet) planet = p.planet;
    fly = { t0: now(), dur: Math.max(1, num(p && p.ms, 1800)),
      from: (p && p.shipFrom) || rise.ship, to: (p && p.shipTo) || { x: 0.5, y: 0.55 },
      sizeFrom: num(p && p.sizeFrom, rise.size), sizeTo: num(p && p.sizeTo, 40) };
    return sleep(fly.dur);
  }
  function frame() {
    if (!cv) return;
    if (g) drawSpace(g, cv.width, cv.height, sample(now()));
    if (raf) rafId = raf(frame);
  }

  return {
    sample: sample,
    spaceIn: function (p) {
      ensure();
      if (p && p.planet) planet = p.planet;
      const ship = (p && p.shipFrom) || { x: 0.72, y: 0.42 };
      rise = { t0: now(), dur: Math.max(1, num(p && p.ms, 1600)), ship: ship, size: num(p && p.sizeFrom, 6) };
      fly = null;
      inEnd = rise.t0 + rise.dur;
      return sleep(rise.dur);
    },
    spaceFly: function (p) {
      const wait = inEnd - now();
      if (wait > 0) {                                  // spaceIn 还没播完（它是 async）→ 排在它后面，不抢同一块画布
        const g0 = gen;
        return sleep(wait).then(function () { return gen === g0 ? startFly(p) : null; });
      }
      return startFly(p);
    },
    remove: function () {
      if (rafId && caf) caf(rafId);
      rafId = 0;
      if (cv && cv.parentNode) cv.parentNode.removeChild(cv);
      cv = null; g = null; rise = null; fly = null; inEnd = 0; gen += 1;
    },
    isOn: function () { return !!cv; },
    get canvas() { return cv; }
  };
}

// 全屏闪光（入大气层）：opacity 0 → 0.8（前 25%，线性）→ 峰值回调 + 停在 0.8（20%）→ 0（后 55%）→ 移除元素
//   （实测：不停顿的话，浏览器第一帧晚 ~50ms 起步，峰值只到 0.54，看不出橙色）
export function flashOnce(o) {
  const opts = o || {};
  const sleep = opts.sleep || defaultSleep;
  const parent = opts.parent;
  const doc = parent && parent.ownerDocument;
  const ms = Math.max(0, num(opts.ms, 500));
  const up = Math.round(ms * 0.25), hold = Math.round(ms * 0.2), down = Math.max(0, ms - up - hold);
  let el = null;
  if (doc) {
    el = doc.createElement('div');
    el.className = 'cutscene-flash';
    const st = el.style;
    st.position = opts.fixed ? 'fixed' : 'absolute';
    st.left = '0'; st.top = '0'; st.width = '100%'; st.height = '100%';
    st.zIndex = String(opts.zIndex == null ? 43 : opts.zIndex);
    st.pointerEvents = 'none';
    st.background = opts.color || '#ff8844';
    st.opacity = '0';
    parent.appendChild(el);
  }
  const set = function (op, dur) {
    if (!el) return;
    if (typeof el.getBoundingClientRect === 'function') el.getBoundingClientRect();
    el.style.transition = 'opacity ' + dur + 'ms ' + (op > 0 ? 'linear' : 'ease-in');
    el.style.opacity = String(op);
  };
  const remove = function () { if (el && el.parentNode) el.parentNode.removeChild(el); el = null; };
  const done = (async function () {
    set(0.8, up);
    await sleep(up);
    if (el) el.style.opacity = '0.8';
    if (opts.onPeak) { try { opts.onPeak(); } catch (err) { console.warn('[cutscene] flash onPeak', err); } }
    await sleep(hold);
    set(0, down);
    await sleep(down);
    // 浏览器的过渡比计时晚一两帧：步骤按时结束，元素再晚 150ms 摘（否则 0.2 左右「啪」地消失）
    const me = el;
    if (typeof setTimeout === 'function') setTimeout(function () { if (el === me) remove(); }, 150); else remove();
  })();
  return { done: done, remove: remove, get el() { return el; } };
}

/* ---------------- 字幕（P5-2 A）：say.auto > 0 时用 ----------------
   不出对话框、不显示「按 E」、按键不翻页（它不在 story UI 里）；到 auto 毫秒自动撤掉并 resolve。
   Esc 跳过整段 → 宿主 interrupt() 里 remove()。z 44：盖在太空层（42）/ 闪光（43）上，在对话框（45）下 */
export const SUBTITLE_Z = 44;
function escText(t) { return String(t || '').replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
export function createSubtitle(o) {
  const opts = o || {};
  const sleep = opts.sleep || defaultSleep;
  let el = null;
  let resolveCur = null;
  function remove() {
    if (el && el.parentNode) el.parentNode.removeChild(el);
    el = null;
    const r = resolveCur; resolveCur = null; if (r) r();
  }
  function show(raw) {
    remove();
    const line = resolveLine(raw);   // P10-4：字幕也按语言换主行
    const ms = Math.max(0, num(line && line.auto, 0));
    const parent = opts.parent;
    const doc = parent && parent.ownerDocument;
    if (doc) {
      el = doc.createElement('div');
      el.className = 'cutscene-subtitle';
      const st = el.style;
      st.position = opts.fixed ? 'fixed' : 'absolute';
      st.left = '0'; st.right = '0'; st.bottom = '14%';
      st.zIndex = String(SUBTITLE_Z);
      st.pointerEvents = 'none';
      st.textAlign = 'center';
      st.color = '#fff';
      st.textShadow = '0 0 4px #000, 0 2px 6px #000';
      el.innerHTML = '<p class="subtitle-ja" lang="ja" style="margin:0 0 4px;font-size:22px;line-height:1.6">' + rubyHtml(line.ja, line.jaRuby) + '</p>' +
        (line.zh ? '<p class="subtitle-zh" lang="' + (line.subLang === 'en' ? 'en' : 'zh') + '" style="margin:0;font-size:14px;color:#c9d3dc">' + escText(line.zh) + '</p>' : '');   // A-3：副行标对语言（English 时是英文）
      if (opts.before && opts.before.parentNode === parent) parent.insertBefore(el, opts.before); else parent.appendChild(el);
    }
    const me = el;
    return new Promise(function (r) {
      resolveCur = r;
      sleep(ms).then(function () { if (el === me) remove(); else if (resolveCur === r) { resolveCur = null; r(); } });
    });
  }
  return { show: show, remove: remove, get el() { return el; } };
}

/* ---------------- 对话：沿用游戏的对话框（story.js）+ 立绘，加打字机 ---------------- */
export function createSay(opts) {
  const o = opts || {};
  let resolveCur = null;
  const ui = createStoryUI({
    root: o.root,
    paintPortrait: o.paintPortrait,
    typeMs: o.typeMs === undefined ? TYPE_MS : o.typeMs,
    onType: function (i) { if (o.blip && i % (o.blipEvery || BLIP_EVERY) === 0) o.blip(); },
    onDone: function () { const r = resolveCur; resolveCur = null; if (r) r(); }
  });
  function lineOf(line) {
    const info = o.stage && line.who ? o.stage.actorInfo(line.who) : null;
    const name = line.name || (info && info.name) || line.who || '';
    return {
      who: line.who === 'hero' ? 'hero' : name,
      name: name,
      ja: line.ja || '',
      jaRuby: line.jaRuby || '',
      zh: line.zh || '',
      portrait: portraitTypeOf(line.portrait || (info && info.portrait) || '')
    };
  }
  function say(line) {
    return new Promise(function (r) {
      resolveCur = r;
      if (!ui.open({ id: 'cutscene', portrait: '', lines: [lineOf(line)] })) { resolveCur = null; r(); }
    });
  }
  function interrupt() { const r = resolveCur; resolveCur = null; ui.close(); if (r) r(); }
  return { say: say, interrupt: interrupt, lineOf: lineOf, ui: ui };
}

/* ---------------- 浏览器宿主：黑幕 + 舞台 + 对话 + 音乐音效 ----------------
   o：{ fadeEl, storyRoot, paintPortrait, state(=art), now, sleep, restoreOnFinish, heroName, bgm, sfx,
        layerParent（太空层 / 闪光挂在哪：默认 fadeEl 的父元素）, layerBefore（插在谁前面：默认 storyRoot → 在对话框下面）,
        fixedLayers（游戏里 true：fixed 盖视口）, shakeEl（落地震屏的元素：测试页 = 地图 canvas）, raf, caf, landLead }
   bgm / sfx 默认用正式模块（js/audio/bgm.js、sfx.js）；测试可注入桩 */
export const LAND_SFX_LEAD = 950;      // shipLand 的重击在音效开始后约 0.95 秒 → 提前这么久放，重击对准落地
export const LAND_HOLD_MS = 300;       // 落地后停 300ms 再往下
export const SHAKE = { px: 2, ms: 120 };

export function createDomHost(o) {
  const opts = o || {};
  const sleep = opts.sleep || defaultSleep;
  const bgm = opts.bgm || bgmMod;
  const sfx = opts.sfx || sfxHit;
  const now = typeof opts.now === 'function' ? opts.now : function () { return (typeof performance !== 'undefined' ? performance.now() : Date.now()); };
  const fade = createFadeLayer(opts.fadeEl, { sleep: sleep });
  const stage = createStage(opts.state, { now: opts.now, sleep: sleep, heroName: opts.heroName,
    onHeroStep: function (t) { footstep(t, sfx); } });
  const layerParent = opts.layerParent || (opts.fadeEl && opts.fadeEl.parentNode) || null;
  const layerBefore = opts.layerBefore || opts.storyRoot || null;
  const space = createSpaceLayer({ parent: layerParent, before: layerBefore, fixed: !!opts.fixedLayers, now: now, sleep: sleep,
    raf: opts.raf, caf: opts.caf });
  let flashFx = null;
  let alive = true;                                   // 跳过后：还没跑完的延时动作（落地音效 / 震屏）不再执行
  function shake() {
    const el = opts.shakeEl;
    if (!el || !el.style) return;
    const seq = [[SHAKE.px, 0], [-SHAKE.px, SHAKE.px / 2], [SHAKE.px / 2, -SHAKE.px], [0, 0]];
    const stepMs = SHAKE.ms / seq.length;
    seq.forEach(function (d, i) {
      setTimeout(function () { el.style.transform = d[0] || d[1] ? 'translate(' + d[0] + 'px,' + d[1] + 'px)' : ''; }, Math.round(i * stepMs));
    });
  }
  const subtitle = createSubtitle({ parent: layerParent, before: layerBefore, fixed: !!opts.fixedLayers, sleep: sleep });
  const sayer = createSay({ root: opts.storyRoot, paintPortrait: opts.paintPortrait, stage: stage, typeMs: opts.typeMs,
    blip: function () { sfx('typewriter'); } });
  return {
    stage: stage,
    fadeLayer: fade,
    sayer: sayer,
    // 开头（跳过 place / bgm / sfx / wait 这些看不见的准备步）是「淡入」→ 先黑屏再淡入；否则直接见画面
    begin: function (steps) {
      alive = true;
      fade.snap(startsBlack(steps) ? 1 : 0);
      if ((steps || []).some(function (st) { return stepKind(st) === 'shipDrop'; })) stage.hideShip();   // 落下来之前地图上没有飞船
      if (placesHero(steps)) stage.hideHero();      // P5-2 P2-5：脚本会 place 主角 → 在那之前主角不在地图上
    },
    space: space,
    spaceIn: function (p) { return space.spaceIn(p); },
    spaceFly: function (p) { return space.spaceFly(p); },
    // 闪光峰值：撤掉太空层 + 黑幕 → 淡出后看到的就是地图
    flash: function (p) {
      if (flashFx) flashFx.remove();
      flashFx = flashOnce({ parent: layerParent, fixed: !!opts.fixedLayers, color: p.color, ms: p.ms, sleep: sleep,
        onPeak: function () { space.remove(); fade.snap(0); } });
      return flashFx.done;
    },
    shipDrop: function (p) {
      const lead = opts.landLead == null ? LAND_SFX_LEAD : opts.landLead;
      if (p.sfx !== false) {
        const at = Math.max(0, p.ms - lead);
        Promise.resolve(at ? sleep(at) : null).then(function () { if (alive) sfx('shipLand'); });
      }
      const landed = stage.shipDrop(p);
      if (!landed) return null;
      return landed.then(function () {
        if (!alive) return null;
        shake();
        return sleep(LAND_HOLD_MS);
      });
    },
    fade: function (dir, ms) { return fade.fade(dir, ms); },
    place: function (p) { return stage.place(p); },
    move: function (m) { return stage.move(m); },
    subtitle: subtitle,
    // P5-2 A：auto > 0 → 字幕（到点自动往下）；不传 auto → 原来的对话框（等按键），行为不变
    say: function (line) { return line && Number(line.auto) > 0 ? subtitle.show(line) : sayer.say(line); },
    bgm: function (id) { if (id) return bgm.play(id); bgm.stop(); return null; },
    sfx: function (name) { return sfx(name); },
    interrupt: function () {
      alive = false;
      sayer.interrupt(); stage.interrupt();
      stage.showHero();                               // P5-2 P2-5 兜底：Esc 跳过 → 主角无条件现身（后面的 place 不会再执行）
      space.remove(); subtitle.remove();              // 跳过：太空层 / 字幕 / 闪光立刻撤
      if (flashFx) { flashFx.remove(); flashFx = null; }
      if (opts.shakeEl && opts.shakeEl.style) opts.shakeEl.style.transform = '';
    },
    finish: function (res) {
      stage.showHero();                               // P5-2 P2-5 兜底：演完 / 跳过 / 出错都走这里 → 主角无条件现身，绝不留隐身
      space.remove(); subtitle.remove();
      if (flashFx) { flashFx.remove(); flashFx = null; }
      if (res && res.skipped) fade.snap(0);          // 跳过：黑幕立刻撤掉
      if (opts.restoreOnFinish) { stage.restore(); fade.snap(0); }
    }
  };
}

// 右上角「スキップ」按钮 + Esc 键。返回卸载函数。
export function installSkip(o) {
  const opts = o || {};
  const onSkip = typeof opts.onSkip === 'function' ? opts.onSkip : function () {};
  const target = opts.target || (typeof window !== 'undefined' ? window : null);
  let btn = null;
  if (opts.parent && opts.parent.ownerDocument) {
    btn = opts.parent.ownerDocument.createElement('button');
    btn.type = 'button';
    btn.className = 'cutscene-skip';
    btn.textContent = opts.label || tMain('cutscene.skip');
    btn.addEventListener('click', function (ev) { ev.stopPropagation(); onSkip(); });
    opts.parent.appendChild(btn);
  }
  const onKey = function (ev) {
    if (ev.key !== (opts.key || 'Escape')) return;
    ev.preventDefault();
    if (ev.stopImmediatePropagation) ev.stopImmediatePropagation();   // 演出中 Esc 不要再打开菜单
    onSkip();
  };
  if (target && target.addEventListener) target.addEventListener('keydown', onKey, true);
  return function () {
    if (btn && btn.parentNode) btn.parentNode.removeChild(btn);
    if (target && target.removeEventListener) target.removeEventListener('keydown', onKey, true);
  };
}

// 读演出脚本：levels/n5/cutscene-<id>.json（loader = app/data.js 的 loadJson）
export async function loadCutscene(id, loader) {
  if (typeof loader !== 'function') return null;
  return loader('levels/n5/cutscene-' + id + '.json');
}

/* ---------------- 开场：主流程只调这一个（第二阶段接入用） ----------------
   o：{ save, isNew, script, host, onSave(save), onEnter(save, info), onStart(cutscene), force, cutsceneOpts }
   · P5-2 C1：只有新游戏（isNew:true）才播；读档（不论有没有 seenIntro）且没 force → 不播，直接 onEnter
   · 播完或跳过 → save.seenIntro = true → onSave → onEnter
   · 脚本坏了 / 没有 → 不播也不记 seenIntro（下次数据好了还能看到），直接进游戏 */
export async function playIntro(o) {
  const opts = o || {};
  const enter = function (save, info) { if (opts.onEnter) opts.onEnter(save, info); };
  if (!opts.force && !introNeeded(opts.save, { isNew: opts.isNew })) {
    enter(opts.save, { played: false, reason: 'load' });
    return { played: false, save: opts.save };
  }
  const cs = createCutscene(opts.host, opts.cutsceneOpts);
  if (opts.onStart) opts.onStart(cs);
  const res = await cs.run(opts.script);
  if (!res.ok) {
    console.warn('[cutscene] 开场脚本不可用：' + (res.errors || []).slice(0, 3).join('；'));
    enter(opts.save, { played: false, reason: 'bad-script', errors: res.errors });
    return { played: false, save: opts.save, result: res };
  }
  const save = markIntroSeen(opts.save);
  if (opts.onSave) opts.onSave(save);
  enter(save, { played: true, skipped: res.skipped });
  return { played: true, save: save, result: res };
}
