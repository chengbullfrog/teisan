// teisan · app/bus —— 极简事件总线（玩法发事件，表现层订阅）
// 设计：core / app 只 emit('battle.hit', {...})，音频与动画各自订阅。
// 好处：加音效/加动画不改玩法代码，删订阅不影响逻辑。
export function createBus() {
  const map = new Map();

  function on(type, fn) {
    if (typeof fn !== 'function') return () => {};
    if (!map.has(type)) map.set(type, new Set());
    map.get(type).add(fn);
    return () => off(type, fn);
  }

  function off(type, fn) {
    const s = map.get(type);
    if (!s) return;
    s.delete(fn);
    if (!s.size) map.delete(type);
  }

  // 单个订阅者抛错不得中断其它订阅者，也不得冒泡到游戏循环
  function emit(type, payload) {
    const s = map.get(type);
    if (!s || !s.size) return 0;
    let n = 0;
    for (const fn of [...s]) {
      try { fn(payload); n += 1; }
      catch (e) { if (typeof console !== 'undefined') console.warn('[bus]', type, e); }
    }
    return n;
  }

  function clear() { map.clear(); }
  function count(type) { const s = map.get(type); return s ? s.size : 0; }

  return { on, off, emit, clear, count };
}
