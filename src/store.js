// 数据层：优先使用 Supabase 云端（全员共享 + 实时同步），其次内置共享服务，最后本地 IndexedDB。
import { createClient } from '@supabase/supabase-js';
import { cacheParsedDoc } from './docParser';

const SB_URL = (import.meta.env.VITE_SUPABASE_URL || '').replace(/\/$/, '');
const SB_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY || '';
const BUCKET = 'videos';

const isSupabase = Boolean(SB_URL && SB_KEY);
const isServer = Boolean(typeof window !== 'undefined' && window.__VH_SERVER__);
export const isCloud = isSupabase || isServer;
export const MAX_UPLOAD_MB = Number(
  import.meta.env.VITE_MAX_UPLOAD_MB ||
    (isServer ? window.__VH_MAX_MB__ || 500 : isSupabase ? 50 : 2048)
);

const uid = () =>
  (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));

const extOf = (name = '', fallback = 'mp4') => {
  const m = /\.([a-z0-9]+)$/i.exec(name);
  return m ? m[1].toLowerCase() : fallback;
};

const FAV_MARKER = '__fav__';
const DRAFT_MARKER = '__draft__';
const RESERVED_TAGS = new Set([FAV_MARKER, DRAFT_MARKER]);
const FAV_TIME_KEY = 'vh-fav-times-v1';

function readFavTimes() {
  try {
    return JSON.parse(localStorage.getItem(FAV_TIME_KEY) || '{}') || {};
  } catch {
    return {};
  }
}
function writeFavTime(id, iso) {
  try {
    const map = readFavTimes();
    if (iso) map[id] = iso;
    else delete map[id];
    localStorage.setItem(FAV_TIME_KEY, JSON.stringify(map));
  } catch {}
}

const normTags = (t) =>
  Array.isArray(t)
    ? [...new Set(t.map((x) => String(x || '').trim()).filter((x) => x && !RESERVED_TAGS.has(x)))].slice(0, 12)
    : [];

const encodeTags = (tags, { is_favorite = false, is_draft = false } = {}) => {
  const out = [...normTags(tags)];
  if (is_favorite) out.push(FAV_MARKER);
  if (is_draft) out.push(DRAFT_MARKER);
  return out;
};

const extractMeta = (v) => {
  const raw = Array.isArray(v.tags) ? v.tags : [];
  const is_draft = Boolean(v.is_draft) || raw.includes(DRAFT_MARKER);
  const is_favorite = !is_draft && (Boolean(v.is_favorite) || Boolean(v.favorited_at) || raw.includes(FAV_MARKER));
  const localTs = readFavTimes()[v.id] || null;
  const favorited_at = is_favorite ? localTs || v.favorited_at || v.created_at || new Date().toISOString() : null;
  return { tags: normTags(raw), is_favorite, favorited_at, is_draft };
};

/* ----------------------------- Cloud (Supabase) ----------------------------- */
function createCloudStore() {
  const sb = createClient(SB_URL, SB_KEY, { realtime: { params: { eventsPerSecond: 5 } } });
  const publicUrl = (path) => (path ? `${SB_URL}/storage/v1/object/public/${BUCKET}/${encodeURI(path)}` : null);

  const mapItem = (v) => {
    const p = String(v.video_path || '');
    const media_type =
      v.media_type || (p.startsWith('img/') ? 'image' : p.startsWith('doc/') ? 'prompt' : 'video');
    const video_url = publicUrl(v.video_path);
    const thumb_url = publicUrl(v.thumb_path) || (media_type === 'image' ? video_url : null);
    return { ...v, media_type, ...extractMeta(v), video_url, thumb_url };
  };

  function xhrUpload(path, blob, contentType, onProgress) {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', `${SB_URL}/storage/v1/object/${BUCKET}/${encodeURI(path)}`);
      xhr.setRequestHeader('apikey', SB_KEY);
      if (SB_KEY.split('.').length === 3) {
        xhr.setRequestHeader('Authorization', `Bearer ${SB_KEY}`);
      }
      xhr.setRequestHeader('Content-Type', contentType || 'application/octet-stream');
      xhr.setRequestHeader('x-upsert', 'false');
      xhr.setRequestHeader('cache-control', 'max-age=31536000');
      xhr.upload.onprogress = (e) => e.lengthComputable && onProgress?.(e.loaded / e.total);
      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) return resolve();
        let msg = `上传失败 (${xhr.status})`;
        try {
          const j = JSON.parse(xhr.responseText);
          msg = j.message || j.error || msg;
          if (/exceeded|too large|payload/i.test(msg)) msg = `文件超过云存储单文件大小限制：${msg}`;
        } catch {}
        reject(new Error(msg));
      };
      xhr.timeout = 120000;
      xhr.ontimeout = () => reject(new Error('上传超时，请检查网络后重试'));
      xhr.onerror = () => reject(new Error('网络错误，上传失败'));
      xhr.send(blob);
    });
  }

  const check = ({ data, error }) => {
    if (error) throw new Error(error.message);
    return data;
  };

  return {
    async listCategories() {
      const rows = check(await sb.from('categories').select('*').order('created_at', { ascending: true }));
      return rows.map((c) => ({ ...c, kind: c.kind || 'video' }));
    },
    async listVideos() {
      const rows = check(await sb.from('videos').select('*').order('created_at', { ascending: false }));
      return rows.map(mapItem);
    },
    async addCategory(name, kind = 'video') {
      const row = check(await sb.from('categories').insert({ name, kind }).select().single());
      return { ...row, kind: row.kind || kind };
    },
    async renameCategory(id, name) {
      check(await sb.from('categories').update({ name }).eq('id', id));
    },
    async deleteCategory(id) {
      check(await sb.from('videos').update({ category_id: null }).eq('category_id', id));
      check(await sb.from('categories').delete().eq('id', id));
    },
    async uploadVideo(meta, onProgress) {
      const { file, thumbBlob, parsedDoc, media_type = 'video', is_draft = false, ...rest } = meta;
      const isImg = media_type === 'image';
      const isDoc = media_type === 'prompt';
      const id = uid();
      const ext = extOf(file.name, isImg ? 'png' : isDoc ? 'txt' : 'mp4');
      const prefix = isImg ? 'img' : isDoc ? 'doc' : 'v';
      const mediaPath = `${prefix}/${id}.${ext}`;
      const thumbPath = thumbBlob ? `t/${id}.jpg` : null;
      const contentType = isDoc
        ? ext === 'pdf'
          ? 'application/pdf'
          : ['docx', 'docm', 'dotx', 'doc', 'wps', 'odt', 'xlsx', 'pptx', 'epub', 'pages'].includes(ext)
          ? 'application/octet-stream'
          : 'text/plain; charset=utf-8'
        : file.type || (isImg ? 'image/png' : 'video/mp4');
      await xhrUpload(mediaPath, file, contentType, (p) => onProgress?.(p * 0.96));
      if (thumbBlob) {
        try {
          await xhrUpload(thumbPath, thumbBlob, 'image/jpeg');
        } catch {}
      }
      if (isDoc && parsedDoc) {
        cacheParsedDoc(publicUrl(mediaPath), parsedDoc);
      }
      onProgress?.(1);
      const row = check(
        await sb
          .from('videos')
          .insert({
            ...rest,
            tags: encodeTags(rest.tags, { is_draft }),
            id,
            media_type: isImg ? 'image' : isDoc ? 'prompt' : 'video',
            video_path: mediaPath,
            thumb_path: thumbPath,
            size: file.size,
          })
          .select()
          .single()
      );
      return mapItem(row);
    },
    async updateVideo(id, patch, flags = {}) {
      const opts = typeof flags === 'boolean' ? { is_favorite: flags } : flags;
      const next = { ...patch };
      delete next.is_draft;
      delete next.is_favorite;
      if (patch.tags !== undefined || patch.is_draft !== undefined || patch.is_favorite !== undefined) {
        const is_favorite = patch.is_favorite !== undefined ? Boolean(patch.is_favorite) : Boolean(opts.is_favorite);
        const is_draft = patch.is_draft !== undefined ? Boolean(patch.is_draft) : Boolean(opts.is_draft);
        next.tags = encodeTags(patch.tags !== undefined ? patch.tags : opts.tags || [], { is_favorite, is_draft });
      }
      check(await sb.from('videos').update(next).eq('id', id));
    },
    async toggleFavorite(v, nextFav) {
      const ts = nextFav ? new Date().toISOString() : null;
      writeFavTime(v.id, ts);
      const dbTags = encodeTags(v.tags, { is_favorite: nextFav, is_draft: Boolean(v.is_draft) });
      check(await sb.from('videos').update({ tags: dbTags }).eq('id', v.id));
      return ts;
    },
    async approveDraft(v) {
      const dbTags = encodeTags(v.tags, { is_favorite: Boolean(v.is_favorite), is_draft: false });
      check(await sb.from('videos').update({ tags: dbTags }).eq('id', v.id));
    },
    async deleteVideo(v) {
      check(await sb.from('videos').delete().eq('id', v.id));
      const paths = [v.video_path, v.thumb_path].filter(Boolean);
      if (paths.length) await sb.storage.from(BUCKET).remove(paths);
    },
    async incrementViews(id) {
      await sb.rpc('increment_views', { vid: id });
    },
    subscribe(onChange) {
      const ch = sb
        .channel('video-hub-db')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'videos' }, onChange)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'categories' }, onChange)
        .subscribe();
      const poll = setInterval(() => {
        if (document.visibilityState === 'visible') onChange();
      }, 15000);
      return () => {
        clearInterval(poll);
        sb.removeChannel(ch);
      };
    },
  };
}

/* ---------------------- Shared Server (Self-hosted API) ---------------------- */
function createServerStore() {
  const CHUNK_SIZE = 8 * 1024 * 1024;

  async function api(url, opts = {}) {
    const res = await fetch(url, {
      ...opts,
      headers: {
        ...(opts.body && typeof opts.body === 'string' ? { 'Content-Type': 'application/json' } : {}),
        ...(opts.headers || {}),
      },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `请求失败 (${res.status})`);
    return data;
  }

  function postChunk(uploadId, blob, onChunkProgress) {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', `/api/upload/chunk?id=${encodeURIComponent(uploadId)}`);
      xhr.setRequestHeader('Content-Type', 'application/octet-stream');
      xhr.upload.onprogress = (e) => e.lengthComputable && onChunkProgress?.(e.loaded);
      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) return resolve();
        let msg = `上传失败 (${xhr.status})`;
        try {
          msg = JSON.parse(xhr.responseText).error || msg;
        } catch {}
        reject(new Error(msg));
      };
      xhr.timeout = 120000;
      xhr.ontimeout = () => reject(new Error('上传超时，请检查网络后重试'));
      xhr.onerror = () => reject(new Error('网络错误，上传失败'));
      xhr.send(blob);
    });
  }

  async function uploadBlob(blob, kind, ext, onProgress) {
    const { uploadId, path } = await api('/api/upload/init', {
      method: 'POST',
      body: JSON.stringify({ kind, ext, size: blob.size }),
    });
    const total = Math.max(blob.size, 1);
    let offset = 0;
    while (offset < blob.size) {
      const slice = blob.slice(offset, offset + CHUNK_SIZE);
      const base = offset;
      await postChunk(uploadId, slice, (loaded) => onProgress?.(Math.min(1, (base + loaded) / total)));
      offset += slice.size;
      onProgress?.(Math.min(1, offset / total));
    }
    return path;
  }

  return {
    async listCategories() {
      const rows = await api('/api/categories');
      return rows.map((c) => ({ ...c, kind: c.kind || 'video' }));
    },
    async listVideos() {
      const rows = await api('/api/videos');
      return rows.map((v) => ({
        ...v,
        media_type: v.media_type || 'video',
        ...extractMeta(v),
        thumb_url: v.thumb_url || (v.media_type === 'image' ? v.video_url : null),
      }));
    },
    addCategory: (name, kind = 'video') =>
      api('/api/categories', { method: 'POST', body: JSON.stringify({ name, kind }) }),
    renameCategory: (id, name) => api(`/api/categories/${id}`, { method: 'PATCH', body: JSON.stringify({ name }) }),
    deleteCategory: (id) => api(`/api/categories/${id}`, { method: 'DELETE' }),
    async uploadVideo(meta, onProgress) {
      const { file, thumbBlob, parsedDoc, media_type = 'video', is_draft = false, ...rest } = meta;
      const isImg = media_type === 'image';
      const isDoc = media_type === 'prompt';
      const videoPath = await uploadBlob(
        file,
        isImg ? 'image' : isDoc ? 'prompt' : 'video',
        extOf(file.name, isImg ? 'png' : isDoc ? 'txt' : 'mp4'),
        (p) => onProgress?.(p * 0.96)
      );
      let thumbPath = null;
      if (thumbBlob) {
        try {
          thumbPath = await uploadBlob(thumbBlob, 'thumb', 'jpg');
        } catch {}
      }
      onProgress?.(1);
      return api('/api/videos', {
        method: 'POST',
        body: JSON.stringify({
          ...rest,
          tags: encodeTags(rest.tags, { is_draft }),
          media_type: isImg ? 'image' : isDoc ? 'prompt' : 'video',
          video_path: videoPath,
          thumb_path: thumbPath,
        }),
      });
    },
    updateVideo: (id, patch, flags = {}) => {
      const opts = typeof flags === 'boolean' ? { is_favorite: flags } : flags;
      const next = { ...patch };
      delete next.is_draft;
      delete next.is_favorite;
      if (patch.tags !== undefined || patch.is_draft !== undefined || patch.is_favorite !== undefined) {
        const is_favorite = patch.is_favorite !== undefined ? Boolean(patch.is_favorite) : Boolean(opts.is_favorite);
        const is_draft = patch.is_draft !== undefined ? Boolean(patch.is_draft) : Boolean(opts.is_draft);
        next.tags = encodeTags(patch.tags !== undefined ? patch.tags : opts.tags || [], { is_favorite, is_draft });
      }
      return api(`/api/videos/${id}`, { method: 'PATCH', body: JSON.stringify(next) });
    },
    async toggleFavorite(v, nextFav) {
      const ts = nextFav ? new Date().toISOString() : null;
      writeFavTime(v.id, ts);
      const dbTags = encodeTags(v.tags, { is_favorite: nextFav, is_draft: Boolean(v.is_draft) });
      await api(`/api/videos/${v.id}`, { method: 'PATCH', body: JSON.stringify({ tags: dbTags }) });
      return ts;
    },
    async approveDraft(v) {
      const dbTags = encodeTags(v.tags, { is_favorite: Boolean(v.is_favorite), is_draft: false });
      await api(`/api/videos/${v.id}`, { method: 'PATCH', body: JSON.stringify({ tags: dbTags }) });
    },
    deleteVideo: (v) => api(`/api/videos/${v.id}`, { method: 'DELETE' }),
    incrementViews: (id) => api(`/api/videos/${id}/view`, { method: 'POST' }),
    subscribe(onChange) {
      if (typeof EventSource === 'undefined') return () => {};
      const es = new EventSource('/api/events');
      es.onmessage = () => onChange();
      return () => es.close();
    },
  };
}

/* ------------------------- Local (IndexedDB fallback) ------------------------ */
function createLocalStore() {
  const DB = 'video-hub';
  let dbp;
  const db = () =>
    (dbp ||= new Promise((res, rej) => {
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => {
        const d = r.result;
        d.createObjectStore('categories', { keyPath: 'id' });
        d.createObjectStore('videos', { keyPath: 'id' });
        d.createObjectStore('blobs');
      };
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    }));
  const tx = async (store, mode, fn) => {
    const d = await db();
    return new Promise((res, rej) => {
      const t = d.transaction(store, mode);
      const s = t.objectStore(store);
      const req = fn(s);
      t.oncomplete = () => res(req?.result);
      t.onerror = () => rej(t.error);
    });
  };
  const all = (store) => tx(store, 'readonly', (s) => s.getAll());
  const put = (store, val, key) => tx(store, 'readwrite', (s) => s.put(val, key));
  const del = (store, key) => tx(store, 'readwrite', (s) => s.delete(key));
  const get = (store, key) => tx(store, 'readonly', (s) => s.get(key));

  const bc = 'BroadcastChannel' in window ? new BroadcastChannel('video-hub') : null;
  const listeners = new Set();
  const notify = () => {
    bc?.postMessage('change');
    listeners.forEach((f) => f());
  };
  if (bc) bc.onmessage = () => listeners.forEach((f) => f());

  const urlCache = new Map();
  const blobUrl = async (key) => {
    if (!key) return null;
    if (urlCache.has(key)) return urlCache.get(key);
    const b = await get('blobs', key);
    if (!b) return null;
    const u = URL.createObjectURL(b);
    urlCache.set(key, u);
    return u;
  };

  let seeded = false;
  return {
    async listCategories() {
      let cats = await all('categories');
      if (!seeded) {
        seeded = true;
        if (!cats.some((c) => (c.kind || 'video') === 'video') && !localStorage.getItem('vh-seeded')) {
          localStorage.setItem('vh-seeded', '1');
          const names = ['风景', '城市', '人物', '自然', '科技', '动画'];
          for (let i = 0; i < names.length; i++)
            await put('categories', { id: uid(), name: names[i], kind: 'video', created_at: new Date(Date.now() + i).toISOString() });
        }
        if (!cats.some((c) => c.kind === 'image') && !localStorage.getItem('vh-seeded-img')) {
          localStorage.setItem('vh-seeded-img', '1');
          const names = ['摄影', '设计', '壁纸', '插画', '素材'];
          for (let i = 0; i < names.length; i++)
            await put('categories', { id: uid(), name: names[i], kind: 'image', created_at: new Date(Date.now() + 100 + i).toISOString() });
        }
        if (!cats.some((c) => c.kind === 'prompt') && !localStorage.getItem('vh-seeded-prompt')) {
          localStorage.setItem('vh-seeded-prompt', '1');
          const names = ['视觉生图', '视频分镜', '品牌创意', '系统提示词'];
          for (let i = 0; i < names.length; i++)
            await put('categories', { id: uid(), name: names[i], kind: 'prompt', created_at: new Date(Date.now() + 200 + i).toISOString() });
        }
        cats = await all('categories');
      }
      return cats
        .map((c) => ({ ...c, kind: c.kind || 'video' }))
        .sort((a, b) => a.created_at.localeCompare(b.created_at));
    },
    async listVideos() {
      const vids = await all('videos');
      const out = await Promise.all(
        vids.map(async (v) => {
          const media_type = v.media_type || 'video';
          const video_url = await blobUrl(v.video_path);
          const thumb_url = (await blobUrl(v.thumb_path)) || (media_type === 'image' ? video_url : null);
          return { ...v, media_type, ...extractMeta(v), video_url, thumb_url };
        })
      );
      return out.sort((a, b) => b.created_at.localeCompare(a.created_at));
    },
    async addCategory(name, kind = 'video') {
      const cats = await all('categories');
      if (cats.some((c) => c.name === name && (c.kind || 'video') === kind)) throw new Error('分类已存在');
      const c = { id: uid(), name, kind, created_at: new Date().toISOString() };
      await put('categories', c);
      notify();
      return c;
    },
    async renameCategory(id, name) {
      const c = await get('categories', id);
      await put('categories', { ...c, name });
      notify();
    },
    async deleteCategory(id) {
      for (const v of await all('videos')) if (v.category_id === id) await put('videos', { ...v, category_id: null });
      await del('categories', id);
      notify();
    },
    async uploadVideo(meta, onProgress) {
      const { file, thumbBlob, parsedDoc, media_type = 'video', is_draft = false, ...rest } = meta;
      const id = uid();
      onProgress?.(0.3);
      const prefix = media_type === 'image' ? 'img' : media_type === 'prompt' ? 'doc' : 'v';
      await put('blobs', file, `${prefix}/${id}`);
      if (thumbBlob) await put('blobs', thumbBlob, `t/${id}`);
      const row = {
        ...rest,
        tags: encodeTags(rest.tags, { is_draft }),
        id,
        media_type,
        video_path: `${prefix}/${id}`,
        thumb_path: thumbBlob ? `t/${id}` : null,
        size: file.size,
        views: 0,
        created_at: new Date().toISOString(),
      };
      await put('videos', row);
      onProgress?.(1);
      notify();
      return row;
    },
    async updateVideo(id, patch, flags = {}) {
      const opts = typeof flags === 'boolean' ? { is_favorite: flags } : flags;
      const v = await get('videos', id);
      const curMeta = extractMeta(v || {});
      const next = { ...patch };
      delete next.is_draft;
      delete next.is_favorite;
      if (patch.tags !== undefined || patch.is_draft !== undefined || patch.is_favorite !== undefined) {
        const is_favorite = patch.is_favorite !== undefined ? Boolean(patch.is_favorite) : Boolean(opts.is_favorite ?? curMeta.is_favorite);
        const is_draft = patch.is_draft !== undefined ? Boolean(patch.is_draft) : Boolean(opts.is_draft ?? curMeta.is_draft);
        next.tags = encodeTags(patch.tags !== undefined ? patch.tags : opts.tags || curMeta.tags, { is_favorite, is_draft });
      }
      await put('videos', { ...v, ...next });
      notify();
    },
    async toggleFavorite(v, nextFav) {
      const ts = nextFav ? new Date().toISOString() : null;
      writeFavTime(v.id, ts);
      const cur = await get('videos', v.id);
      if (cur) {
        const curMeta = extractMeta(cur);
        await put('videos', { ...cur, tags: encodeTags(curMeta.tags, { is_favorite: nextFav, is_draft: curMeta.is_draft }) });
        notify();
      }
      return ts;
    },
    async approveDraft(v) {
      const cur = await get('videos', v.id);
      if (cur) {
        const curMeta = extractMeta(cur);
        await put('videos', { ...cur, tags: encodeTags(curMeta.tags, { is_favorite: curMeta.is_favorite, is_draft: false }) });
        notify();
      }
    },
    async deleteVideo(v) {
      await del('videos', v.id);
      await del('blobs', v.video_path);
      if (v.thumb_path) await del('blobs', v.thumb_path);
      notify();
    },
    async incrementViews(id) {
      const v = await get('videos', id);
      if (v) await put('videos', { ...v, views: (v.views || 0) + 1 });
      notify();
    },
    subscribe(onChange) {
      listeners.add(onChange);
      return () => listeners.delete(onChange);
    },
  };
}

export const store = isSupabase ? createCloudStore() : isServer ? createServerStore() : createLocalStore();
