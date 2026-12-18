// teisan · app/village（P11-4.3：村子变亮 —— 每帧把 core/village-restore 的结果挂到 art.restore，scene 快照照抄，view 只画）
import { art } from './state.js';
import { villageRestoreTick } from '../core/village-restore.js';

const villageMemo = {};
export function villageTick(now) {
  art.restore = art.sub && art.save ? villageRestoreTick(villageMemo, art.sub, art.save, now) : [];
  return art.restore;
}
