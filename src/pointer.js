/**
 * pointer.js — 只负责测量：把指针的转角增量、离轴距离、时间间隔交给物理层。
 * Pointer Events 统一鼠标/触摸；setPointerCapture 保证拖出容器仍连续；
 * requestAnimationFrame 合并事件，每帧最多回调一次。
 */

import { wrapDelta } from './geometry.js?v=20261130223323';
import { CENTER_DEAD_ZONE } from './config.js?v=20261130223323';

export function createRotator({ element, onDrag, onRelease, onStart }) {
  let dragging = false;
  let pointerId = null;
  let lastRaw = 0;
  let pending = null;             // 本帧最新指针
  let rafId = 0;
  let resync = true;              // 首次按下 / 离开死区后先对齐，避免闪跳
  let lastTime = 0;
  let lastMoveAt = 0;

  function geometryOf(ev) {
    const rect = element.getBoundingClientRect();
    const dx = ev.clientX - (rect.left + rect.width / 2);
    const dy = ev.clientY - (rect.top + rect.height / 2);
    return { dx, dy, raw: Math.atan2(dy, dx), radius: Math.hypot(dx, dy) };
  }

  function flush() {
    rafId = 0;
    if (!pending) return;
    const ev = pending;
    pending = null;

    const { dx, dy, raw, radius } = geometryOf(ev);
    lastMoveAt = performance.now();

    if (radius < CENTER_DEAD_ZONE) {
      resync = true;            // 圆心附近角度不确定：丢弃，离开后重新对齐
      return;
    }

    if (resync) {
      lastRaw = raw;
      resync = false;
      lastTime = performance.now();
      return;
    }

    const now = performance.now();
    const delta = wrapDelta(raw - lastRaw);
    const dt = Math.max(8, now - lastTime) / 1000;
    lastRaw = raw;
    lastTime = now;

    onDrag(delta, dt, dx, dy, radius);
  }

  function onPointerDown(ev) {
    if (dragging) return;
    ev.preventDefault();
    dragging = true;
    pointerId = ev.pointerId;
    // 按下的位置直接作为参考角：第一次移动就生效，不用等第二帧
    const { raw, radius } = geometryOf(ev);
    if (radius >= CENTER_DEAD_ZONE) {
      lastRaw = raw;
      resync = false;
      lastTime = performance.now();
    } else {
      resync = true;
    }
    lastMoveAt = performance.now();
    try { element.setPointerCapture(ev.pointerId); } catch (_) { /* 老内核忽略 */ }
    onStart && onStart();
  }

  function onPointerMove(ev) {
    if (!dragging || ev.pointerId !== pointerId) return;
    ev.preventDefault();
    pending = ev;
    if (!rafId) rafId = requestAnimationFrame(flush);
  }

  function endDrag(ev) {
    if (!dragging) return;
    if (ev && ev.pointerId !== pointerId) return;
    dragging = false;
    pointerId = null;
    pending = null;
    if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
    resync = true;
    if (ev) { try { element.releasePointerCapture(ev.pointerId); } catch (_) { /* 已释放 */ } }
    onRelease && onRelease(performance.now() - lastMoveAt > 140);
  }

  element.addEventListener('pointerdown', onPointerDown, { passive: false });
  element.addEventListener('pointermove', onPointerMove, { passive: false });
  element.addEventListener('pointerup', endDrag);
  element.addEventListener('pointercancel', endDrag);
  element.addEventListener('contextmenu', (e) => e.preventDefault());
  element.addEventListener('dragstart', (e) => e.preventDefault());

  return {
    get dragging() { return dragging; },
    destroy() {
      element.removeEventListener('pointerdown', onPointerDown);
      element.removeEventListener('pointermove', onPointerMove);
      element.removeEventListener('pointerup', endDrag);
      element.removeEventListener('pointercancel', endDrag);
    },
  };
}
