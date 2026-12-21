// teisan · app/save-link（P36 存档链接）：菜单「存档链接」页（生成 + 复制）与启动时读 #save= 链接。
// 编解码是纯函数（../save-codec.js）；这里只管页面：弹层、剪贴板、确认框、写 localStorage、清 hash、重新载入。
//   导出：菜单 → 存档链接 → 链接 = 当前页面地址 + '#save=' + payload（hash 不发给服务器）→「复制」（剪贴板不行就选中文本让人长按复制）
//   导入：打开带 #save= 的页面 → 解码 + 校验 →「要读取吗？」→ 确定 = 写存档 → 清 hash → 重新载入（标题页「つづきから」可点）
//         无效 → 提示「存档链接无效」，清 hash，照常进标题页（不崩）；取消 → 清 hash，存档不动
import { SAVE_KEY } from '../core.js';
import { knownSubIds } from '../core/mainmap.js';
import { decodeSaveLink, encodeSaveLink, saveHashOf, saveLinkUrl } from '../save-codec.js';
import { art } from './state.js';
import { txPair, tx, zhAttr } from './texts.js';
import { showModal } from './ui.js';

function slEsc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }

// 存档链接页：url 还没生成 → 文本框显示「正在生成」、复制键禁用
export function saveLinkPageHtml(url, plain) {
  return '<p class="card-pattern" lang="ja"' + zhAttr('saveLink.title') + '>' + tx('saveLink.title') + '</p>' +
    '<div class="save-link" data-menu-level="link">' +
      '<p class="save-link-desc" lang="ja"' + zhAttr('saveLink.desc') + '>' + tx('saveLink.desc') + '</p>' +
      '<textarea id="save-link-url" class="save-link-url" rows="4" readonly spellcheck="false" aria-label="' + slEsc(tx('saveLink.title')) + '">' +
        slEsc(url || tx('saveLink.making')) + '</textarea>' +
      '<p class="save-link-note" id="save-link-note" aria-live="polite"' + (plain ? zhAttr('saveLink.long') + '>' + tx('saveLink.long') : '>') + '</p>' +
      '<div class="toolbar game-menu">' +
        '<button type="button" class="btn btn-primary"' + zhAttr('saveLink.copy') + ' data-save-link="copy"' + (url ? '' : ' disabled') + '>' + tx('saveLink.copy') + '</button>' +
        '<button type="button" class="btn"' + zhAttr('menu.back') + ' data-menu="back">' + tx('menu.back') + '</button>' +
      '</div>' +
    '</div>';
}

function slShowPage(url, plain) {
  showModal(saveLinkPageHtml(url, plain), { bare: true, cls: 'is-menu' });
  art.panelOpen = 'menu';
  art.menuLevel = 'link';
  art.navIdx = null;
}

// 菜单「存档链接」：先出页面（生成中），编码好再画一次带链接的页面。返回 Promise<url | null>
export function openSaveLink() {
  if (!art.save) return Promise.resolve(null);
  const seq = art.saveLinkSeq = (art.saveLinkSeq || 0) + 1;
  art.saveLinkUrl = null;
  slShowPage(null, false);
  return encodeSaveLink(art.save).then(function (payload) {
    if (art.saveLinkSeq !== seq || art.panelOpen !== 'menu' || art.menuLevel !== 'link') return null;   // 已经离开这页
    const url = saveLinkUrl(location.href, payload);
    art.saveLinkUrl = url;
    slShowPage(url, payload[0] === 'b');
    return url;
  }).catch(function (err) { console.error('[teisan] 存档链接生成失败', err); return null; });
}

function slSetNote(key) {
  const el = document.getElementById('save-link-note');
  if (!el) return;
  const p = txPair(key);
  el.textContent = p.main;
  if (p.sub) el.setAttribute('data-zh', p.sub); else el.removeAttribute('data-zh');
}

// 「复制」：剪贴板 → 「已复制」；不行 → 选中文本框 + 「请长按复制」
export function copySaveLink() {
  const url = art.saveLinkUrl;
  if (!url) return Promise.resolve(false);
  const fallback = function () {
    const ta = document.getElementById('save-link-url');
    if (ta && typeof ta.select === 'function') { ta.focus(); ta.select(); }
    slSetNote('saveLink.copyFail');
    return false;
  };
  const cb = typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function' ? navigator.clipboard : null;
  if (!cb) return Promise.resolve(fallback());
  return cb.writeText(url).then(function () { art.saveLinkCopied = url; slSetNote('saveLink.copied'); return true; }, fallback);
}

export function handleSaveLinkClick(t) {
  const b = t && t.closest ? t.closest('[data-save-link]') : null;
  if (!b) return false;
  if (b.getAttribute('data-save-link') === 'copy') copySaveLink();
  return true;
}

// 确认框 / 提示框用的一句：主行日文 + 换行 + 副行（中文 / 英文）
function slDialogText(key) { const p = txPair(key); return p.sub ? p.main + '\n' + p.sub : p.main; }

// 启动时：地址带 #save= → 读。textsReady = 文案装好的 Promise（确认框要用文案）。返回 Promise<'none'|'bad'|'cancel'|'loaded'|'busy'>
//   subsReady（P41-7）= 已知关卡 id 清单的 Promise（不给 → 不校验 subId）；subId 不在清单 → 当作无效链接
let slBusy = false;   // 一次只处理一条（确认框开着时又改 hash 不重复弹）
export async function checkSaveLinkHash(textsReady, subsReady) {
  const ready = Promise.resolve(textsReady).catch(function () { /* 文案没装上也照常问（显示 key 名）；先挂上 catch，免得解码期间成了未处理的 rejection */ });
  const subs = Promise.resolve(subsReady).catch(function () { return null; });
  if (typeof location === 'undefined') return 'none';
  const payload = saveHashOf(location.hash);
  if (!payload) return 'none';
  if (slBusy) return 'busy';
  slBusy = true;
  try { return await slLoad(payload, ready, subs); } finally { slBusy = false; }
}

async function slLoad(payload, ready, subs) {
  const clear = function () { try { history.replaceState(null, '', location.pathname + location.search); } catch (err) { location.hash = ''; } };
  const known = await subs;
  const r = await decodeSaveLink(payload, Array.isArray(known) ? { knownSubs: known } : null);
  await ready;
  clear();   // 不管结果如何都清掉，免得刷新又弹
  if (!r.ok) { window.alert(slDialogText('saveLink.bad')); return 'bad'; }
  if (!window.confirm(slDialogText('saveLink.ask'))) return 'cancel';
  localStorage.setItem(SAVE_KEY, JSON.stringify(r.save));
  location.reload();
  return 'loaded';
}

// P41-6：启动查一次 + 之后地址栏改 hash（在游戏页粘链接，只变 hash 不重新载入）也查。
//   清 hash 用 history.replaceState，不触发 hashchange；hash 不是 #save= → checkSaveLinkHash 直接返回 'none'
export function watchSaveLinkHash(textsReady, loadJson) {
  const subs = typeof loadJson === 'function'
    ? Promise.resolve(loadJson('levels/n5/level.json')).then(knownSubIds, function () { return knownSubIds(null); })
    : null;
  const first = checkSaveLinkHash(textsReady, subs);
  if (typeof window !== 'undefined' && window.addEventListener) {
    window.addEventListener('hashchange', function () { checkSaveLinkHash(textsReady, subs); });
  }
  return first;
}
