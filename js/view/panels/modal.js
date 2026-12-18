// teisan · view/panels/modal（P4-3）：通用 HTML 小件（转义 / 语法卡卡面）。
// 分层：view 不 import core（E4）。用到的 core 纯函数由 app/main.js 启动时 install 注入（下方 var 槽位）。
// （P16.5-5：卡面删后不再用文案表）


/* ---------------- 经济 UI（P4a）：黑市 / 背包 / 卡片弹窗 ---------------- */
export function esc(s) {
  return String(s === null || s === undefined ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/* ---------- Boss 门槛提示 ---------- */
export function escHtml(s) {
  return String(s === null || s === undefined ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

// P16.5-5：语法卡卡面（原 cardFaceHtml）已删 —— 没有调用方（P16-4 回执记下，甜心 12-16 裁决删）
