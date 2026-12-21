// teisan · core/texts（P10-4）：文案表 levels/n5/texts.json 的纯逻辑 —— 装表、校验、按语言取字、变量替换。
// 不碰 DOM（node 可 import）；mode / rule / input 只能依赖 core，所以取字函数放这里，app/texts.js 再包一层给页面用。
//
// 表的形状：{ version: 1, entries: { key: { ja, zh, en } } }
// 显示规则（P11-2，用户 2026-12-14 纠正 P10-4：「英文不是替换日文的，是替换中文的」）：
//   · 日文 = 永远的主行
//   · 副行 = 中文 或 英文，由 settings.lang 决定：ja / zh → 中文副行（默认）；en → 英文副行（日文不消失）
//   · 放不下（窄容器）→ 去掉日文主行只留副行 —— 那是 CSS 的事（index.html @container），这里只给两行
//   · t(key) = { main, sub }：main 日文，sub 中文 / 英文；缺 key → { main: key, sub: '' }，绝不返回 undefined
//   · tIn(l, key) = 指定语言的一个字符串（取不到 → en → zh → ja → key 依次回退）
// 变量：文案里写 {n} / {name}，t(key, { n: 3 }) 替换；缺变量原样保留 {n}，不抛错

export const LANGS = ['ja', 'zh', 'en'];
export const DEFAULT_LANG = 'ja';

let table = {};          // key → { ja, zh, en }
let byJa = {};           // 日文原句 → key（core 的 reason / 数据里的日文句子原样传进来也能配上中文 / 英文）
let lang = DEFAULT_LANG;
let showZh = true;       // 副行开关（setShowZh(false) = 只要日文主行）

function str(v) { return typeof v === 'string' ? v : ''; }

// 校验：每个 key 的 ja / zh 必须非空；en 允许空缺 → 进 enTodo 清单
export function checkTexts(json) {
  const errors = [];
  const enTodo = [];
  const entries = json && typeof json === 'object' && json.entries && typeof json.entries === 'object' && !Array.isArray(json.entries) ? json.entries : null;
  if (!entries) return { ok: false, errors: ['texts.json 缺 entries 对象'], enTodo: [], count: 0 };
  const keys = Object.keys(entries);
  for (const k of keys) {
    const e = entries[k];
    if (!e || typeof e !== 'object') { errors.push(k + '：不是对象'); continue; }
    if (!str(e.ja).trim()) errors.push(k + '：ja 为空');
    if (!str(e.zh).trim()) errors.push(k + '：zh 为空');
    if (!str(e.en).trim()) enTodo.push(k);
  }
  return { ok: errors.length === 0, errors: errors, enTodo: enTodo, count: keys.length };
}

// 装表：返回装进去的条数；传 null 清空（自测用）。坏条目（不是对象）跳过，不影响其它
export function installTexts(json) {
  table = {};
  byJa = {};
  const entries = json && json.entries && typeof json.entries === 'object' ? json.entries : {};
  for (const k of Object.keys(entries)) {
    const e = entries[k];
    if (!e || typeof e !== 'object') continue;
    table[k] = { ja: str(e.ja), zh: str(e.zh), en: str(e.en) };
    if (table[k].ja && !/\{[A-Za-z0-9_]+\}/.test(table[k].ja) && !byJa[table[k].ja]) byJa[table[k].ja] = k;
  }
  return Object.keys(table).length;
}
// P36：补缺省文案 —— 表里没有的 key 才装（texts.json 有同名 key 时以 texts.json 为准）；返回补了几条
export function addMissingTexts(entries) {
  let n = 0;
  for (const k of Object.keys(entries || {})) {
    const e = entries[k];
    if (!e || typeof e !== 'object' || Object.prototype.hasOwnProperty.call(table, k)) continue;
    table[k] = { ja: str(e.ja), zh: str(e.zh), en: str(e.en) };
    n += 1;
  }
  return n;
}
// 日文原句反查 key（只收不带变量的句子；同一句多个 key 取第一个）；查不到 → null
export function keyOfJa(ja) { return typeof ja === 'string' && byJa[ja] ? byJa[ja] : null; }
export function textsCount() { return Object.keys(table).length; }
export function hasText(key) { return Object.prototype.hasOwnProperty.call(table, key); }

export function normLang(v) { return LANGS.indexOf(v) !== -1 ? v : DEFAULT_LANG; }
export function setLang(v) { lang = normLang(v); return lang; }
export function getLang() { return lang; }
export function setShowZh(v) { showZh = v !== false; return showZh; }
export function getShowZh() { return showZh; }
// 存档里的语言（settings.lang；缺省 / 非法 = 'ja'）
export function langOf(save) { return normLang(save && save.settings && save.settings.lang); }

function fill(s, vars) {
  if (!vars || typeof vars !== 'object') return s;
  return s.replace(/\{([A-Za-z0-9_]+)\}/g, function (m, name) {
    return Object.prototype.hasOwnProperty.call(vars, name) && vars[name] !== undefined && vars[name] !== null ? String(vars[name]) : m;
  });
}

// 指定语言取字（回退 en → zh → ja → key）
export function tIn(l, key, vars) {
  const e = table[key];
  if (!e) return String(key);
  const order = [normLang(l), 'en', 'zh', 'ja'];
  for (const x of order) if (e[x]) return fill(e[x], vars);
  return String(key);
}
// 副行用哪种语言：en → 'en'；ja / zh → 'zh'
export function subLang() { return lang === 'en' ? 'en' : 'zh'; }
// 一条文案的两行：{ main: 日文, sub: 中文或英文 }（P11-2：渲染层统一用 app/texts.js 的 pairHtml）
export function t(key, vars) { return { main: tMain(key, vars), sub: tSub(key, vars) }; }
// 主行：永远日文（没有日文才按 tIn 回退）
export function tMain(key, vars) {
  const e = table[key];
  if (!e) return String(key);
  return e.ja ? fill(e.ja, vars) : tIn('ja', key, vars);
}
// 拼 HTML 用（mode / rule 层不能 import app，直接用这个）：' data-zh="中文副行"'，没有副行 → ''
function escA(s) { return String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
export function tAttr(key, vars) {
  const z = tSub(key, vars);
  return z ? ' data-zh="' + escA(z) + '"' : '';
}
// 剧情 / 演出的一句 { who, ja, zh, jaRuby, key? }：有 key（或日文原句在表里）→ 日文主行照旧（注音保留），
//   第二行（剧情框的 zh 位置）= 副行语言：ja / zh → 中文；en → 英文（没英文 → 中文）
//   表里的日文与原句一致才保留 jaRuby（数据改过句子就不硬套旧注音）
export function resolveLine(line) {
  if (!line || typeof line !== 'object') return line;
  const k = line.key && hasText(line.key) ? line.key : keyOfJa(line.ja);
  const sl = subLang();
  if (!k) return Object.assign({}, line, { subLang: 'zh' });
  const e = table[k];
  const ja = e.ja || line.ja;
  const sub = sl === 'en' && e.en ? e.en : (line.zh || e.zh || '');   // 中文以数据本身为准（甜心改数据时不被表里旧句盖掉）
  return Object.assign({}, line, {
    ja: ja,
    jaRuby: ja === line.ja ? (line.jaRuby || '') : '',
    zh: showZh ? sub : '',
    subLang: sl === 'en' && e.en ? 'en' : 'zh'
  });
}
// 副行：ja / zh → 中文；en → 英文（缺英文 → 中文）。关掉副行 / 与主行一字不差 / 没这个 key → ''
export function tSub(key, vars) {
  const e = table[key];
  if (!e || !showZh) return '';
  const raw = subLang() === 'en' && e.en ? e.en : e.zh;
  if (!raw) return '';
  const sub = fill(raw, vars);
  return sub === tMain(key, vars) ? '' : sub;
}
