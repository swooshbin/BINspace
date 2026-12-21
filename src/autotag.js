// 浏览器端自动识别关键词：按需从 CDN 加载 transformers.js + CLIP 视觉模型（首次约 90MB，之后走浏览器缓存）。
import { prepareEmbeds, scoreImage, normalize } from './autotag-core.js';

const TRANSFORMERS_CDN = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2/dist/transformers.min.js';
const MIRRORS = ['https://huggingface.co/', 'https://hf-mirror.com/'];
const PREF_KEY = 'vh-autotag';

export const autoTagEnabled = () => localStorage.getItem(PREF_KEY) !== '0';
export const setAutoTagEnabled = (on) => localStorage.setItem(PREF_KEY, on ? '1' : '0');

let enginePromise = null;
const listeners = new Set();
let status = { state: 'idle', progress: 0, error: '' }; // idle | loading | ready | error
const setStatus = (s) => {
  status = { ...status, ...s };
  listeners.forEach((f) => f(status));
};
export const getAutoTagStatus = () => status;
export function onAutoTagStatus(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

async function loadEngine() {
  setStatus({ state: 'loading', progress: 0, error: '' });
  const [tf, embJson] = await Promise.all([
    import(/* @vite-ignore */ TRANSFORMERS_CDN),
    import('./clip-text-embeds.json').then((m) => m.default || m),
  ]);
  const { AutoProcessor, CLIPVisionModelWithProjection, RawImage, env } = tf;
  env.allowLocalModels = false;
  const files = {};
  const progress_callback = (p) => {
    if (p.status === 'progress' && p.total) {
      files[p.file] = [p.loaded, p.total];
      const [l, t] = Object.values(files).reduce((a, [x, y]) => [a[0] + x, a[1] + y], [0, 0]);
      setStatus({ progress: t ? Math.min(0.99, l / t) : 0 });
    }
  };
  let lastErr;
  for (const host of MIRRORS) {
    try {
      env.remoteHost = host;
      const opts = { progress_callback };
      const processor = await AutoProcessor.from_pretrained(embJson.model, opts);
      const model = await CLIPVisionModelWithProjection.from_pretrained(embJson.model, { ...opts, dtype: 'q8' });
      setStatus({ state: 'ready', progress: 1, error: '' });
      return { processor, model, RawImage, embeds: prepareEmbeds(embJson) };
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr;
}

function engine() {
  if (!enginePromise) {
    enginePromise = loadEngine().catch((e) => {
      enginePromise = null;
      setStatus({ state: 'error', error: e?.message || String(e) });
      throw e;
    });
  }
  return enginePromise;
}

// 兼容 SVG 或浏览器特殊图片格式：转绘到 Canvas 生成标准位图 Blob
function rasterizeToBlob(src) {
  return new Promise((resolve, reject) => {
    const isBlob = src instanceof Blob;
    const url = isBlob ? URL.createObjectURL(src) : src;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const w = Math.min(img.naturalWidth || 512, 512);
        const h = Math.round(((img.naturalHeight || w) / (img.naturalWidth || 1)) * w) || 512;
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        c.toBlob(
          (b) => {
            if (isBlob) URL.revokeObjectURL(url);
            b ? resolve(b) : reject(new Error('无法解码图片'));
          },
          'image/jpeg',
          0.9
        );
      } catch (err) {
        if (isBlob) URL.revokeObjectURL(url);
        reject(err);
      }
    };
    img.onerror = () => {
      if (isBlob) URL.revokeObjectURL(url);
      reject(new Error('图片加载失败'));
    };
    img.src = url;
  });
}

async function toRawImage(RawImage, src) {
  if (src instanceof Blob) {
    try {
      return await RawImage.fromBlob(src);
    } catch {
      const b = await rasterizeToBlob(src);
      return RawImage.fromBlob(b);
    }
  }
  try {
    return await RawImage.fromURL(src);
  } catch {
    const b = await rasterizeToBlob(src);
    return RawImage.fromBlob(b);
  }
}

/**
 * 识别一张图片 / 视频封面，返回 { tags: string[], category: {name,p}|null }
 * @param {Blob|string|Array<Blob|string>} src  图片 Blob 或 URL（可传多帧，向量取平均）
 * @param {'video'|'image'} kind
 * @param {string[]} categoryNames 当前大类下存在的分类名
 */
export async function autoTag(src, kind = 'image', categoryNames = []) {
  const { processor, model, RawImage, embeds } = await engine();
  const srcs = Array.isArray(src) ? src : [src];
  let acc = null;
  for (const s of srcs) {
    const img = await toRawImage(RawImage, s);
    const inputs = await processor(img);
    const { image_embeds } = await model(inputs);
    const v = normalize(image_embeds.data);
    acc = acc ? acc.map((x, i) => x + v[i]) : Float32Array.from(v);
  }
  return scoreImage(normalize(acc), embeds, kind, categoryNames);
}

// 规范化用户输入的关键词：支持逗号 / 空格 / 顿号 / # 分隔，去重，最多 12 个
export function parseTags(input) {
  const list = Array.isArray(input) ? input : String(input || '').split(/[,，、;；\s#]+/);
  return [...new Set(list.map((t) => String(t).trim()).filter(Boolean))].slice(0, 12);
}
