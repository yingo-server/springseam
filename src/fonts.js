/**
 * fonts.js — 字体加载：文本 → 子集 → 缓存 → FontFace。
 *
 * 顺序：
 *   1. 本地完整字体（ttf/otf）：取缓存子集 → 没有就 fetch 完整字体、用 wasm 裁到当前文案的字、
 *      把子集写进 Cache Storage，下次直接读。
 *   2. CDN（Google Fonts 已按 unicode-range 切片，浏览器只会下用到的那几片）。
 *   3. 系统字体栈。
 *
 * 任何一步失败都只是少一个 family，不改字号行高，不会造成布局跳动。
 */

import { CDN, LOCAL, TIMEOUT } from './config.js';
import { fontKey, cacheGet, cachePut } from './fontcache.js';
import { subsetFont } from './fontsubset.js';

function withTimeout(promise, ms, label) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${label} 超时`)), ms);
    promise.then(
      (v) => { clearTimeout(timer); resolve(v); },
      (e) => { clearTimeout(timer); reject(e); }
    );
  });
}

function injectStylesheet(href, ms) {
  return new Promise((resolve, reject) => {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = href;
    link.crossOrigin = 'anonymous';
    const done = (ok) => {
      clearTimeout(timer);
      if (ok) resolve(link);
      else { link.remove(); reject(new Error(`样式表失败：${href}`)); }
    };
    const timer = setTimeout(() => done(false), ms);
    link.addEventListener('load', () => done(true), { once: true });
    link.addEventListener('error', () => done(false), { once: true });
    document.head.appendChild(link);
  });
}

async function fetchBuffer(url, ms) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try {
    const res = await fetch(url, { signal: ctrl.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.arrayBuffer();
  } finally {
    clearTimeout(timer);
  }
}

async function registerFace(family, weight, buffer) {
  const face = new FontFace(family, buffer, { weight, style: 'normal', display: 'swap' });
  await withTimeout(face.load(), TIMEOUT.fontFace, `${family} 注册`);
  document.fonts.add(face);
}

/**
 * @param {object} job
 * @param {string} job.family    CSS 里用的字族名
 * @param {string} job.weight
 * @param {string} job.text      当前文案（只保留这些字）
 * @param {string} [job.cssUrl]  CDN 样式表
 * @param {Array}  job.locals    本地字体候选（ttf/otf 优先，可被子集化）
 * @returns {Promise<'local'|'cdn'|'fallback'>}
 */
async function resolveFamily({ family, weight, text, cssUrl, locals = [] }) {
  // 1) 本地：子集化 + 缓存
  for (const spec of locals) {
    const key = fontKey(spec.family, spec.weight, text);
    try {
      const cached = await cacheGet(key);
      if (cached) {
        await registerFace(spec.family, spec.weight, cached);
        return 'local';
      }
      const full = await fetchBuffer(spec.url, TIMEOUT.fontBuffer);
      const subset = await subsetFont(full, text);
      if (subset) {
        try {
          // 先验证子集真的能用（字体里没有这些字时，子集会退化成空字体）
          await registerFace(spec.family, spec.weight, subset);
          await cachePut(key, subset);
          console.info(`[fonts] ${spec.family} 子集化 ${(full.byteLength / 1024) | 0}KB → ${(subset.byteLength / 1024) | 0}KB`);
          return 'local';
        } catch (err) {
          console.info(`[fonts] ${spec.family} 子集不可用，改用完整字体：${err.message}`);
        }
      }
      await registerFace(spec.family, spec.weight, full);
      return 'local';
    } catch (_) { /* 这个文件没有，试下一个 */ }
  }

  // 2) CDN
  if (cssUrl) {
    try {
      await injectStylesheet(cssUrl, TIMEOUT.fontStylesheet);
      const faces = await withTimeout(
        document.fonts.load(`${weight} 1em "${family}"`, text),
        TIMEOUT.fontStylesheet,
        `CDN ${family}`
      );
      if (faces && faces.length > 0) {
        await withTimeout(document.fonts.ready, TIMEOUT.fontStylesheet, 'fonts.ready');
        return 'cdn';
      }
    } catch (err) {
      console.info('[fonts] CDN 不可用：', family, err.message);
    }
  }

  return 'fallback';
}

/**
 * @param {{title:string, subtitle:string}} text 当前全部文案
 */
export async function loadTypography(text) {
  const root = document.documentElement;
  const titleChars = `${text.blackOnWhite}${text.whiteOnBlack}`;
  const subChars = text.subtitle;

  const [title, sub] = await Promise.all([
    resolveFamily({
      family: 'Noto Sans SC',
      weight: '900',
      text: titleChars,
      cssUrl: CDN.titleFont,
      locals: LOCAL.titleFonts,
      isTitle: true,
    }),
    resolveFamily({
      family: 'Noto Serif SC',
      weight: '400',
      text: subChars,
      cssUrl: CDN.subtitleFont,
      locals: LOCAL.subtitleFonts,
    }),
  ]);

  root.dataset.titleSource = title;
  root.dataset.subSource = sub;
  console.info(`[fonts] 主标题=${title} 副标题=${sub}`);
  return { title, sub };
}
