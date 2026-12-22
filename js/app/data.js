// teisan · app/data（P4-3）：数据加载与词池：levels/n5/*.json 懒加载、出题池、战斗用卡池、旧档补初始卡。
import { bossFamilyIds, buildTierIndex, normalizeCards, initialCards, maxTierOf, poolIdsByTier, questionPoolOf, setKanaPool, starterKana, syllSplit, wordAttackDamage } from '../core.js';
import { art } from './state.js';
import { weaponsOwnedAll } from '../rule/weapons.js';
import { touch } from './store.js';

export async function loadJson(path) {
  if (typeof fetch !== 'function') return null;
  try {
    const res = await fetch(path, { cache: 'no-store' });
    if (!res || !res.ok) return null;
    return await res.json();
  } catch (err) {
    return null;
  }
}

/* ---------- 战斗 ---------- */
export function indexWords(raw) {
  const map = new Map();
  const list = Array.isArray(raw) ? raw : (raw && Array.isArray(raw.words) ? raw.words : []);
  for (const w of list) if (w && typeof w.id === 'string') map.set(w.id, w);
  return map;
}

let wordsPromise = null;

let familiesPromise = null;

let semanticsPromise = null;

let kanaIndexPromise = null;

let kanaPoolPromise = null;

export async function ensureWords() {
  if (art.words) return art.words;
  if (!wordsPromise) wordsPromise = loadJson('levels/n5/words.json');
  art.words = indexWords(await wordsPromise);
  if (!familiesPromise) familiesPromise = loadJson('levels/n5/families.json');
  if (!art.familiesData) art.familiesData = await familiesPromise;
  if (!semanticsPromise) semanticsPromise = loadJson('levels/n5/semantics.json');
  if (!art.semantics) art.semantics = await semanticsPromise;
  if (!kanaIndexPromise) kanaIndexPromise = loadJson('levels/n5/kana-index.json');
  if (!art.kanaIndex) art.kanaIndex = await kanaIndexPromise;
  if (!kanaPoolPromise) kanaPoolPromise = loadJson('levels/n5/kana-pool.json');
  if (!art.kanaPool) { art.kanaPool = await kanaPoolPromise; setKanaPool(art.kanaPool); }
  ensureInitialCards();
  return art.words;
}

export async function ensureKanaIndex() {
  if (!art.kanaIndex) {
    if (!kanaIndexPromise) kanaIndexPromise = loadJson('levels/n5/kana-index.json');
    art.kanaIndex = await kanaIndexPromise;
  }
  return art.kanaIndex;
}

export async function ensureKanaPool() {
  if (!art.kanaPool) {
    if (!kanaPoolPromise) kanaPoolPromise = loadJson('levels/n5/kana-pool.json');
    art.kanaPool = await kanaPoolPromise;
    setKanaPool(art.kanaPool);
  }
  return art.kanaPool;
}

// 词池缓存：tier 索引与每个 maxTier 的池子只建一次（模块作用域）
let tierIndex = null;

export function poolsFor(sub, askIds) {
  const maxTier = maxTierOf(art.save);
  const key = (sub && sub.id ? sub.id : '?') + '|' + (Array.isArray(askIds) ? askIds.length : 0) +
    '|' + (art.words ? art.words.size : 0) + '|t' + maxTier;
  if (art.poolCache && art.poolCache.key === key) return art.poolCache.pools;

  const words = art.words || new Map();
  const toWord = (id) => words.get(id) || null;
  const fullIdsAll = questionPoolOf(sub);       // encounter ∪ shops ∪ wild，去重
  // tier 分层：只开放 tier ≤ 1+Boss 数（按索引过滤，不重复扫全库）
  if (!tierIndex && art.words && art.words.size) {
    tierIndex = buildTierIndex(Array.from(art.words.values()));
  }
  const fullIds = tierIndex ? poolIdsByTier(fullIdsAll, tierIndex, maxTier) : fullIdsAll;
  const askIds2 = (Array.isArray(askIds) && askIds.length)
    ? (tierIndex ? poolIdsByTier(askIds, tierIndex, maxTier) : askIds)
    : fullIds;
  const askPool = [];
  for (const id of askIds2) {
    const w = toWord(id);
    if (w) askPool.push(w);
  }
  const optionPool = [];
  for (const id of fullIds) {
    const w = toWord(id);
    if (w) optionPool.push(w);
  }
  const pools = { askPool: askPool, optionPool: optionPool };
  art.poolCache = { key: key, pools: pools };
  return pools;
}

let grammarPromise = null;

let templatesPromise = null;

export async function ensureTemplates() {
  if (art.templates) return art.templates;
  if (!templatesPromise) templatesPromise = loadJson('levels/n5/templates.json');
  art.templates = (await templatesPromise) || { templates: [] };
  return art.templates;
}

export async function ensureGrammar() {
  if (art.grammar) return art.grammar;
  if (!grammarPromise) grammarPromise = loadJson('levels/n5/grammar.json');
  art.grammar = (await grammarPromise) || { points: [] };
  return art.grammar;
}

// 学习中心用：原样保留「缺文件时 art.grammar 为 null」的旧行为（与 ensureGrammar 的兜底不同）
export async function ensureGrammarRaw() {
  if (!art.grammar) {
    if (!grammarPromise) grammarPromise = loadJson('levels/n5/grammar.json');
    art.grammar = await grammarPromise;
  }
  return art.grammar;
}

let shopPromise = null;

export async function ensureShop() {
  if (art.shop) return art.shop;
  if (!shopPromise) shopPromise = loadJson('levels/n5/shop.json');
  art.shop = (await shopPromise) || { prices: {}, grammarCards: [], blueprints: [] };
  return art.shop;
}

/* ---------- P4-6：小怪卡（cards.json）+ N4 词表（L4~L7 的卡用 N4 词；与 N5 id 重叠，分开存） ---------- */
let cardsPromise = null;
let wordsN4Promise = null;

export async function ensureCards() {
  if (art.cards) return art.cards;
  if (!cardsPromise) cardsPromise = loadJson('levels/n5/cards.json');
  const raw = await cardsPromise;
  art.cards = raw ? normalizeCards(raw) : null;
  return art.cards;
}

export async function ensureWordsN4() {
  if (art.wordsN4) return art.wordsN4;
  if (!wordsN4Promise) wordsN4Promise = loadJson('levels/n4/words.json');
  art.wordsN4 = indexWords(await wordsN4Promise);
  return art.wordsN4;
}

// 卡上的词按关卡查表：{ n5, n4 }
export function cardDicts() {
  return { n5: art.words || new Map(), n4: art.wordsN4 || new Map() };
}

/* ---------- 剧情 ---------- */
let storyPromise = null;

export async function ensureStory() {
  if (art.storyData) return art.storyData;
  if (!storyPromise) storyPromise = loadJson('levels/n5/story.json');
  art.storyData = (await storyPromise) || { scenes: [] };
  return art.storyData;
}

/* ---------------- 卡牌战斗接入（P5a） ---------------- */
export function grammarById() {
  const map = new Map();
  const pts = (art.grammar && Array.isArray(art.grammar.points)) ? art.grammar.points : [];
  for (const g of pts) if (g && g.id) map.set(g.id, g);
  return map;
}

export function drawPlanOf(save) {
  const tier = Math.min(5, 1 + (Array.isArray(save && save.bossesBeaten) ? save.bossesBeaten.length : 0));
  if (tier <= 1) return { w: 2, g: 1 };      // N5：3 张
  if (tier === 2) return { w: 2, g: 2 };     // N4：4 张
  return { w: 3, g: 2 };                     // N3：5 张
}

// P7：当前装备的武器（save.weapon 指向、且在任一关的课程记录里拿到过；没有 → null）
export function equippedWeapon() {
  const id = art.save && art.save.weapon;
  if (!id) return null;
  return ownedWeapons().filter(function (w) { return w.id === id; })[0] || null;   // P16-4：「拿到过」的判定与背包武器页同一个函数
}
// P16-4 C-1：拿到过的武器（背包「武器」页列这些）
export function ownedWeapons() {
  return weaponsOwnedAll(art.save, art.weapons || []);
}

export function battlePools(boss) {
  const fam = (art.familiesData || null);
  return {
    weapon: equippedWeapon(),   // P43-B 改 —— 原文：boss ? null : equippedWeapon()（Boss 不吃武器）；新文：Boss 也拼词，武器效果照样生效；理由：用户「没有武器打不了 Boss」
    wordsById: art.words || new Map(),
    grammarById: grammarById(),
    drawPlan: drawPlanOf(art.save),
    semantics: art.semantics || null,
    kanaIndex: art.kanaIndex || null,
    // P10a：牌堆来自 save.words（数据源用 words.json，不依赖 kana-index）
    wordCards: (Array.isArray(art.save && art.save.words) ? art.save.words : []).map(function (id) {
      const w = art.words ? art.words.get(id) : null;
      if (!w) return null;
      const card = { id: w.id, word: w.word, reading: w.reading, lv: (w.tier || 1) <= 2 ? 'n5' : 'n4',
        pos: Array.isArray(w.pos) ? w.pos.slice() : [] };
      // P17a：伤害按音节数取 atkBase（6/9/12）+ 词库加成，明显弱于旧值
      card.damage = wordAttackDamage(art.save, syllSplit(w.reading || '').length, art.sub);
      return card;
    }).filter(Boolean),
    // P10a：自动组句已停用（句子必须由玩家自己拼）
    sentenceCards: [],
    familyIds: boss ? bossFamilyIds(boss, fam) : []
  };
}

// 旧存档没有卡组 → 自动补初始卡组（5 tier1 词 + は/を/へ）
export function ensureInitialCards() {
  if (!art.save) return false;
  const words = Array.isArray(art.save.words) ? art.save.words : [];
  const gr = Array.isArray(art.save.grammarOwned) ? art.save.grammarOwned : [];
  if (words.length && gr.length) return false;
  const allWords = art.words ? Array.from(art.words.values()) : [];
  const allGrammar = (art.grammar && Array.isArray(art.grammar.points)) ? art.grammar.points : [];
  const init = initialCards(allWords, allGrammar);
  const kana = (art.save.kana && Object.keys(art.save.kana).length) ? art.save.kana : starterKana();
  art.save = Object.assign({}, art.save, {
    words: words,                       // P14a：不再赠送词卡
    kana: kana,                         // P14a：给够拼 3 个词的假名
    grammarOwned: gr.length ? gr : init.grammarOwned
  });
  touch();
  return true;
}
