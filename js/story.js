// teisan · story（只用 DOM 覆盖层播对话；数据在 levels/n5/story.json）
import { resolveLine, rubyHtml, tAttr, tMain } from './core.js';
export function createStoryUI(opts) {
  const root = opts && opts.root;
  const onDone = (opts && opts.onDone) || function () {};
  // P4-4：立绘由调用方注入（view/panels/portrait.js：PNG → 程序化 → 占位），本文件不碰美术模块
  const paint = (opts && typeof opts.paintPortrait === 'function') ? opts.paintPortrait : null;
  // P5-1：打字机（开场演出用）。typeMs = 每字毫秒（0 = 关，整句直接出 —— 原有对话不变）；onType(i) 每出一个字回调一次
  const typeMs = (opts && opts.typeMs > 0) ? opts.typeMs : 0;
  // P22-4：游戏内对话传函数 —— 每句开头按设置现算（菜单里关掉「文字送り」立刻生效；返回 0 = 整句直出）
  const typeMsFn = (opts && typeof opts.typeMs === 'function') ? opts.typeMs : null;
  function typeMsNow() { return typeMsFn ? Math.max(0, Number(typeMsFn()) || 0) : typeMs; }
  const onType = (opts && typeof opts.onType === 'function') ? opts.onType : null;
  let scene = null;
  let index = 0;
  let keyBound = false;
  let typing = null;   // { units, shown, timer }

  function esc(s) {
    return String(s === null || s === undefined ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function render() {
    if (!root || !scene) return;
    const lines = Array.isArray(scene.lines) ? scene.lines : [];
    const line = resolveLine(lines[index] || {});   // P11-2：日文主行不变；第二行 = 副行语言（中文 / 英文，key / 日文原句查文案表）
    // 立绘：这句自带 portrait（P5-1 演出逐句指定）→ 用它；主角说（who:'hero'）→ 主角；否则用场景的 portrait 键（主图 NPC 才有）
    const who = line.portrait || (line.who === 'hero' ? 'hero' : (scene.portrait || ''));
    const face = paint && who
      ? '<canvas class="story-portrait" width="192" height="192" data-portrait="' + esc(who) + '"></canvas>' : '';
    root.innerHTML =
      '<div class="story-box' + (face ? ' has-portrait' : '') + '" role="dialog" aria-live="polite" aria-label="' + esc(tMain('story.aria')) + '">' + face +
        '<p class="story-who">' + esc(line.name || line.who) + '</p>' +
        '<p class="story-ja" lang="ja">' + rubyHtml(line.ja, line.jaRuby) + '</p>' +
        '<p class="story-zh" lang="' + (line.subLang === 'en' ? 'en' : 'zh') + '">' + esc(line.zh) + '</p>' +
        '<p class="story-hint"' + tAttr('story.hint', { i: index + 1, n: lines.length }) + '>' + tMain('story.hint', { i: index + 1, n: lines.length }) + '</p>' +
      '</div>';
    if (face) {
      const cv = root.querySelector ? root.querySelector('.story-portrait') : null;
      try { paint(cv, who); } catch (err) { /* 立绘失败不影响对话 */ }
    }
    startTyping();
  }

  // 打字机：把 .story-ja 拆成「单位」（普通字一个一个；<ruby> 整个算一个），先全部隐藏，再按 typeMs 逐个显示
  function stopTyping() {
    if (typing && typing.timer) clearTimeout(typing.timer);
    typing = null;
  }
  function startTyping() {
    stopTyping();
    const ms = typeMsNow();
    if (!ms || !root || !root.querySelector) return;
    const ja = root.querySelector('.story-ja');
    if (!ja || !ja.ownerDocument) return;
    const doc = ja.ownerDocument;
    const units = [];
    for (const node of Array.from(ja.childNodes)) {
      if (node.nodeType === 3) {
        const frag = doc.createDocumentFragment();
        for (const ch of Array.from(node.textContent)) {
          const sp = doc.createElement('span');
          sp.textContent = ch;
          frag.appendChild(sp);
          units.push(sp);
        }
        ja.replaceChild(frag, node);
      } else if (node.nodeType === 1) {
        units.push(node);
      }
    }
    if (!units.length) return;
    for (const u of units) u.style.visibility = 'hidden';
    typing = { units: units, shown: 0, timer: null };
    const step = function () {
      if (!typing) return;
      const u = typing.units[typing.shown];
      u.style.visibility = '';
      if (onType) { try { onType(typing.shown, u.textContent); } catch (err) { /* 音效出错不影响字幕 */ } }
      typing.shown += 1;
      if (typing.shown >= typing.units.length) { typing = null; return; }
      typing.timer = setTimeout(step, ms);
    };
    step();
  }
  // 还在打字 → 先把整句显示完（这一下不翻页）
  function finishTyping() {
    if (!typing) return false;
    for (const u of typing.units) u.style.visibility = '';
    stopTyping();
    return true;
  }

  function close() {
    stopTyping();
    if (root) {
      root.innerHTML = '';
      root.hidden = true;
      root.removeEventListener('click', onClick);
    }
    if (keyBound) {
      window.removeEventListener('keydown', onKey);
      keyBound = false;
    }
    scene = null;
    index = 0;
  }

  function finish() {
    const done = scene;
    close();
    if (done) onDone(done);
  }

  function next() {
    if (!scene) return;
    if (finishTyping()) return;
    const lines = Array.isArray(scene.lines) ? scene.lines : [];
    if (index + 1 < lines.length) {
      index += 1;
      render();
      return;
    }
    finish();
  }

  function onClick(ev) {
    if (ev && ev.stopPropagation) ev.stopPropagation();
    next();
  }

  function onKey(ev) {
    if (!scene) return;
    if (ev.key !== ' ' && ev.key !== 'Enter' && ev.code !== 'Space') return;
    ev.preventDefault();
    next();
  }

  // P12-8：打开前可改一下场景 —— 调用方在返回的对象上挂 decorate(scene)（app/clues.js 用它把方位线索接在 NPC 那段对话末尾）；返回 falsy = 原样
  function open(nextScene0) {
    const nextScene = typeof api.decorate === 'function' && nextScene0 ? (api.decorate(nextScene0) || nextScene0) : nextScene0;
    if (!root || !nextScene || !Array.isArray(nextScene.lines) || !nextScene.lines.length) return false;
    scene = nextScene;
    index = 0;
    root.hidden = false;
    root.addEventListener('click', onClick);
    if (!keyBound && typeof window !== 'undefined' && window.addEventListener) {
      window.addEventListener('keydown', onKey);
      keyBound = true;
    }
    render();
    return true;
  }

  const api = {
    decorate: null,
    open: open,
    close: close,
    next: next,
    isOpen: function () { return !!scene; },
    isTyping: function () { return !!typing; },
    get scene() { return scene; },
    get index() { return index; }
  };
  return api;
}
