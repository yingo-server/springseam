/**
 * geometry.js — 纯函数：角度解包 + 裁剪多边形（支持轴心偏移）。
 * 无 DOM、无副作用，可在 node 里单测。
 */

const TAU = Math.PI * 2;

/** 把角度增量解包到 [-π, π]，消除 atan2 在 ±π 处的跳变 */
export function wrapDelta(delta) {
  return ((delta + Math.PI) % TAU + TAU) % TAU - Math.PI;
}

/**
 * 半平面裁剪四边形（容器坐标系，px）。
 * 分割线通过轴心 (px, py)，而不是死钉在容器中心 —— 弹簧轴心偏移时切口跟着走。
 *
 * @param {number} theta  连续角度（弧度，不归一化）
 * @param {number} width
 * @param {number} height
 * @param {1|-1}  side    1 = 法向正侧（白区）；-1 = 法向负侧（黑区）
 * @param {number} [px]   轴心 x，默认容器中心
 * @param {number} [py]   轴心 y
 */
export function clipPolygon(theta, width, height, side = 1, px = width / 2, py = height / 2) {
  const K = Math.max(width, height) * 2 + Math.hypot(width, height);

  const cos = Math.cos(theta);
  const sin = Math.sin(theta);

  // 方向 d = (cos, sin)，法向 n = (-sin, cos) * side
  const nx = -sin * side;
  const ny = cos * side;

  const p1x = px + K * cos;
  const p1y = py + K * sin;
  const p2x = px - K * cos;
  const p2y = py - K * sin;

  return [
    [p1x, p1y],
    [p2x, p2y],
    [p2x + K * nx, p2y + K * ny],
    [p1x + K * nx, p1y + K * ny],
  ];
}

/** 顶点数组 → CSS clip-path 字符串（保留 0.1px） */
export function toClipPath(points) {
  const body = points
    .map(([x, y]) => `${Math.round(x * 10) / 10}px ${Math.round(y * 10) / 10}px`)
    .join(',');
  return `polygon(${body})`;
}

/** 弧度 → CSS 角度字符串 */
export function toDeg(theta) {
  return `${(theta * 180 / Math.PI).toFixed(2)}deg`;
}
