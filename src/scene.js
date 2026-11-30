/**
 * scene.js — DOM 构建 + 尺寸测量 + 渲染。
 *
 * 性能要点：
 *   1. 只有 3 个元素带 clip-path（白区 / 黑字层 / 白字层），标题与副标题同层共用一次裁剪。
 *   2. 每帧只写 transform 与 clip-path，且与上一帧相同时直接跳过（不触发样式失效）。
 *   3. 颗粒贴图放在白区内部，跟随裁剪，不用混合模式（避免全屏重混合）。
 */

import { clipPolygon, toClipPath, toDeg } from './geometry.js';

function el(tag, id, className) {
  const node = document.createElement(tag);
  if (id) node.id = id;
  if (className) node.className = className;
  return node;
}

export function createScene(container, text) {
  const state = { W: 1, H: 1 };

  const bgBlack = el('div', 'bg-black', 'layer');
  const layerWhite = el('div', 'layer-white', 'layer');
  const textBlack = el('div', 'text-black', 'layer');
  const textWhite = el('div', 'text-white', 'layer');
  const divider = el('div', 'divider');

  const titleBlack = el('span', null, 'title');
  titleBlack.textContent = text.blackOnWhite;
  const subBlack = el('span', null, 'subtitle');
  subBlack.textContent = text.subtitle;

  const titleWhite = el('span', null, 'title');
  titleWhite.textContent = text.whiteOnBlack;
  const subWhite = el('span', null, 'subtitle');
  subWhite.textContent = text.subtitle;

  textBlack.append(titleBlack, subBlack);
  textWhite.append(titleWhite, subWhite);

  container.append(bgBlack, layerWhite, textBlack, textWhite, divider);

  // 上一帧写过的值，相同就不重复写
  let lastWhite = '';
  let lastBlack = '';
  let lastAngle = '';
  let lastOx = '';
  let lastOy = '';

  function measure() {
    const rect = container.getBoundingClientRect();
    state.W = Math.max(1, rect.width);
    state.H = Math.max(1, rect.height);
    // 分割线长度：对角线 ×1.2，足够覆盖任意角度下的轴心偏移
    divider.style.setProperty(
      '--line-length',
      `${(Math.hypot(state.W, state.H) * 1.2).toFixed(0)}px`
    );
    return api;
  }

  /**
   * @param {{theta:number, ox:number, oy:number}} phys
   */
  function render(phys) {
    const px = state.W / 2 + phys.ox;
    const py = state.H / 2 + phys.oy;

    const whitePath = toClipPath(clipPolygon(phys.theta, state.W, state.H, 1, px, py));
    if (whitePath !== lastWhite) {
      lastWhite = whitePath;
      layerWhite.style.clipPath = whitePath;
      textBlack.style.clipPath = whitePath;
    }

    const blackPath = toClipPath(clipPolygon(phys.theta, state.W, state.H, -1, px, py));
    if (blackPath !== lastBlack) {
      lastBlack = blackPath;
      textWhite.style.clipPath = blackPath;
    }

    const angle = toDeg(phys.theta);
    if (angle !== lastAngle) {
      lastAngle = angle;
      divider.style.setProperty('--angle', angle);
    }
    const ox = `${phys.ox.toFixed(1)}px`;
    if (ox !== lastOx) { lastOx = ox; divider.style.setProperty('--ox', ox); }
    const oy = `${phys.oy.toFixed(1)}px`;
    if (oy !== lastOy) { lastOy = oy; divider.style.setProperty('--oy', oy); }
    return api;
  }

  const api = {
    measure,
    render,
    state,
    nodes: { divider, layerWhite, textBlack, textWhite },
  };
  return measure();
}
