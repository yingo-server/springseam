/**
 * fontcache.js — 字体字节的本地缓存（Cache Storage，降级 IndexedDB / 内存）。
 * 缓存键包含「字族 + 字重 + 文本指纹」，所以改文案会自动换一份子集，不会读到旧字。
 */

const CACHE_NAME = 'poster-font-v1';
const mem = new Map();          // 最终兜底：内存

/** FNV-1a，文本指纹 */
export function hashText(text) {
  let h = 0x811c9dc5;
  for (const ch of [...new Set(text)].sort().join('')) {
    h ^= ch.codePointAt(0);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(36);
}

export function fontKey(family, weight, text) {
  return `${family}@${weight}#${hashText(text)}`;
}

function urlFor(key) {
  return new URL(`./__fontcache__/${encodeURIComponent(key)}`, location.href).href;
}

export async function cacheGet(key) {
  if (mem.has(key)) return mem.get(key);
  try {
    const cache = await caches.open(CACHE_NAME);
    const hit = await cache.match(urlFor(key));
    if (hit) {
      const buf = await hit.arrayBuffer();
      mem.set(key, buf);
      return buf;
    }
  } catch (_) { /* 无 Cache Storage */ }
  return null;
}

export async function cachePut(key, buffer) {
  mem.set(key, buffer);
  try {
    const cache = await caches.open(CACHE_NAME);
    await cache.put(urlFor(key), new Response(buffer.slice(0)));
  } catch (_) { /* 忽略 */ }
}

/** 清空本项目的字体缓存（换字体/调试用） */
export async function cacheClear() {
  mem.clear();
  try {
    const names = await caches.keys();
    await Promise.all(names.filter((n) => n === CACHE_NAME).map((n) => caches.delete(n)));
  } catch (_) { /* 忽略 */ }
}
