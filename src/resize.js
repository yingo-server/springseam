/**
 * resize.js — 尺寸监听：原生 ResizeObserver → CDN polyfill → 本地 polyfill → window.resize。
 * 注意：元素尺寸变化（而非窗口）才能覆盖移动端旋转屏 + 地址栏收缩。
 */

import { CDN, LOCAL, TIMEOUT } from './config.js?v=20261130222904';

function withTimeout(promise, ms, label) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${label} 超时`)), ms);
    promise.then(
      (v) => { clearTimeout(timer); resolve(v); },
      (e) => { clearTimeout(timer); reject(e); }
    );
  });
}

async function loadPolyfill() {
  const sources = [CDN.resizeObserver, LOCAL.resizeObserver];
  for (const url of sources) {
    try {
      const mod = await withTimeout(import(/* @vite-ignore */ url), TIMEOUT.lib, url);
      const RO = mod.default || mod.ResizeObserver;
      if (typeof RO === 'function') return { RO, source: url };
    } catch (_) { /* 下一个 */ }
  }
  return null;
}

/**
 * @param {Element} target
 * @param {() => void} onChange 尺寸变化回调（已做微任务合并）
 * @returns {Promise<string>} 实际使用的方案
 */
export async function observeSize(target, onChange) {
  const notify = () => onChange();

  if (typeof ResizeObserver === 'function') {
    const ro = new ResizeObserver(notify);
    ro.observe(target);
    return 'native:ResizeObserver';
  }

  const polyfilled = await loadPolyfill();
  if (polyfilled) {
    const ro = new polyfilled.RO(notify);
    ro.observe(target);
    return `polyfill:${polyfilled.source}`;
  }

  window.addEventListener('resize', notify);
  window.addEventListener('orientationchange', notify);
  return 'fallback:window.resize';
}
