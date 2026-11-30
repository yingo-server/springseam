/**
 * main.js — 装配入口。
 * 场景 → 首帧 → 指针 → 物理循环 → 尺寸 → 字体。
 *
 * 拖动：角度直接跟手，轴心被轻拽；
 * 松手：角度按指数摩擦滑行（不回弹），轴心弹簧摆回中心。
 */

import { TEXT, INITIAL_ANGLE, PHYSICS } from './config.js?v=20261130223323';
import { createScene } from './scene.js?v=20261130223323';
import { createRotator } from './pointer.js?v=20261130223323';
import { createSystem } from './physics.js?v=20261130223323';
import { observeSize } from './resize.js?v=20261130223323';
import { loadTypography } from './fonts.js?v=20261130223323';
import { subsetFont, loadSubsetter } from './fontsubset.js?v=20261130223323';
import { cacheClear } from './fontcache.js?v=20261130223323';

const poster = document.getElementById('poster');
if (!poster) throw new Error('#poster 缺失');

/* ---------------- 可回退开关 ----------------
   ?fx=off      关掉颗粒 / 暗角 / 折痕，回到纯平双色
   ?motion=calm 或系统「减少动态效果」：摩擦加大，几乎不滑行
*/
const params = new URLSearchParams(location.search);
if (params.get('fx') === 'off') document.documentElement.classList.add('fx-off');

const physics = (() => {
  const reduce = params.get('motion') === 'calm'
    || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!reduce) return PHYSICS;
  return {
    ...PHYSICS,
    friction: PHYSICS.friction * 3,
    constFriction: PHYSICS.constFriction * 2,
    maxImpulse: 2,
    pivot: { ...PHYSICS.pivot, damping: PHYSICS.pivot.damping * 2.2 },
  };
})();

const scene = createScene(poster, TEXT);
const system = createSystem({ initialAngle: INITIAL_ANGLE, physics });
system.setBounds(scene.state.W, scene.state.H);
scene.render(system.state);

/* ---------------- 动画循环 ---------------- */
let rafId = 0;
let lastTs = 0;

function frame(ts) {
  const dt = lastTs ? (ts - lastTs) / 1000 : 1 / 60;
  lastTs = ts;

  const moving = system.step(dt);
  scene.render(system.state);

  if (moving) {
    rafId = requestAnimationFrame(frame);
  } else {
    rafId = 0;
    lastTs = 0;
  }
}

function kick() {
  if (rafId) return;
  lastTs = 0;
  rafId = requestAnimationFrame(frame);
}

/* ---------------- 指针 → 物理 ---------------- */
const rotator = createRotator({
  element: poster,
  onStart() {
    system.beginDrag();
  },
  onDrag(delta, dt, dx, dy, radius) {
    system.dragBy(delta, dt, dx, dy, radius);
    kick();
  },
  onRelease(stale) {
    system.endDrag(stale);
    kick();
  },
});

/* ---------------- 尺寸 ---------------- */
observeSize(poster, () => {
  scene.measure();
  system.setBounds(scene.state.W, scene.state.H);
  scene.render(system.state);
}).then((mode) => console.info(`[resize] ${mode}`));

/* ---------------- 字体 ---------------- */
loadTypography(TEXT);

/* ---------------- 探针 ---------------- */
window.__poster = {
  version: '3.0.0',
  scene,
  system,
  rotator,
  get angleDeg() { return system.state.theta * 180 / Math.PI; },
  get offset() { return { x: +system.state.ox.toFixed(1), y: +system.state.oy.toFixed(1) }; },
  get mode() { return system.mode; },
  fontTools: { subsetFont, loadSubsetter, cacheClear },
  reloadFonts(text = TEXT) { return loadTypography(text); },
  get fontSources() {
    const d = document.documentElement.dataset;
    return { title: d.titleSource, sub: d.subSource };
  },
};
