import { isDocumentFile, parseDocumentFile } from './docParser';

export { isDocumentFile };

export function isImageFile(file) {
  return Boolean(file && (file.type?.startsWith('image/') || /\.(png|jpe?g|webp|gif|avif|bmp|svg)$/i.test(file.name || '')));
}

export function isVideoFile(file) {
  return Boolean(file && (file.type?.startsWith('video/') || /\.(mp4|mov|webm|mkv|m4v|ogv|avi)$/i.test(file.name || '')));
}

export function mediaKindOf(v) {
  if (v?.media_type === 'image') return 'image';
  if (v?.media_type === 'prompt') return 'prompt';
  return 'video';
}

export function kindBaseHash(kind) {
  if (kind === 'image') return '#/images';
  if (kind === 'prompt') return '#/prompts';
  return '#/videos';
}

export function kindLabel(kind) {
  if (kind === 'image') return '图片';
  if (kind === 'prompt') return '提示词';
  return '视频';
}

// 读取本地视频元信息 + 截取封面帧
export function probeVideo(file) {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const v = document.createElement('video');
    v.preload = 'metadata';
    v.muted = true;
    v.playsInline = true;
    v.src = url;
    let done = false;
    const finish = (res) => {
      if (done) return;
      done = true;
      URL.revokeObjectURL(url);
      resolve({ media_type: 'video', ...res });
    };
    const timer = setTimeout(() => finish({ duration: 0, width: 0, height: 0, thumbBlob: null }), 15000);
    v.onerror = () => {
      clearTimeout(timer);
      finish({ duration: 0, width: 0, height: 0, thumbBlob: null });
    };
    v.onloadedmetadata = () => {
      const d = isFinite(v.duration) ? v.duration : 0;
      v.currentTime = Math.min(Math.max(d * 0.1, 0.1), 3);
    };
    v.onseeked = () => {
      clearTimeout(timer);
      const meta = { duration: isFinite(v.duration) ? v.duration : 0, width: v.videoWidth, height: v.videoHeight };
      try {
        const w = 640;
        const h = v.videoWidth ? Math.round((w * v.videoHeight) / v.videoWidth) : 360;
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        c.getContext('2d').drawImage(v, 0, 0, w, h);
        c.toBlob((b) => finish({ ...meta, thumbBlob: b }), 'image/jpeg', 0.82);
      } catch {
        finish({ ...meta, thumbBlob: null });
      }
    };
  });
}

// 读取本地图片尺寸；大于 1.5MB 的非 GIF/PNG/SVG 大图生成轻量缩略图，其余保留原图清晰度与透明/动图
export function probeImage(file) {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    let done = false;
    const finish = (res) => {
      if (done) return;
      done = true;
      URL.revokeObjectURL(url);
      resolve({ media_type: 'image', duration: 0, ...res });
    };
    const timer = setTimeout(() => finish({ width: 0, height: 0, thumbBlob: null }), 10000);
    img.onerror = () => {
      clearTimeout(timer);
      finish({ width: 0, height: 0, thumbBlob: null });
    };
    img.onload = () => {
      clearTimeout(timer);
      const width = img.naturalWidth || 0;
      const height = img.naturalHeight || 0;
      const keepOriginal =
        file.size <= 1.5 * 1024 * 1024 ||
        /gif|svg|png/i.test(file.type || '') ||
        /\.(gif|svg|png)$/i.test(file.name || '');
      if (keepOriginal || !width) {
        return finish({ width, height, thumbBlob: null });
      }
      try {
        const maxW = 960;
        const scale = width > maxW ? maxW / width : 1;
        const c = document.createElement('canvas');
        c.width = Math.round(width * scale);
        c.height = Math.round(height * scale);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        c.toBlob((b) => finish({ width, height, thumbBlob: b }), 'image/jpeg', 0.84);
      } catch {
        finish({ width, height, thumbBlob: null });
      }
    };
    img.src = url;
  });
}

export async function probeDocument(file) {
  const parsedDoc = await parseDocumentFile(file);
  return {
    media_type: 'prompt',
    duration: 0,
    width: parsedDoc.charCount || null,
    height: parsedDoc.lineCount || null,
    thumbBlob: null,
    parsedDoc,
  };
}

export function probeMedia(file, forcedKind = '') {
  if (forcedKind === 'prompt') return probeDocument(file);
  if (isImageFile(file)) return probeImage(file);
  if (isVideoFile(file)) return probeVideo(file);
  return probeDocument(file);
}

export function fmtDuration(s) {
  if (!s || !isFinite(s)) return '';
  s = Math.round(s);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`;
}

export function fmtSize(b) {
  if (!b) return '-';
  const u = ['B', 'KB', 'MB', 'GB'];
  let i = 0;
  while (b >= 1024 && i < u.length - 1) {
    b /= 1024;
    i++;
  }
  return `${b.toFixed(i ? 1 : 0)} ${u[i]}`;
}

export function timeAgo(iso) {
  const diff = (Date.now() - new Date(iso).getTime()) / 1000;
  if (diff < 60) return '刚刚';
  const units = [
    [60 * 60 * 24 * 365, '年'],
    [60 * 60 * 24 * 30, '个月'],
    [60 * 60 * 24 * 7, '周'],
    [60 * 60 * 24, '天'],
    [60 * 60, '小时'],
    [60, '分钟'],
  ];
  for (const [sec, name] of units) if (diff >= sec) return `${Math.floor(diff / sec)} ${name}前`;
  return '刚刚';
}

export function fmtViews(n = 0, type = 'video') {
  const unit = type === 'image' ? '次浏览' : type === 'prompt' ? '次阅读' : '次观看';
  if (n >= 1e8) return `${(n / 1e8).toFixed(1)}亿${unit}`;
  if (n >= 1e4) return `${(n / 1e4).toFixed(1)}万${unit}`;
  return `${n} ${unit}`;
}

export function extLabel(path = '') {
  const m = /\.([a-z0-9]+)(?:\?|$)/i.exec(path || '');
  return m ? m[1].toUpperCase() : '';
}

const PALETTE = ['#007AFF', '#00C7A3', '#FF9F0A', '#5856D6', '#FF375F', '#32ADE6', '#34C759', '#AF52DE', '#FF6B35', '#0A84FF'];
export function colorOf(str = '') {
  let h = 0;
  for (const ch of str) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return PALETTE[h % PALETTE.length];
}

export const stripExt = (name) => name.replace(/\.[^.]+$/, '');
