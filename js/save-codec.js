// teisan · save-codec（P36 存档链接）：存档 ⇄ 链接里的一段字（#save=<payload>）。纯函数，node 可 import，不碰 DOM。
//
// payload = 前缀 1 字 + base64url：
//   'z' + base64url(gzip(JSON))   —— 有 CompressionStream（Chrome 80+ / Safari 16.4+ / node 18+）时用；中期档 6.6KB → 约 2KB
//   'b' + base64url(UTF-8 JSON)   —— 不支持压缩时回退（链接会长一些）
// 解码一律：长度上限 → 前缀 → base64url → （gunzip）→ JSON.parse（不 eval）→ hasValidSave 形状检查 → normalizeSave（不信任任何字段）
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

// payload → { ok: true, save } | { ok: false, reason }；不抛
export async function decodeSaveLink(payload) {
  try {
    if (typeof payload !== 'string' || payload.length < 2) return { ok: false, reason: 'empty' };
    if (payload.length > SAVE_LINK_MAX) return { ok: false, reason: 'too-long' };
    const kind = payload[0];
    if (kind !== 'z' && kind !== 'b') return { ok: false, reason: 'format' };
    let bytes = b64urlToBytes(payload.slice(1));
    if (!bytes) return { ok: false, reason: 'format' };
    if (kind === 'z') {
      if (!canGzip()) return { ok: false, reason: 'no-gzip' };
      bytes = await savePipe(bytes, new DecompressionStream('gzip'));
      if (bytes.length > SAVE_LINK_MAX * 8) return { ok: false, reason: 'too-long' };
    }
    const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    if (!hasValidSave(text)) return { ok: false, reason: 'not-save' };
    return { ok: true, save: normalizeSave(JSON.parse(text)) };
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
