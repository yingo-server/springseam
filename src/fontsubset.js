/**
 * fontsubset.js — 浏览器端字体子集化（harfbuzz wasm 的 hb-subset）。
 *
 * 目的：文案随时可改，字体只保留用得上的字；子集结果按文本指纹进缓存，
 *       下次加载直接读缓存，不用再裁一遍、也不用下整包字体。
 *
 * 回退：wasm 拉不到 / 字体是 woff2（需要 brotli 才能重打包）→ 返回 null，
 *       上层会退回「用完整字体」，功能不受影响。
 */

import { CDN, LOCAL, TIMEOUT } from './config.js';

let exportsPromise = null;

async function fetchWithTimeout(url, ms) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try {
    const res = await fetch(url, { signal: ctrl.signal, cache: 'force-cache' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res;
  } finally {
    clearTimeout(timer);
  }
}

/** 加载并实例化 hb-subset.wasm（CDN → 本地 vendor） */
export function loadSubsetter() {
  if (exportsPromise) return exportsPromise;

  exportsPromise = (async () => {
    for (const url of [CDN.subsetter, LOCAL.subsetter]) {
      try {
        const res = await fetchWithTimeout(url, TIMEOUT.subsetter);
        const bytes = await res.arrayBuffer();
        const { instance } = await WebAssembly.instantiate(bytes, {});
        if (instance.exports && instance.exports.hb_subset_or_fail) return instance.exports;
      } catch (err) {
        console.info('[subset] 子集器不可用：', url, err.message);
      }
    }
    return null;
  })();

  return exportsPromise;
}

const isWoff2 = (buf) => {
  const b = new Uint8Array(buf, 0, 4);
  return b[0] === 0x77 && b[1] === 0x4f && b[2] === 0x46 && b[3] === 0x32; // 'wOF2'
};

/**
 * 把字体裁到 text 里出现的字符。
 * @param {ArrayBuffer} fontBuffer 完整字体（ttf/otf）
 * @param {string} text 需要的字符
 * @returns {Promise<ArrayBuffer|null>} 子集字体；不支持时返回 null
 */
export async function subsetFont(fontBuffer, text) {
  if (isWoff2(fontBuffer)) return null;      // woff2 需要 brotli 重打包，交给完整字体路径

  const hb = await loadSubsetter();
  if (!hb) return null;

  const codepoints = [...new Set(text)].map((c) => c.codePointAt(0));
  if (!codepoints.length) return null;

  const heap = () => new Uint8Array(hb.memory.buffer);
  const fontPtr = hb.malloc(fontBuffer.byteLength);
  if (!fontPtr) return null;
  heap().set(new Uint8Array(fontBuffer), fontPtr);

  const blob = hb.hb_blob_create(fontPtr, fontBuffer.byteLength, 2 /* WRITABLE */, 0, 0);
  const face = hb.hb_face_create(blob, 0);
  hb.hb_blob_destroy(blob);

  const input = hb.hb_subset_input_create_or_fail();
  const unicodes = hb.hb_subset_input_unicode_set(input);
  for (const cp of codepoints) hb.hb_set_add(unicodes, cp);

  const subset = hb.hb_subset_or_fail(face, input);
  hb.hb_subset_input_destroy(input);

  let out = null;
  if (subset) {
    const outBlob = hb.hb_face_reference_blob(subset);
    const offset = hb.hb_blob_get_data(outBlob, 0);
    const length = hb.hb_blob_get_length(outBlob);
    if (length > 0) out = heap().slice(offset, offset + length).buffer;
    hb.hb_blob_destroy(outBlob);
    hb.hb_face_destroy(subset);
  }
  hb.hb_face_destroy(face);
  hb.free(fontPtr);

  return out;
}
