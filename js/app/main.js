// teisan · app/main（P4-3：只剩主循环 / 输入 / 进游戏 / 标题。面板在 view/panels + app/*，战斗模式在 mode/*）
import { SAVE_KEY, bossesOf, exitAt, exitOfBuildingAt, findPath, gainWord, hasNpcReward, hasValidSave, hutAt, hutRestable, inBossRoom, installGrammarQuiz, installLessons, installLiveBlocks, introNeeded, installWeaponExams, isInterior, isWalkable, learnedOf, lessonStageOf, markDirty, nearShip, normalizeLevel, npcsOf, pointToWorld, recordAnswer, restAtHut, savePointRect, savePointsOf, setConjModule, shopsOf, trainerOf } from '../core.js';
import { buildScene } from '../core/scene.js';
import { L1_INTERIORS, buildMainLevel, mainMapLogLine, npcDistance, npcNextTo, npcOnCell, npcTalkScene, signNextTo, signText, validateMainMap } from '../core/mainmap.js';
import * as shipHome from '../rule/ship-home.js';
import { watchSaveLinkHash } from './save-link.js';   // P36 存档链接
import { paintPortrait, preloadPortraits } from '../view/panels/portrait.js';
import { createBattleUI } from '../battle.js';
import { load as loadSave, save as saveSave } from '../save.js';
import { createStoryUI } from '../story.js';
import { installBagPanel } from '../view/panels/bag.js';
import { installBattlePanel } from '../view/panels/battle.js';
import { NOTE_LONG_MS, maxPlayerHp, showNote, showRoomBanner, updateHud, installHudPanel } from '../view/panels/hud.js';
import { installLearnPanel } from '../view/panels/learn.js';
import { installShopPanel } from '../view/panels/shop.js';
import { buildArt, cssScale, render } from '../view/world.js';
import { fitView } from './viewport.js';   // P41-8 视口按屏幕比例
import { bagBack, handleBagClick, openBag, openShipMenu, setBagBack } from './bag.js';
import { normalizeWeapons } from '../rule/weapons.js';
import { hutNoteCheck, maybeBattle, onBattleFinish } from './battle-flow.js';
import { ensureCards, ensureShop, ensureWords, ensureWordsN4, loadJson } from './data.js';
import { devHookOn, installHook } from './debug.js';
import { handleTrainClick, openLearned, openTrainer } from './learn.js';
import { lessonSpaceSubmit, lessonTalk } from './lesson.js';
import { handleModalClick, installTouchMenu, menuBack, openMenu, setMenuActions, showMenuLevel } from './menu.js';
import { installPad, navActivate, navMove, navMoveGrid, navRefresh, overlayRoot, padDismiss, padSkipIntro, padStep, pollPad, startTitlePad } from './input-pad.js';
import { handleShopClick, openShop } from './shop.js'; import { itemShopTalk } from './item-shop.js';
import { clueDecorate, talkWithClue } from './clues.js';
import { cycleCheck } from './cycle.js';
import { bootTexts, setTx, syncLangOnEnter } from './texts.js';
import { handleRainClick, openRain, rainKey, rainOpen } from './kana-rain.js';
import { vendingAt, vendingNear, vendingRect } from '../rule/kana-rain.js';
import { MAX_PATH_STEPS, RENDER_SCALE, S, SHAKE_MS, STEP_MS, art, canvas, ctx, note, storyRoot } from './state.js';
import { touch } from './store.js';
import { onStoryDone, playScene } from './story.js';
import { introTick, startIntro } from './intro.js'; import { villageTick } from './village.js';
import { installSound, soundTick, stepSound, storyBlip, storyTypeMs } from './sound.js';
import { checkExit, confirmExit, fogBump, showExitPrompt } from './travel.js';
import { doorNearby, hintHit, interactHint } from './interact.js';
import { closeAll } from './ui.js';
import * as core from '../core.js';
import * as conj from '../conj.js';

function commitStep() {
  const st = art.steps.shift();
  if (!st) return;
  // 没有可用词卡时，禁止走出村庄（空手出村必死）
  const vil = art.sub && art.sub.village;
  if (vil) {
    const insideNow = art.player.x >= vil.x0 && art.player.x <= vil.x1 && art.player.y >= vil.y0 && art.player.y <= vil.y1;
    const insideNext = st.x >= vil.x0 && st.x <= vil.x1 && st.y >= vil.y0 && st.y <= vil.y1;
    if (insideNow && !insideNext) {
      // P4-3b（X-17 = C）：耐久退出流程 —— 词卡一律可用，只看有没有词
      const usable = (art.save.words || []).slice();
      if (usable.length === 0) {
        art.steps.length = 0;
        art.held = [];   // P9-3：按住也别反复撞村口
        setTimeout(function () { showNote('village.noWords'); }, 0);   // 延后一帧，避免被 render 立即隐藏
        return;
      }
    }
  }
  art.player.x = st.x;
  art.player.y = st.y;
  if (st.dir) art.player.dir = st.dir;
  stepSound(performance.now());   // P8：脚步声（每 2 格一下，见 core.footstepDue）
  art.save = Object.assign({}, art.save, {
    stepsSinceBattle: (art.save && art.save.stepsSinceBattle ? art.save.stepsSinceBattle : 0) + 1
  });
  touch();
  checkRoom();
  if (checkExit()) return;     // 踩到出口：切图后不再触发战斗
  if (!isInterior(art.sub) || bossesOf(art.sub).length) maybeBattle();   // 室内图不遇敌（P43-A：守阁 G1 有 Boss → 照样查 Boss；室内遇敌概率 0，不会出野怪）
  else hutNoteCheck();   // P13-5：室内（医疗屋 H1 医者跟前）照样提示休息
  // 石碑放最后：同一步里的「村の中は 安全だ」等提示不会盖掉石碑文本；刚开战就不弹
  if (!(art.battleUI && art.battleUI.isOpen())) checkSign();
}

function startNextStep(now) {
  if (art.anim || !art.steps.length) return;
  const next = art.steps[0];
  const dx = next.x - art.player.x;
  const dy = next.y - art.player.y;
  art.anim = { fx: art.player.x, fy: art.player.y, tx: next.x, ty: next.y, t0: now, dur: STEP_MS };
  if (dx > 0) art.player.dir = 'right';
  else if (dx < 0) art.player.dir = 'left';
  else if (dy > 0) art.player.dir = 'down';
  else if (dy < 0) art.player.dir = 'up';
}

// P9-3：按住方向键持续走 —— 由 tick 驱动（不靠浏览器 key repeat 覆盖队列）；弹层 / 战斗 / 对话 / 演出中不走
function holdBusy() {
  return padBusy() || !!art.panelOpen || !!art.modalOpen || !!art.deathOpen || !!art.gateOpen || rainOpen() ||
    !!(art.battleUI && art.battleUI.isOpen()) || !!(art.storyUI && art.storyUI.isOpen());
}
function holdStep() {
  if (art.anim || art.steps.length) return;
  const dir = core.heldDirOf(art.held);
  if (!dir || holdBusy()) return;
  keyStep(dir, false);
}
// 键盘迈一步（fresh = 刚按下：撞墙才抖；按住时撞墙只停下不刷提示）
function keyStep(dir, fresh) {
  const delta = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[dir];
  const nx = art.player.x + delta[0];
  const ny = art.player.y + delta[1];
  if (!isWalkable(art.map, nx, ny)) { if (fogBump(nx, ny)) { art.player.dir = dir; return false; } if (fresh) shake(performance.now()); else art.player.dir = dir; return false; }
  art.steps = [{ x: nx, y: ny, dir }];
  return true;
}

function tick(now) {
  if (art.stopped) { art.loopOn = false; return; }
  // P9-3：掉帧时一帧最多推进 STEP_FRAME_CAP_MS 的插值（宁可慢，不跳过插值）
  const dt = typeof art.lastTick === 'number' ? now - art.lastTick : 0;
  art.lastTick = now;
  if ((art.anim || art.steps.length) && holdBusy() && art.intro !== true) { art.anim = null; art.steps = []; }   // P24：对话 / 考试 / 弹层一开，没走完的那步作废；P26-1：开场演出的 move 也用 art.anim，不能清（否则主角瞬移）
  if (art.anim) art.anim.t0 = core.stepT0After(art.anim.t0, dt);
  if (art.anim && now - art.anim.t0 >= art.anim.dur) {
    art.anim = null;
    commitStep();
  }
  holdStep();
  startNextStep(now);
  introTick(now); villageTick(now);   // P8 T2：开场演出插值；P11-4.3：村子变亮的强度（0.8 秒过渡）
  soundTick();        // P8：场景变了才切 BGM
  art.hint = interactHint();   // A-2：相邻能「しらべる」的东西（NPC / 贩卖机 / 石碑 / 门）→ 画键帽（P9-3：格子变了才重算）
  pollPad(now);   // P4-4d：手柄每帧读一次（没连手柄时早退）
  // P4 步 2：单向数据流 state → buildScene（只读快照）→ render。相机由 app 层写回 art.cam（点击换算用同一个值）
  const scene = buildScene(art, now, { stepMs: STEP_MS, scale: RENDER_SCALE });
  if (ctx && scene.map) art.cam = { x: scene.cam.x, y: scene.cam.y, cols: scene.cam.cols, rows: scene.cam.rows };
  render(scene);
  requestAnimationFrame(tick);
}

function shake(now) {
  art.shakeUntil = now + SHAKE_MS;
  if (note) {
    note.textContent = '走不过去：那里不是可走的地面。';
    note.hidden = false;
    if (note.dataset.timer) clearTimeout(Number(note.dataset.timer));
    note.dataset.timer = String(setTimeout(() => { note.hidden = true; }, 1600));
  }
}

function dirOf(path, i) {
  const from = i === 0 ? art.player : path[i - 1];
  const to = path[i];
  if (to.x > from.x) return 'right';
  if (to.x < from.x) return 'left';
  if (to.y > from.y) return 'down';
  return 'up';
}

function walkTo(x, y) {
  if (!art.map) return;
  // 移动途中再次点击：正在走的这一步照常走完（P9-3：原来直接落定 = 画面瞬移），新路径从这一步的终点接上
  if (art.anim && art.steps.length) {
    const cur = art.steps[0];
    let rest = findPath(art.map, { x: cur.x, y: cur.y }, { x: x, y: y });
    if (!rest) { art.steps = [cur]; shake(performance.now()); return; }
    if (rest.length > MAX_PATH_STEPS - 1) rest = rest.slice(0, MAX_PATH_STEPS - 1);
    art.steps = [cur].concat(rest.map((p, i) => ({ x: p.x, y: p.y, dir: dirOf([cur].concat(rest), i + 1) })));
    return;
  }
  let path = findPath(art.map, art.player, { x: x, y: y });
  if (!path || !path.length) { shake(performance.now()); return; }
  if (path.length > MAX_PATH_STEPS) path = path.slice(0, MAX_PATH_STEPS);  // 大地图限步
  art.steps = path.map((p, i) => ({ x: p.x, y: p.y, dir: dirOf(path, i) }));
}

function npcAt(cell) {
  // P4-4：主图 NPC 占 1×2 格（cells），点任意一格都算；旧数据只有 at，退化为单格
  return npcOnCell(npcsOf(art.sub), cell);
}

// P4-4：主图 NPC（L1.json 对象转来，带 lines）→ 直接开对话 + 立绘；旧 NPC 仍走 story.json 的 scene
// P12-8：线索村民在原流程里多说一句「先生在哪」；和先生说话 = 见到（app/clues.js）
function talkTo(npc) { return talkWithClue(npc, talkRest); }
function talkRest(npc) {
  if (itemShopTalk(npc)) return true;    // P11-7：道具屋の親方 → 直接开道具屋（他的「かずの あかし」能考时除外）
  if (lessonTalk(npc)) return true;      // P4-4e：大祭司 / 情報屋 / 先生 → 课程流程
  if (npc && npc.role === 'shopkeeper') return talkShopkeeper(npc);   // P4-6：黑市商人 —— 先对话，对话读完才开店
  const sc = npcTalkScene(npc);
  if (sc) { if (art.storyUI) art.storyUI.open(sc); return true; }
  return false;
}

// P4-6：商人对话 → 读完（或中途关掉）才开商店，默认落在「カード」页签
function talkShopkeeper(npc) {
  const sc = npcTalkScene(npc);
  art.shopTalked = false;
  const open = function () { art.shopTalked = true; openShop('cards'); };
  // 对话期间后台预加载卡池 / 词表（第一次开店不用等加载）
  Promise.all([ensureShop(), ensureWords(), ensureCards(), ensureWordsN4()]).catch(function () {});
  if (!sc || !art.storyUI) { open(); return true; }
  art.afterStory = open;
  art.storyUI.open(sc);
  return true;
}

function npcDistanceTo(npc, pos) { return npcDistance(npc, pos); }

// 点到远处的 NPC：走到它占地旁边离主角最近的可站格（NPC 本身挡路，不能走「到」它）
function standNextTo(npc) {
  let best = null;
  let bestD = Infinity;
  for (const c of npc.cells) {
    for (const dlt of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
      const x = c.x + dlt[0];
      const y = c.y + dlt[1];
      if (!isWalkable(art.map, x, y)) continue;
      const d = Math.abs(x - art.player.x) + Math.abs(y - art.player.y);
      if (d < bestD) { bestD = d; best = { x: x, y: y }; }
    }
  }
  return best;
}

// P4-4：靠近 + 按键（E / 空格 / Enter）→ 与相邻 NPC 对话
function talkNearby() {
  const npc = npcNextTo(npcsOf(art.sub), art.player);
  // P6：贩卖机旁边按 E → 假名雨（NPC 优先；不改地图数据，只按对象 type 判定）
  if (!npc && vendingNear(art.sub, art.player)) { openRain(); return true; }
  if (!npc) return readSignNearby() || doorNearby();   // A-2：门也走同一个键
  if (talkTo(npc)) return true;
  if (npc.scene) { playScene(npc.scene, false); return true; }
  return false;
}

// P4-4c：石碑（normalizeLevel 现在保留 signs）—— 走到相邻格自动浮出文本（showNote，只在靠近的那一刻一次）；
// 相邻时按 E / 空格 / Enter：有绑定剧情就播剧情，没有就再显示一次文本
function checkSign() {
  const sg = signNextTo(art.sub && art.sub.signs, art.player);
  const key = sg ? (sg.id || (sg.at.x + ',' + sg.at.y)) : null;
  if (sg && key !== art.signId) showNote(signText(sg), null, NOTE_LONG_MS);
  art.signId = key;
}

function readSignNearby() {
  const sg = signNextTo(art.sub && art.sub.signs, art.player);
  if (!sg) return false;
  if (sg.scene) playScene(sg.scene, false);
  else showNote(signText(sg), null, NOTE_LONG_MS);
  return true;
}

// 进/出房间：只在跨进的那一刻提示一次
function checkRoom() {
  if (!art.sub) return;
  let inside = null;
  for (const boss of bossesOf(art.sub)) {
    if (inBossRoom(boss, art.player)) { inside = boss; break; }
  }
  const key = inside ? inside.id : null;
  if (key && key !== art.roomId) showRoomBanner();
  art.roomId = key;
}

function cellFromEvent(ev) {
  const rect = canvas.getBoundingClientRect();
  // P41-8：视口按屏幕比例（可带小数格）、小地图居中（相机为负）→ 直接按画布像素 + 相机换世界格（原 pointToTile + screenToWorld 只认整格相机）
  return pointToWorld(ev.clientX - rect.left, ev.clientY - rect.top, cssScale(rect), art.cam, canvas.width, canvas.height);
}

function onPointer(ev) {
  if (!art.map || !canvas) return;
  if (!art.started) return;
  if (art.intro) return;   // P8 T2：开场演出中不走位（对话框自己接点击翻页）
  if (art.battleUI && art.battleUI.isOpen()) return;
  if (art.storyUI && art.storyUI.isOpen()) return;
  if (art.deathOpen) return;
  if (art.gateOpen) return;
  if (art.panelOpen || art.modalOpen) return;
  ev.preventDefault();
  const cell = cellFromEvent(ev);
  if (!cell) { shake(performance.now()); return; }
  if (hintHit(art.hint, cell) && talkNearby()) return;   // A-2：手机点「しらべる」键帽 / 目标本身 = 按对话键
  const bld = exitOfBuildingAt(art.sub, cell); if (bld) { if (art.player.x === bld.at.x && art.player.y === bld.at.y) showExitPrompt(bld); else walkTo(bld.at.x, bld.at.y); return; }   // P11-6：点房子 / 招牌 = 点门

  // 0) 铺子：点铺子等同于点它门口的 NPC
  const shops = shopsOf(art.sub);
  for (const shop of shops) {
    const r = shop.rect;
    if (cell.x >= r.x0 && cell.x <= r.x1 && cell.y >= r.y0 && cell.y <= r.y1) {
      const door = { x: shop.at ? shop.at.x : r.x0, y: shop.at ? shop.at.y : r.y1 };
      const host = npcAt(door);
      const pid = shop.npc;
      // P4-4：主图的黑市挂在町屋门上，没有门口 NPC → 按到门的距离算
      const d = host
        ? Math.abs(host.at.x - art.player.x) + Math.abs(host.at.y - art.player.y)
        : Math.abs(door.x - art.player.x) + Math.abs(door.y - art.player.y);
      // P4-6：铺子门上挂了室内出口（S1 黑市）→ 不直接开店，走到门上（踩上去弹「闇市へ 入りますか？」）
      if (exitAt(art.sub, door.x, door.y)) {
        if (art.player.x === door.x && art.player.y === door.y) { showExitPrompt(exitAt(art.sub, door.x, door.y)); return; }
        walkTo(door.x, door.y);
        return;
      }
      if (d <= 1) {
        if (pid === 'kana') { openShop(); return; }     // かな屋 NPC → 也进卡片馆（A5：かな屋已删）
        if (pid === 'merchant') { openShop(); return; }
        const byId = npcsOf(art.sub).filter(function (n) { return n.id === pid; })[0];
        if (byId) { playScene(byId.scene, false); return; }
      }
      break;   // 没站在店门口：按普通格子处理（走过去），不拦截
    }
  }

  // 0) 飞船（ホーム／学習センター）→ 菜单
  const shipPt = savePointsOf(art.sub).filter(function (p) { return p.type === 'ship'; })[0];
  if (shipPt && shipPt.servesLearningCenter) {
    const r = savePointRect(shipPt);
    // P5-2 P2-3：到矩形最近点的曼哈顿距离 ≤ 1（含矩形内）。原来只量到左上角 (x0,y0)，飞船封路后站 (3,36) 算出 2 → 菜单打不开
    // P4-4c：飞船默认只是地标 + 出生点；回血 / 存档（飞船菜单）只在 settings.shipHome === true 时开
    if (r && nearShip(r, cell)) {
      if (shipHome.isOn(art.save)) openShipMenu();
      else showNote(shipPt.name ? { raw: shipPt.name.replace(/（.*）/, '') } : 'ship.name');
      return;
    }
  }

  // 0.5) 石碑告示牌：点它且玩家相邻 → 播放绑定剧情（s-1-2-a 等）
  const _signs = Array.isArray(art.sub.signs) ? art.sub.signs : [];
  for (let _si = 0; _si < _signs.length; _si += 1) {
    const _sg = _signs[_si];
    if (!_sg || !_sg.at) continue;
    if (cell.x !== _sg.at.x || cell.y !== _sg.at.y) continue;
    const _sd = Math.abs(_sg.at.x - art.player.x) + Math.abs(_sg.at.y - art.player.y);
    if (_sd <= 1 && _sg.scene) { playScene(_sg.scene, false); return; }
    if (_sd <= 1) { showNote(signText(_sg), null, NOTE_LONG_MS); return; }
  }

  // 0.7) P6 贩卖机：点它且玩家在旁边 → 假名雨；不在旁边 → 走到它正下方那格
  const vend = vendingAt(art.sub, cell);
  if (vend) {
    if (vendingNear(art.sub, art.player) === vend) { openRain(); return; }
    const vr = vendingRect(vend);
    if (isWalkable(art.map, vr.x0, vr.y1 + 1)) walkTo(vr.x0, vr.y1 + 1);
    else showNote('vending.goNear');
    return;
  }

  // 1) NPC 优先：相邻或同格 → 播对话（可重复，不写 playedScenes）
  const npc = npcAt(cell);
  if (npc) {
    const d = npc.cells ? npcDistanceTo(npc, art.player) : Math.abs(npc.at.x - art.player.x) + Math.abs(npc.at.y - art.player.y);
    if (d <= 1) {
      if (talkTo(npc)) return;
      if (npc.hut && !hasNpcReward(art.save, npc.id)) art.pendingNpcReward = npc.id;   // P20a：对话后给奖励
      if (npc.id === 'kana') { openShop(); return; }
      if (npc.id === 'merchant' || npc.sprite === 'merchant') { openShop(); return; }
      playScene(npc.scene, false);
      return;
    }
    const stand = npc.cells ? standNextTo(npc) : npc.at;
    if (stand) walkTo(stand.x, stand.y);
    return;
  }

  // 1.5) 训练室
  const trainer = trainerOf(art.sub);
  if (trainer && cell.x === trainer.at.x && cell.y === trainer.at.y) {
    const d = Math.abs(trainer.at.x - art.player.x) + Math.abs(trainer.at.y - art.player.y);
    if (d <= 1) { openTrainer(); return; }
    showNote('trainer.goNear');
    return;
  }

  // 2) 告示牌：重播开场
  if (art.map.rows[cell.y] && art.map.rows[cell.y][cell.x] === 's') {
    startIntro({ force: true });   // P8：旧 7 步旁白下线，告示牌重播 = 新开场（播完回原位）
    return;
  }

  // 3) 普通走位
  walkTo(cell.x, cell.y);
}

const KEY_DIRS = {
  ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
  w: 'up', s: 'down', a: 'left', d: 'right', W: 'up', S: 'down', A: 'left', D: 'right'
};
function onKey(ev) {
  if (!art.map) return;
  if (art.intro) return;   // P8 T2：开场演出中（Esc 由演出的「スキップ」在捕获阶段接走）
  // P6：假名雨打开时键盘全归它（← → / A D / 空格 / ↓ / Enter / Esc），不漏到地图与弹层光标
  if (rainOpen()) { if (rainKey(ev)) ev.preventDefault(); return; }
  if (art.modalOpen && art.pendingExit && art.navIdx == null && (ev.key === 'Enter' || ev.key === ' ')) { ev.preventDefault(); confirmExit(); return; }
  if (ev.key === 'Escape' && (art.panelOpen || art.modalOpen)) { art.pendingExit = null; closeAll(); return; }
  // P4-4d / P11-1：弹层打开时方向键一律给光标、绝不走图 —— ↑↓←→ 与 WASD 同口径（原来只认 Arrow，WASD 漏到走图）
  if ((art.panelOpen || art.modalOpen) && KEY_DIRS[ev.key]) {
    ev.preventDefault();   // BUG-1：网格（托盘 / 九宫格 / 卡片）里是二维，其余照旧一维
    const k = KEY_DIRS[ev.key];
    navMoveGrid(overlayRoot(), k === 'left' ? -1 : k === 'right' ? 1 : 0, k === 'up' ? -1 : k === 'down' ? 1 : 0);
    return;
  }
  if (holdBusy() && KEY_DIRS[ev.key]) return;   // P11-1 兜底：任何弹层 / 战斗 / 对话 / 假名雨开着，方向键都不进走图
  // P4-7 A9：背包「拼词」页按空格 = 提交拼词（优先于「空格点光标按钮」；Enter 仍是点光标）
  if (ev.key === ' ' && lessonSpaceSubmit()) { ev.preventDefault(); return; }   // 考官拼词：空格 = 提交（P9-2：背包拼词页已删，只剩考官）
  // 光标落在按钮上时 Enter / 空格 = 点它（显式处理，不靠浏览器原生激活，避免一次按键点两下）
  if ((art.panelOpen || art.modalOpen) && art.navIdx != null && (ev.key === 'Enter' || ev.key === ' ')) {
    ev.preventDefault();
    navActivate(overlayRoot());
    return;
  }
  if (art.battleUI && art.battleUI.isOpen()) return;
  if (art.storyUI && art.storyUI.isOpen()) return;
  if (art.deathOpen) return;
  if (art.gateOpen) return;
  // X-14：Esc 随时呼出菜单（主角信息 / セーブ / 持ち物）
  if (ev.key === 'Escape') { ev.preventDefault(); openMenu(); return; }
  // P4-4：E / 空格 / Enter 与相邻 NPC 对话（对话框打开后由 story UI 接管翻页）
  if ((ev.key === 'e' || ev.key === 'E' || ev.key === ' ' || ev.key === 'Enter') && !art.panelOpen && !art.modalOpen) {
    if (talkNearby()) { ev.preventDefault(); return; }
  }
  const dir = KEY_DIRS[ev.key];
  if (!dir) return;
  ev.preventDefault();
  // P9-3：按住 = 记下方向，由 tick 一格一格走；key repeat 只说明「还按着」，不再整队替换（原来会把正在走的那步换掉 → 跳格）
  art.held = core.heldPress(art.held, dir);
  if (ev.repeat) return;
  if (art.anim && art.steps.length) {
    // 正在走的这一步照常走完；新方向接在它后面（轻点一下也不丢），后续路径作废
    const cur = art.steps[0];
    const d = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[dir];
    art.steps = [cur];
    if (isWalkable(art.map, cur.x + d[0], cur.y + d[1])) art.steps.push({ x: cur.x + d[0], y: cur.y + d[1], dir });
    return;
  }
  art.steps = [];
  keyStep(dir, true);
}

function onKeyUp(ev) {
  const dir = KEY_DIRS[ev && ev.key];
  if (dir) art.held = core.heldRelease(art.held, dir);
}
function releaseAllKeys() { art.held = []; }

async function enterGame(mode) {
  hideTitle();
  art.started = true;
  art.stopped = false;
  if (mode === 'new') clearSaveAll();

  const levelRaw = await loadJson('levels/n5/level.json');

  if (!levelRaw) {
    showNote('err.noLevel');
    art.stopped = true;
    return;
  }

  // P4-4（X-02）：主图 L1.json 优先；加载失败 / 字段不全 / 装配后不合法 → 回退 level.json（不白屏）
  const main = await loadMainMap(levelRaw);
  // P4-6：课程文案读 levels/n5/lessons.json；缺文件 / 数据不全 → 回退 core/lessons.js 的硬编码
  const lsn = installLessons(await loadJson('levels/n5/lessons.json'));
  art.lessonSource = lsn.ok ? 'data' : 'builtin';
  if (lsn.bad.length) console.warn('[teisan] lessons.json 这些关数据不全，回退硬编码：' + lsn.bad.join('，'));
  // P7：武器（levels/n5/weapons.json）—— 装进考官机制（武器 = 特殊的证）；缺文件 / 校验不过 → 没有武器，不白屏
  const wpn = normalizeWeapons(await loadJson('levels/n5/weapons.json'));
  if (!wpn.ok) console.warn('[teisan] weapons.json 不可用：' + wpn.errors.slice(0, 3).join('；'));
  art.weapons = wpn.list;
  installWeaponExams(wpn.list);
  installGrammarQuiz(await loadJson('levels/n5/grammar-quiz.json'));   // P46-1：考官语法题；缺文件 → 全拼词
  const normalized = main ? main.normalized : normalizeLevel(levelRaw);
  if (!normalized.ok) {
    showNote('err.badLevel', { errors: normalized.errors.slice(0, 3).join('；') });
    art.stopped = true;
    return;
  }

  art.level = normalized.level;
  const saved = loadSave();
  art.save = saved;
  // P8 T3：守节小怪 / 石碑占位 —— 阻挡跟着实体走（不改地图字符），每个小关挂一次
  art.level.subLevels.forEach(function (s) { installLiveBlocks(s, function () { return art.save; }, function () { return art.sub === s ? art.player : null; }); });
  art.sub = art.level.subLevels.find((s) => s.id === saved.subId) || art.level.subLevels[0];
  art.map = art.sub.map;
  // P22b：地图必须是「已解析」结构，否则后面所有 isWalkable 都会拿到错对象
  if (!art.map || !Array.isArray(art.map.rows)) {
    console.error('[teisan] art.sub.map 不是已解析地图', art.map && Object.keys(art.map));
    art.stopped = true;
    showNote('err.badMap');
    return;
  }

  art.player = { x: saved.x, y: saved.y, dir: saved.dir };   // 先站上存档那格再判可走：人在黑雾墙里时墙不挡他（读档不被弹回出生点）
  const resumeOk = saved.subId === art.sub.id && isWalkable(art.map, saved.x, saved.y);
  art.inVillage = false;
  art.player = resumeOk
    ? { x: saved.x, y: saved.y, dir: saved.dir }
    : { x: art.sub.spawn.x, y: art.sub.spawn.y, dir: art.sub.spawn.dir };
  // 甜心 12-15 第 5 问（bug）：原来 coins 为 0 一律显示开局金币 → 周目后 / 花光后读档显示 30 而存档是 0。改：只有新开局（没存档）才给开局金币
  art.coins = typeof saved.coins === 'number' && (saved.coins > 0 || (mode !== 'new' && hasSaveNow())) ? saved.coins : art.level.startCoins;

  art.battleUI = createBattleUI({
    root: document.getElementById('battle-root'),
    onFinish: onBattleFinish,
    coins: function () { return art.coins; },
    weaponCount: function () { return art.save && Array.isArray(art.save.words) ? art.save.words.length : 0; },
    getSave: function () { return art.save; },
    onTutorialSeen: function () {           // P4-3b：首次拼词战教学看过 → 记进存档（随下次存盘落盘）
      art.save = Object.assign({}, art.save, { seenSpellTutorial: true });
      touch();
    },
    onWord: function (wordId) {
      art.save = gainWord(art.save, wordId);
      touch();
    },
    // P4-7（第七节 22）：野外拼词战拼对 / 拼错 → 记进本关课程的 mastery（验证链优先考拼错过的）
    onSpellResult: function (wordId, ok) {
      const stage = lessonStageOf(art.sub);
      if (!stage || !wordId) return;
      art.save = recordAnswer(art.save, stage, wordId, !!ok);
      touch();
    }
  });

  art.storyUI = createStoryUI({ root: storyRoot, onDone: onStoryDone, paintPortrait: paintPortrait, typeMs: storyTypeMs, onType: storyBlip });   // P22-4：全游戏对话打字机 + 字音
  art.storyUI.decorate = clueDecorate;   // P12-8：NPC 对话末尾接方位线索

  // hp 落成实际数值（旧档 / 首次进入都可能为 null）；P15：旧档 HP 超过新上限（100 → 30 起）→ 压回上限
  if (!art.save || typeof art.save.hp !== 'number' || art.save.hp > maxPlayerHp()) {
    art.save = Object.assign({}, art.save, { hp: maxPlayerHp() });
    touch();
  }

  syncLangOnEnter();   // P10-4：标题页选过的语言 / 存档 settings.lang
  updateHud();
  if (note) note.hidden = true;
  // P8 T2：开场演出（cutscene-intro.json）—— 只有新游戏播；读档一律不播（core.introNeeded）。旧 7 步旁白（story open）下线
  art.intro = false;
  if (introNeeded(art.save, { isNew: mode === 'new' })) startIntro({ force: false });
  else cycleCheck();   // P13-4：通关后还没选起点就关了页面 → 读档再弹通关画面

  // B-08：监听只在 boot 挂一次（这里原来又挂了一遍）；主循环只跑一条（回标题再进不叠第二条 rAF 链）
  if (!art.loopOn) { art.loopOn = true; requestAnimationFrame(tick); }
}

// 返回 { normalized } 或 null（null = 回退 level.json）
async function loadMainMap(levelRaw) {
  const raw = await loadJson('levels/n5/maps/L1.json');
  if (!raw) { console.warn('[teisan] L1.json 加载失败，回退 level.json'); return null; }
  const check = validateMainMap(raw);
  if (!check.ok) { console.warn('[teisan] L1.json 字段不全，回退 level.json：' + check.errors.slice(0, 3).join('；')); return null; }
  // P4-4c：室内图（学习中心 I1）进关卡列表；加载失败只是门不挂，不影响主图
  //   P4-6：黑市 S1（门 = 主图黑市铺子门，由 buildMainLevel 补出口；失败 → 回退「点门开商店」）；P13-5：医疗屋 H1（门 = hut3 的门；失败 → 门口照旧休息）
  const interiors = [];
  for (const [id, what] of L1_INTERIORS) {   // 清单在 core/mainmap.js（P25-5：野外 6 小屋 门先不挂）
    const r = await loadJson('levels/n5/maps/' + id + '.json');
    if (r && validateMainMap(r).ok) interiors.push(r); else console.warn('[teisan] ' + id + '.json 加载失败或字段不全：' + what);
  }
  let built;
  try { built = buildMainLevel(raw, levelRaw, interiors); } catch (err) { console.warn('[teisan] L1 装配失败，回退 level.json', err); return null; }
  const normalized = normalizeLevel(built.level);
  if (!normalized.ok) { console.warn('[teisan] L1 装配后校验失败，回退 level.json：' + normalized.errors.slice(0, 3).join('；')); return null; }
  // normalizeLevel 只留玩法字段：显示层 / 对象层按 id 挂回去
  for (const sub of normalized.level.subLevels) {
    const ex = built.extras[sub.id];
    if (ex) Object.assign(sub, ex);
  }
  if (built.spawnFrom !== 'data') console.warn('[teisan] L1.json 的 spawn 不可用，出生点用飞船旁（夹具）');
  if (built.dropped.length) console.warn('[teisan] 目标小关不存在，出口先不挂：' + built.dropped.map(function (d) { return d.id + '→' + d.to; }).join('，'));
  console.log(mainMapLogLine(raw));
  preloadPortraits(['hero'].concat(...normalized.level.subLevels.map(function (s) { return (s.npcs || []).map(function (n) { return n.portrait; }); })));   // P27-1：主角（情报页 / 对话）+ 各图（含室内）NPC 都预热
  return { normalized: normalized };
}

/* ---------------- 开始界面 ---------------- */
function clearSaveAll() {
  try { localStorage.removeItem(SAVE_KEY); } catch (err) { /* 隐私模式 */ }
}

function hasSaveNow() {
  try {
    return hasValidSave(localStorage.getItem(SAVE_KEY));
  } catch (err) {
    return false;
  }
}

function titleSave() { return art.save || (hasSaveNow() ? loadSave() : null); }   // 本局优先，没进游戏读存档

function updateTitleButtons() {
  const lwB = document.getElementById('btn-learned-words');
  const lgB = document.getElementById('btn-learned-grammar');
  if (lwB) {
    // P20 验收：首屏（还没进游戏）有存档也能开列表 —— 列表读 titleSave()（原 has = !!art.save，首屏按钮恒灰）；P19-3：数字按新规则
    const src = titleSave();
    lwB.disabled = !src; lgB.disabled = !src;
    const st = core.learnedStatsOf(src);
    setTx(lwB, 'title.learnedWords', { n: st.words });
    setTx(lgB, 'title.learnedGrammar', { n: st.grammar });
  }
  const btn = document.getElementById('btn-continue');
  if (!btn) return;
  const ok = hasSaveNow();
  btn.disabled = !ok;
  setTx(btn, ok ? 'title.continue' : 'title.noSave');
}

function showTitle() {
  art.started = false;
  art.stopped = true;
  const el = document.getElementById('title-screen');
  if (el) el.hidden = false;
  updateTitleButtons();
  startTitlePad();   // P20-2：标题页也读手柄
}

function hideTitle() {
  const el = document.getElementById('title-screen');
  if (el) el.hidden = true;
}

function backToTitle() {
  art.steps = [];
  art.anim = null;
  // 回标题不写盘（P3j：只有存档点能存）
  showTitle();
}

async function startNewGame() {
  clearSaveAll();
  await enterGame('new');
}

async function continueGame() {
  if (!hasSaveNow()) return;
  await enterGame('continue');
}

function wirePanels() {
  const shopEl = document.getElementById('shop-panel');
  const bagEl = document.getElementById('bag-panel');
  const modal = document.getElementById('card-modal');
  const bagBtn = document.getElementById('btn-bag');
  // P4-6（BUG-1）：点完会整块重画 → 光标高亮补回原序号（手柄 / 键盘连续操作不丢位置）
  if (shopEl) shopEl.addEventListener('click', function (ev) { const r = handleShopClick(ev); navRefresh(); return r; });
  if (bagEl) bagEl.addEventListener('click', function (ev) { const r = handleBagClick(ev); navRefresh(); return r; });
  if (modal) modal.addEventListener('click', handleModalClick);
  if (bagBtn) bagBtn.addEventListener('click', function () { openBag(); });   // openBag 内部 await ensureShop
  const menuBtn = document.getElementById('btn-menu');
  if (menuBtn) menuBtn.addEventListener('click', function () { openMenu(); });
  // P4-4c：触屏菜单按钮（浮在画布留边区，不盖地图）：只负责「开」—— 菜单打开后弹层盖住它，关菜单用「关闭」/ 点背景 / Esc。
  // P4-4d：B-08 已修（boot 只跑一次 → 监听只有一份）；openMenu 本身幂等，连点 3 次也只开一次
  const padBtn = document.getElementById('btn-pad-menu');
  if (padBtn) padBtn.addEventListener('click', function () { openMenu(); });
  const trainEl = document.getElementById('train-panel');
  if (trainEl) trainEl.addEventListener('click', handleTrainClick);
  const rainEl = document.getElementById('rain-root');
  if (rainEl) rainEl.addEventListener('click', handleRainClick);   // P6 假名雨的按钮（← つかむ → やめる / もう いちど）
}

// 小屋休息（原 HUD「休む」；P4-4c 起从菜单按）
function restHere() {
  if (!art.sub || !art.save || !art.player) return;
  // P19a：直接按当前站位找小屋，不依赖先前触发
  const h = hutAt(art.sub, { x: art.player.x, y: art.player.y }) || art.lastHut;
  if (!h) { showNote('hut.useNear'); return; }
  const r = hutRestable(h) ? restAtHut(art.save, h, maxPlayerHp()) : { ok: false, reason: 'hut.noRest' };   // P16.5-2：医疗屋不能休
  if (!r.ok) { showNote(r.reason); return; }
  art.save = markDirty(r.save);
  try { saveSave(art.save); } catch (e) {}
  touch(); updateHud();
  showNote(r.full ? 'hut.restedFull' : 'hut.rested', { healed: r.healed });   // P16-1
}

function wireTitle() {
  const restBtn = document.getElementById('btn-rest');
  if (restBtn) restBtn.addEventListener('click', function () { restHere(); });
  // P4-4d：休む / タイトル 已从菜单移除（回标题只在标题画面；休む 只剩隐藏 HUD 的旧按钮）
  setBagBack(function () { showMenuLevel('top'); });   // 背包「返回」→ 一级菜单
  const learnBtn2 = document.getElementById('btn-learn');
  if (learnBtn2) learnBtn2.addEventListener('click', function () { openTrainer(); });
  const lwBtn = document.getElementById('btn-learned-words');
  if (lwBtn) lwBtn.addEventListener('click', function () { openLearned('word', titleSave()); });
  const lgBtn = document.getElementById('btn-learned-grammar');
  if (lgBtn) lgBtn.addEventListener('click', function () { openLearned('grammar', titleSave()); });
  const newBtn = document.getElementById('btn-new');
  const contBtn = document.getElementById('btn-continue');
  const backBtn = document.getElementById('btn-title');
  if (newBtn) newBtn.addEventListener('click', function () { startNewGame(); });
  if (contBtn) contBtn.addEventListener('click', function () { continueGame(); });
  if (backBtn) backBtn.addEventListener('click', function () { backToTitle(); });
}

// B-08（P4-4d 修）：原 engine.js 末尾连调两次 boot() → wireTitle / wirePanels 的匿名监听挂两份。
// 现在 engine.js 只调一次；boot 自身再加一道闸（重复调用直接返回），以后谁再多调也不会挂第二份。
export async function boot() {
  art.bootCalls = (art.bootCalls || 0) + 1;
  if (art.booted) return;
  art.booted = true;
  setConjModule(conj);   // 让 core 的变形题可用
  installPanels(core);   // P4-3：view/panels 不 import core（E4），由这里注入 core 纯函数
  buildArt();
  fitView();
  if (!canvas || !ctx) return;
  if (devHookOn(typeof location !== 'undefined' ? location : null)) installHook();   // P26-3：只在本地 / ?dev=1 装调试钩子
  setMenuActions({ intro: function () { startIntro({ force: true }); } });   // P8：菜单「開場をもう一度」（播完回原位）
  installSound();   // P8：BGM 按场景切 + 脚步声（第一次点击 / 按键解锁音频）
  wireTitle();
  wirePanels();
  watchSaveLinkHash(bootTexts(loadJson, updateTitleButtons), loadJson);   // P10-4：文案表 + 标题页「言語 / 语言 / Language」；P36/P41-6：地址带 #save=（启动时 / 之后改 hash）→ 问要不要读
  showTitle();   // 标题层期间不加载关卡
  canvas.addEventListener('pointerdown', onPointer);
  window.addEventListener('keydown', onKey);
  window.addEventListener('keyup', onKeyUp);        // P9-3：松开方向键 → 停止持续走
  window.addEventListener('blur', releaseAllKeys);  // 切走窗口收不到 keyup → 全部当松开
  window.addEventListener('resize', fitView);   // P41-8：转屏 / 改窗口 → 视口格数重算
  installPad(PAD_ACTIONS);
  installTouchMenu();
}

// ---- P4-4d：手柄（标准映射：A=buttons[0] B=buttons[1] Start=buttons[9]，十字键 / 左摇杆死区 0.25）----
// 只调用和键盘 / 触屏相同的动作函数：三种输入可同时存在、互不干扰
function padBusy() {   // P8：开场演出中手柄不动地图；P20-2：标题页（没开始、标题层在）不算忙，只给光标用
  return art.intro === true || (art.started ? art.stopped || !art.map : !overlayRoot());
}
const PAD_ACTIONS = {
  // Start：开 / 关菜单（菜单里任何一级、或从菜单进的背包 → 关掉）
  start: function () {
    if (art.intro === true) { padSkipIntro(); return; }   // P20-5：演出中 Start = スキップ
    if (padBusy()) return;
    if (!art.started) { PAD_ACTIONS.a(); return; }   // P20-2：标题页 Start = A
    if (art.panelOpen === 'menu' || art.panelOpen === 'bag') { closeAll(); return; }
    openMenu();
  },
  // A：对话翻页 / 战斗点光标所在键 / 弹层点光标所在按钮 / 走图时与相邻 NPC·石碑交互（= E 键）
  a: function () {
    if (padBusy()) return;
    if (art.storyUI && art.storyUI.isOpen()) { art.storyUI.next(); return; }
    if (art.modalOpen && art.pendingExit && art.navIdx == null) { confirmExit(); return; }
    if (!art.started && art.navIdx == null) { navMove(overlayRoot(), 1); return; }   // P20-2：标题页没光标时 A 先落光标，不误点「はじめから」（会清档）
    const root = overlayRoot();
    if (root) { navActivate(root); return; }
    talkNearby();
  },
  // B：战斗里退格；菜单 / 背包返回上一级（一级 = 关闭）；其他弹层关闭
  b: function () {
    if (art.intro === true) { padSkipIntro(); return; }   // P20-5：演出中 B = スキップ
    if (padBusy()) return;
    if (art.cardGet) { navActivate(overlayRoot()); return; }   // P20-5：得卡动画开着 B = 收下（不关掉下面的黑市）
    if (art.gateOpen || art.deathOpen) { padDismiss(); return; }   // P20 验收：门槛 / 死亡 B = 点面板本身（只关，词卡门槛不跳背包）；原来 B 不理它们
    if (art.storyUI && art.storyUI.isOpen()) return;
    if (art.battleUI && art.battleUI.isOpen()) {
      const del = document.getElementById('btn-spell-del');
      if (del && !del.disabled && typeof del.click === 'function') del.click();
      return;
    }
    if (art.panelOpen === 'menu') { menuBack(); return; }
    if (art.panelOpen === 'bag') { bagBack(); return; }
    if (art.panelOpen || art.modalOpen) { art.pendingExit = null; closeAll(); }
  },
  // P20-1：Y = 直接提交「攻撃」（不用把光标挪到按钮上）；还没拼 / 忙 / 记忆回合 → 按钮禁用或不在，不动
  y: function () {
    if (padBusy()) return;
    const atk = art.battleUI && art.battleUI.isOpen() ? document.getElementById('btn-spell') : null;
    if (atk) { if (!atk.disabled && typeof atk.click === 'function') atk.click(); return; }
    lessonSpaceSubmit();   // P20-5：考官拼词里 Y = 提交（同空格）；不在考官拼词 → 不动
  },
  // 十字键（按下 + 按住连发）：弹层 / 战斗里移动光标
  dir: function (dx, dy) {
    if (padBusy()) return;
    const root = overlayRoot();
    if (root) navMoveGrid(root, dx, dy);
  },
  // 按住方向：走图（空闲才迈下一步；斜向先试横后试竖，挑能走的）
  hold: function (dx, dy) {
    if (padBusy() || overlayRoot()) return;
    if (art.storyUI && art.storyUI.isOpen()) return;
    if (art.anim || art.steps.length) return;
    padStep(dx, dy);
  },
  // 连上 / 拔掉：菜单开着就重画一次（键位提示 ⌨ / 🎮 切换）
  change: function () {
    if (art.panelOpen === 'menu' && (art.menuLevel === 'top' || art.menuLevel === 'info')) showMenuLevel(art.menuLevel);
  }
};

// P4-3：view/panels 的 core 依赖注入（E4：view 不 import core）
function installPanels(k) {
  installHudPanel(k);
  installShopPanel(k);
  installBagPanel(k);
  installLearnPanel(k);
  installBattlePanel(k);
}
