// teisan · audio/synth（P5-1）：乐器合成函数（BGM 与音效共用）
// 全部照搬 audio-preview.html（用户 2026-12-03 逐首确认过的音色），只改了一处：
//   原版用全局 A + out(n, wet, del)；这里改成第一个参数 out = ctx.makeFx() 返回的声部链，
//   这样每首 BGM 可以有自己的链（停曲时整条断开）。
// 时间单位：t / dur 都是「秒」（BGM 的拍 → 秒换算在 VOICES 里做）。
// 规则：不 import core / view。

// 音名 → 频率（C1~B7，A4 = 440）；数字原样返回
const N = {};
(function () {
  const names = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  for (let o = 1; o <= 7; o += 1) {
    names.forEach(function (n, i) { N[n + o] = 440 * Math.pow(2, ((o + 1) * 12 + i - 69) / 12); });
  }
})();
export function freq(n) { return typeof n === 'number' ? n : (N[n] || 440); }

function send(out, n, wet, del) {
  n.connect(out.dry);
  if (wet) n.connect(out.wet);
  if (del) n.connect(out.del);
}

// opts（可选，1211 加）：{ lpf: 低通 Hz, attack: 渐强秒数, dry: true = 不进混响 }
export function noise(out, t, dur, vol, hpf, opts) {
  const c = out.c;
  const o = opts || {};
  const b = c.createBuffer(1, Math.max(1, Math.ceil(c.sampleRate * dur)), c.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i += 1) d[i] = Math.random() * 2 - 1;
  const s = c.createBufferSource();
  s.buffer = b;
  const g = c.createGain();
  if (o.attack) {
    g.gain.setValueAtTime(0.0008, t);
    g.gain.exponentialRampToValueAtTime(vol, t + o.attack);
  } else {
    g.gain.setValueAtTime(vol, t);
  }
  g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
  let n = s;
  if (hpf) { const f = c.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = hpf; n.connect(f); n = f; }
  if (o.lpf) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = o.lpf; n.connect(f); n = f; }
  n.connect(g);
  send(out, g, !o.dry);
  s.start(t);
  s.stop(t + dur + 0.02);
}

export function taiko(out, t, vol) {
  const c = out.c;
  const o = c.createOscillator(), g = c.createGain();
  o.type = 'sine';
  o.frequency.setValueAtTime(150, t);
  o.frequency.exponentialRampToValueAtTime(52, t + 0.16);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
  o.connect(g); send(out, g, true); o.start(t); o.stop(t + 0.3);
  noise(out, t, 0.05, vol * 0.5, 900);
}

export function kick(out, t, vol) {
  const c = out.c;
  const o = c.createOscillator(), g = c.createGain();
  o.type = 'sine';
  o.frequency.setValueAtTime(90, t);
  o.frequency.exponentialRampToValueAtTime(40, t + 0.1);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
  o.connect(g); send(out, g, false); o.start(t); o.stop(t + 0.16);
}

export function pluck(out, f, t, dur, vol) {
  const c = out.c;
  const o = c.createOscillator(), o2 = c.createOscillator(), g = c.createGain(), fl = c.createBiquadFilter();
  o.type = 'triangle'; o2.type = 'sawtooth';
  o.frequency.value = f; o2.frequency.value = f * 2.01;
  fl.type = 'lowpass';
  fl.frequency.setValueAtTime(2600, t);
  fl.frequency.exponentialRampToValueAtTime(700, t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  const g2 = c.createGain(); g2.gain.value = 0.28;
  o2.connect(g2); g2.connect(fl); o.connect(fl); fl.connect(g); send(out, g, true);
  o.start(t); o2.start(t); o.stop(t + dur + 0.02); o2.stop(t + dur + 0.02);
}

export function flute(out, f, t, dur, vol, bend) {
  const c = out.c;
  const o = c.createOscillator(), g = c.createGain(), fl = c.createBiquadFilter();
  o.type = 'sine';
  o.frequency.setValueAtTime(f, t);
  if (bend) o.frequency.linearRampToValueAtTime(f * 1.012, t + dur * 0.5);
  fl.type = 'lowpass'; fl.frequency.value = 1700;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.08);
  g.gain.setValueAtTime(vol, t + dur * 0.7);
  g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
  noise(out, t, 0.05, vol * 0.16, 4200);
  o.connect(fl); fl.connect(g); send(out, g, true); o.start(t); o.stop(t + dur + 0.02);
}

export function pulse(out, f, t, dur, vol) {
  const c = out.c;
  const o = c.createOscillator(), g = c.createGain();
  o.type = 'square'; o.frequency.value = f;
  g.gain.setValueAtTime(vol, t);
  g.gain.setValueAtTime(vol, t + dur * 0.7);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g); send(out, g, false, true); o.start(t); o.stop(t + dur + 0.02);
}

export function tri(out, f, t, dur, vol) {
  const c = out.c;
  const o = c.createOscillator(), g = c.createGain();
  o.type = 'triangle'; o.frequency.value = f;
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g); send(out, g, false); o.start(t); o.stop(t + dur + 0.02);
}

export function pad(out, freqs, t, dur, vol) {
  for (const fr of freqs) {
    const c = out.c;
    const o = c.createOscillator(), g = c.createGain();
    o.type = 'triangle'; o.frequency.value = fr;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.5);
    g.gain.setValueAtTime(vol, t + dur * 0.8);
    g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
    o.connect(g); send(out, g, true); o.start(t); o.stop(t + dur + 0.05);
  }
}

export function bell(out, f, t, vol, decay) {
  const c = out.c;
  const o = c.createOscillator(), o2 = c.createOscillator(), g = c.createGain();
  o.type = 'sine'; o2.type = 'sine';
  o.frequency.value = f; o2.frequency.value = f * 2.76;
  const dd = decay || 1.1;
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0008, t + dd);
  const g2 = c.createGain(); g2.gain.value = 0.22;
  o2.connect(g2); g2.connect(g); o.connect(g); send(out, g, true);
  o.start(t); o2.start(t); o.stop(t + dd + 0.05); o2.stop(t + dd + 0.05);
}

export function drone(out, f, t, dur, vol) {
  const c = out.c;
  const o = c.createOscillator(), g = c.createGain(), fl = c.createBiquadFilter();
  o.type = 'sawtooth'; o.frequency.value = f;
  fl.type = 'lowpass'; fl.frequency.value = 260;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 1.2);
  g.gain.setValueAtTime(vol, t + dur - 0.6);
  g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
  o.connect(fl); fl.connect(g); send(out, g, true); o.start(t); o.stop(t + dur + 0.05);
}

export function wood(out, t, vol) {
  noise(out, t, 0.03, vol, 2400);
  noise(out, t + 0.012, 0.02, vol * 0.6, 3600);
}

export function hat(out, t, vol) { noise(out, t, 0.02, vol, 7800); }

export function power(out, root, t, dur, vol) {
  for (const semi of [0, 7]) {
    const c = out.c;
    const o = c.createOscillator(), g = c.createGain(), fl = c.createBiquadFilter();
    o.type = 'sawtooth'; o.frequency.value = root * Math.pow(2, semi / 12);
    fl.type = 'lowpass'; fl.frequency.value = 1400;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    o.connect(fl); fl.connect(g); send(out, g, true); o.start(t); o.stop(t + dur + 0.02);
  }
}

export function bassPulse(out, f, t, dur, vol, slideTo) {
  const c = out.c;
  const o = c.createOscillator(), g = c.createGain(), fl = c.createBiquadFilter();
  o.type = 'square';
  o.frequency.setValueAtTime(f, t);
  if (slideTo) o.frequency.linearRampToValueAtTime(slideTo, t + dur);
  fl.type = 'lowpass'; fl.frequency.value = 420;
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(fl); fl.connect(g); send(out, g, false); o.start(t); o.stop(t + dur + 0.02);
}

// 小工具：单个振荡器（音效里的扫频 / 走字用）
export function sweep(out, type, f0, f1, t, dur, vol, opts) {
  const c = out.c;
  const osc = c.createOscillator(), g = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(f0, t);
  if (f1 && f1 !== f0) {
    if (opts && opts.linear) osc.frequency.linearRampToValueAtTime(f1, t + (opts.sweepDur || dur));
    else osc.frequency.exponentialRampToValueAtTime(f1, t + (opts && opts.sweepDur ? opts.sweepDur : dur));
  }
  let n = osc;
  if (opts && opts.lowpass) { const fl = c.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = opts.lowpass; osc.connect(fl); n = fl; }
  if (opts && opts.attack) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + opts.attack);
  } else {
    g.gain.setValueAtTime(vol, t);
  }
  g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
  n.connect(g); send(out, g, !!(opts && opts.wet));
  osc.start(t); osc.stop(t + dur + 0.05);
}

/* ---------- BGM 声部表：曲谱事件 [beat, voice, ...args] → 乐器调用 ----------
   spb = 每拍秒数（60 / bpm）。下面每行注释就是 scores.js 的事件格式（时值单位 = 拍）。 */
export const VOICES = {
  // [beat, 'pulse', note, durBeats, vol]
  pulse: function (out, t, spb, note, dur, vol) { pulse(out, freq(note), t, dur * spb, vol); },
  // [beat, 'tri', note, durBeats, vol]
  tri: function (out, t, spb, note, dur, vol) { tri(out, freq(note), t, dur * spb, vol); },
  // [beat, 'pad', [notes], durBeats, vol]
  pad: function (out, t, spb, notes, dur, vol) { pad(out, (notes || []).map(freq), t, dur * spb, vol); },
  // [beat, 'flute', note, durBeats, vol, bend]
  flute: function (out, t, spb, note, dur, vol, bend) { flute(out, freq(note), t, dur * spb, vol, !!bend); },
  // [beat, 'pluck', note, durBeats, vol]
  pluck: function (out, t, spb, note, dur, vol) { pluck(out, freq(note), t, dur * spb, vol); },
  // [beat, 'bell', note, vol, decaySec]   （钟的余韵按秒，不随 BPM 变）
  bell: function (out, t, spb, note, vol, decay) { bell(out, freq(note), t, vol, decay); },
  // [beat, 'drone', note, durBeats, vol]
  drone: function (out, t, spb, note, dur, vol) { drone(out, freq(note), t, dur * spb, vol); },
  // [beat, 'power', rootNote, durBeats, vol]
  power: function (out, t, spb, note, dur, vol) { power(out, freq(note), t, dur * spb, vol); },
  // [beat, 'bass', note, durBeats, vol, slideToNote|0]
  bass: function (out, t, spb, note, dur, vol, slide) { bassPulse(out, freq(note), t, dur * spb, vol, slide ? freq(slide) : null); },
  // [beat, 'taiko', vol] / [beat, 'kick', vol] / [beat, 'wood', vol] / [beat, 'hat', vol]
  taiko: function (out, t, spb, vol) { taiko(out, t, vol); },
  kick: function (out, t, spb, vol) { kick(out, t, vol); },
  wood: function (out, t, spb, vol) { wood(out, t, vol); },
  hat: function (out, t, spb, vol) { hat(out, t, vol); }
};
