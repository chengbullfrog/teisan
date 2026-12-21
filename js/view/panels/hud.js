// teisan · view/panels/hud（P4-3）：HUD（P4-3 从 app/main.js 搬来）：金币/假名/等级/心/未保存 + 呼出菜单的主角信息。只读 art，不写状态。
// 分层：view 不 import core（E4）。用到的 core 纯函数由 app/main.js 启动时 install 注入（下方 var 槽位）。
import { art, hudCoins, hudHearts, hudStage, hudWords, hudWordsSub, note } from '../../app/state.js';
import { equippedWeapon } from '../../app/data.js';
import { infoLang, langPickHtml, setTx, tx, zhAttr, zhPairAttr, zhText } from '../../app/texts.js';

// —— core 注入槽位（var：允许多个面板声明同名槽位；自测 vm 把各文件拼成一个脚本跑）——
var heartsOf, heroHpMax, heroLevel, wordsOfSubLevel, SPELL_TUTORIAL_TITLE, SPELL_TUTORIAL_LINES;
var dmgOf, masteredWordCount, villageExitNeed, lessonStageOf;   // P10-2 角色面板（与战斗同一组函数）
var SPELL_TUTORIAL_TITLE_KEY, SPELL_TUTORIAL_KEYS;               // P10-4 遊び方 走文案表
var armorOf, armorTotal, ARMOR_SLOTS;                            // P15-2 防具（信息页一行）
var sfxOn, typewriterOn;                                         // P22-4 情报页的 効果音 / 文字送り 开关
export function installHudPanel(k) {
  const need = ['heartsOf', 'heroHpMax', 'heroLevel', 'wordsOfSubLevel', 'SPELL_TUTORIAL_TITLE', 'SPELL_TUTORIAL_LINES',
    'dmgOf', 'masteredWordCount', 'villageExitNeed', 'lessonStageOf', 'SPELL_TUTORIAL_TITLE_KEY', 'SPELL_TUTORIAL_KEYS',
    'armorOf', 'armorTotal', 'ARMOR_SLOTS', 'sfxOn', 'typewriterOn'];
  for (const n of need) if (!k || k[n] === undefined) throw new Error('view/panels/hud.js 缺少注入：' + n);
  ({ heartsOf, heroHpMax, heroLevel, wordsOfSubLevel, SPELL_TUTORIAL_TITLE, SPELL_TUTORIAL_LINES,
    dmgOf, masteredWordCount, villageExitNeed, lessonStageOf, SPELL_TUTORIAL_TITLE_KEY, SPELL_TUTORIAL_KEYS,
    armorOf, armorTotal, ARMOR_SLOTS, sfxOn, typewriterOn } = k);
}

let lastLv = 0;       // 升级提示：上次显示的等级（原 art.lastLv，只有 HUD 用）
let roomTimer = null;  // Boss 房间横幅计时器（原 art.roomTimer，只有 HUD 用）

export function updateDirtyHud() {
  const el = document.getElementById('hud-dirty');
  if (!el) return;
  const dirty = !!(art.save && art.save.dirty);
  el.textContent = dirty ? '未セーブ' : 'セーブ済';
  if (el.classList) {
    if (dirty) el.classList.add('is-dirty');
    else el.classList.remove('is-dirty');
  }
}

// P10-4：showNote(文案) —— 'key' / ('key', 变量) / { k, v } / { raw } / [段…] / 日文原句（反查 key）
//   主行写 textContent（日文；English 时英文），中文副行写 data-zh（CSS 换行小字），见 app/texts.js
// P18-2（用户 12-16：黑市提示语栏不消失 → 挡门口）：统一自动隐藏 —— 默认 NOTE_MS 后收起；ms 可传（0 = 不自动收）
//   原来只有 note.hidden = false，全仓只有 main.js 的 shake() 会 1.6 秒后收起；再弹一条 → 重新计时（不会被上一条的计时提前收掉）
export const NOTE_MS = 2500;
export const NOTE_LONG_MS = 4500;   // P19 裁决（33.1）：线索（石碑）/ Boss 门槛 / 出村黑雾门槛这几条长句，调用处单独传
let noteTimer = null;
export function showNote(item, vars, ms) {
  if (!note) return;
  setTx(note, item, vars);
  note.hidden = false;
  if (noteTimer !== null) clearTimeout(noteTimer);
  if (note.dataset && note.dataset.timer) { clearTimeout(Number(note.dataset.timer)); note.dataset.timer = ''; }   // shake() 的计时也让位给新提示
  const wait = typeof ms === 'number' && ms >= 0 ? ms : NOTE_MS;
  noteTimer = wait > 0 && typeof setTimeout === 'function' ? setTimeout(function () { noteTimer = null; note.hidden = true; }, wait) : null;
}

export function renderKills() {
  const el = document.getElementById('hud-kills');
  if (!el) return;
  const kills = art.save && typeof art.save.kills === 'number' ? art.save.kills : 0;
  const bosses = art.sub && Array.isArray(art.sub.bosses) ? art.sub.bosses : [];
  let need = 0;
  for (const b of bosses) {
    const req = b && typeof b.requiresKills === 'number' ? b.requiresKills : 0;
    if (req > need) need = req;
  }
  el.hidden = false;
  const lv = heroLvNow();
  const base = 'Lv.' + lv + '　小怪 ' + kills + (need ? '/' + need : '');
  // P17a：升级提示
  if (lastLv && lv > lastLv) showNote('note.levelUp', { lv: lv });
  lastLv = lv;
  el.textContent = base;
}

export function maxPlayerHp() {
  if (art.save && art.sub) return heroHpMax(art.save, art.sub);
  const cfg = art.sub && art.sub.battle && art.sub.battle.player;
  const v = cfg && Number(cfg.hp);
  return Number.isFinite(v) && v > 0 ? v : 0;
}

// 10 颗心，每颗 = HEART_SIZE(10) 点；跟存档 hp 实时同步
export function renderHearts() {
  if (!hudHearts) return;
  const max = maxPlayerHp();
  if (!max) { hudHearts.hidden = true; hudHearts.innerHTML = ''; return; }
  hudHearts.hidden = false;
  const hp = art.save && typeof art.save.hp === 'number' ? art.save.hp : max;
  const h = heartsOf(hp, max);
  let out = '';
  for (let i = 0; i < h.total; i += 1) {
    out += '<i class="heart' + (i < h.filled ? '' : ' is-empty') + '"></i>';
  }
  hudHearts.innerHTML = out;
}

export function heroLvNow() {
  return art.save && art.sub ? heroLevel(art.save, art.sub) : 1;
}

export function updateHud() {
  const lvEl = document.getElementById('hud-lv');
  if (lvEl && art.save && art.sub) {
    lvEl.textContent = 'Lv.' + heroLevel(art.save, art.sub);
  }
  const n = wordsOfSubLevel(art.sub);
  if (hudStage) hudStage.textContent = art.sub ? (art.level.name + ' · ' + art.sub.name) : '—';
  if (hudCoins) hudCoins.textContent = String(art.coins);
  if (hudWords) setTx(hudWords, 'hud.stageWords', { n: n });
  if (hudWordsSub) hudWordsSub.textContent = String(n);
  const _kanaEl = document.getElementById('hud-kana');
  if (_kanaEl) {
    let _tot = 0;
    const _k = (art.save && art.save.kana) || {};
    for (const _c of Object.keys(_k)) _tot += Number(_k[_c]) || 0;
    setTx(_kanaEl, 'hud.kana', { n: _tot });
  }
  renderKills();
  renderHearts();
}

export function showRoomBanner() {
  const el = document.getElementById('room-banner');
  if (!el) return;
  setTx(el, 'hud.bossRoom');
  el.hidden = false;
  if (roomTimer) clearTimeout(roomTimer);
  roomTimer = setTimeout(function () { el.hidden = true; }, 1600);
}

// X-14 呼出菜单：主角信息 + セーブ / 持ち物 / とじる（只读状态，按钮动作在 app/menu.js）
// P4-4c（X-19）：走路时 HUD 不显示 —— 原 HUD 的五项（等级 / HP / 金币 / 词数 / 关卡名）全部在这里「主角情報」看
export function menuInfo() {
  const s = art.save || {};
  const max = maxPlayerHp();
  const hp = typeof s.hp === 'number' ? s.hp : max;
  let kanaN = 0;
  for (const k of Object.keys(s.kana || {})) kanaN += Number(s.kana[k]) || 0;
  const bosses = art.sub && Array.isArray(art.sub.bosses) ? art.sub.bosses : [];
  let need = 0;
  for (const b of bosses) if (b && typeof b.requiresKills === 'number' && b.requiresKills > need) need = b.requiresKills;
  const stage = art.sub ? lessonStageOf(art.sub) : null;
  const weapon = equippedWeapon();
  return {
    lv: heroLvNow(),
    hp: hp,
    hpMax: max,
    coins: art.coins || 0,
    words: (s.words || []).length,
    stageWords: art.sub ? wordsOfSubLevel(art.sub) : 0,
    stage: art.sub ? ((art.level && art.level.name ? art.level.name + ' · ' : '') + art.sub.name) : '—',
    kana: kanaN,
    keys: (s.keys || []).length,
    kills: typeof s.kills === 'number' ? s.kills : 0,
    killsNeed: need,
    dirty: !!s.dirty,
    // P10-2 角色面板：撃力 = 拼词战真实伤害 dmg(2)/dmg(3)；掌握 = c≥2 且 c>w；出村 = 掌握数 / 出口 require.stamps
    dmg2: art.save && art.sub ? dmgOf(art.save, 2, art.sub) : 0,
    dmg3: art.save && art.sub ? dmgOf(art.save, 3, art.sub) : 0,
    mastered: masteredWordCount(s, null),
    exitHave: stage ? masteredWordCount(s, stage) : masteredWordCount(s, null),
    exitNeed: villageExitNeed(art.sub),
    weapon: weapon ? weapon.name : null,
    armor: armorOf(s),          // P15-2：{ head|body|legs|hand: 等级 }
    armorDef: armorTotal(s)     // 减伤合计（还击 / 拼错都减）
  };
}

// P4-4d：分级菜单（用户 2026-12-03 定）—— 按钮文案中文，游戏内文本保持日文
//   一级 top ：情报 / 背包 / 存档 / 关闭（休む / 学習 / タイトル 已从菜单移除）
//   二级 info：主角情報（等级 / HP / 金币 / 词数 / 关卡名）+ 右侧主角立绘 192×192 + 遊び方 + 返回
// 键位提示：有手柄显示 🎮，否则 ⌨（art.padConnected 由 app/input-pad 维护）
export const MENU_TOP = ['info', 'bag', 'save', 'link', 'close'];   // 一级菜单（顺序即显示顺序）；P36：「存档」旁加「存档链接」

function menuHint() {
  return art.padConnected
    ? '<p class="menu-hint"' + zhAttr('menu.hintPad') + ' data-hint="pad">' + tx('menu.hintPad') + '</p>'
    : '<p class="menu-hint"' + zhAttr('menu.hintKb') + ' data-hint="kb">' + tx('menu.hintKb') + '</p>';
}

export function menuHtml(level) {
  if (level === 'info') return menuInfoHtml();
  // P10-4：按钮主行日文（English 时英文）+ 中文副行（data-zh）
  return '<p class="card-pattern" lang="ja"' + zhAttr('menu.title') + '>' + tx('menu.title') + '</p>' +
    '<div class="toolbar game-menu menu-top" data-menu-level="top">' +
      MENU_TOP.map(function (act, i) {
        return '<button type="button" class="btn' + (i === 0 ? ' btn-primary' : '') + '"' + zhAttr('menu.' + act) + ' data-menu="' + act + '">' + tx('menu.' + act) + '</button>';
      }).join('') +
    '</div>' + menuHint();
}

// P10-2 角色面板（任务书 P10-2 的框图）：七行 = 等級 / HP / 撃力 / 詞庫 / 掌握 / 出村 / 武器，数字全部来自战斗同一组函数
//   下面一行小字留还在用的：关卡名 · 金币 · かな · 小怪（Boss 门槛）· 存档状态。旧「拼词攻击力」等已无入口的项不再显示
// P11-2：主角信息页用中文（用户定），不显示日文主行；P13-7：选 English 时整页英文、不留中文（zhPairAttr 恒空）
function infoRow(key, label, value) {
  return '<dt' + zhPairAttr('info.' + key) + ' data-info="' + key + '">' + label + '</dt><dd data-info="' + key + '-v">' + value + '</dd>';
}
// P15-2：防具一行（不进框图）—— 头 Lv1・腿 Lv1；没有 → 提示去打守节小怪
// P39-3：不露减伤数字 —— texts 的 info.armor 还带「（减伤 {n}）」（key 归甜心），这里把句尾那对括号去掉，只留防具名册
export function armorListText(s) { return String(s).replace(/\s*[（(][^（()）]*[)）]\s*$/, ''); }
function armorLineHtml(m) {
  const have = ARMOR_SLOTS.filter(function (k) { return m.armor && m.armor[k]; });
  const text = have.length
    ? armorListText(zhText('info.armor', { list: have.map(function (k) { return zhText('armor.' + k) + ' Lv' + m.armor[k]; }).join('・'), n: '' }))
    : zhText('info.noArmor');
  return '<p class="card-line hero-info-armor" data-info="armor" lang="' + infoLang() + '">' + text + '</p>';
}
function menuInfoHtml() {
  const m = menuInfo();   // P13-7：整页跟副行语言走（中文 / English），lang 属性同步
  const exit = m.exitNeed ? zhText('info.exitVal', { have: Math.min(m.exitHave, m.exitNeed), need: m.exitNeed }) : '—';
  const btn = function (act, key, primary) {
    return '<button type="button" class="btn' + (primary ? ' btn-primary' : '') + '"' + zhAttr(key) + ' data-menu="' + act + '">' + tx(key) + '</button>';
  };
  // P11-2：主角信息页整页中文（标题 / 标签 / 数值单位）；关卡名是数据本身，原样
  const misc = [m.stage, zhText('info.coins', { n: m.coins }), zhText('info.kana', { n: m.kana }),
    zhText('info.kills', { n: m.kills + (m.killsNeed ? '/' + m.killsNeed : '') }), zhText(m.dirty ? 'info.unsaved' : 'info.saved')].join('　');
  return '<p class="card-pattern" lang="' + infoLang() + '"' + zhPairAttr('info.head') + '>' + zhText('info.head') + '</p>' +
    '<div class="menu-info" data-menu-level="info">' +
      '<div class="hero-info" data-info="hero">' +
        '<p class="card-line hero-info-title" lang="' + infoLang() + '">' + zhText('info.hero') + '</p>' +
        '<dl class="hero-stats" lang="' + infoLang() + '">' +
          infoRow('lv', zhText('info.lv'), 'Lv.' + m.lv) +
          infoRow('hp', zhText('info.hp'), m.hp + ' / ' + m.hpMax) +
          // P39-1（用户 12-18「攻击写成 2 字 12 / 3 字 15，这样的后台信息不要出现」）：攻击一行删掉；dmg2 / dmg3 仍在 menuInfo 里算（数值逻辑不动）
          infoRow('words', zhText('info.words'), zhText('info.wordsVal', { n: m.words })) +
          infoRow('mastered', zhText('info.mastered'), zhText('info.wordsVal', { n: m.mastered })) +
          infoRow('exit', zhText('info.exit'), exit) +
          infoRow('weapon', zhText('info.weapon'), m.weapon || zhText('info.noWeapon')) +
        '</dl>' +
        armorLineHtml(m) +
        '<p class="card-line hero-info-sub" data-info="misc" lang="' + infoLang() + '">' + misc + '</p>' +
      '</div>' +
      '<canvas class="menu-portrait" id="menu-portrait" width="192" height="192" aria-label="' + zhText('info.hero') + '"></canvas>' +
    '</div>' +
    langPickHtml('data-menu-lang') +   // P10-4：情报页也能改语言
    settingsHtml() +                   // P22-4：効果音 / 文字送り 开关
    '<div class="toolbar game-menu">' +
      btn('howto', 'menu.howto') +
      btn('intro', 'menu.intro') +   // P8：重看开场演出（force）
      btn('back', 'menu.back', true) +
    '</div>' + menuHint();
}

// P22-4：情报页两个开关 —— 点一下切换（menu.js data-menu-set）；按钮字 = 当前状态（ON / OFF），aria-pressed 同步
function settingsHtml() {
  const one = function (which, on) {
    const k = 'menu.' + which + (on ? 'On' : 'Off');
    return '<button type="button" class="btn menu-set' + (on ? ' is-on' : '') + '" data-menu-set="' + which + '" aria-pressed="' + (on ? 'true' : 'false') + '"' + zhAttr(k) + '>' + tx(k) + '</button>';
  };
  return '<div class="toolbar menu-settings">' + one('sfx', sfxOn(art.save)) + one('type', typewriterOn(art.save)) + '</div>';
}

// P4-3b：菜单「遊び方」—— 重看首次拼词战的教学提示（文案在 core.SPELL_TUTORIAL_*，与战斗内同一份）
export function howtoHtml() {
  // P10-4：三句走文案表（日文主行 + 中文副行 = core.SPELL_TUTORIAL_LINES 原句）
  return '<p class="card-pattern" lang="ja"' + zhAttr(SPELL_TUTORIAL_TITLE_KEY) + '>【' + tx(SPELL_TUTORIAL_TITLE_KEY) + '】</p>' +
    SPELL_TUTORIAL_KEYS.map(function (k) { return '<p class="card-line"' + zhAttr(k) + '>' + tx(k) + '</p>'; }).join('') +
    '<div class="toolbar game-menu"><button type="button" class="btn btn-primary"' + zhAttr('menu.back') + ' data-menu="back">' + tx('menu.back') + '</button></div>';
}
