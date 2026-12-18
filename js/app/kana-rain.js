// teisan · app/kana-rain（P6：假名雨的胶水层）—— 贩卖机前按 E 打开；requestAnimationFrame 驱动。
// 分工：rule/kana-rain.js 改数据（stepRain / moveRain / grabRain），view/panels/kana-rain.js 碰 DOM（paintRain）。
// 本文件只做：开 / 关、键盘与按钮转发、通关时把本局金币一次记进存档（applyRainCoins：只加 coins）。
// 不消耗任何资源：开局、接错、失败、中途 Esc 退出都不读写 save（只有通关结算那一处写）。
// P6 补（甜心裁决 11.3，防刷币）：拼完单词不再即时写存档；st.coins 只用于显示，win 时才结算，Esc / 失败本局作废。
import { applyRainCoins, grabRain, moveRain, newRain, rainPool, rainSnapshot, rainStuckTick, stepRain } from '../rule/kana-rain.js';
import { flashRain, mountRain, paintRain } from '../view/panels/kana-rain.js';
import { showNote } from '../view/panels/hud.js';
import { ensureWords } from './data.js';
import { art } from './state.js';
import { syncCoins, touch } from './store.js';

// P8 T4：没学词时按 E —— 两句：① 这里能拿金币（让玩家知道功能在）② 要先去学词
export const RAIN_EMPTY_NOTE = Object.freeze([
  'この 自販機で 落ちてくる かなを あつめると、クリアで コインが もらえる。',
  'でも まだ ことばを まなんでいない —— 先に 学習センターで ことばを おぼえよう。'
]);

function rainRootEl() { return document.getElementById('rain-root'); }

export function rainOpen() { return !!art.rain; }

export async function openRain() {
  if (art.rain) return true;
  await ensureWords();
  const pool = rainPool(art.save, art.words);
  if (!pool.length) { showNote('rain.empty'); return false; }
  const root = rainRootEl();
  if (!root) return false;
  art.panelOpen = 'rain';          // 地图点击 / 走路一律被挡住（main.js 的 onCanvasClick 看这个）
  root.hidden = false;
  return rainStart(pool);
}

// P11-3：一旦出错 / 卡死 —— 关面板（art.rain / panelOpen 一起清空，地图立刻能动）+ 提示；错误照常打到控制台，不吞
function rainBail(err) {
  if (err) console.error('[teisan] 假名雨出错，已自动关闭：', err);
  closeRain();
  showNote('rain.stuck');
}

function rainStart(pool) {
  const st = newRain(pool, Math.random);
  art.rain = st;
  try {
    mountRain(rainRootEl(), st.lanes);
    paintRain(rainRootEl(), rainSnapshot(st));
  } catch (err) { rainBail(err); return false; }
  let last = null;
  const watch = { sig: null, n: 0 };
  const frame = function (now) {
    if (art.rain !== st) return;                 // 关掉 / 重开了：这条循环自己停
    const dt = last == null ? 0 : now - last;
    last = now;
    const h0 = st.hearts;                        // P12-1：这一帧有没有因「漏掉要接的假名」掉心
    try {
      stepRain(st, dt, Math.random);             // update：只改数据
      paintRain(rainRootEl(), rainSnapshot(st));     // render：只碰 DOM
    } catch (err) { rainBail(err); return; }
    if (st.hearts < h0) flashRain(rainRootEl(), 'bad');   // 漏掉要接的假名 = 心 -1（同接错，闪红）
    if (rainStuckTick(watch, st)) { rainBail(new Error('连续 300 帧状态没变')); return; }   // 兜底：进行中却不动了
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  return true;
}

// 中途退出 / おわる：只关界面，不扣也不给（没通关的局，st.coins 随状态一起丢掉）
// P11-3：art.rain / panelOpen 一定一起清空，按住的方向也放掉（关了就能立刻走）
export function closeRain() {
  art.rain = null;
  const root = rainRootEl();
  if (root) { root.hidden = true; root.innerHTML = ''; }
  if (art.panelOpen === 'rain') art.panelOpen = null;
  art.held = [];
}

function rainAgain() {
  const st = art.rain;
  if (!st) return;
  rainStart(st.pool);
}

function rainGrab() {
  const st = art.rain;
  if (!st) return;
  const ev = grabRain(st, Math.random);
  if (ev.type === 'win') {
    art.save = applyRainCoins(art.save, st.coins);   // 通关才结算：5 词 ×1 + 通关 10 = 15
    touch(); syncCoins();
    flashRain(rainRootEl(), 'good');
  } else if (ev.type === 'word') {
    flashRain(rainRootEl(), 'good');                 // 只记在 st.coins（显示用），不写存档
  } else if (ev.type === 'wrong' || ev.type === 'lose') {
    flashRain(rainRootEl(), 'bad');
  } else if (ev.type === 'fill') {
    flashRain(rainRootEl(), 'good');
  }
  paintRain(rainRootEl(), rainSnapshot(st));
}

function rainAct(name) {
  const st = art.rain;
  if (!st) return false;
  if (name === 'quit') { closeRain(); return true; }
  if (st.status === 'win' || st.status === 'lose') {
    if (name === 'again' || name === 'grab') { rainAgain(); return true; }
    return false;
  }
  if (name === 'left') { moveRain(st, -1); paintRain(rainRootEl(), rainSnapshot(st)); return true; }
  if (name === 'right') { moveRain(st, 1); paintRain(rainRootEl(), rainSnapshot(st)); return true; }
  if (name === 'grab') { rainGrab(); return true; }
  return false;
}

// 键盘：← → / A D 移动，空格 / ↓ / Enter 抓，Esc 退出。返回 true = 已处理（调用方 preventDefault）
export function rainKey(ev) {
  if (!art.rain) return false;
  const k = ev.key;
  if (k === 'Escape') { closeRain(); return true; }   // P11-3：任何状态（进行中 / 结束画面 / 出错）Esc 都直接退
  if (ev.repeat && k !== 'ArrowLeft' && k !== 'ArrowRight') return true;   // 按住空格不连抓
  if (k === 'ArrowLeft' || k === 'a' || k === 'A') return rainAct('left') || true;
  if (k === 'ArrowRight' || k === 'd' || k === 'D') return rainAct('right') || true;
  if (k === ' ' || k === 'ArrowDown' || k === 'Enter') return rainAct('grab') || true;
  return true;                                    // 其余键吞掉，别漏到地图
}

export function handleRainClick(ev) {
  const t = ev.target && ev.target.closest ? ev.target.closest('[data-rain]') : null;
  if (!t) return false;
  return rainAct(t.getAttribute('data-rain'));
}
