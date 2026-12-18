// teisan · 日语活用（N5 范围，纯函数，零依赖）
// 输入词形 + 词性（JMdict 风格 pos，如 v5u / v1 / vs / vk / adj-i / adj-na）

const GODAN_END = {
  'う': { a: 'わ', i: 'い', te: 'って', ta: 'った' },
  'く': { a: 'か', i: 'き', te: 'いて', ta: 'いた' },
  'ぐ': { a: 'が', i: 'ぎ', te: 'いで', ta: 'いだ' },
  'す': { a: 'さ', i: 'し', te: 'して', ta: 'した' },
  'つ': { a: 'た', i: 'ち', te: 'って', ta: 'った' },
  'ぬ': { a: 'な', i: 'に', te: 'んで', ta: 'んだ' },
  'ぶ': { a: 'ば', i: 'び', te: 'んで', ta: 'んだ' },
  'む': { a: 'ま', i: 'み', te: 'んで', ta: 'んだ' },
  'る': { a: 'ら', i: 'り', te: 'って', ta: 'った' }
};

const V5_CODE = { u: 'う', k: 'く', g: 'ぐ', s: 'す', t: 'つ', n: 'ぬ', b: 'ぶ', m: 'む', r: 'る' };

// 判断活用类型：ichidan / godan / sahen / kahen / adj-i / adj-na / none
export function classOf(word, pos) {
  const list = Array.isArray(pos) ? pos : [];
  const w = String(word || '');
  if (list.indexOf('adj-i') !== -1) return 'adj-i';
  if (list.indexOf('adj-na') !== -1) return 'adj-na';
  if (list.indexOf('vk') !== -1) return 'kahen';
  if (list.indexOf('vs') !== -1 || w.slice(-2) === 'する') return 'sahen';
  if (list.indexOf('v1') !== -1) return 'ichidan';
  for (const p of list) {
    if (p.indexOf('v5') === 0 && p.length >= 3) {
      const code = p.charAt(2);
      if (V5_CODE[code]) return 'godan';
    }
  }
  // 词性缺失时按词尾猜
  if (w.slice(-2) === 'する') return 'sahen';
  if (w.slice(-1) === 'る') {
    const prev = w.charAt(w.length - 2);
    if ('いきぎしじちにひびみりえけげせぜてでねへべめれ'.indexOf(prev) !== -1) return 'ichidan';
    return 'godan';
  }
  if ('うくぐすつぬぶむ'.indexOf(w.slice(-1)) !== -1) return 'godan';
  return 'none';
}

function godanStem(w) {
  return { head: w.slice(0, -1), end: GODAN_END[w.slice(-1)] || null };
}

// 返回该词的四种形态（缺失的形态不出现在对象里）
export function formsOf(word, pos) {
  const w = String(word || '');
  if (!w) return {};
  const kind = classOf(w, pos);
  const out = {};

  if (kind === 'godan') {
    // 行く / ある 的特例
    if (w === '行く' || w === 'いく') {
      out.masu = '行きます'; out.ta = '行った'; out.te = '行って'; out.nai = '行かない';
      if (w === 'いく') { out.masu = 'いきます'; out.ta = 'いった'; out.te = 'いって'; out.nai = 'いかない'; }
      return out;
    }
    if (w === 'ある') {
      out.masu = 'あります'; out.ta = 'あった'; out.te = 'あって'; out.nai = 'ない';
      return out;
    }
    const st = godanStem(w);
    if (!st.end) return {};
    out.masu = st.head + st.end.i + 'ます';
    out.ta = st.head + st.end.ta;
    out.te = st.head + st.end.te;
    out.nai = st.head + st.end.a + 'ない';
    return out;
  }

  if (kind === 'ichidan') {
    const head = w.slice(0, -1);
    out.masu = head + 'ます';
    out.ta = head + 'た';
    out.te = head + 'て';
    out.nai = head + 'ない';
    return out;
  }

  if (kind === 'sahen') {
    if (w === 'する' || w.slice(-2) !== 'する') {
      out.masu = 'します'; out.ta = 'した'; out.te = 'して'; out.nai = 'しない';
      return out;
    }
    const head = w.slice(0, -2);
    out.masu = head + 'します';
    out.ta = head + 'した';
    out.te = head + 'して';
    out.nai = head + 'しない';
    return out;
  }

  if (kind === 'kahen') {
    if (w === '来る' || w === 'くる') {
      out.masu = '来ます'; out.ta = '来た'; out.te = '来て'; out.nai = '来ない';
    } else {
      out.masu = '来ます'; out.ta = '来た'; out.te = '来て'; out.nai = '来ない';
    }
    return out;
  }

  if (kind === 'adj-i') {
    if (w === 'いい' || w === 'よい') {
      out.ta = 'よかった'; out.nai = 'よくない'; out.te = 'よくて';
      return out;
    }
    const head = w.slice(0, -1);
    out.ta = head + 'かった';
    out.nai = head + 'くない';
    out.te = head + 'くて';
    return out;
  }

  if (kind === 'adj-na') {
    out.ta = w + 'だった';
    out.nai = w + 'じゃない';
    out.te = w + 'で';
    return out;
  }

  return {};
}

export const FORM_LABELS = { masu: 'ます形', ta: 'た形', nai: 'ない形', te: 'て形' };

// 可用于出题的形态（按类型）
export function formsFor(pos) {
  const kind = classOf('', pos);
  if (kind === 'adj-i' || kind === 'adj-na') return ['ta', 'nai', 'te'];
  return ['masu', 'ta', 'nai', 'te'];
}

export function conjugate(word, form, pos) {
  const all = formsOf(word, pos);
  return all[form] || '';
}

// 错误选项：同一词干 + 错词尾（其它形态 + 常见错误尾）
export function wrongForms(word, form, pos) {
  const all = formsOf(word, pos);
  const correct = all[form];
  const out = [];
  const push = (v) => { if (v && v !== correct && out.indexOf(v) === -1) out.push(v); };
  for (const key of Object.keys(all)) if (key !== form) push(all[key]);
  // 再来几个“同干错尾”
  const w = String(word || '');
  if (all.masu) push(all.masu.replace(/ます$/, 'ました'));
  if (all.ta) push(all.ta.replace(/た$/, 'だ'));
  if (all.nai) push(all.nai.replace(/ない$/, 'ないです'));
  if (all.te) push(all.te.replace(/て$/, 'で'));
  push(w + 'する');
  return out;
}
