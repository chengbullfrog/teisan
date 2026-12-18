// teisan · core/cards（P4-6 B：小怪卡收集 —— 纯逻辑；不碰 DOM、不改入参）
// 数据：levels/n5/cards.json（甜心生成）{ count, cap, tiers, cards: [{ id, stage, tier, color, art, words:[2], name, rarity, price, boss, intro?, portrait? }] }
// 解锁规则（用户 2026-12-04 定）：
//   - 怪 ID（card.art，m001…）按关卡分配；每关的「出场名单」= 本关小怪卡里出现过的 ID（数据给多少就是多少）
//   - 打赢一只本关小怪（出场名单里抽一个 ID）→ 存档记 defeatedTag(关卡, ID)，并从「同关 + 同 ID + 还没解锁」的卡里随机开一张
//     （同 ID 不同底色 = 同一只怪的不同版本；只开本关的）
//   - BOSS 卡：打赢对应 Boss（b00N ↔ bossN）就解锁；价格按阶梯（BOSS_CARD_PRICES）
// 存档：save.cards = { owned: [已买], seen: [已解锁] }；没有进度时不写字段（存档往返断言要求形状不变），
//   读一律经 cardSaveOf → 默认 { owned: [], seen: [] }；旧档升级不丢字段
// 词条：卡上的 2 个词按关卡选词表 —— L1~L3 → levels/n5/words.json，L4~L7 → levels/n4/words.json（两表 id 重叠，不能混查）
import { DEFAULT_PROGRESSION, defeatedTag } from '../core.js';
import { rainbowDropTable } from './rainbow-drop.js';

export const CARD_CAP = 680;
export const BOSS_CARD_PRICES = { L1: 200, L2: 250, L3: 300, L4: 380, L5: 450, L6: 520, L7: 600 };

function stageNum(stage) {
  const m = /^L(\d+)$/.exec(String(stage || ''));
  return m ? Number(m[1]) : 0;
}

// 关卡 → 词表：L4 起是 N4
export function cardWordLevel(stage) {
  return stageNum(stage) >= 4 ? 'n4' : 'n5';
}

function strList(v) {
  return Array.isArray(v) ? Array.from(new Set(v.filter(function (x) { return typeof x === 'string' && x; }))) : [];
}

// cards.json → { ok, cap, tiers, list, byId, bad }（坏卡丢掉、计数）
export function normalizeCards(raw) {
  const src = raw && Array.isArray(raw.cards) ? raw.cards : [];
  const list = [];
  const byId = {};
  let bad = 0;
  for (const c of src) {
    if (!c || typeof c.id !== 'string' || !c.id || typeof c.stage !== 'string' || byId[c.id]) { bad += 1; continue; }
    const card = {
      id: c.id, stage: c.stage, tier: Number(c.tier) || stageNum(c.stage) || 1,
      color: typeof c.color === 'string' ? c.color : '#33313a',
      art: typeof c.art === 'string' ? c.art : '',
      words: strList(c.words),
      name: typeof c.name === 'string' && c.name ? c.name : c.id,
      rarity: Number(c.rarity) || 1,
      price: Math.max(0, Math.round(Number(c.price) || 0)),
      boss: c.boss === true
    };
    // P11-8：小怪全身图（可选，甜心补数据）。只收安全的相对路径 *.png；文件名带「-横」= 横版卡
    const img = cardImgPath(c.img);
    if (img) card.img = img;
    if (c.wide === true) card.wide = true;
    if (c.rainbow === true) card.rainbow = true;      // P12-10：炫彩版（甜心出数据时标）
    // P13-1：新 id 方案 mXX-cN / mXX-rb 的配套字段（有就带上；代码一律从字段读，不解析 id）
    const cno = Math.trunc(Number(c.colorNo));
    if (cno >= 1 && cno <= 7) {
      card.colorNo = cno;
      // 「颜色 = 关卡」（用户 12-14 确认）：mXX-cN 的 N 就是第 N 关 —— 关卡按色号算（词表 N5/N4、本关名单、黑市按关筛选都跟着走）。
      //   甜心 4203d01 的数据把普通卡 stage 全写成 L1，但 c4~c7 的词是 N4 id → 按 stage 走会用 N5 词表查错词；这里以色号为准
      card.stage = 'L' + cno;
      card.tier = cno;
    }
    if (typeof c.bossId === 'string' && c.bossId) card.bossId = c.bossId;
    if (typeof c.colorName === 'string' && c.colorName) card.colorName = c.colorName;   // P13-2：旧数据没有 colorNo 时按色名对色号
    if (c.buyable === false) card.buyable = false;    // P12-10：数据也可直接标不能买
    if (!card.boss && typeof c.intro === 'string' && c.intro) card.intro = c.intro;   // P17-a B：普通卡也可带介绍（甜心补数据；没有就只显示档案）
    if (typeof c.introZh === 'string' && c.introZh) card.introZh = c.introZh;         // P18-1：介绍的中文副行（甜心 14f0d93 补；BOSS 卡有就也带）
    if (typeof c.introRuby === 'string' && c.introRuby) card.introRuby = c.introRuby; // 甜心 418ad4e：介绍注音 {漢字|よみ}（view 用 rubyHtml 渲染）
    if (card.boss) {
      card.intro = typeof c.intro === 'string' ? c.intro : '';
      card.portrait = typeof c.portrait === 'string' ? c.portrait : card.art;
    }
    list.push(card);
    byId[card.id] = card;
  }
  const cap = Math.max(list.length, Math.round(Number(raw && raw.cap) || CARD_CAP));
  const tiers = raw && raw.tiers && typeof raw.tiers === 'object' ? Object.assign({}, raw.tiers) : {};
  const out = { ok: list.length > 0, cap: cap, tiers: tiers, list: list, byId: byId, bad: bad };
  out.drops = rainbowDropTable(out, raw && raw.rainbowDrops);   // P13-3：炫彩掉落表（数据没给 → 每只 BOSS 掉自己的 BOSS 卡）
  if (raw && Number(raw.bossWideRate) > 0 && Number(raw.bossWideRate) <= 1) out.bossWideRate = Number(raw.bossWideRate);   // P14-1：重打 BOSS 掉横版炫彩的概率（没给 = 5%）
  if (raw && Number.isFinite(Number(raw.shelfRefreshCost)) && Number(raw.shelfRefreshCost) >= 0) out.shelfRefreshCost = Math.floor(Number(raw.shelfRefreshCost));   // P14-4：货架刷新价（没给 = 10）
  out.colorWeights = cardColorWeights(raw && raw.colorWeights);   // P13-2：7 色权重（数据没给 → DEFAULT_PROGRESSION.colorWeights）
  return out;
}

// ---- P11-8 卡面 ----
// 图区固定 112px、object-fit: contain（全身不裁切）；横版卡在网格里占 2 格
export const CARD_ART_H = 112;
export const CARD_WIDE_MARK = '-横';
function cardImgPath(v) {
  if (typeof v !== 'string') return '';
  const s = v.trim().replace(/^\.?\//, '');
  if (!s || s.indexOf('..') !== -1 || /^[a-z]+:/i.test(s) || !/\.png$/i.test(s)) return '';
  return /^assets\//.test(s) ? s : 'assets/enemies/' + s;
}
// 卡面图：BOSS = 立绘；小怪 = 数据里的 img（没有 → ''，视图退回编号）
export function cardArtSrc(card) {
  if (!card) return '';
  if (card.boss) return 'assets/portraits/' + (card.portrait || card.art) + '.png';
  return card.img || '';
}
// 横版卡：BOSS 全部 + 图名带「-横」的（用户标过的 4 张 t3 影忍）+ 数据显式 wide:true
export function cardIsWide(card) {
  if (!card) return false;
  if (card.boss || card.wide === true) return true;
  const f = String(card.img || '').replace(/\.png$/i, '');
  return f.slice(-CARD_WIDE_MARK.length) === CARD_WIDE_MARK;
}

// 价格：BOSS 卡按阶梯（数据里的 price 只作兜底），小怪卡按数据
export function cardPrice(card) {
  if (!card) return 0;
  if (card.boss && BOSS_CARD_PRICES[card.stage] != null) return BOSS_CARD_PRICES[card.stage];
  return Math.max(0, Number(card.price) || 0);
}

// 存档字段（normalizeSave 用）：永远给出 { owned, seen }；owned 一定也在 seen 里
export function normalizeCardSave(raw) {
  const r = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const owned = strList(r.owned);
  const seen = strList(r.seen);
  for (const id of owned) if (seen.indexOf(id) === -1) seen.push(id);
  return { owned: owned, seen: seen };
}

// 有没有收集进度（normalizeSave 只在有进度时写 cards 字段）
export function cardSaveHas(raw) {
  const c = normalizeCardSave(raw);
  return c.owned.length > 0 || c.seen.length > 0;
}

export function cardSaveOf(save) {
  return normalizeCardSave(save && save.cards);
}

// b001 → boss1
// P13-1：BOSS 卡对应哪只 BOSS —— 数据字段 bossId 优先（新 id 方案不靠 id 形状）；旧数据（b001…b007）才按 id 推
export function bossIdOfCard(card) {
  if (card && typeof card.bossId === 'string' && card.bossId) return card.bossId;
  const m = card && /^b0*(\d+)$/.exec(card.id);
  return m ? 'boss' + Number(m[1]) : null;
}

export function cardUnlocked(save, card) {
  if (!card) return false;
  const cs = cardSaveOf(save);
  if (cs.seen.indexOf(card.id) !== -1) return true;
  if (card.boss) {
    // P13-4：历次周目打赢过的 Boss（save.cycle.bosses）也算 —— 清档后图鉴里的 BOSS 卡不重新上锁
    const beaten = (save && Array.isArray(save.bossesBeaten) ? save.bossesBeaten : []).concat(save && save.cycle && Array.isArray(save.cycle.bosses) ? save.cycle.bosses : []);
    return beaten.indexOf(bossIdOfCard(card)) !== -1;
  }
  return false;
}

// 'owned' | 'open'（可买）| 'locked'（剪影 + ？？？）
export function cardState(save, card) {
  if (!card) return 'locked';
  if (cardSaveOf(save).owned.indexOf(card.id) !== -1) return 'owned';
  return cardUnlocked(save, card) ? 'open' : 'locked';
}

// 本关出场名单：本关小怪卡的怪 ID（去重、按编号排）
export function stageRoster(data, stage) {
  const list = data && Array.isArray(data.list) ? data.list : [];
  return Array.from(new Set(list.filter(function (c) { return !c.boss && c.stage === stage && c.art; })
    .map(function (c) { return c.art; }))).sort();
}

function pickIndex(n, rng) {
  const r = Number(rng ? rng() : Math.random());
  return Math.min(n - 1, Math.max(0, Math.floor((r >= 0 && r < 1 ? r : 0) * n)));
}

// ---- P13-2：7 色按稀有度调概率 ----
// 色号 1~7 = 灰 緑 黄 赤 紫 白 黒（设计文档建议顺序）；新数据给 colorNo，旧数据按 colorName 对
export const CARD_COLOR_NO = { '灰': 1, '緑': 2, '黄': 3, '赤': 4, '紫': 5, '白': 6, '黒': 7, '黑': 7 };
export function cardColorNo(card) {
  if (!card) return 0;
  const n = Math.trunc(Number(card.colorNo));
  if (n >= 1 && n <= 7) return n;
  return CARD_COLOR_NO[card.colorName] || 0;
}
// 权重表 { 1..7: 正数 }：数据给了就用数据（缺的色号用默认补），否则默认表
export function cardColorWeights(raw) {
  const def = DEFAULT_PROGRESSION.colorWeights;
  const out = {};
  for (let i = 1; i <= 7; i++) {
    const v = raw && typeof raw === 'object' ? Number(raw[i]) : NaN;
    out[i] = v >= 0 && Number.isFinite(v) ? v : def[i];
  }
  return out;
}
// 一张卡的权重：认得色号 → 表里的值；认不得（如旧数据的「青」）→ 表的平均值（不偏不倚）
export function cardColorWeight(card, weights) {
  const w = weights || cardColorWeights(null);
  const n = cardColorNo(card);
  if (n) return Number(w[n]) || 0;
  let sum = 0; for (let i = 1; i <= 7; i++) sum += Number(w[i]) || 0;
  return sum / 7;
}
// 按色权重抽一张（权重全 0 → 均匀）；权重全相等时和 pickIndex 抽到的同一张
export function pickByColor(pool, rng, weights) {
  if (!pool.length) return null;
  const ws = pool.map(function (c) { return Math.max(0, cardColorWeight(c, weights)); });
  const total = ws.reduce(function (a, b) { return a + b; }, 0);
  if (!(total > 0)) return pool[pickIndex(pool.length, rng)];
  const r0 = Number(rng ? rng() : Math.random());
  let x = (r0 >= 0 && r0 < 1 ? r0 : 0) * total;
  for (let i = 0; i < pool.length; i++) { if (x < ws[i]) return pool[i]; x -= ws[i]; }
  return pool[pool.length - 1];
}

// 遇敌时从本关名单抽一只（没有卡数据 / 不是卡关卡 → null，战斗照旧）
export function rosterPick(data, stage, rng) {
  const ids = stageRoster(data, stage);
  return ids.length ? ids[pickIndex(ids.length, rng)] : null;
}

// P15 四节：按星级抽 —— 本关名单里星级（该怪普通卡的 rarity，来自 enemy-stars.json）= star 的怪；
//   这一星没有怪 → 先往低星找、再往高星找；名单空 → null
export function rosterStarOf(data, stage, monsterId) {
  const list = data && Array.isArray(data.list) ? data.list : [];
  const c = list.filter(function (x) { return !x.boss && !cardIsRainbow(x) && x.art === monsterId && (!stage || x.stage === stage); })[0];
  return c ? Math.max(1, Math.min(5, Number(c.rarity) || 1)) : 0;
}
// P23-2：seen（可选，save.seenArt）= 遇到过的立绘 id —— 同一星里先抽没见过的；这一星全见过 → 照旧在这一星里随机（不报错、不换星）
export function rosterPickByStar(data, stage, star, rng, seen) {
  const ids = stageRoster(data, stage);
  if (!ids.length) return null;
  const want = Math.max(1, Math.min(5, Math.trunc(Number(star)) || 1));
  const order = [want];
  for (let d = 1; d <= 4; d++) { if (want - d >= 1) order.push(want - d); }
  for (let d = 1; d <= 4; d++) { if (want + d <= 5) order.push(want + d); }
  const old = Array.isArray(seen) ? seen : [];
  const fresh = function (arr) { const f = arr.filter(function (id) { return old.indexOf(id) === -1; }); return f.length ? f : arr; };
  for (const st of order) {
    const hit = fresh(ids.filter(function (id) { return rosterStarOf(data, stage, id) === st; }));
    if (hit.length) return hit[pickIndex(hit.length, rng)];
  }
  const all = fresh(ids);
  return all[pickIndex(all.length, rng)];
}

// P23-2：save.seenArt（遇到过的小怪立绘 id，遇到就算、不用打赢）；老存档没有 → []
export function seenArtOf(save) {
  const a = save && Array.isArray(save.seenArt) ? save.seenArt : [];
  return Array.from(new Set(a.filter(function (t) { return typeof t === 'string' && t; })));
}
export function markSeenArt(save, artId) {
  const s = Object.assign({}, save || {});
  const seen = seenArtOf(s);
  if (typeof artId === 'string' && artId && seen.indexOf(artId) === -1) seen.push(artId);
  s.seenArt = seen;
  return s;
}

// 打赢一只本关小怪：记 defeated（core.defeatedTag）+ 随机开一张同关同 ID 的未解锁卡。返回 { save, card|null }
export function unlockOnKill(save, data, stage, monsterId, rng) {
  const s = Object.assign({}, save || {});
  if (!monsterId || !stage) return { save: s, card: null };
  const tag = defeatedTag(stage, monsterId);
  const defeated = Array.isArray(s.defeated) ? s.defeated.slice() : [];
  if (defeated.indexOf(tag) === -1) defeated.push(tag);
  s.defeated = defeated;
  const cs = cardSaveOf(s);
  const pool = (data && Array.isArray(data.list) ? data.list : []).filter(function (c) {
    // P13-3：炫彩（mXX-rb / 横版）不在「打赢开卡」池里 —— 只能靠掉落表拿（rollRainbowDrop 同时记 seen）
    return !c.boss && !cardIsRainbow(c) && c.stage === stage && c.art === monsterId && cs.seen.indexOf(c.id) === -1;
  });
  if (!pool.length) { s.cards = cs; return { save: s, card: null }; }
  const card = pickByColor(pool, rng, data && data.colorWeights);   // P13-2：越稀有的颜色越难开（原来均匀抽）
  s.cards = { owned: cs.owned, seen: cs.seen.concat([card.id]) };
  return { save: s, card: card };
}

// P12-10（12-14 用户）：「横版和 BOSS 只做炫彩。所有炫彩都不能买到。」
//   炫彩 = 数据标了 rainbow:true，或 BOSS 卡，或横版卡（只有炫彩版）；炫彩 / 数据标 buyable:false → 不能买（黑市不出购买按钮，buyCard 也拒）
export function cardIsRainbow(card) { return !!card && (card.rainbow === true || card.boss === true || cardIsWide(card)); }
export function cardBuyable(card) { return !!card && card.buyable !== false && !cardIsRainbow(card); }

// 买卡：{ ok, reason: 'none'|'locked'|'owned'|'rainbow'|'coins', save, card, cost }
export function buyCard(save, data, id) {
  const card = data && data.byId ? data.byId[id] : null;
  if (!card) return { ok: false, reason: 'none', save: save, card: null, cost: 0 };
  const st = cardState(save, card);
  if (st === 'owned') return { ok: false, reason: 'owned', save: save, card: card, cost: 0 };
  if (st === 'locked') return { ok: false, reason: 'locked', save: save, card: card, cost: 0 };
  if (!cardBuyable(card)) return { ok: false, reason: 'rainbow', save: save, card: card, cost: 0 };
  const cost = cardPrice(card);
  const coins = Math.max(0, Number(save && save.coins) || 0);
  if (coins < cost) return { ok: false, reason: 'coins', save: save, card: card, cost: cost };
  const cs = cardSaveOf(save);
  const seen = cs.seen.indexOf(card.id) === -1 ? cs.seen.concat([card.id]) : cs.seen;
  const next = Object.assign({}, save, { coins: coins - cost, cards: { owned: cs.owned.concat([card.id]), seen: seen } });
  return { ok: true, reason: '', save: next, card: card, cost: cost };
}

// 図鑑：N / 680（N = 已买；open = 已解锁可买的张数）
export function dexOf(save, data) {
  const list = data && Array.isArray(data.list) ? data.list : [];
  const cs = cardSaveOf(save);
  const has = {};
  for (const c of list) has[c.id] = true;
  return {
    owned: cs.owned.filter(function (id) { return has[id]; }).length,
    open: list.filter(function (c) { return cardState(save, c) !== 'locked'; }).length,
    total: list.length,
    cap: data && data.cap ? data.cap : CARD_CAP
  };
}

function dictGet(dict, id) {
  if (!dict) return null;
  if (typeof dict.get === 'function') return dict.get(id) || null;
  return dict[id] || null;
}

// 卡上的词：按关卡选词表。dicts = { n5: Map|object, n4: Map|object }；查不到的词跳过
export function cardWords(card, dicts) {
  if (!card) return [];
  const lv = cardWordLevel(card.stage);
  const dict = dicts ? dicts[lv] : null;
  return card.words.map(function (id) {
    const w = dictGet(dict, id);
    if (!w) return null;
    return { id: id, level: lv, word: w.word || '', reading: w.reading || '', meanings: Array.isArray(w.meanings) ? w.meanings.slice() : (w.meaning ? [w.meaning] : []),
      en: Array.isArray(w.en) ? w.en.map(String) : [] };   // P17-a B：看卡要按副行语言给英文释义
  }).filter(Boolean);
}

// 商店卡页：按关卡分组 + 分页（view 只拿结果）
export function cardsOfStage(data, stage) {
  const list = data && Array.isArray(data.list) ? data.list : [];
  return list.filter(function (c) { return c.stage === stage; }).sort(function (a, b) {
    if (a.boss !== b.boss) return a.boss ? -1 : 1;          // BOSS 卡排最前
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
}

export function cardStages(data) {
  const list = data && Array.isArray(data.list) ? data.list : [];
  return Array.from(new Set(list.map(function (c) { return c.stage; }))).sort(function (a, b) { return stageNum(a) - stageNum(b); });
}

// ---- P4-7 收尾 A5：黑市 = 怪物卡片收集馆（只有卡片列表，无页签）----
// 筛选：state = all | unowned（未收集 = locked+open）| open（可购买）| owned（已收集）；stage = 'all' | 'L1'…；rarity = 'all' | 1 | 2 | 3
// 甜心 4203d01 新规则：rarity = 星级（普通卡 1~5 来自 enemy-stars.json；横版炫彩 6；BOSS 炫彩 7）。显示 = 六芒星 + 星数（同 cards-preview.html）
//   原来是 N / R / SR 三档（1~3）；筛选按钮只出数据里真有的星级（cardRarities）
export const CARD_RARITY_LABEL = { 1: '✡1', 2: '✡2', 3: '✡3', 4: '✡4', 5: '✡5', 6: '✡6', 7: '✡7' };
export function cardRarities(data) {
  const list = data && Array.isArray(data.list) ? data.list : [];
  return Array.from(new Set(list.map(function (c) { return Number(c.rarity) || 1; }))).filter(function (n) { return CARD_RARITY_LABEL[n]; }).sort(function (a, b) { return a - b; });
}
export const CARD_FILTER_STATES = ['all', 'unowned', 'open', 'owned'];
export function cardsFiltered(save, data, f) {
  const o = f || {};
  const stage = o.stage && o.stage !== 'all' ? o.stage : null;
  const rar = o.rarity && o.rarity !== 'all' ? Number(o.rarity) : 0;
  const want = CARD_FILTER_STATES.indexOf(o.state) !== -1 ? o.state : 'all';
  const list = data && Array.isArray(data.list) ? data.list : [];
  return list.filter(function (c) {
    if (stage && c.stage !== stage) return false;
    if (rar && c.rarity !== rar) return false;
    if (want === 'all') return true;
    const st = cardState(save, c);
    return want === 'unowned' ? st !== 'owned' : st === want;
  }).sort(function (a, b) {
    const d = stageNum(a.stage) - stageNum(b.stage);
    if (d) return d;
    if (a.boss !== b.boss) return a.boss ? -1 : 1;          // 同关 BOSS 卡排最前
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
}
