// teisan · save-codec（P36 存档链接）：存档 ⇄ 链接里的一段字（#save=<payload>）。纯函数，node 可 import，不碰 DOM。
//
// payload = 前缀 1 字 + base64url：
//   'z' + base64url(gzip(JSON))   —— 有 CompressionStream（Chrome 80+ / Safari 16.4+ / node 18+）时用；中期档 6.6KB → 约 2KB
//   'b' + base64url(UTF-8 JSON)   —— 不支持压缩时回退（链接会长一些）
// 解码一律：长度上限 → 前缀 → base64url → （gunzip，边解边计数，超 256KB 即停）→ JSON.parse（不 eval）→ hasValidSave 形状检查 → normalizeSave（不信任任何字段）→ 不含 HTML 特殊字符 → subId 在已知关卡里
// 坏 payload 返回 { ok: false, reason }，不抛。
import { hasValidSave, normalizeSave } from './core.js';

export const SAVE_LINK_MAX = 32 * 1024;   // payload 超过 32KB 直接拒绝
export const SAVE_HASH_KEY = 'save';      // 链接 = 页面地址 + '#save=' + payload

const SAVE_B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

export function bytesToB64url(bytes) {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i], b = i + 1 < bytes.length ? bytes[i + 1] : 0, c = i + 2 < bytes.length ? bytes[i + 2] : 0;
    const n = (a << 16) | (b << 8) | c;
    out += SAVE_B64[(n >> 18) & 63] + SAVE_B64[(n >> 12) & 63];
    if (i + 1 < bytes.length) out += SAVE_B64[(n >> 6) & 63];
    if (i + 2 < bytes.length) out += SAVE_B64[n & 63];
  }
  return out;
}

// 不是合法 base64url → null
export function b64urlToBytes(s) {
  if (typeof s !== 'string' || !/^[A-Za-z0-9_-]*$/.test(s) || s.length % 4 === 1) return null;
  const out = new Uint8Array(Math.floor(s.length * 3 / 4));
  let o = 0;
  for (let i = 0; i < s.length; i += 4) {
    const v = [0, 1, 2, 3].map(function (k) { return i + k < s.length ? SAVE_B64.indexOf(s[i + k]) : 0; });
    const n = (v[0] << 18) | (v[1] << 12) | (v[2] << 6) | v[3];
    out[o++] = (n >> 16) & 255;
    if (i + 2 < s.length) out[o++] = (n >> 8) & 255;
    if (i + 3 < s.length) out[o++] = n & 255;
  }
  return out.subarray(0, o);
}

export function canGzip() {
  return typeof CompressionStream === 'function' && typeof DecompressionStream === 'function' && typeof Response === 'function';
}

async function savePipe(bytes, stream) {
  const res = new Response(new Blob([bytes]).stream().pipeThrough(stream));
  return new Uint8Array(await res.arrayBuffer());
}

// 存档对象 → payload 字符串。opts.plain = true 强制不压缩（断言用）
export async function encodeSaveLink(save, opts) {
  const json = JSON.stringify(normalizeSave(save));
  const raw = new TextEncoder().encode(json);
  if (canGzip() && !(opts && opts.plain)) return 'z' + bytesToB64url(await savePipe(raw, new CompressionStream('gzip')));
  return 'b' + bytesToB64url(raw);
}

// P41-7 gz 炸弹：边解压边计数，超过 limit 立刻 cancel，返回 null（不把整块解压结果放进内存）
export const SAVE_JSON_MAX = SAVE_LINK_MAX * 8;   // 解压后 JSON 上限 256KB（大存档 8.4KB 远够）
async function saveGunzipCapped(bytes, limit) {
  const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')).getReader();
  const parts = [];
  let n = 0;
  for (;;) {
    const r = await reader.read();
    if (r.done) break;
    n += r.value.length;
    if (n > limit) { try { await reader.cancel(); } catch (err) { /* 已经关了 */ } return null; }
    parts.push(r.value);
  }
  const out = new Uint8Array(n);
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}

// P41-7：链接里的存档不可信 —— 任何字符串（值或键）带 HTML 特殊字符 < > " ' ` & 就整条拒绝（id 都是 w001 / L1:m05 / かな 这类，正常存档不会有）。
//   页面各处拼 HTML 已经 esc()；这里是第二道闸，免得以后有人漏转义
function saveHasMarkup(v, depth) {
  if (depth > 12) return true;
  if (typeof v === 'string') return /[<>"'`&]/.test(v);
  if (!v || typeof v !== 'object') return false;
  for (const k of Object.keys(v)) {
    if (/[<>"'`&]/.test(k) || saveHasMarkup(v[k], depth + 1)) return true;
  }
  return false;
}

// payload → { ok: true, save } | { ok: false, reason }；不抛
//   opts.knownSubs（P41-7）：已知关卡 id 清单；给了就校验 save.subId ∈ 清单，否则 { ok:false, reason:'unknown-sub' }
export async function decodeSaveLink(payload, opts) {
  try {
    if (typeof payload !== 'string' || payload.length < 2) return { ok: false, reason: 'empty' };
    if (payload.length > SAVE_LINK_MAX) return { ok: false, reason: 'too-long' };
    const kind = payload[0];
    if (kind !== 'z' && kind !== 'b') return { ok: false, reason: 'format' };
    let bytes = b64urlToBytes(payload.slice(1));
    if (!bytes) return { ok: false, reason: 'format' };
    if (kind === 'z') {
      if (!canGzip()) return { ok: false, reason: 'no-gzip' };
      bytes = await saveGunzipCapped(bytes, SAVE_JSON_MAX);
      if (!bytes) return { ok: false, reason: 'too-long' };
    }
    const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    if (!hasValidSave(text)) return { ok: false, reason: 'not-save' };
    const save = normalizeSave(JSON.parse(text));
    if (saveHasMarkup(save, 0)) return { ok: false, reason: 'markup' };
    const known = opts && Array.isArray(opts.knownSubs) ? opts.knownSubs : null;
    if (known && known.indexOf(save.subId) === -1) return { ok: false, reason: 'unknown-sub' };
    return { ok: true, save };
  } catch (err) {
    return { ok: false, reason: 'broken' };
  }
}

// 页面地址（如 …/teisan/index.html，原有 hash 去掉）+ payload → 带 #save= 的完整链接
export function saveLinkUrl(base, payload) { return String(base).replace(/#.*$/, '') + '#' + SAVE_HASH_KEY + '=' + payload; }

// location.hash → payload（没有 → null）
export function saveHashOf(hash) {
  const m = /^#?save=([A-Za-z0-9_-]+)$/.exec(String(hash || ''));
  return m ? m[1] : null;
}
