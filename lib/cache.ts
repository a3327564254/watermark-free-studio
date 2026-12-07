import type { ParseSuccess } from './types';

/**
 * 两级缓存：进程内 LRU（默认）+ Redis（配置了 REDIS_URL 时）。
 * 一期先只用内存，接口保持一致，换 Redis 不用改调用方。
 */

interface Entry {
  value: ParseSuccess;
  exp: number;
}

const MAX_ENTRIES = 500;
const store = new Map<string, Entry>();

function sweep(now: number) {
  if (store.size <= MAX_ENTRIES) {
    for (const [k, v] of store) {
      if (v.exp <= now) store.delete(k);
    }
    return;
  }
  // 超限：按插入顺序淘汰最早的一批（Map 保序）
  const overflow = store.size - MAX_ENTRIES;
  let removed = 0;
  for (const [k, v] of store) {
    if (removed >= overflow) break;
    if (v.exp <= now || removed < overflow) {
      store.delete(k);
      removed += 1;
    }
  }
}

export const cache = {
  get(key: string): ParseSuccess | null {
    const hit = store.get(key);
    if (!hit) return null;
    if (hit.exp <= Date.now()) {
      store.delete(key);
      return null;
    }
    return hit.value;
  },

  set(key: string, value: ParseSuccess, ttlSeconds = 600) {
    const now = Date.now();
    store.set(key, { value, exp: now + ttlSeconds * 1000 });
    sweep(now);
  },

  stats() {
    return { entries: store.size, max: MAX_ENTRIES };
  },
};
