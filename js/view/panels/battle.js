// teisan · view/panels/battle（P4-3）：战斗周边面板的 HTML：Boss 门槛（小怪数 / 语法 / 词卡）、死亡画面。打开/关闭与状态在 app/battle-flow.js。
// 分层：view 不 import core（E4）。用到的 core 纯函数由 app/main.js 启动时 install 注入（下方 var 槽位）。
import { art } from '../../app/state.js';
import { escHtml } from './modal.js';
import { tx, zhAttr } from '../../app/texts.js';

// —— core 注入槽位（var：允许多个面板声明同名槽位；自测 vm 把各文件拼成一个脚本跑）——
var shopData;
export function installBattlePanel(k) {
  const need = ['shopData'];
  for (const n of need) if (!k || k[n] === undefined) throw new Error('view/panels/battle.js 缺少注入：' + n);
  ({ shopData } = k);
}

export function gateHtml(boss, missing) {
  return (
    '<div class="gate-box">' +
      '<p class="gate-title"' + zhAttr('gate.killsTitle', { name: boss.name || boss.id }) + '>' + escHtml(tx('gate.killsTitle', { name: boss.name || boss.id })) + '</p>' +
      '<p class="gate-sub"' + zhAttr('gate.killsSub', { n: missing }) + '>' + tx('gate.killsSub', { n: missing }) + '</p>' +
      '<p class="gate-hint"' + zhAttr('gate.close') + '>' + tx('gate.close') + '</p>' +
    '</div>'
  );
}

// Boss 语法门槛面板：門番の拒絶
export function grammarGateHtml(boss, g) {
  const miss = g.missing.slice(0, 8).map(function (id) {
    const card = shopData(art.shop || {}).grammarById.get(id);
    return '<span class="gate-miss">' + escHtml(card ? id + ' ' + card.pattern : id) + '</span>';
  }).join('') + (g.missing.length > 8 ? '<span class="gate-miss">…+' + (g.missing.length - 8) + '</span>' : '');
  return (
    '<div class="gate-box">' +
      '<p class="gate-title"' + zhAttr('gate.grammarTitle') + '>' + tx('gate.grammarTitle') + '</p>' +
      '<p class="gate-sub"' + zhAttr('gate.grammarSub', { label: g.label, have: g.have, need: g.need }) + '>' + escHtml(tx('gate.grammarSub', { label: g.label, have: g.have, need: g.need })) + '</p>' +
      '<p class="gate-miss-line">' + tx('gate.grammarMiss', { miss: miss }) + '</p>' +
      '<p class="gate-hint"' + zhAttr('gate.grammarHint') + '>' + tx('gate.grammarHint') + '</p>' +
      '<p class="gate-hint"' + zhAttr('gate.close') + '>' + tx('gate.close') + '</p>' +
    '</div>'
  );
}

// P4-3（A-02 方案 A）：词卡不足的拦截面板（不加轻攻击、不加撤退）
export function wordGateHtml(boss, g) {
  return '<div class="gate-box">' +
      '<p class="gate-title" lang="ja"' + zhAttr(g.reason) + '>' + escHtml(tx(g.reason)) + '</p>' +
      '<p class="gate-sub"' + zhAttr('gate.wordsSub', { name: boss.name || boss.id, need: g.need, have: g.have }) + '>' + escHtml(tx('gate.wordsSub', { name: boss.name || boss.id, need: g.need, have: g.have })) + '</p>' +
      '<p class="gate-hint"' + zhAttr('gate.wordsHint') + '>' + tx('gate.wordsHint') + '</p>' +
      '<div class="toolbar">' +
        '<button type="button" class="btn btn-primary"' + zhAttr('gate.goBag') + ' data-gate-go="bag">' + tx('gate.goBag') + '</button>' +
        '<button type="button" class="btn"' + zhAttr('gate.goLearn') + ' data-gate-go="learn">' + tx('gate.goLearn') + '</button>' +
      '</div>' +
      '<p class="gate-hint"' + zhAttr('gate.close') + '>' + tx('gate.close') + '</p>' +
    '</div>';
}

// 死亡文案（P4-3 3.4）：「主角は しだいに 意識を うしなった」/「主角渐渐失去了知觉」
// P12-7：loss 缺省 = art.deathLoss（{ coins, item, itemName }）→ 写清掉了什么；Boss 战败（kind:'boss'）→ 不写这一行
export function deathHtml(loss0) {
  const loss = loss0 === undefined ? art.deathLoss : loss0;
  // P10-4：death.title 日文主行 + 中文副行（原来手写的 death-sub 中文行并进 data-zh）
  return '<p class="death-title" lang="ja"' + zhAttr('death.title') + '>' + tx('death.title') + '</p>' +
    deathLossHtml(loss) +
    '<p class="death-hint"' + zhAttr('death.hint') + '>' + tx('death.hint') + '</p>';
}
function deathLossHtml(loss) {
  if (!loss || loss.kind !== 'normal') return '';
  const lines = [];
  if (loss.coins > 0) lines.push(['death.lossCoins', { n: loss.coins }]);
  if (loss.item) lines.push(loss.itemName ? ['death.lossItem', { name: loss.itemName }] : ['death.lossItemAny', null]);
  if (!lines.length) lines.push(['death.lossNone', null]);
  lines.push(['death.keep', null]);
  return '<div class="death-loss">' + lines.map(function (l) {
    return '<p lang="ja"' + zhAttr(l[0], l[1]) + '>' + escHtml(tx(l[0], l[1])) + '</p>';
  }).join('') + '</div>';
}
