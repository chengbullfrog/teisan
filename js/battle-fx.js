// teisan · battle-fx（P15-4 打击感，任务书八节）：战斗表现层 —— 只动 DOM / canvas / 音效，不碰规则与存档。
//   ① 拼对：敌人闪白 + 抖动 + 击退 3px + 飘伤害数字      → impact('hit')
//   ② 还击：敌人往左下扑（P22-1）+ 主角抖动 + 屏幕轻红闪 + 小数字 → impact('counter')
//   ③ 拼错：大数字 + 屏幕强红闪（和还击分开）             → impact('miss')
//   ③' 超时（P19-1）：中档 —— 主角抖动 + 中红闪 + 中号数字  → impact('timeout')
//   ⑤ 敌人死亡：淡出 + 碎裂（缩放下沉）                    → kill()
//   ⑥ 音效：命中 hit / 受击 hurt / 击杀 kill（audio/sfx.js 合成）
//   ⑦ 武器特效：host.fx 的 combo / stun / forgive / dot 飘字 + 闪光 → weapon(type, payload)；dot 结算（at:'tick'）带伤害数字（P27-2）
//   ④ 血条平滑、⑧ 低血闪红 在 mode/spell.js 的渲染里（CSS transition / class）
// 飘字和红闪挂在 body 下的 #battle-fx 层（不在战斗面板里 —— 面板每回合重画，挂里面会被冲掉）。
// 没有 document（node 自测）→ 全部静默返回 false。
import { tMain } from './core.js';
import { hit as sfxHit } from './audio/sfx.js';

export const FX_NUM_MS = 900;      // 飘字停留
export const FX_FLASH_MS = 420;    // 红闪
export const FX_WHITE_MS = 110;    // 敌人闪白
export const FX_WEAPON_LABEL = { combo: 'fx.combo', stun: 'fx.stun', forgive: 'fx.forgive', dot: 'fx.dot' };

function hasDom() { return typeof document !== 'undefined' && !!document.body && typeof document.createElement === 'function'; }

export function fxLayer() {
  if (!hasDom()) return null;
  let el = document.getElementById('battle-fx');
  if (!el) {
    el = document.createElement('div');
    el.id = 'battle-fx';
    el.className = 'battle-fx';
    el.setAttribute('aria-hidden', 'true');
    document.body.appendChild(el);
  }
  return el;
}

function later(fn, ms) { const id = setTimeout(fn, ms); if (id && typeof id.unref === 'function') id.unref(); return id; }

// 同一个 class 连着触发也要重播动画：先摘掉、强制回流、再加
export function replay(el, cls) {
  if (!el || !el.classList) return false;
  el.classList.remove(cls);
  void el.offsetWidth;
  el.classList.add(cls);
  return true;
}

export function flash(kind) {
  const layer = fxLayer();
  if (!layer) return false;
  const f = document.createElement('div');
  f.className = 'fx-flash ' + (kind === 'strong' ? 'is-strong' : kind === 'mid' ? 'is-mid' : 'is-light');
  layer.appendChild(f);
  later(function () { f.remove(); }, FX_FLASH_MS + 60);
  return true;
}

// 在目标元素（立绘画布）上方飘一个字 / 数字
export function floatText(target, text, cls) {
  const layer = fxLayer();
  if (!layer || !target || typeof target.getBoundingClientRect !== 'function') return false;
  const r = target.getBoundingClientRect();
  const s = document.createElement('span');
  s.className = 'fx-num ' + (cls || '');
  s.textContent = text;
  s.style.left = Math.round(r.left + r.width / 2) + 'px';
  s.style.top = Math.round(r.top + r.height * 0.28) + 'px';
  layer.appendChild(s);
  later(function () { s.remove(); }, FX_NUM_MS + 60);
  return true;
}

// 敌人闪白：在画好的立绘上用 source-atop 盖一层白（只盖有像素的地方），FX_WHITE_MS 后重画原图（不用 CSS filter）
export function whiteFlash(cv, repaint) {
  if (!cv || typeof cv.getContext !== 'function') return false;
  const ctx = cv.getContext('2d');
  if (!ctx) return false;
  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';
  ctx.fillStyle = 'rgba(255, 255, 255, .92)';
  ctx.fillRect(0, 0, cv.width, cv.height);
  ctx.restore();
  if (typeof repaint === 'function') later(repaint, FX_WHITE_MS);
  return true;
}

// root = 战斗面板根；repaint = 重画两边立绘（battle.js paintPortraits）
export function createBattleFx(getRoot, repaint) {
  function q(sel) { const r = getRoot(); return r && r.querySelector ? r.querySelector(sel) : null; }
  function impact(type, data) {
    if (!hasDom()) return false;
    const d = data || {};
    if (type === 'hit') {
      const en = q('#enemy');
      whiteFlash(en, repaint);
      replay(en, 'fx-knock');
      floatText(en, '-' + d.dmg, 'is-hit');
      sfxHit('hit');
      return true;
    }
    if (type === 'counter' || type === 'miss' || type === 'timeout') {
      const hero = q('#portrait');
      replay(q('#enemy'), 'fx-lunge');   // P22-1：敌人往左下（主角）扑一下再退回，都在 16:9 框里
      replay(hero, 'fx-shake');
      if (type === 'miss') { flash('strong'); floatText(hero, '-' + d.dmg, 'is-big'); }
      else if (type === 'timeout') { flash('mid'); floatText(hero, '-' + d.dmg, 'is-mid'); }
      else { flash('light'); floatText(hero, '-' + d.dmg, 'is-small'); }
      sfxHit('hurt');
      return true;
    }
    return false;
  }
  function kill() {
    if (!hasDom()) return false;
    replay(q('#enemy'), 'fx-die');
    sfxHit('kill');
    return true;
  }
  function weapon(type, payload) {
    if (!hasDom()) return false;
    const key = FX_WEAPON_LABEL[type];
    if (!key) return false;
    const p = payload || {};
    // 护符挡伤 → 主角身上；其余（连击 / 定身 / 点燃）→ 敌人身上
    const target = type === 'forgive' ? q('#portrait') : q('#enemy');
    // P27-2：火縄銃的持续伤在敌人回合开头结算、跟这回合拼对拼错无关 —— 带上伤害数字（「もえる！ -9」），
    //   不然拼错那回合敌人掉血、头上只飘「もえる！」，看起来像「拼错也打到了敌人」
    const tick = type === 'dot' && p.at === 'tick' && Number(p.damage) > 0;
    floatText(target, tMain(key) + (tick ? ' -' + Math.round(Number(p.damage) * 10) / 10 : ''), 'is-weapon is-' + type + (tick ? ' is-tick' : ''));
    if (type === 'combo' || (type === 'dot' && p.at === 'tick')) replay(q('#enemy'), 'fx-knock');
    if (type === 'forgive' && p.at === 'block') replay(q('#portrait'), 'fx-guard');
    return true;
  }
  return { impact: impact, kill: kill, weapon: weapon };
}
