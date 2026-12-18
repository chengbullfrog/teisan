// teisan · view/panels/kana-rain（P6：假名雨的 DOM 渲染）
// 只吃 rule/kana-rain.js 的 rainSnapshot（纯数据）；不 import core、不改状态。
// 骨架只建一次（mountRain），之后每帧 paintRain 只改位置 / 文本，不整块重刷 innerHTML。
import { setTx, tx, zhAttr } from '../../app/texts.js';

function rainEsc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}
// P11-3：P10-4 迁移文案时 mountRain 里写成了 esc(…)，但本模块从没 import 过 esc —— 浏览器里 mountRain 直接 ReferenceError，
//   面板空着打开、什么都不掉（= 用户说的「卡死」）。自测沙箱把所有 app 文件拼在一起、别处的 esc 恰好可见，所以没测出来。现在一律用本文件的 rainEsc

export function mountRain(root, lanes) {
  if (!root) return;
  let laneHtml = '';
  for (let i = 0; i < lanes; i += 1) laneHtml += '<div class="rain-lane" data-rain-lane="' + i + '"></div>';
  root.innerHTML =
    '<section class="rain-box" aria-label="' + rainEsc(tx('rain.title')) + '">' +
      '<header class="rain-head">' +
        '<span class="rain-hearts" id="rain-hearts" aria-label="' + rainEsc(tx('rain.life')) + '"></span>' +
        '<span class="rain-title" lang="ja"' + zhAttr('rain.title') + '>' + tx('rain.title') + '</span>' +
        '<span class="rain-count" id="rain-count"></span>' +
      '</header>' +
      // P12-1（12-14 用户）：左右两栏 —— 左 = 掉落区 + 拼写区（□ □ □），右 = 提示区（汉字面 + 释义，字号放大）；
      //   面板 < 480px（手机竖屏）时上下堆叠（容器查询，index.html .rain-cols），提示区放最上
      '<div class="rain-cols">' +
        '<div class="rain-play">' +
          '<div class="rain-field" id="rain-field">' + laneHtml +
            '<div class="rain-sel" id="rain-sel" aria-hidden="true"></div>' +
            '<div class="rain-burst" id="rain-burst" lang="ja" hidden></div>' +
            '<div class="rain-miss" id="rain-miss" lang="ja" role="status"' + zhAttr('rain.miss') + ' hidden>' + tx('rain.miss') + '</div>' +
            '<div class="rain-end" id="rain-end" hidden></div>' +
          '</div>' +
          '<div class="rain-target">' +
            '<span class="rain-cells" id="rain-cells" lang="ja"></span>' +
          '</div>' +
        '</div>' +
        '<aside class="rain-hint">' +
          '<span class="rain-word" id="rain-word" lang="ja"></span>' +
        '</aside>' +
      '</div>' +
      '<div class="rain-pad">' +
        '<button type="button" class="btn" data-rain="left" aria-label="' + rainEsc(tx('rain.left')) + '">←</button>' +
        '<button type="button" class="btn btn-primary"' + zhAttr('rain.grab') + ' data-rain="grab">' + tx('rain.grab') + '</button>' +
        '<button type="button" class="btn" data-rain="right" aria-label="' + rainEsc(tx('rain.right')) + '">→</button>' +
        '<button type="button" class="btn"' + zhAttr('rain.quit') + ' data-rain="quit">' + tx('rain.quit') + '</button>' +
      '</div>' +
      '<p class="rain-help"' + zhAttr('rain.help') + '>' + tx('rain.help') + '</p>' +
    '</section>';
  root.__rainKey = '';
}

export function paintRain(root, snap) {
  if (!root || !snap) return;
  const q = function (id) { return root.querySelector('#' + id); };
  const hearts = q('rain-hearts');
  if (hearts) {
    let h = '';
    for (let i = 0; i < snap.heartsMax; i += 1) h += '<i class="' + (i < snap.hearts ? 'is-on' : 'is-off') + '">♥</i>';
    if (hearts.__v !== h) { hearts.innerHTML = h; hearts.__v = h; }
  }
  const count = q('rain-count');
  if (count) setTx(count, 'rain.count', { done: snap.done, need: snap.need, prize: snap.prize });
  // 目标词（A-1，12-14 用户撤销 P6 甜心裁决 11.1）：不显示假名 —— 只给汉字面（假名部分 ○）+ 释义，格子只有 □ / ▣
  //    食○○                       ← rain-word：rainFaceOf（纯假名词 = 空）
  //    to eat / 吃                  ← rain-gloss：释义（副行语言）
  //    ▣  □  □                     ← 接上的格子亮，不写接的是哪个假名
  //   注意：snap.word / snap.reading / snap.sylls 都含答案假名，目标区里一个都不许拼进 HTML（P11-A1 断言扫这一块）
  const key = snap.face + '|' + snap.gloss + '|' + snap.filled + '|' + snap.sylls.length + '|' + snap.done;
  if (root.__rainKey !== key) {
    root.__rainKey = key;
    const w = q('rain-word');
    if (w) w.innerHTML = (snap.face ? '<b class="rain-face">' + rainEsc(snap.face) + '</b>' : '') + (snap.gloss ? '<small class="rain-gloss">' + rainEsc(snap.gloss) + '</small>' : '');
    const cells = q('rain-cells');
    if (cells) {
      cells.innerHTML = snap.sylls.map(function (k, i) {
        return '<b class="rain-cell' + (i < snap.filled ? ' is-on' : i === snap.filled ? ' is-next' : '') + '">' +
          '<i class="rain-box-mark" aria-hidden="true">' + (i < snap.filled ? '▣' : '□') + '</i></b>';
      }).join('');
    }
  }
  // P12-1：漏掉「当前要接的假名」→ 心 -1，掉落区中间闪一下「のがした…」
  const miss = q('rain-miss');
  if (miss && miss.hidden === !!snap.missed) miss.hidden = !snap.missed;
  const sel = q('rain-sel');
  if (sel) sel.style.left = (snap.sel * 100 / snap.lanes) + '%';
  root.querySelectorAll('[data-rain-lane]').forEach(function (laneEl) {
    laneEl.classList.toggle('is-sel', Number(laneEl.getAttribute('data-rain-lane')) === snap.sel);
  });
  // 下落的假名：按 id 复用元素
  const field = q('rain-field');
  if (field) {
    const live = new Set();
    for (const d of snap.drops) {
      live.add(String(d.id));
      let el = field.querySelector('[data-drop="' + d.id + '"]');
      if (!el) {
        el = document.createElement('span');
        el.className = 'rain-drop';
        el.setAttribute('data-drop', String(d.id));
        el.setAttribute('lang', 'ja');
        el.textContent = d.kana;
        el.style.left = ((d.lane + 0.5) * 100 / snap.lanes) + '%';
        field.appendChild(el);
      }
      el.style.top = (d.y * 100) + '%';
    }
    field.querySelectorAll('[data-drop]').forEach(function (el) {
      if (!live.has(el.getAttribute('data-drop'))) el.remove();
    });
  }
  const burst = q('rain-burst');
  if (burst) {
    if (snap.burst) {
      if (burst.hidden || burst.__w !== snap.burst.word) {
        burst.__w = snap.burst.word;
        burst.innerHTML = '<b>' + rainEsc(snap.burst.word) + '</b>' + (snap.burst.reading !== snap.burst.word ? '<small>' + rainEsc(snap.burst.reading) + '</small>' : '') +
          '<i class="p1"></i><i class="p2"></i><i class="p3"></i><i class="p4"></i><i class="p5"></i><i class="p6"></i>';
        burst.hidden = false;
        burst.classList.remove('is-pop'); void burst.offsetWidth; burst.classList.add('is-pop');
      }
    } else if (!burst.hidden) { burst.hidden = true; burst.__w = ''; }
  }
  const end = q('rain-end');
  if (end) {
    const over = snap.status === 'win' || snap.status === 'lose';
    if (over && end.hidden) {
      end.innerHTML = (snap.status === 'win'
        ? '<p class="rain-end-title is-win" lang="ja"' + zhAttr('rain.winTitle') + '>' + tx('rain.winTitle') + '</p><p' + zhAttr('rain.winBody', { coins: snap.coins }) + '>' + tx('rain.winBody', { coins: snap.coins }) + '</p>'
        : '<p class="rain-end-title is-lose" lang="ja"' + zhAttr('rain.loseTitle') + '>' + tx('rain.loseTitle') + '</p><p' + zhAttr('rain.loseBody', { done: snap.done }) + '>' + tx('rain.loseBody', { done: snap.done }) + '</p>') +
        '<div class="rain-end-actions"><button type="button" class="btn btn-primary"' + zhAttr('rain.again') + ' data-rain="again">' + tx('rain.again') + '</button>' +
        '<button type="button" class="btn"' + zhAttr('rain.end') + ' data-rain="quit">' + tx('rain.end') + '</button></div>' +
        '<p class="rain-help"' + zhAttr('rain.endHelp') + '>' + tx('rain.endHelp') + '</p>';
      end.hidden = false;
    } else if (!over && !end.hidden) { end.hidden = true; end.innerHTML = ''; }
  }
}

// 抓错：选择器闪红（纯视觉）
export function flashRain(root, kind) {
  const sel = root && root.querySelector('#rain-sel');
  if (!sel) return;
  sel.classList.remove('is-bad', 'is-good'); void sel.offsetWidth;
  sel.classList.add(kind === 'bad' ? 'is-bad' : 'is-good');
}
