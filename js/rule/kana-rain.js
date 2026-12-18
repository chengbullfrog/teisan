// teisan · rule/kana-rain（P6：假名雨「ことばの あめ」—— 任务书 docs/tasks/P6-假名雨-武器-解锁.md 第二节）
// 纯逻辑：不碰 DOM、不改 save（只有 applyRainCoins 返回加了金币的新存档）。由 app/kana-rain.js 驱动，view/panels/kana-rain.js 画。
//   玩法：3 条轨道往下掉假名，按目标词的顺序接住；接错扣 1 心（共 3 心）；
//         P12-1（12-14 用户）：「当前要接的那个假名」掉出屏幕 = 漏接，也扣 1 心（同接错一档）；干扰假名掉下去不扣；
//         拼完一词 → 爆炸 300ms + 换下一词 + 速度 ×1.08（上限 3 倍）；拼对 5 词通过。
//   词只从 save.learned.words 抽（绝不抽未学词）；不消耗任何资源；每词 +1 金币，通过再 +10。
//   P6 补（甜心裁决 11.3）：金币只在通关时结算 —— st.coins 只是显示用的累计，写存档由 app 层在 win 时做一次；Esc / 失败作废。
//   状态对象由 newRain 生成，stepRain / moveRain / grabRain 原地推进并返回事件（与 memory-flip 同风格，rng 注入可复现）。
import { getLang, learnedOf, meaningOf, rectDistance, syllSplit, toHiragana } from '../core.js';

export const RAIN_LANES = 3;
export const RAIN_HEARTS = 3;
export const RAIN_WIN_WORDS = 5;
export const RAIN_SPEED_MUL = 1.08;
export const RAIN_SPEED_CAP = 3;                  // 上限 = 初始速度 × 3
export const RAIN_BASE_SPEED = 60 / 180;          // 屏高/秒：每帧位移 = 屏高 / 180（60fps）≈ 3 秒穿过屏幕
export const RAIN_BURST_MS = 300;                 // 拼完一词的爆炸
export const RAIN_COIN_PER_WORD = 1;
export const RAIN_COIN_CLEAR = 10;
export const RAIN_SPAWN_Y = -0.12;                // 新假名从屏幕上沿外一点进场
export const RAIN_LANE_GAP_MS = [200, 900];       // 一条轨道空出来后，隔这么久再掉下一个（随机，错开三条轨道）
const RAIN_MAX_DT_MS = 100;                            // 切后台回来不瞬移

// 干扰假名（P6 补，甜心裁决 11.2：「随机」收窄）：不再从全表五十音抽，只从
//   ① 下 1~2 词的假名（预抽好的 st.queue）+ ② 本词假名的易混假名（清↔浊↔半浊、拗音↔直音）里抽
export const RAIN_QUEUE = 2;                      // 预抽「下 1~2 词」
export const RAIN_CONFUSE_GROUPS = ['かが', 'きぎ', 'くぐ', 'けげ', 'こご', 'さざ', 'しじ', 'すず', 'せぜ', 'そぞ',
  'ただ', 'ちぢ', 'つづ', 'てで', 'とど', 'はばぱ', 'ひびぴ', 'ふぶぷ', 'へべぺ', 'ほぼぽ'];
const RAIN_YOUON_BASE = 'きぎしじちぢにひびぴみり';   // い段：可接 ゃ ゅ ょ
const RAIN_SMALL_Y = ['ゃ', 'ゅ', 'ょ'];

function rainVoiceMates(c) {
  const g = RAIN_CONFUSE_GROUPS.filter(function (x) { return x.indexOf(c) !== -1; })[0];
  return g ? g.split('') : [c];
}
// 一个音节的易混假名（不含自己）：か→が；は→ば ぱ；き→ぎ きゃ きゅ きょ；しゃ→し しゅ しょ じゃ …
export function rainConfusables(syll) {
  const s = String(syll || '');
  const out = [];
  const add = function (k) { if (k && k !== s && out.indexOf(k) === -1) out.push(k); };
  const small = s.length === 2 && RAIN_SMALL_Y.indexOf(s[1]) !== -1 ? s[1] : '';
  const base = small ? s[0] : s;
  if (base.length !== 1) return out;
  for (const m of rainVoiceMates(base)) {
    add(small ? m + small : m);
    if (RAIN_YOUON_BASE.indexOf(m) === -1) continue;
    if (small) add(m);
    for (const y of RAIN_SMALL_Y) add(m + y);
  }
  return out;
}

// 干扰池 = 下 1~2 词的假名 ∪ 本词各音节的易混假名（去掉当前所需的那个）
export function rainDistractPool(target, queue, need) {
  const out = [];
  const add = function (k) { if (k && k !== need && out.indexOf(k) === -1) out.push(k); };
  for (const w of (Array.isArray(queue) ? queue : []).slice(0, RAIN_QUEUE)) for (const k of (w && w.sylls) || []) add(k);
  for (const k of (target && target.sylls) || []) for (const c of rainConfusables(k)) add(c);
  return out;
}

function rainRand01(rng) {
  const r = typeof rng === 'function' ? Number(rng()) : Math.random();
  return Math.max(0, Math.min(0.999999, Number.isFinite(r) ? r : 0));
}
function rainPickOne(list, rng) { return list[Math.floor(rainRand01(rng) * list.length)]; }

// 题库：只取已学词（save.learned.words），有读音的才要；读音统一平假名、按音节切（拗音 しゃ 算一块）
export function rainPool(save, wordsById) {
  const map = wordsById instanceof Map ? wordsById : new Map();
  const seen = new Set();
  const out = [];
  for (const id of learnedOf(save).words) {
    if (seen.has(id)) continue;
    seen.add(id);
    const w = map.get(id);
    if (!w || !w.reading) continue;
    const reading = toHiragana(w.reading);
    const sylls = syllSplit(reading);
    if (!sylls.length) continue;
    out.push({ id: w.id, word: w.word || reading, reading: reading, sylls: sylls, zh: meaningOf(w), en: Array.isArray(w.en) && w.en.length ? String(w.en[0]) : '' });
  }
  return out;
}

// 抽词：优先本局没出过的；都出过了再从全池抽（池 ≥2 时不与上一词重复）
export function pickRainWord(pool, usedIds, rng, lastId) {
  const list = Array.isArray(pool) ? pool : [];
  if (!list.length) return null;
  const used = Array.isArray(usedIds) ? usedIds : [];
  let cand = list.filter(function (w) { return used.indexOf(w.id) === -1; });
  if (!cand.length) cand = list.length > 1 ? list.filter(function (w) { return w.id !== lastId; }) : list;
  return rainPickOne(cand, rng);
}

// 接受判定：抓到的假名 === 目标词「下一个待填」的音节；已填满 → false
export function matchCatch(target, filled, kana) {
  const need = target && Array.isArray(target.sylls) ? target.sylls : [];
  const n = Array.isArray(filled) ? filled.length : 0;
  if (n >= need.length) return false;
  return kana === need[n];
}

// 速度递增：×1.08，封顶 = 初始 × 3
export function nextSpeed(speed, base) {
  const b = Number(base) > 0 ? Number(base) : RAIN_BASE_SPEED;
  return Math.min(b * RAIN_SPEED_CAP, (Number(speed) || b) * RAIN_SPEED_MUL);
}

// 金币：只加 coins，别的字段一律不动（不扣假名 / HP / 金币）
export function applyRainCoins(save, n) {
  const s = Object.assign({}, save || {});
  const add = Math.max(0, Math.floor(Number(n) || 0));
  s.coins = (Number(s.coins) || 0) + add;
  return s;
}

// 贩卖机：地图对象里 type==='vending' 的矩形；cell 到矩形最近点曼哈顿距离 ≤1 算「在旁边」
export function vendingRect(o) {
  return { x0: o.x, y0: o.y, x1: o.x + (o.w || 1) - 1, y1: o.y + (o.h || 1) - 1 };
}
export function vendingsOf(sub) {
  const objs = sub && Array.isArray(sub.objects) ? sub.objects : [];
  return objs.filter(function (o) { return o && o.type === 'vending'; });
}
export function vendingNear(sub, cell) {
  return vendingsOf(sub).filter(function (o) { return rectDistance(vendingRect(o), cell) <= 1; })[0] || null;
}
export function vendingAt(sub, cell) {
  return vendingsOf(sub).filter(function (o) { return rectDistance(vendingRect(o), cell) === 0; })[0] || null;
}

// ---------- 一局的状态 ----------
export function newRain(pool, rng) {
  const st = {
    pool: Array.isArray(pool) ? pool : [],
    lanes: RAIN_LANES, sel: 1,
    hearts: RAIN_HEARTS, done: 0, status: 'play',
    base: RAIN_BASE_SPEED, speed: RAIN_BASE_SPEED,
    target: null, queue: [], filled: [], used: [],
    drops: [], laneWait: [], seq: 0, t: 0,
    burst: null, coins: 0, missAt: null
  };
  if (!st.pool.length) { st.status = 'empty'; return st; }
  rainNextWord(st, rng);
  return st;
}

function rainDraw(st, rng) {
  const tail = st.queue.length ? st.queue[st.queue.length - 1] : st.target;
  const w = pickRainWord(st.pool, st.used, rng, tail ? tail.id : null);
  if (st.used.indexOf(w.id) === -1) st.used.push(w.id);
  return w;
}

// 换词：从预抽队列取下一个，再把队列补满 RAIN_QUEUE 个（干扰假名要用「下 1~2 词」）
function rainNextWord(st, rng) {
  st.target = st.queue.length ? st.queue.shift() : rainDraw(st, rng);
  while (st.queue.length < RAIN_QUEUE) st.queue.push(rainDraw(st, rng));
  st.filled = [];
  st.drops = [];
  // 三条轨道错开进场：0 / 1 / 2 档延迟随机分给三条
  const order = [0, 1, 2].sort(function () { return rainRand01(rng) - 0.5; });
  st.laneWait = order.map(function (k) { return k * 450; });
}

function rainNeedKana(st) { return st.target ? st.target.sylls[st.filled.length] : null; }

function rainSpawnKana(st, rng) {
  const need = rainNeedKana(st);
  // 屏幕上还没有「下一个要的」→ 这次就掉它（保证总能接到）；否则掉干扰：
  //   一半取本词里别的音节，一半取干扰池（下 1~2 词的假名 + 易混假名）；哪边空了就用另一边，都空就再掉所需
  if (need && !st.drops.some(function (d) { return d.kana === need; })) return need;
  const others = st.target.sylls.filter(function (k) { return k !== need; });
  const pool = rainDistractPool(st.target, st.queue, need);
  if (others.length && (!pool.length || rainRand01(rng) < 0.5)) return rainPickOne(others, rng);
  if (pool.length) return rainPickOne(pool, rng);
  return need;
}

// 推进 dt 毫秒：下落、漏接（落到底消失）、空轨道补假名、爆炸计时
//   P12-1：落到底的是「当前要接的那个假名」→ 扣 1 心（一帧最多扣 1 次，事件 need:true），心扣光 → lose；
//          别的（干扰 / 本词后面的音节）掉下去只发 miss 事件，不扣
export const RAIN_MISS_SHOW_MS = 900;             // 「のがした…」显示多久
export function stepRain(st, dtMs, rng) {
  const events = [];
  if (!st || st.status !== 'play') return events;
  const dt = Math.max(0, Math.min(RAIN_MAX_DT_MS, Number(dtMs) || 0));
  st.t += dt;
  if (st.burst && st.t >= st.burst.until) st.burst = null;
  const dy = st.speed * dt / 1000;
  const need = rainNeedKana(st);
  let lost = false;
  const keep = [];
  for (const d of st.drops) {
    d.y += dy;
    if (d.y >= 1) {
      const isNeed = !lost && need != null && d.kana === need;
      if (isNeed) {
        lost = true;
        st.hearts = Math.max(0, st.hearts - 1);
        st.missAt = st.t;
      }
      events.push(isNeed ? { type: 'miss', kana: d.kana, lane: d.lane, need: true, hearts: st.hearts } : { type: 'miss', kana: d.kana, lane: d.lane });
      continue;
    }
    keep.push(d);
  }
  st.drops = keep;
  if (lost && st.hearts <= 0) {
    st.status = 'lose';
    st.drops = [];
    events.push({ type: 'lose', kana: need });
    return events;
  }
  for (let lane = 0; lane < st.lanes; lane += 1) {
    if (st.drops.some(function (d) { return d.lane === lane; })) continue;
    st.laneWait[lane] = (st.laneWait[lane] || 0) - dt;
    if (st.laneWait[lane] > 0) continue;
    st.seq += 1;
    st.drops.push({ id: st.seq, lane: lane, kana: rainSpawnKana(st, rng), y: RAIN_SPAWN_Y });
    st.laneWait[lane] = RAIN_LANE_GAP_MS[0] + rainRand01(rng) * (RAIN_LANE_GAP_MS[1] - RAIN_LANE_GAP_MS[0]);
  }
  return events;
}

// ← → 选轨道（不循环，撞边停住）
export function moveRain(st, delta) {
  if (!st || st.status !== 'play') return st ? st.sel : 0;
  st.sel = Math.max(0, Math.min(st.lanes - 1, st.sel + (delta < 0 ? -1 : delta > 0 ? 1 : 0)));
  return st.sel;
}

// 抓当前轨道最下方（已进屏）的假名：对 → 填入；填满 → 爆炸、+1 币、提速、换词 / 第 5 词通过 +10；错 → 扣 1 心，0 心失败
export function grabRain(st, rng) {
  if (!st || st.status !== 'play') return { type: 'idle' };
  const inLane = st.drops.filter(function (d) { return d.lane === st.sel && d.y >= 0; })
    .sort(function (a, b) { return b.y - a.y; });
  const d = inLane[0];
  if (!d) return { type: 'empty' };
  st.drops = st.drops.filter(function (x) { return x !== d; });
  if (!matchCatch(st.target, st.filled, d.kana)) {
    st.hearts = Math.max(0, st.hearts - 1);
    if (st.hearts <= 0) { st.status = 'lose'; return { type: 'lose', kana: d.kana }; }
    return { type: 'wrong', kana: d.kana, hearts: st.hearts };
  }
  st.filled.push(d.kana);
  if (st.filled.length < st.target.sylls.length) return { type: 'fill', kana: d.kana };
  const word = st.target;
  st.done += 1;
  let coins = RAIN_COIN_PER_WORD;
  st.burst = { word: word.word, reading: word.reading, until: st.t + RAIN_BURST_MS };
  if (st.done >= RAIN_WIN_WORDS) {
    coins += RAIN_COIN_CLEAR;
    st.coins += coins;
    st.status = 'win';
    st.drops = [];
    return { type: 'win', word: word, coins: coins };
  }
  st.coins += coins;
  st.speed = nextSpeed(st.speed, st.base);
  rainNextWord(st, rng);
  return { type: 'word', word: word, coins: coins };
}

// P11-3 兜底：卡死检测 —— 「进行中（status = play）却连续 RAIN_STUCK_FRAMES 帧状态一点没变」= 卡死。
//   结束画面（win / lose / empty）等玩家按键是正常的静止，不算。watch 由调用方保存：{ sig, n }
export const RAIN_STUCK_FRAMES = 300;
export function rainSig(st) {
  if (!st) return '';
  return [st.status, Math.round((Number(st.t) || 0) * 1000), st.sel, st.hearts, st.done, (st.filled || []).length,
    (st.drops || []).map(function (d) { return d.id + ':' + Math.round(d.y * 1e4); }).join(',')].join('|');
}
export function rainStuckTick(watch, st) {
  const w = watch || { sig: null, n: 0 };
  if (!st || st.status !== 'play') { w.sig = null; w.n = 0; return false; }
  const sig = rainSig(st);
  w.n = sig === w.sig ? w.n + 1 : 0;
  w.sig = sig;
  return w.n >= RAIN_STUCK_FRAMES;
}

// 给 view 的只读快照（view 层不许 import core / rule 的状态细节，只吃这份）
// A-1（12-14 用户：撤销 P6 甜心裁决 11.1「显示假名」→ 不显示假名，靠记忆）：
//   目标区只给「汉字面」+ 释义，假名一律不出现 —— 送り仮名 / 片假名 / 纯假名词里的假名都换成 ○
//   例：食べる → 食○○；かえる / テレビ → ''（没有汉字 → 面是空的，只靠释义）
export const RAIN_FACE_MASK = '○';
export function rainFaceOf(word) {
  const s = String(word == null ? '' : word);
  if (!/[\u3400-\u9fff々]/.test(s)) return '';
  return s.replace(/[\u3041-\u309f\u30a0-\u30ffｦ-ﾟ]/g, RAIN_FACE_MASK);
}
// 释义：副行语言是英文且有英文 → 英文；否则中文（没有中文也给英文兜底）
//   words.json 有 8 条释义写成「嫌い|讨厌的」（词本身混进了释义，数据问题已报甜心）→ 取最后一个「|」后面；残留的假名一律 ○，保证目标区不漏答案
export function rainGlossOf(t) {
  if (!t) return '';
  const zh = String(t.zh || ''), en = String(t.en || '');
  const g = getLang() === 'en' ? (en || zh) : (zh || en);
  return g.split('|').pop().replace(/[\u3041-\u309f\u30a0-\u30ffｦ-ﾟ]/g, RAIN_FACE_MASK).trim();
}

export function rainSnapshot(st) {
  return {
    status: st.status, lanes: st.lanes, sel: st.sel,
    hearts: st.hearts, heartsMax: RAIN_HEARTS, done: st.done, need: RAIN_WIN_WORDS,
    word: st.target ? st.target.word : '', face: st.target ? rainFaceOf(st.target.word) : '', gloss: rainGlossOf(st.target), reading: st.target ? st.target.reading : '', sylls: st.target ? st.target.sylls.slice() : [], filled: st.filled.length,
    drops: st.drops.map(function (d) { return { id: d.id, lane: d.lane, kana: d.kana, y: d.y }; }),
    burst: st.burst ? { word: st.burst.word, reading: st.burst.reading } : null,
    missed: st.missAt != null && st.t - st.missAt < RAIN_MISS_SHOW_MS,
    coins: st.coins, prize: RAIN_WIN_WORDS * RAIN_COIN_PER_WORD + RAIN_COIN_CLEAR, speedX: Math.round((st.speed / st.base) * 100) / 100
  };
}
