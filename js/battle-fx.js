// teisan · battle-fx（P15-4 打击感，任务书八节）：战斗表现层 —— 只动 DOM / canvas / 音效，不碰规则与存档。
//   ① 拼对：敌人闪白 + 抖动 + 击退 3px + 飘伤害数字      → impact('hit')
//   ② 还击：敌人往左下扑（P22-1）+ 主角抖动 + 屏幕轻红闪 + 小数字 → impact('counter')
//   ③ 拼错：大数字 + 屏幕强红闪（和还击分开）             → impact('miss')
//   ③' 超时（P19-1）：中档 —— 主角抖动 + 中红闪 + 中号数字  → impact('timeout')
//   ⑤ 敌人死亡：淡出 + 碎裂（缩放下沉）                    → kill()
//   ⑥ 音效：命中 hit / 受击 hurt / 击杀 kill（audio/sfx.js 合成）
//   ⑦ 武器特效：host.fx 的 combo / stun / forgive / dot 飘字 + 闪光 → weapon(type, payload)；dot 结算（at:'tick'）带伤害数字（P27-2）
//   ④ 血条平滑、⑧ 低血闪红 在 mode/spell.js 的渲染里（CSS transition / class）
//   ⑨ Boss 演出（P45-7b / P45-8，P44 §7b / §8，样片 boss-anim-lab.html）→ boss(type, data)：
//      'enter' 开场降下 + 落地震框 + 名字横幅 / 'shield' 破盾闪白 + 碎片 + 「護盾を 破った！」/
//      'phase' 阶段升级（2：震框 + 闪白 + 放大一下 + 横幅；3：红闪 + 震框 + 「暴走！」）/ 'win' 闪白 → 缩小淡出 → 「…を たおした！」
//      每段 ≤ 600ms 的位移动画；横幅只是浮字（pointer-events: none），不挡操作。暴走常驻（红描边 + 呼吸）是 spell 渲染里的 class。
// 飘字和红闪挂在 body 下的 #battle-fx 层（不在战斗面板里 —— 面板每回合重画，挂里面会被冲掉）。
// 没有 document（node 自测）→ 全部静默返回 false。
import { tMain } from './core.js';
import { hit as sfxHit } from './audio/sfx.js';

export const FX_NUM_MS = 900;      // 飘字停留
export const FX_FLASH_MS = 420;    // 红闪
export const FX_WHITE_MS = 110;    // 敌人闪白
export const FX_WEAPON_LABEL = { combo: 'fx.combo', stun: 'fx.stun', forgive: 'fx.forgive', dot: 'fx.dot' };
// P45-7b / P45-8：Boss 演出的时刻（同 boss-anim-lab.html）
export const BOSS_FX = Object.freeze({ shakeAt: 470, bannerAt: 520, bannerMs: 1400, shieldBannerMs: 1100, winBannerAt: 420, winBannerMs: 1500, frags: 12, shakeMs: 320 });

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
  f.className = 'fx-flash ' + (kind === 'strong' ? 'is-strong' : kind === 'mid' ? 'is-mid' : kind === 'white' ? 'is-white' : kind === 'rage' ? 'is-rage' : 'is-light');   // P45-7b：+ 闪白 / 暴走红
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

// P45-7b：Boss 横幅（挂 #battle-fx 层，压在 16:9 框的 38% 高度处；没框 → 屏幕中间）
export function bossBanner(frame, text, tone, ms) {
  const layer = fxLayer();
  if (!layer) return null;
  const b = document.createElement('div');
  b.className = 'fx-boss-banner is-' + (tone || 'cyan');
  b.textContent = text;
  const r = frame && typeof frame.getBoundingClientRect === 'function' ? frame.getBoundingClientRect() : null;
  if (r && r.width) { b.style.left = Math.round(r.left + r.width / 2) + 'px'; b.style.top = Math.round(r.top + r.height * 0.38) + 'px'; }
  b.style.animationDuration = (ms || BOSS_FX.bannerMs) + 'ms';
  layer.appendChild(b);
  later(function () { b.remove(); }, (ms || BOSS_FX.bannerMs) + 60);
  return b;
}
// P45-7b：破盾碎片 —— 从敌人立绘中心往四周飞（12 片，0.75s）
export function shieldShards(target, n) {
  const layer = fxLayer();
  if (!layer || !target || typeof target.getBoundingClientRect !== 'function') return 0;
  const r = target.getBoundingClientRect();
  const cx = r.left + r.width / 2, cy = r.top + r.height * 0.42;
  const k = n || BOSS_FX.frags;
  for (let i = 0; i < k; i += 1) {
    const f = document.createElement('i');
    f.className = 'fx-shard';
    const a = (Math.PI * 2 * i) / k + (i % 3) * 0.13;
    const d = 90 + ((i * 37) % 110);
    f.style.left = Math.round(cx - 8) + 'px'; f.style.top = Math.round(cy - 8) + 'px';
    f.style.setProperty('--dx', Math.round(Math.cos(a) * d) + 'px');
    f.style.setProperty('--dy', Math.round(Math.sin(a) * d) + 'px');
    f.style.setProperty('--rot', ((i * 97) % 540 - 270) + 'deg');
    layer.appendChild(f);
    later(function () { f.remove(); }, 800);
  }
  return k;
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
  // P45-7b / P45-8：Boss 演出（data.name = Boss 名，data.phase = 进到第几阶段）。音效由调用方 cue（spell / battle.js）
  function shakeFrame() {
    const fr = q('.battle-frame');
    if (!replay(fr, 'is-boss-shake')) return false;
    later(function () { if (fr.classList) fr.classList.remove('is-boss-shake'); }, BOSS_FX.shakeMs);
    return true;
  }
  function boss(type, data) {
    if (!hasDom()) return false;
    const d = data || {};
    const en = q('#enemy');
    if (type === 'enter') {
      replay(en, 'fx-boss-enter');
      later(shakeFrame, BOSS_FX.shakeAt);
      later(function () { bossBanner(q('.battle-frame'), d.name || '', 'cyan', BOSS_FX.bannerMs); }, BOSS_FX.bannerAt);
      return true;
    }
    if (type === 'shield') {
      flash('white');
      shieldShards(en);
      bossBanner(q('.battle-frame'), tMain('fx.bossShieldBreak'), 'cyan', BOSS_FX.shieldBannerMs);
      return true;
    }
    if (type === 'phase') {
      const rage = !!d.rage;
      shakeFrame();
      flash(rage ? 'rage' : 'white');
      if (!rage) replay(en, 'fx-boss-swell');
      bossBanner(q('.battle-frame'), tMain(rage ? 'fx.bossRage' : 'battle.bossShieldAgain', { p: d.phase }), rage ? 'red' : 'cyan', BOSS_FX.bannerMs);
      return true;
    }
    if (type === 'win') {
      flash('white');
      replay(en, 'fx-boss-down');
      later(function () { bossBanner(q('.battle-frame'), tMain('fx.bossDown', { name: d.name || '' }), 'gold', BOSS_FX.winBannerMs); }, BOSS_FX.winBannerAt);
      return true;
    }
    return false;
  }
  return { impact: impact, kill: kill, weapon: weapon, boss: boss };
}
