import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 4173);
const HOST = process.env.HOST || '127.0.0.1';
const DIST_DIR = path.join(__dirname, 'dist');
const DATA_DIR = path.join(__dirname, 'data');
const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');
const DB_FILE = path.join(DATA_DIR, 'db.json');
const MAX_UPLOAD_MB = Number(process.env.MAX_UPLOAD_MB || 500);
const MAX_VIDEO_BYTES = MAX_UPLOAD_MB * 1024 * 1024;
const MAX_THUMB_BYTES = 10 * 1024 * 1024;

fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.avif': 'image/avif',
  '.bmp': 'image/bmp',
  '.ico': 'image/x-icon',
  '.mp4': 'video/mp4',
  '.m4v': 'video/mp4',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
  '.mkv': 'video/x-matroska',
  '.ogv': 'video/ogg',
  '.avi': 'video/x-msvideo',
};

const VIDEO_EXTS = new Set(['mp4', 'webm', 'mov', 'm4v', 'mkv', 'ogv', 'avi']);
const IMAGE_EXTS = new Set(['jpg', 'jpeg', 'png', 'webp', 'gif', 'avif', 'bmp', 'svg']);
const THUMB_EXTS = new Set(['jpg', 'jpeg', 'png', 'webp']);
const SAFE_MEDIA = /^[a-f0-9-]+\.(mp4|webm|mov|m4v|mkv|ogv|avi|jpg|jpeg|png|webp|gif|avif|bmp|svg)$/i;

function loadDb() {
  if (fs.existsSync(DB_FILE)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
      if (Array.isArray(parsed.categories) && Array.isArray(parsed.videos)) return parsed;
    } catch {}
  }
  const now = Date.now();
  const initial = {
    categories: ['风景', '城市', '人物', '自然', '科技', '动画'].map((name, i) => ({
      id: crypto.randomUUID(),
      name,
      created_at: new Date(now + i).toISOString(),
    })),
    videos: [],
  };
  saveDb(initial);
  return initial;
}

function saveDb(state) {
  const tmp = DB_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(state, null, 2), 'utf8');
  fs.renameSync(tmp, DB_FILE);
}

const db = loadDb();
const sseClients = new Set();
const activeUploads = new Map(); // id -> { filePath, relName, kind, written, maxBytes, createdAt }

// Periodic cleanup of abandoned upload sessions (> 2h)
setInterval(() => {
  const cutoff = Date.now() - 2 * 3600 * 1000;
  for (const [id, u] of activeUploads) {
    if (u.createdAt < cutoff) activeUploads.delete(id);
  }
}, 15 * 60 * 1000).unref();

function broadcast() {
  for (const res of sseClients) {
    try {
      res.write('data: change\n\n');
    } catch {
      sseClients.delete(res);
    }
  }
}

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function readJson(req, maxBytes = 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (c) => {
      total += c.length;
      if (total > maxBytes) {
        reject(new Error('请求体过大'));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => {
      try {
        resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {});
      } catch {
        reject(new Error('无效的 JSON'));
      }
    });
    req.on('error', reject);
  });
}

function mapVideo(v) {
  return {
    ...v,
    video_url: v.video_path ? `/media/${encodeURIComponent(v.video_path)}` : null,
    thumb_url: v.thumb_path ? `/media/${encodeURIComponent(v.thumb_path)}` : null,
  };
}

function safeUnlink(relName) {
  if (!relName || !SAFE_MEDIA.test(relName)) return;
  try {
    fs.unlinkSync(path.join(UPLOAD_DIR, relName));
  } catch {}
}

function serveMedia(req, res, filename) {
  if (!SAFE_MEDIA.test(filename)) return sendJson(res, 404, { error: 'Not found' });
  const filePath = path.join(UPLOAD_DIR, filename);
  let stat;
  try {
    stat = fs.statSync(filePath);
  } catch {
    return sendJson(res, 404, { error: 'File not found' });
  }
  const size = stat.size;
  const ext = path.extname(filename).toLowerCase();
  const type = MIME[ext] || 'application/octet-stream';
  const common = {
    'Content-Type': type,
    'Accept-Ranges': 'bytes',
    'Cache-Control': 'public, max-age=31536000, immutable',
  };

  const range = req.headers.range;
  if (range) {
    const m = /^bytes=(\d*)-(\d*)$/.exec(range.trim());
    if (!m) {
      res.writeHead(416, { 'Content-Range': `bytes */${size}` });
      return res.end();
    }
    let start = m[1] ? parseInt(m[1], 10) : 0;
    let end = m[2] ? parseInt(m[2], 10) : size - 1;
    if (!m[1] && m[2]) {
      start = Math.max(0, size - parseInt(m[2], 10));
      end = size - 1;
    }
    if (start >= size || start > end || start < 0) {
      res.writeHead(416, { 'Content-Range': `bytes */${size}` });
      return res.end();
    }
    end = Math.min(end, size - 1);
    res.writeHead(206, {
      ...common,
      'Content-Range': `bytes ${start}-${end}/${size}`,
      'Content-Length': end - start + 1,
    });
    if (req.method === 'HEAD') return res.end();
    const stream = fs.createReadStream(filePath, { start, end });
    stream.on('error', () => res.destroy());
    return stream.pipe(res);
  }

  res.writeHead(200, { ...common, 'Content-Length': size });
  if (req.method === 'HEAD') return res.end();
  const stream = fs.createReadStream(filePath);
  stream.on('error', () => res.destroy());
  return stream.pipe(res);
}

function serveStatic(req, res, pathname) {
  let rel = decodeURIComponent(pathname).replace(/^\/+/, '');
  if (!rel) rel = 'index.html';
  const target = path.resolve(DIST_DIR, rel);
  const insideDist = target === DIST_DIR || target.startsWith(DIST_DIR + path.sep);
  let filePath = insideDist && fs.existsSync(target) && fs.statSync(target).isFile() ? target : path.join(DIST_DIR, 'index.html');

  if (!fs.existsSync(filePath)) {
    res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
    return res.end('Frontend not built yet. Run vite build.');
  }

  const ext = path.extname(filePath).toLowerCase();
  if (path.basename(filePath) === 'index.html') {
    const inject = `<script>window.__VH_SERVER__=true;window.__VH_MAX_MB__=${MAX_UPLOAD_MB};</script>`;
    const html = fs.readFileSync(filePath, 'utf8').replace('</head>', `${inject}</head>`);
    res.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Length': Buffer.byteLength(html),
      'Cache-Control': 'no-cache',
    });
    return res.end(req.method === 'HEAD' ? undefined : html);
  }

  const stat = fs.statSync(filePath);
  const isAsset = filePath.startsWith(path.join(DIST_DIR, 'assets') + path.sep);
  res.writeHead(200, {
    'Content-Type': MIME[ext] || 'application/octet-stream',
    'Content-Length': stat.size,
    'Cache-Control': isAsset ? 'public, max-age=31536000, immutable' : 'no-cache',
  });
  if (req.method === 'HEAD') return res.end();
  const stream = fs.createReadStream(filePath);
  stream.on('error', () => res.destroy());
  return stream.pipe(res);
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const pathname = url.pathname;
    const method = req.method || 'GET';

    // Media streaming
    if (pathname.startsWith('/media/') && (method === 'GET' || method === 'HEAD')) {
      return serveMedia(req, res, decodeURIComponent(pathname.slice('/media/'.length)));
    }

    // API endpoints
    if (pathname === '/api/health' && method === 'GET') {
      return sendJson(res, 200, { ok: true, mode: 'server', maxUploadMb: MAX_UPLOAD_MB, videos: db.videos.length, categories: db.categories.length });
    }

    if (pathname === '/api/events' && method === 'GET') {
      res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
        'X-Accel-Buffering': 'no',
      });
      res.write(': connected\n\n');
      sseClients.add(res);
      const keepalive = setInterval(() => {
        try {
          res.write(': ping\n\n');
        } catch {
          clearInterval(keepalive);
          sseClients.delete(res);
        }
      }, 25000);
      req.on('close', () => {
        clearInterval(keepalive);
        sseClients.delete(res);
      });
      return;
    }

    // Categories
    if (pathname === '/api/categories' && method === 'GET') {
      const sorted = [...db.categories].sort((a, b) => a.created_at.localeCompare(b.created_at));
      return sendJson(res, 200, sorted);
    }

    if (pathname === '/api/categories' && method === 'POST') {
      const body = await readJson(req);
      const name = String(body.name || '').trim().slice(0, 30);
      const kind = body.kind === 'image' ? 'image' : 'video';
      if (!name) return sendJson(res, 400, { error: '分类名称不能为空' });
      if (db.categories.some((c) => c.name === name && (c.kind || 'video') === kind))
        return sendJson(res, 409, { error: '分类已存在' });
      const cat = { id: crypto.randomUUID(), name, kind, created_at: new Date().toISOString() };
      db.categories.push(cat);
      saveDb(db);
      broadcast();
      return sendJson(res, 201, cat);
    }

    const catMatch = /^\/api\/categories\/([a-f0-9-]+)$/i.exec(pathname);
    if (catMatch) {
      const id = catMatch[1];
      const idx = db.categories.findIndex((c) => c.id === id);
      if (idx === -1) return sendJson(res, 404, { error: '分类不存在' });
      if (method === 'PATCH') {
        const body = await readJson(req);
        const name = String(body.name || '').trim().slice(0, 30);
        if (!name) return sendJson(res, 400, { error: '分类名称不能为空' });
        if (db.categories.some((c) => c.id !== id && c.name === name)) return sendJson(res, 409, { error: '分类已存在' });
        db.categories[idx].name = name;
        saveDb(db);
        broadcast();
        return sendJson(res, 200, db.categories[idx]);
      }
      if (method === 'DELETE') {
        for (const v of db.videos) {
          if (v.category_id === id) v.category_id = null;
        }
        db.categories.splice(idx, 1);
        saveDb(db);
        broadcast();
        return sendJson(res, 200, { ok: true });
      }
    }

    // Chunked Upload
    if (pathname === '/api/upload/init' && method === 'POST') {
      const body = await readJson(req);
      const kind = body.kind === 'thumb' ? 'thumb' : body.kind === 'image' ? 'image' : 'video';
      const fallback = kind === 'thumb' ? 'jpg' : kind === 'image' ? 'png' : 'mp4';
      const rawExt = String(body.ext || fallback).toLowerCase().replace(/[^a-z0-9]/g, '');
      const allowed = kind === 'thumb' ? THUMB_EXTS : kind === 'image' ? IMAGE_EXTS : VIDEO_EXTS;
      const ext = allowed.has(rawExt) ? rawExt : fallback;
      const maxBytes = kind === 'thumb' ? MAX_THUMB_BYTES : MAX_VIDEO_BYTES;
      if (Number(body.size || 0) > maxBytes) {
        return sendJson(res, 413, { error: `文件超过 ${Math.round(maxBytes / 1024 / 1024)}MB 限制` });
      }
      const uploadId = crypto.randomUUID();
      const relName = `${uploadId}.${ext}`;
      const filePath = path.join(UPLOAD_DIR, relName);
      fs.writeFileSync(filePath, Buffer.alloc(0));
      activeUploads.set(uploadId, { filePath, relName, kind, written: 0, maxBytes, createdAt: Date.now() });
      return sendJson(res, 200, { uploadId, path: relName });
    }

    if (pathname === '/api/upload/chunk' && method === 'POST') {
      const uploadId = url.searchParams.get('id') || '';
      const session = activeUploads.get(uploadId);
      if (!session) return sendJson(res, 404, { error: '上传会话已失效，请重试' });
      const ws = fs.createWriteStream(session.filePath, { flags: 'a' });
      let failed = false;
      await new Promise((resolve, reject) => {
        req.on('data', (chunk) => {
          session.written += chunk.length;
          if (session.written > session.maxBytes) {
            failed = true;
            ws.destroy();
            req.destroy();
            safeUnlink(session.relName);
            activeUploads.delete(uploadId);
            reject(new Error(`文件超过 ${Math.round(session.maxBytes / 1024 / 1024)}MB 限制`));
            return;
          }
          if (!ws.write(chunk)) req.pause();
        });
        ws.on('drain', () => req.resume());
        req.on('end', () => {
          if (!failed) ws.end();
        });
        ws.on('finish', resolve);
        ws.on('error', reject);
        req.on('error', reject);
      });
      return sendJson(res, 200, { ok: true, written: session.written });
    }

    // Videos
    if (pathname === '/api/videos' && method === 'GET') {
      const sorted = [...db.videos].sort((a, b) => b.created_at.localeCompare(a.created_at)).map(mapVideo);
      return sendJson(res, 200, sorted);
    }

    if (pathname === '/api/videos' && method === 'POST') {
      const body = await readJson(req);
      const videoPath = String(body.video_path || '');
      const thumbPath = body.thumb_path ? String(body.thumb_path) : null;
      if (!SAFE_MEDIA.test(videoPath) || !fs.existsSync(path.join(UPLOAD_DIR, videoPath))) {
        return sendJson(res, 400, { error: '视频文件不存在' });
      }
      if (thumbPath && !SAFE_MEDIA.test(thumbPath)) {
        return sendJson(res, 400, { error: '缩略图路径无效' });
      }
      const stat = fs.statSync(path.join(UPLOAD_DIR, videoPath));
      const catId = body.category_id && db.categories.some((c) => c.id === body.category_id) ? body.category_id : null;
      const tags = Array.isArray(body.tags)
        ? [...new Set(body.tags.map((t) => String(t || '').trim().slice(0, 24)).filter(Boolean))].slice(0, 14)
        : [];
      const row = {
        id: crypto.randomUUID(),
        title: String(body.title || '未命名素材').trim().slice(0, 120) || '未命名素材',
        description: String(body.description || '').trim().slice(0, 2000),
        category_id: catId,
        media_type: body.media_type === 'image' ? 'image' : 'video',
        tags,
        video_path: videoPath,
        thumb_path: thumbPath && fs.existsSync(path.join(UPLOAD_DIR, thumbPath)) ? thumbPath : null,
        duration: Number(body.duration || 0) || 0,
        width: body.width ? Number(body.width) : null,
        height: body.height ? Number(body.height) : null,
        size: stat.size,
        views: 0,
        created_at: new Date().toISOString(),
      };
      activeUploads.delete(videoPath.split('.')[0]);
      if (thumbPath) activeUploads.delete(thumbPath.split('.')[0]);
      db.videos.push(row);
      saveDb(db);
      broadcast();
      return sendJson(res, 201, mapVideo(row));
    }

    const vidViewMatch = /^\/api\/videos\/([a-f0-9-]+)\/view$/i.exec(pathname);
    if (vidViewMatch && method === 'POST') {
      const v = db.videos.find((x) => x.id === vidViewMatch[1]);
      if (!v) return sendJson(res, 404, { error: '视频不存在' });
      v.views = (v.views || 0) + 1;
      saveDb(db);
      broadcast();
      return sendJson(res, 200, { views: v.views });
    }

    const vidMatch = /^\/api\/videos\/([a-f0-9-]+)$/i.exec(pathname);
    if (vidMatch) {
      const id = vidMatch[1];
      const idx = db.videos.findIndex((x) => x.id === id);
      if (idx === -1) return sendJson(res, 404, { error: '视频不存在' });
      if (method === 'PATCH') {
        const body = await readJson(req);
        const v = db.videos[idx];
        if (body.title !== undefined) v.title = String(body.title).trim().slice(0, 120) || v.title;
        if (body.description !== undefined) v.description = String(body.description).trim().slice(0, 2000);
        if (body.category_id !== undefined) {
          v.category_id = body.category_id && db.categories.some((c) => c.id === body.category_id) ? body.category_id : null;
        }
        if (body.tags !== undefined && Array.isArray(body.tags)) {
          v.tags = [...new Set(body.tags.map((t) => String(t || '').trim().slice(0, 24)).filter(Boolean))].slice(0, 14);
        }
        saveDb(db);
        broadcast();
        return sendJson(res, 200, mapVideo(v));
      }
      if (method === 'DELETE') {
        const [removed] = db.videos.splice(idx, 1);
        saveDb(db);
        safeUnlink(removed.video_path);
        safeUnlink(removed.thumb_path);
        broadcast();
        return sendJson(res, 200, { ok: true });
      }
    }

    if (pathname.startsWith('/api/')) {
      return sendJson(res, 404, { error: 'API not found' });
    }

    // Static frontend
    if (method === 'GET' || method === 'HEAD') {
      return serveStatic(req, res, pathname);
    }

    res.writeHead(405);
    res.end();
  } catch (err) {
    console.error('[server error]', err);
    if (!res.headersSent) sendJson(res, 500, { error: err.message || '服务器错误' });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`Video Hub server listening at http://${HOST}:${PORT}`);
  console.log(`Data directory: ${DATA_DIR}`);
});
