// teisan · save（localStorage 单档，自动存）
import { SAVE_KEY, decodeSave, encodeSave, defaultSave } from './core.js';

function store() {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch (err) {
    return null; // 隐私模式
  }
}

export function load(storage) {
  const s = storage || store();
  if (!s) return defaultSave();
  try {
    return decodeSave(s.getItem(SAVE_KEY));
  } catch (err) {
    return defaultSave();
  }
}

export function save(state, storage) {
  const s = storage || store();
  const normalized = decodeSave(encodeSave(state));
  if (!s) return normalized;
  try {
    s.setItem(SAVE_KEY, encodeSave(normalized));
  } catch (err) {
    // 存不下也不影响本局
  }
  return normalized;
}

export function reset(storage) {
  const s = storage || store();
  try {
    if (s) s.removeItem(SAVE_KEY);
  } catch (err) {
    // 忽略
  }
  return defaultSave();
}

export { SAVE_KEY };
