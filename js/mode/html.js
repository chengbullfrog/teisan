// teisan · mode/html（战斗模式共用的 HTML 转义；原 battle.js 顶部的 esc 原样搬来）
export function esc(s) {
  return String(s === null || s === undefined ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
