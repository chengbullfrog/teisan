// teisan · input/eight-tray（P4-3 + P3-2：战斗用固定 8 选假名托盘）
// 规则（玩法逻辑定稿 3.1 托盘规则 / P3-2 任务书 一）：
//   格数 = max(8, 目标音节数)；超长词只给目标音节、不补干扰
//   干扰 ∉ 目标音节集合、干扰内部不重复；目标里的重复音节保留两份（おおきい → お お き い）
//   干扰来源：先取当前词池出现过的音节，不够再从假名池（kana-pool.json 的 pool）补
//   打乱：Fisher-Yates，rng 必须可注入（断言要固定随机序列）
// 纯函数 + HTML 片段：不 import 基底（app/ view/），由 mode/spell.js 调用。
export const TRAY_SIZE = 8;

function pickIndex(rng, n) {
  return Math.floor(Math.min(0.999999, Math.max(0, rng())) * n);
}

// need：目标音节数组；opts.poolWords：[{ sylls }]；opts.kanaPool：后备音节表；opts.rng
export function makeTray(need, opts) {
  const o = opts || {};
  const rng = o.rng || Math.random;
  const want = Array.isArray(need) ? need.slice() : [];
  const total = Math.max(TRAY_SIZE, want.length);
  const tray = want.slice();
  const others = [];
  (Array.isArray(o.poolWords) ? o.poolWords : []).forEach(function (w) {
    (w && Array.isArray(w.sylls) ? w.sylls : []).forEach(function (x) {
      if (want.indexOf(x) === -1 && others.indexOf(x) === -1) others.push(x);
    });
  });
  while (tray.length < total && others.length) tray.push(others.splice(pickIndex(rng, others.length), 1)[0]);
  if (tray.length < total) {
    const back = (Array.isArray(o.kanaPool) ? o.kanaPool : []).filter(function (x, i, arr) {
      return want.indexOf(x) === -1 && tray.indexOf(x) === -1 && arr.indexOf(x) === i;
    });
    while (tray.length < total && back.length) tray.push(back.splice(pickIndex(rng, back.length), 1)[0]);
  }
  for (let i = tray.length - 1; i > 0; i -= 1) {
    const j = pickIndex(rng, i + 1);
    const t = tray[i]; tray[i] = tray[j]; tray[j] = t;
  }
  return tray;
}

// 托盘按钮：用过的格子变灰（is-used，不可再点）；busy 时全部禁用
// P19-2（用户 12-16 选乙）：拗音 きゃ / しゅ 等一格两字 → 不拆格，加 is-long 缩字号塞进键里（判定不动）
export function isLongKana(k) { return Array.from(String(k == null ? '' : k)).length > 1; }
export function trayHtml(tray, used, busy, esc) {
  const u = Array.isArray(used) ? used : [];
  return (Array.isArray(tray) ? tray : []).map(function (k, i) {
    const isUsed = u.indexOf(i) !== -1;
    return '<button type="button" class="spell-key' + (isLongKana(k) ? ' is-long' : '') + (isUsed ? ' is-used' : '') + '" data-sk="' + i + '"' +
      (busy || isUsed ? ' disabled' : '') + ' lang="ja">' + esc(k) + '</button>';
  }).join('');
}

// P4-3b 记忆翻面（定稿 3.3）：同一个托盘、同一个顺序，只换「正面 / 背面」的画法 —— 本函数不打乱、不重排。
// view = { phase:'rage'|'memorize'|'flip'|'recall', solved:[i], clues:[i], peek:i, flipMs, staggerMs }
// 背面 = 深色底 + 双线边框（is-back）；判错线索 = 红色 + 虚线边框 + ✕（is-clue）：颜色 + 边框双标识，不只靠颜色。
export function memoryTrayHtml(tray, view, esc) {
  const v = view || {};
  const solved = Array.isArray(v.solved) ? v.solved : [];
  const clues = Array.isArray(v.clues) ? v.clues : [];
  const stagger = Number(v.staggerMs) || 0;
  return (Array.isArray(tray) ? tray : []).map(function (k, i) {
    const face = v.phase === 'memorize' || (v.phase === 'recall' && (i === v.peek || clues.indexOf(i) !== -1));
    const cls = ['spell-key', 'is-memory'];
    if (isLongKana(k)) cls.push('is-long');            // P19-2：同上（记忆翻面用同一个托盘）
    if (!face) cls.push('is-back');
    if (v.phase === 'flip') cls.push('is-flipping');
    if (v.phase === 'recall' && i === v.peek) cls.push('is-peek');
    if (v.phase === 'recall' && clues.indexOf(i) !== -1) cls.push('is-clue');
    if (solved.indexOf(i) !== -1) cls.push('is-solved');
    const off = v.phase !== 'recall' || solved.indexOf(i) !== -1;
    const label = face ? esc(k) + (clues.indexOf(i) !== -1 && i !== v.peek ? '<em class="clue-x" aria-hidden="true">✕</em>' : '') : '';
    return '<button type="button" class="' + cls.join(' ') + '" data-sk="' + i + '"' +
      (v.phase === 'flip' ? ' style="--flip-delay:' + (i * stagger) + 'ms"' : '') +
      ' aria-label="' + (face ? esc(k) : 'ふせ札 ' + (i + 1)) + '"' + (off ? ' disabled' : '') + ' lang="ja">' + label + '</button>';
  }).join('');
}
