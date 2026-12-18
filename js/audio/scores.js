// teisan · audio/scores（P5-1）：5 首 BGM 的曲谱数据
// ⚠️ 本文件 = 数据。现在这份是 Claude 从 audio-preview.html 逐行换算过来的（让 cutscene-lab 能出声）；
//    甜心可以整份覆盖，只要守住下面的格式，引擎（bgm.js）不用改。
//
// 格式契约
//   SCORES[trackId] = { name, bpm, loop, events }
//     bpm    每分钟拍数
//     loop   一个循环多少拍（循环点；事件的 beat 可以 ≥ loop，会跨进下一圈响，同原版）
//     events [beat, voice, ...args]  —— beat 从 0 开始，可以是小数（0.25 = 十六分音符）
//   voice 与参数（时值单位 = 拍；音高 = 音名 'C4' / 'F#3' 或直接写 Hz）：
//     ['pulse', note, dur, vol]           方波主旋律（带延迟 send）
//     ['tri',   note, dur, vol]           三角波（贝斯 / 琶音）
//     ['pad',   [notes], dur, vol]        和弦铺底
//     ['flute', note, dur, vol, bend]     笛（bend=true 时尾音微升）
//     ['pluck', note, dur, vol]           拨弦（三味线 / 筝）
//     ['bell',  note, vol, decaySec]      钟（余韵按秒）
//     ['drone', note, dur, vol]           持续低鸣
//     ['power', note, dur, vol]           强力五度
//     ['bass',  note, dur, vol, slideTo]  闷音方波贝斯（slideTo=0 不滑音）
//     ['taiko', vol] ['kick', vol] ['wood', vol] ['hat', vol]   打击乐
//   新增 voice = 在 synth.js 的 VOICES 里加一行。

/* ---------- 标题 · 主题曲（用户 Theme_music.html，原样） ---------- */
const LEAD = [[8, 'E5', 2], [10, 'G5', 1.5], [11.5, 'E5', 0.5], [12, 'D5', 2], [14, 'G5', 1], [15, 'B5', 1],
  [16, 'C6', 2], [18, 'A5', 1], [19, 'E5', 1], [20, 'G5', 2], [22, 'B5', 1], [23, 'E6', 1],
  [24, 'F5', 1.5], [25.5, 'A5', 1.5], [27, 'C6', 1], [28, 'G5', 2], [30, 'E5', 1], [31, 'C5', 1],
  [32, 'D5', 2], [34, 'F5', 1], [35, 'A5', 1], [36, 'B5', 2], [38, 'G5', 1], [39, 'D5', 1]];
const INTRO = [[0, 'C4', 0.5], [0.5, 'E4', 0.5], [1, 'G4', 0.5], [1.5, 'C5', 0.5], [2, 'G4', 0.5], [2.5, 'E4', 0.5], [3, 'G4', 0.5], [3.5, 'E4', 0.5],
  [4, 'B3', 0.5], [4.5, 'D4', 0.5], [5, 'G4', 0.5], [5.5, 'B4', 0.5], [6, 'G4', 0.5], [6.5, 'D4', 0.5], [7, 'G4', 0.5], [7.5, 'D4', 0.5]];
const BASS = [[0, 'C2', 4], [4, 'G2', 4], [8, 'C2', 4], [12, 'G2', 4], [16, 'A2', 4], [20, 'E2', 4], [24, 'F2', 4], [28, 'E2', 4], [32, 'D2', 4], [36, 'G2', 4]];
const THEME_CHORDS = [[8, ['C4', 'E4', 'G4']], [12, ['B3', 'D4', 'G4']], [16, ['A3', 'C4', 'E4']], [20, ['E3', 'G3', 'B3']],
  [24, ['F3', 'A3', 'C4']], [28, ['E3', 'G3', 'C4']], [32, ['D3', 'F3', 'A3']], [36, ['G3', 'B3', 'D4']]];
const THEME = []
  .concat(LEAD.concat(INTRO).map(function (n) { return [n[0], 'pulse', n[1], n[2], 0.14]; }))
  .concat(BASS.map(function (n) { return [n[0], 'tri', n[1], n[2], 0.16]; }))
  .concat(THEME_CHORDS.map(function (c) { return [c[0], 'pad', c[1], 4, 0.05]; }));

/* ---------- 战斗（用户 bgm.html，原样；原版以十六分音符 step 计时 → 这里 ÷4 换成拍） ---------- */
const B_SC = [246.94, 261.63, 329.63, 369.99, 440.00, 493.88, 523.25, 659.25, 739.99, 880.00];
const B_R = { B2: 123.47, Fs3: 185.00, G2: 98.00, D3: 146.83, A2: 110.00, E3: 164.81, E2: 82.41, Fs2: 92.50, Cs3: 138.59 };
const B_CHORD = [B_R.B2, B_R.B2, B_R.B2, B_R.G2, B_R.A2, B_R.B2, B_R.B2, B_R.G2, B_R.E2, B_R.Fs2, B_R.B2, B_R.B2];
const B_BASS = B_CHORD.slice();
const B_TAIKO8 = [1, 0, 1, 1, 0, 1, 1, 0];
const BATTLE = [];
(function () {
  const S = 0.25;   // 1 step = 1/4 拍
  for (let bar = 0; bar < 12; bar += 1) {
    for (let b = 0; b < 16; b += 1) {
      const beat = bar * 4 + b / 4;
      const intro = bar < 2 || bar >= 10;
      const root = B_CHORD[bar];
      if (intro) {
        if ([0, 4, 6, 10, 12].indexOf(b) >= 0) BATTLE.push([beat, 'taiko', b === 0 ? 0.46 : 0.30]);
        if (b === 8) BATTLE.push([beat, 'kick', 0.30]);
        if (b === 0) BATTLE.push([beat, 'bass', B_BASS[bar], 3 * S, 0.16, 0]);
        if (bar >= 10 && b === 0) BATTLE.push([beat, 'power', root, 8 * S, 0.15]);
      } else {
        if (b === 0) BATTLE.push([beat, 'power', root, 6.5 * S, 0.16]);
        if (b % 4 === 0 && b > 0) BATTLE.push([beat, 'power', root, 3.4 * S, 0.15]);
        if (b === 14) BATTLE.push([beat, 'power', root, 1.5 * S, 0.13]);
        if (B_TAIKO8[b >> 1]) BATTLE.push([beat, 'taiko', b === 0 ? 0.44 : 0.26]);
        if (b === 8) BATTLE.push([beat, 'kick', 0.34]);
        if (b === 6 || b === 14) BATTLE.push([beat, 'wood', 0.10]);
        if (bar >= 6 && (b % 2 === 1)) BATTLE.push([beat, 'hat', 0.05]);
        if (b % 2 === 0) BATTLE.push([beat, 'bass', B_BASS[bar], 1.5 * S, 0.15, b === 14 ? B_BASS[bar] * 1.0595 : 0]);
        if (b === 0) BATTLE.push([beat, 'pluck', root * 1.4983, 1.5 * S, 0.07]);   // 三味线
      }
    }
  }
  // 旋律：[小节, step, 长度(step), 音阶序号, 滑音]；原版 = 拨弦（最长 2.2 step）+ 长音（≥6 step）叠尺八
  const mel = [[2, 0, 6, 0], [2, 6, 2, 0], [2, 8, 2, 1], [2, 10, 6, 2],
    [3, 0, 8, 3], [3, 8, 4, 2], [3, 12, 4, 1],
    [4, 0, 6, 0], [4, 6, 2, 0], [4, 8, 2, 1], [4, 10, 6, 2],
    [5, 0, 16, 3, true],
    [6, 0, 6, 4], [6, 6, 2, 4], [6, 8, 2, 5], [6, 10, 6, 6],
    [7, 0, 4, 5], [7, 4, 4, 4], [7, 8, 4, 3], [7, 12, 4, 2],
    [8, 0, 4, 3], [8, 4, 4, 4], [8, 8, 4, 3], [8, 12, 4, 2],
    [9, 0, 16, 5, true]];
  for (const m of mel) {
    const beat = m[0] * 4 + m[1] / 4;
    const len = m[2];
    const f = B_SC[m[3]];
    BATTLE.push([beat, 'pluck', f, Math.min(len, 2.2) * S, len <= 2 ? 0.20 : 0.11]);
    if (len >= 6) BATTLE.push([beat, 'flute', f, len * S * 0.98, 0.13, !!m[4]]);
  }
})();

/* ---------- 村庄 · 田园牧歌（audio-preview.html） ---------- */
const VILLAGE = []
  .concat([[0, 'F4', 2], [2, 'A4', 2], [4, 'C5', 3], [8, 'D5', 2], [10, 'C5', 2], [12, 'A4', 3],
    [16, 'G4', 2], [18, 'A4', 2], [20, 'C5', 4], [24, 'F4', 2], [26, 'A4', 2], [28, 'C5', 4]]
    .map(function (n) { return [n[0], 'flute', n[1], n[2] * 0.92, 0.1, true]; }))
  .concat([[0, ['F3', 'A3', 'C4']], [4, ['D3', 'F3', 'A3']], [8, ['A#2', 'D3', 'F3']], [12, ['C3', 'F3', 'A3']],
    [16, ['F3', 'A3', 'C4']], [20, ['D3', 'F3', 'A3']], [24, ['A#2', 'D3', 'F3']], [28, ['C3', 'F3', 'A3']]]
    .map(function (c) { return [c[0], 'pad', c[1], 4, 0.03]; }))
  .concat([[0, 'wood', 0.06], [16, 'wood', 0.06], [24, 'bell', 'F5', 0.04, 2.2]]);

/* ---------- 学习中心 · 黄昏归家（audio-preview.html） ---------- */
const LEARN_CH = [[0, 'A2', 'C3', 'E3'], [4, 'F2', 'A2', 'C3'], [8, 'C3', 'E3', 'G3'], [12, 'G2', 'B2', 'D3'],
  [16, 'A2', 'C3', 'E3'], [20, 'F2', 'A2', 'C3'], [24, 'C3', 'E3', 'G3'], [28, 'G2', 'B2', 'D3']];
const LEARN = []
  .concat([[0, 'A4', 4], [6, 'C5', 4], [12, 'E5', 5], [20, 'D5', 4], [26, 'C5', 4], [32, 'A4', 6]]
    .map(function (n) { return [n[0], 'flute', n[1], n[2] * 0.9, 0.09, true]; }))
  .concat(LEARN_CH.map(function (c) { return [c[0], 'pad', [c[1], c[2], c[3]], 4, 0.03]; }))
  .concat([[16, 'bell', 'A5', 0.045, 2.6], [28, 'bell', 'A5', 0.045, 2.6]]);
// 分解和弦：每 4 拍一组，根-三-五-三，每音间隔半拍、时值 0.9 拍
for (const c of LEARN_CH) {
  [1, 2, 3, 2].forEach(function (k, i) { LEARN.push([c[0] + i * 0.5, 'tri', c[k], 0.9, 0.07]); });
}

/* ---------- 野外 · 危机（audio-preview.html） ---------- */
const FIELD = []
  .concat([[0, 'E4', 0.5], [0.5, 'F4', 0.5], [2, 'E4', 0.5], [2.5, 'A#4', 0.5], [4, 'E4', 0.5], [4.5, 'F4', 0.5], [6, 'B4', 1],
    [8, 'E4', 0.5], [8.5, 'F4', 0.5], [10, 'G4', 0.5], [10.5, 'F4', 0.5], [12, 'A#4', 1], [14, 'E4', 1]]
    .map(function (n) { return [n[0], 'flute', n[1], n[2] * 1.8, 0.09, false]; }))
  .concat([[0, 'kick', 0.16], [1.5, 'kick', 0.1], [2.75, 'taiko', 0.13], [3.5, 'kick', 0.12],
    [4, 'kick', 0.16], [5.75, 'taiko', 0.12], [6.5, 'kick', 0.1], [7.25, 'kick', 0.13]])
  .concat([[0, 'drone', 'E2', 16, 0.09], [0, 'pad', ['E3', 'F3'], 8, 0.035], [8, 'pad', ['E3', 'A#3'], 8, 0.035]]);


/* ---------- 开场 · 序曲（BPM 120，快节奏，D 小调五声） ---------- */
const OVERTURE = []
  .concat([[0, 'D5', 0.5], [0.5, 'F5', 0.5], [1, 'A5', 0.5], [1.5, 'F5', 0.5], [2, 'G5', 1], [3, 'A5', 1],
    [4, 'C6', 0.5], [4.5, 'A5', 0.5], [5, 'G5', 0.5], [5.5, 'F5', 0.5], [6, 'D5', 2],
    [8, 'D5', 0.5], [8.5, 'F5', 0.5], [9, 'A5', 0.5], [9.5, 'C6', 0.5], [10, 'D6', 1], [11, 'C6', 1],
    [12, 'A5', 0.5], [12.5, 'G5', 0.5], [13, 'F5', 0.5], [13.5, 'G5', 0.5], [14, 'A5', 2]]
    .map(function (n) { return [n[0], 'pulse', n[1], n[2] * 0.9, 0.16]; }))
  .concat([0, 2, 4, 6, 8, 10, 12, 14].map(function (b) { return [b, 'kick', 0.2]; }))
  .concat([1, 3, 5, 7, 9, 11, 13, 15].map(function (b) { return [b, 'hat', 0.06]; }))
  .concat([0, 4, 8, 12].map(function (b) { return [b, 'taiko', 0.22]; }))
  .concat([[2, 'taiko', 0.12], [6, 'taiko', 0.12], [10, 'taiko', 0.12], [14, 'taiko', 0.12]])
  .concat([[0, 'D3', 'A2'], [4, 'D3', 'A2'], [8, 'F2', 'C3'], [12, 'G2', 'D3']]
    .map(function (c) { return [c[0], 'pad', [c[1], c[2]], 4, 0.04]; }))
  .concat([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]
    .map(function (b) { return [b, 'bass', b < 8 ? 'D2' : (b < 12 ? 'F2' : 'G2'), 0.8, 0.12, 0]; }));

export const SCORES = {
  theme: { name: '主题曲', bpm: 96, loop: 40, events: THEME },
  battle: { name: '战斗曲', bpm: 152, loop: 48, events: BATTLE },
  village: { name: '田园牧歌', bpm: 88, loop: 32, events: VILLAGE },
  learn: { name: '黄昏归家', bpm: 72, loop: 32, events: LEARN },
  field: { name: '危机', bpm: 96, loop: 16, events: FIELD },
  intro: { name: '序曲', bpm: 120, loop: 16, events: OVERTURE }
};
