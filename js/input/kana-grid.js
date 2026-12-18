// teisan · input/kana-grid（P4-4d：背包「拼词」页的九宫格假名输入；P4-7 的假名输入模块提前落地）
// 规则（P4-4d 任务书 2.2）：先选「行」（あ か さ た な は ま や ら わ），再选「段」（あ い う え お）→ 吐出一个假名。
//   ゛゜键：选了行之后切换 清音 → 濁音 → 半濁音（只在有该形态的行里循环）；や行切到小字 ゃゅょ（拼拗音）
//   わ行的五段 = わ を ん っ ー（把「特殊」也收进来，九宫格不再另开一页）
//   戻键：已选行 → 回到选行；没选行 → 交给调用方（退格）
// 纯函数：state 进、新 state 出，不改入参；不 import 基底（app/ view/ core），库存检查由 app 层做。
export const GRID_ROWS = ['あ', 'か', 'さ', 'た', 'な', 'は', 'ま', 'や', 'ら', 'わ'];

// 每行的形态表：[清音, 濁音?, 半濁音?]；每个形态是该行的「段」列表
export const GRID_FORMS = {
  'あ': ['あいうえお'],
  'か': ['かきくけこ', 'がぎぐげご'],
  'さ': ['さしすせそ', 'ざじずぜぞ'],
  'た': ['たちつてと', 'だぢづでど'],
  'な': ['なにぬねの'],
  'は': ['はひふへほ', 'ばびぶべぼ', 'ぱぴぷぺぽ'],
  'ま': ['まみむめも'],
  'や': ['やゆよ', 'ゃゅょ'],
  'ら': ['らりるれろ'],
  'わ': ['わをんっー']
};

export function gridInit() {
  return { row: null, form: 0 };
}

function norm(state) {
  const s = state || {};
  return { row: GRID_ROWS.indexOf(s.row) !== -1 ? s.row : null, form: Number(s.form) || 0 };
}

// 当前该显示的键：没选行 → 10 个行键；选了行 → 该行当前形态的段键
export function gridKeys(state) {
  const s = norm(state);
  if (!s.row) return GRID_ROWS.map(function (r) { return { kind: 'row', ch: r }; });
  const forms = GRID_FORMS[s.row];
  const segs = Array.from(forms[s.form % forms.length]);
  return segs.map(function (c) { return { kind: 'seg', ch: c }; });
}

// 按一个键：key = { kind:'row'|'seg'|'voice'|'back', ch? }
// 返回 { state, out }：out 是吐出的假名（只有按段键时有），或 'back'（没选行时按戻 = 让调用方退格）
export function gridPress(state, key) {
  const s = norm(state);
  const k = key || {};
  if (k.kind === 'row') {
    if (GRID_ROWS.indexOf(k.ch) === -1) return { state: s, out: null };
    return { state: { row: k.ch, form: 0 }, out: null };
  }
  if (k.kind === 'seg') {
    if (!s.row) return { state: s, out: null };
    const ok = gridKeys(s).some(function (x) { return x.ch === k.ch; });
    if (!ok) return { state: s, out: null };
    return { state: gridInit(), out: k.ch };     // 选完一段回到选行（下一个假名从行开始）
  }
  if (k.kind === 'voice') {
    if (!s.row) return { state: s, out: null };
    const n = GRID_FORMS[s.row].length;
    return { state: { row: s.row, form: (s.form + 1) % n }, out: null };
  }
  if (k.kind === 'back') {
    if (s.row) return { state: gridInit(), out: null };
    return { state: s, out: 'back' };
  }
  return { state: s, out: null };
}

const YOUON_HEAD = 'きしちにひみりぎじぢびぴ';   // い段（能带 ゃゅょ 的）
// 把吐出的假名接到拼写串上：小字 ゃゅょ 只能接在前一个假名后面组成拗音（由 core.syllSplit 认成一个音节）
export function gridAppend(str, ch) {
  const s = typeof str === 'string' ? str : '';
  if (typeof ch !== 'string' || !ch) return s;
  if ('ゃゅょ'.indexOf(ch) !== -1 && !s) return s;   // 开头不能是小字
  // 拗音小字只能接在い段假名后（きゃ / しょ / ぢゅ）：接在 く / しょ 后面不是拗音，core.syllSplit 却会并成一格 → 格子不变、
  // 用户以为没按上连按（用户实测 じしょ 变 じしょょょ）。不收
  if ('ゃゅょ'.indexOf(ch) !== -1 && YOUON_HEAD.indexOf(s[s.length - 1]) === -1) return s;
  return s + ch;
}

// 九宫格 HTML（行键 / 段键 + ゛゜ + 戻）。stock：{ 音节: 余量 }，段键余量为 0 时禁用（行键不禁用）
// stock === null：假名无限（P4-7 A1）—— 不置灰、不显示库存数
export function gridHtml(state, stock, esc) {
  const s = norm(state);
  const unlimited = stock === null;
  const st = stock || {};
  const keys = gridKeys(s).map(function (k) {
    const n = k.kind === 'seg' && !unlimited ? (Number(st[k.ch]) || 0) : null;
    const off = k.kind === 'seg' && !unlimited && n <= 0 && 'ゃゅょ'.indexOf(k.ch) === -1;
    return '<button type="button" class="kgrid-key is-' + k.kind + '" data-kgrid="' + k.kind + '" data-ch="' + esc(k.ch) + '"' +
      (off ? ' disabled' : '') + ' lang="ja">' + esc(k.ch) + (k.kind === 'row' ? '<i>行</i>' : '') +
      (n !== null && n > 0 ? '<span class="kgrid-n">' + n + '</span>' : '') + '</button>';
  });
  const voiceOff = !s.row || GRID_FORMS[s.row].length < 2;
  keys.push('<button type="button" class="kgrid-key is-voice" data-kgrid="voice"' + (voiceOff ? ' disabled' : '') + ' lang="ja">゛゜</button>');
  keys.push('<button type="button" class="kgrid-key is-back" data-kgrid="back" lang="ja">' + (s.row ? '行へ' : '⌫') + '</button>');
  return '<div class="kgrid" data-kgrid-row="' + esc(s.row || '') + '">' + keys.join('') + '</div>';
}
