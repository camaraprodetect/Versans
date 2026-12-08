'use strict';

// Best-effort analytics debounce, never an authentication or checkout limit.
// Keep the existing view/cart windows, but cap memory even if all keys are fresh.
function createActivityThrottle({ maxEntries=25000 }={}) {
  if (!Number.isSafeInteger(maxEntries) || maxEntries<1) throw Error('invalid_activity_cache_limit');
  const entries=new Map();
  return {
    isRecent(key,now) {
      const expires=entries.get(key);
      if (expires===undefined) return false;
      if (expires<=now) { entries.delete(key); return false; }
      return true;
    },
    record(key,now,windowMs) {
      entries.delete(key);
      // Oldest recorded entry first. Eviction can only affect analytics deduplication.
      if (entries.size>=maxEntries) entries.delete(entries.keys().next().value);
      entries.set(key,now+windowMs);
    },
    cleanup(now) {
      let removed=0;
      for (const [key,expires] of entries) {
        if (expires<=now) { entries.delete(key); removed++; }
      }
      return removed;
    },
    size:()=>entries.size
  };
}
module.exports={createActivityThrottle};
