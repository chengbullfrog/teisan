// teisan · app/clues（P12-8：村民给方位线索 → 先生头顶「！」；规则在 core/clues.js）
// 不拦原流程（P11-7「道具屋按しらべる直接开店」、情報屋课程、普通闲聊都照旧），只在原流程里多说一句：
//   · 和先生说话 = 见到（meetTeacher）→ 头顶「！」熄
//   · 和线索村民说话、那位先生还没见到 → 记 heard（「！」亮）；
//       这次打开的 NPC 对话（剧情框）末尾接一句线索（clueDecorate，story.js 的 decorate 钩子）；
//       道具屋の親方直接开店、没有对话 → 线索写在道具屋面板顶上（art.itemClue → 视图模型 clue）
import { clueTeachers, clueToTell, hearClue, isItemShopkeeper, meetTeacher, tMain } from '../core.js';
import { art } from './state.js';
import { touch } from './store.js';

export function talkWithClue(npc, rest) {
  art.pendingClue = null;
  art.itemClue = null;
  if (npc && art.save && art.sub) {
    const id = npc.id || npc.npcId;
    if (clueTeachers(art.sub).indexOf(id) !== -1) {
      const met = meetTeacher(art.save, id);
      if (met.clues !== art.save.clues) { art.save = met; touch(); }
    }
    const c = clueToTell(art.sub, npc, art.save);
    if (c) {
      art.save = hearClue(art.save, c.teacher);
      touch();
      const line = { who: npc.name || id, key: c.key, ja: tMain(c.key) };
      art.pendingClue = line;                                  // 这次同步打开的对话框接上它
      art.itemClue = isItemShopkeeper(npc) ? line : null;      // 开店的话写在面板上
    }
  }
  try { return rest(npc); } finally { art.pendingClue = null; }
}

// story.js 的 decorate 钩子：有待说的线索 → 接在这段对话末尾（只接一次）
export function clueDecorate(scene) {
  const line = art.pendingClue;
  if (!line || !scene || !Array.isArray(scene.lines)) return null;
  art.pendingClue = null;
  return Object.assign({}, scene, { lines: scene.lines.concat([line]) });
}
