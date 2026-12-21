// teisan · app/texts（P10-4）：页面用的文案层 —— 读 levels/n5/texts.json、语言开关（settings.lang）、两行显示。
// 取字规则在 core/texts.js（纯逻辑，mode / rule 也能用）；这里只管「装表 + 存语言 + 拼成页面上的两行」。
//
// 两行显示（P11-2 规则：日文永远主行；副行 = 中文 或 英文，由 settings.lang 决定；放不下只留副行）：
//   主行 = 元素自己的文字（永远日文）
//   副行 = 中文 / 英文，写在 data-zh 属性里（属性名沿用 P10-4，意思是「副行」），由 CSS [data-zh]::after 换行小字显示
//   窄容器（< 220px）由 index.html 的 @container 规则把主行字号归零、只显示副行 —— 不横向滚动
//   pairHtml(item, vars, tag, attrs) = 统一的两行渲染入口（= '<tag' + zhAttr + attrs + '>' + 主行 + '</tag>'）
// 一段文案可以是：
//   'key'                        → 查表
//   { k: 'key', v: { n: 3 } }    → 查表 + 变量
//   { raw: '任意文字' }           → 原样（词语本身、玩家名等不翻译的东西）
//   '日文原句'（不是 key）        → 按日文反查 key（core 的 reason / 数据里的句子），查不到原样显示
//   [段, 段, …]                  → 逐段拼起来（sep 默认「／」），副行同样逐段拼
//   { parts: [段…], sep: '' }    → 同上，自定分隔（可嵌套）
import { DEFAULT_LANG, addMissingTexts, getLang, hasText, installTexts, keyOfJa, langOf, markDirty, normLang, setLang, setShowZh, tIn, tMain, tSub } from '../core.js';
import { art } from './state.js';

export const LANG_KEY = 'teisan.lang';   // 标题页还没存档时也记得住语言（存档里另记 settings.lang）
export const LANG_LABELS = { ja: '日本語', zh: '中文', en: 'English' };

// P36：存档链接的文案 —— 待甜心并入 texts.json（并入后这里自动让位：addMissingTexts 只补表里没有的 key），再删掉这张表
export const PENDING_TEXTS = {
  'menu.link': { ja: 'セーブリンク', zh: '存档链接', en: 'Save link' },
  'saveLink.title': { ja: 'セーブリンク', zh: '存档链接', en: 'Save link' },
  'saveLink.desc': { ja: 'この リンクを ほかの 端末や ブラウザで ひらくと、つづきから 遊べます。', zh: '在别的设备或浏览器打开这个链接，就能接着玩。', en: 'Open this link on another device or browser to continue.' },
  'saveLink.making': { ja: 'リンクを 作っています…', zh: '正在生成链接…', en: 'Making the link…' },
  'saveLink.copy': { ja: 'コピー', zh: '复制', en: 'Copy' },
  'saveLink.copied': { ja: 'コピーしました', zh: '已复制', en: 'Copied' },
  'saveLink.copyFail': { ja: 'リンクを 長押しして コピーしてください', zh: '请长按链接手动复制', en: 'Long-press the link to copy it' },
  'saveLink.long': { ja: 'この ブラウザは 圧縮できないので、リンクが 長めです', zh: '这个浏览器不支持压缩，链接会长一些', en: 'This browser cannot compress, so the link is longer' },
  'saveLink.ask': { ja: 'セーブリンクを 見つけました。読み込みますか？（この 端末の 今の セーブは 上書きされます）', zh: '检测到存档链接，要读取吗？（会覆盖本机当前存档）', en: 'Save link found. Load it? (This replaces the save on this device.)' },
  'saveLink.bad': { ja: 'セーブリンクが 無効です', zh: '存档链接无效', en: 'This save link is invalid' }
};

// 启动时装表：拿不到文件 / 形状不对（没有 entries 对象）→ 保留已有的表（不清空，不白屏）
export async function loadTexts(loadJson) {
  const json = await loadJson('levels/n5/texts.json');
  const ok = !!(json && json.entries && typeof json.entries === 'object' && !Array.isArray(json.entries));
  if (!ok) { console.warn('[teisan] texts.json 读不到或不是文案表：保留现有文案（没有就显示 key）'); addMissingTexts(PENDING_TEXTS); return 0; }
  const n = installTexts(json);
  addMissingTexts(PENDING_TEXTS);
  return n;
}

function partPair(p) {
  if (p === null || p === undefined || p === '') return { main: '', sub: '' };
  if (typeof p === 'number') return { main: String(p), sub: String(p) };
  if (typeof p === 'string') {
    const k = hasText(p) ? p : keyOfJa(p);
    if (k) { const m = tMain(k); return { main: m, sub: tSub(k) || '' }; }
    return { main: p, sub: '' };
  }
  if (p && typeof p === 'object' && typeof p.raw === 'string') return { main: p.raw, sub: p.raw, raw: true };
  if (p && typeof p === 'object' && Array.isArray(p.parts)) { const g = txPair(p.parts, null, typeof p.sep === 'string' ? p.sep : '／'); return { main: g.main, sub: g.sub }; }
  if (p && typeof p === 'object' && typeof p.k === 'string') return { main: tMain(p.k, p.v), sub: tSub(p.k, p.v) || '' };
  return { main: String(p), sub: '' };
}

// → { main, sub }：sub 为 '' 表示这句没有中文副行（或已关）
export function txPair(item, vars, sep) {
  if (Array.isArray(item)) {
    const parts = item.map(function (x) { return partPair(x); }).filter(function (x) { return x.main; });
    const anyZh = parts.some(function (x) { return x.sub && !x.raw; });
    const s = typeof sep === 'string' ? sep : '／';
    return {
      main: parts.map(function (x) { return x.main; }).join(s),
      sub: anyZh ? parts.map(function (x) { return x.sub || x.main; }).join(s === '／' ? ' / ' : s) : ''
    };
  }
  if (typeof item === 'string' && vars && hasText(item)) return { main: tMain(item, vars), sub: tSub(item, vars) || '' };
  const p = partPair(item);
  return { main: p.main, sub: p.raw ? '' : p.sub };
}

// 主行文字（拼 HTML 字符串用）
export function tx(item, vars) { return txPair(item, vars).main; }

function escText(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
// P11-2 例外：主角信息页（Status）不显示日文主行，只一行 —— zhText = 信息页那一行
// P13-7（12-14 用户：「在主角信息页，点英文之后，中文不用保留了」）：跟副行语言走 —— 副行中文 → 中文；副行 English → 只显示英文、中文不留
//   zhText 名字沿用（P11-2 多条断言按名字查接线）；zhPairAttr 不再挂副行，恒为 ''；infoLang() 给 lang 属性用
export function infoLang() { return getLang() === 'en' ? 'en' : 'zh'; }
export function zhText(key, vars) { return tIn(infoLang(), key, vars); }
export function zhPairAttr() { return ''; }
// P11-2：统一两行渲染 —— pairHtml('menu.bag') → <span data-zh="背包">持ち物</span>；tag / attrs 可换（attrs 以空格开头）
export function pairHtml(item, vars, tag, attrs) {
  const p = txPair(item, vars);
  const g = tag || 'span';
  return '<' + g + (p.sub ? ' data-zh="' + escAttr(p.sub) + '"' : '') + (attrs || '') + '>' + escText(p.main) + '</' + g + '>';
}

function escAttr(s) {
  return String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
// 拼 HTML 用：' data-zh="中文"'（没有副行 → ''）。用法：'<button' + zhAttr('menu.bag') + '>' + tx('menu.bag') + '</button>'
export function zhAttr(item, vars) {
  const sub = txPair(item, vars).sub;
  return sub ? ' data-zh="' + escAttr(sub) + '"' : '';
}

// 直接写到一个元素上：textContent = 主行，data-zh = 副行（没有就去掉属性）
export function setTx(el, item, vars) {
  if (!el) return;
  const p = txPair(item, vars);
  el.textContent = p.main;
  if (p.sub && typeof el.setAttribute === 'function') el.setAttribute('data-zh', p.sub);
  else if (typeof el.removeAttribute === 'function') el.removeAttribute('data-zh');
}

// 静态页面（index.html）里标了 data-tx="key" 的元素：按当前语言重刷
export function paintStaticTexts(root) {
  const r = root || (typeof document !== 'undefined' ? document : null);
  if (!r || typeof r.querySelectorAll !== 'function') return 0;
  const list = r.querySelectorAll('[data-tx]');
  let n = 0;
  for (const el of Array.from(list || [])) {
    const k = el.getAttribute('data-tx');
    if (!k) continue;
    if (el.hasAttribute && el.hasAttribute('data-tx-aria')) {
      el.setAttribute('aria-label', tx(k));
    } else setTx(el, k);
    n += 1;
  }
  return n;
}

// —— 语言开关 ——
// 启动：先看存档 settings.lang，没有存档就看 localStorage（标题页选过的）
export function initLang(save) {
  let l = DEFAULT_LANG;
  if (save && save.settings && save.settings.lang) l = langOf(save);
  else {
    try { if (typeof localStorage !== 'undefined') l = normLang(localStorage.getItem(LANG_KEY)); } catch (err) { /* 隐私模式 */ }
  }
  setLang(l);
  setShowZh(!(save && save.settings && save.settings.zhSub === false));
  return l;
}

// 玩家选语言：写 localStorage + 内存存档 settings.lang（标脏，下次存档落盘）；返回新语言
export function chooseLang(l, onChanged) {
  const v = normLang(l);
  setLang(v);
  try { if (typeof localStorage !== 'undefined') localStorage.setItem(LANG_KEY, v); } catch (err) { /* 隐私模式 */ }
  if (art.save) {
    const st = Object.assign({}, art.save.settings || {});
    if (v === DEFAULT_LANG) delete st.lang; else st.lang = v;
    art.save = markDirty(Object.assign({}, art.save, { settings: st }));
  }
  paintStaticTexts();
  if (typeof onChanged === 'function') onChanged(v);
  return v;
}

// 标题页的语言盒：点按钮 → 换语言、记「这次选过」、重画（main.js 只调这两个，免得 main 变胖）
export function renderLangBox(id, attr) {
  const el = typeof document !== 'undefined' ? document.getElementById(id) : null;
  if (el) el.innerHTML = langPickHtml(attr);
}
export function wireLangBox(id, attr, onChanged) {
  const el = typeof document !== 'undefined' ? document.getElementById(id) : null;
  if (!el) return;
  el.addEventListener('click', function (ev) {
    const b = ev.target && ev.target.closest ? ev.target.closest('[' + attr + ']') : null;
    if (!b) return;
    chooseLang(b.getAttribute(attr));
    art.langChosen = true;
    renderLangBox(id, attr);
    if (typeof onChanged === 'function') onChanged();
  });
}
// 启动（main.boot 调一次）：语言先按 localStorage；挂标题页语言盒；文案表异步装，装好重画 —— 不等它，标题照常先出来
export function bootTexts(loadJson, onReady) {
  initLang(null);
  wireLangBox('title-lang', 'data-title-lang', onReady);
  renderLangBox('title-lang', 'data-title-lang');
  return loadTexts(loadJson).then(function () {
    paintStaticTexts();
    renderLangBox('title-lang', 'data-title-lang');
    if (typeof onReady === 'function') onReady();
  });
}
// 进游戏：标题页这次选过 / 存档没记语言 → 用当前语言（不同才写进存档）；否则跟存档走
export function syncLangOnEnter() {
  const st = art.save && art.save.settings;
  if (art.langChosen || !(st && st.lang)) {
    if (art.save && langOf(art.save) !== getLang()) chooseLang(getLang());
  } else initLang(art.save);
  paintStaticTexts();
}

// 副行语言选择（标题页 / 情报页共用）—— P11-2：语义是「副行用什么语言」，日文主行永远在
//   两个按钮：中文（= lang ja / zh，默认）/ English（= lang en）；当前那个 aria-pressed
export const SUB_PICKS = [['zh', '中文'], ['en', 'English']];
export function langPickHtml(attr) {
  const cur = getLang() === 'en' ? 'en' : 'zh';
  const a = attr || 'data-lang';
  return '<div class="lang-pick" role="group" aria-label="副行 / Subtitle">' +
    '<span class="lang-pick-label">副行 / 副行语言 / Subtitle</span>' +
    SUB_PICKS.map(function (p) {
      return '<button type="button" class="btn lang-btn' + (p[0] === cur ? ' is-on' : '') + '" ' + a + '="' + p[0] + '" aria-pressed="' + (p[0] === cur) + '">' + p[1] + '</button>';
    }).join('') +
    '</div>';
}
