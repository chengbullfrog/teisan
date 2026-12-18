// teisan · app/story（P4-3）：剧情播放与 NPC 对话奖励。
import { grantNpcReward, heroLevel, markDirty, markPlayed, shouldPlay, storyOf } from '../core.js';
import { showNote } from '../view/panels/hud.js';
import { ensureStory } from './data.js';
import { art } from './state.js';
import { syncCoins, touch } from './store.js';

// record=true 时播完写入 playedScenes；告示牌重播传 false
export async function playScene(sceneId, record) {
  if (!sceneId || !art.storyUI || art.storyUI.isOpen()) return false;
  const data = await ensureStory();
  const scene = storyOf(data, sceneId);
  if (!scene) return false;
  art.storyPendingRecord = record ? sceneId : null;
  return art.storyUI.open(scene);
}

export async function maybeAutoStory(which) {
  if (!art.sub || !art.sub.story || art.stopped) return;
  const id = art.sub.story[which];
  if (!id || !shouldPlay(id, art.save)) return;
  await playScene(id, true);
}

export function onStoryDone() {
  // P4-6：对话读完后的一次性动作（黑市商人：读完才开商店）
  const after = art.afterStory;
  art.afterStory = null;
  if (typeof after === 'function') { try { after(); } catch (err) { console.warn('[teisan] afterStory 出错', err); } }
  if (art.storyPendingRecord) {
    art.save = markPlayed(art.storyPendingRecord, art.save);
    art.storyPendingRecord = null;
    touch();
  }
  // P20a：野外 NPC 对话完给一次奖励
  const npcId = art.pendingNpcReward;
  art.pendingNpcReward = null;
  if (npcId && art.save) {
    const r = grantNpcReward(art.save, npcId, Math.random, heroLevel(art.save, art.sub));
    if (r.ok) {
      art.save = markDirty(r.save);
      syncCoins();
      showNote('story.npcReward', { n: r.kana.length, coins: r.coins });
    }
  }
}
