import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { store, isCloud } from './store';
import { isImageFile, isVideoFile } from './utils';
import Header from './components/Header';
import Sidebar from './components/Sidebar';
import BrandHome from './components/BrandHome';
import HomePage from './components/HomePage';
import FavoritesPage from './components/FavoritesPage';
import WatchPage from './components/WatchPage';
import UploadModal from './components/UploadModal';
import EditModal from './components/EditModal';
import SplashLoader from './components/SplashLoader';
import { useToast } from './components/Toast';

function parseHash(h) {
  const raw = (h || '').replace(/^#\/?/, '');
  const [pathPart, qs = ''] = raw.split('?');
  const tagParam = new URLSearchParams(qs).get('tag') || '';
  const tags = tagParam
    ? [...new Set(tagParam.split(',').map((t) => t.trim()).filter(Boolean))]
    : [];
  if (!pathPart) return { page: 'brand', tags };
  const p = pathPart.split('/').map((s) => {
    try {
      return decodeURIComponent(s);
    } catch {
      return s;
    }
  });
  if ((p[0] === 'watch' || p[0] === 'view') && p[1]) return { page: 'watch', id: p[1], tags: [] };
  if (p[0] === 'favorites') {
    const filter = p[1] === 'image' || p[1] === 'video' ? p[1] : 'all';
    return { page: 'favorites', filter, tags };
  }
  if (p[0] === 'videos') return { page: 'browse', kind: 'video', cat: p[1] || 'all', tags };
  if (p[0] === 'images') return { page: 'browse', kind: 'image', cat: p[1] || 'all', tags };
  if (p[0] === 'c' && p[1]) return { page: 'legacyCat', cat: p[1], tags };
  return { page: 'brand', tags };
}

function useRoute() {
  const [hash, setHash] = useState(location.hash);
  useEffect(() => {
    const f = () => setHash(location.hash);
    window.addEventListener('hashchange', f);
    return () => window.removeEventListener('hashchange', f);
  }, []);
  return useMemo(() => parseHash(hash), [hash]);
}

function useWide() {
  const [wide, setWide] = useState(() => window.innerWidth >= 1080);
  useEffect(() => {
    const f = () => setWide(window.innerWidth >= 1080);
    window.addEventListener('resize', f);
    return () => window.removeEventListener('resize', f);
  }, []);
  return wide;
}

export default function App() {
  const toast = useToast();
  const route = useRoute();
  const wide = useWide();
  const [categories, setCategories] = useState([]);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [q, setQ] = useState('');
  const [railFull, setRailFull] = useState(true);
  const [drawer, setDrawer] = useState(false);
  const [upload, setUpload] = useState(null); // { files: File[], kind: 'video' | 'image' }
  const [editing, setEditing] = useState(null);
  const [dragging, setDragging] = useState(false);
  const [theme, setTheme] = useState(() => localStorage.getItem('vh-theme-v3') || 'dark');
  const [lastBrowse, setLastBrowse] = useState('#/videos');

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('vh-theme-v3', theme);
  }, [theme]);

  const refresh = useCallback(async () => {
    try {
      const [c, v] = await Promise.all([store.listCategories(), store.listVideos()]);
      setCategories(c);
      setItems(v);
      setLoadError('');
    } catch (e) {
      setLoadError(e.message || String(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
    let t;
    const debounced = () => {
      clearTimeout(t);
      t = setTimeout(refresh, 250);
    };
    const unsub = store.subscribe(debounced);
    const onVisible = () => {
      if (document.visibilityState === 'visible') refresh();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearTimeout(t);
      unsub();
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [refresh]);

  // 解析兼容路由（旧 #/c/:id）
  const resolvedRoute = useMemo(() => {
    if (route.page === 'legacyCat') {
      const found = categories.find((c) => c.id === route.cat);
      return { page: 'browse', kind: found?.kind || 'video', cat: route.cat, tags: route.tags || [] };
    }
    return route;
  }, [route, categories]);

  const currentItem = resolvedRoute.page === 'watch' ? items.find((v) => v.id === resolvedRoute.id) : null;

  // 修复移动端/旧链接失效路由：若加载完成后对应素材不存在，自动回到品牌主页而不是显示报错页
  useEffect(() => {
    if (!loading && !loadError && resolvedRoute.page === 'watch' && !currentItem) {
      history.replaceState(null, '', `${location.pathname}${location.search}#/`);
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    }
  }, [loading, loadError, resolvedRoute.page, resolvedRoute.id, currentItem]);

  useEffect(() => {
    if (resolvedRoute.page === 'browse') {
      const base = resolvedRoute.kind === 'image' ? '#/images' : '#/videos';
      setLastBrowse(resolvedRoute.cat === 'all' ? base : `${base}/${resolvedRoute.cat}`);
    } else if (resolvedRoute.page === 'favorites') {
      setLastBrowse(resolvedRoute.filter === 'all' ? '#/favorites' : `#/favorites/${resolvedRoute.filter}`);
    } else if (resolvedRoute.page === 'brand') {
      setLastBrowse('#/');
    }
    setDrawer(false);
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [resolvedRoute.page, resolvedRoute.kind, resolvedRoute.cat, resolvedRoute.filter, resolvedRoute.id]);

  // 全局拖拽上传（支持视频与图片）
  const dragDepth = useRef(0);
  useEffect(() => {
    const hasFiles = (e) => [...(e.dataTransfer?.types || [])].includes('Files');
    const enter = (e) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      dragDepth.current++;
      setDragging(true);
    };
    const over = (e) => hasFiles(e) && e.preventDefault();
    const leave = (e) => {
      if (!hasFiles(e)) return;
      dragDepth.current = Math.max(0, dragDepth.current - 1);
      if (!dragDepth.current) setDragging(false);
    };
    const drop = (e) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      dragDepth.current = 0;
      setDragging(false);
      const files = [...e.dataTransfer.files].filter((f) => isVideoFile(f) || isImageFile(f));
      if (!files.length) return toast('请拖入视频或图片文件', 'error');
      const kind = isImageFile(files[0]) ? 'image' : 'video';
      setUpload((u) => ({ kind: u?.kind || kind, files: [...(u?.files || []), ...files] }));
    };
    window.addEventListener('dragenter', enter);
    window.addEventListener('dragover', over);
    window.addEventListener('dragleave', leave);
    window.addEventListener('drop', drop);
    return () => {
      window.removeEventListener('dragenter', enter);
      window.removeEventListener('dragover', over);
      window.removeEventListener('dragleave', leave);
      window.removeEventListener('drop', drop);
    };
  }, [toast]);

  const counts = useMemo(() => {
    const out = { video: { all: 0, none: 0 }, image: { all: 0, none: 0 }, fav: { all: 0, image: 0, video: 0 } };
    const catById = new Map(categories.map((c) => [c.id, c]));
    for (const v of items) {
      const k = v.media_type === 'image' ? 'image' : 'video';
      out[k].all++;
      if (v.is_favorite) {
        out.fav.all++;
        out.fav[k]++;
      }
      const c = v.category_id ? catById.get(v.category_id) : null;
      const bucket = c && c.kind === k ? c.id : 'none';
      out[k][bucket] = (out[k][bucket] || 0) + 1;
    }
    return out;
  }, [items, categories]);

  const favorites = useMemo(
    () =>
      items
        .filter((v) => Boolean(v.is_favorite))
        .sort((a, b) => (b.favorited_at || b.created_at).localeCompare(a.favorited_at || a.created_at)),
    [items]
  );

  const actions = {
    async addCategory(name, kind = 'video') {
      name = name.trim();
      if (!name) return null;
      try {
        const c = await store.addCategory(name, kind);
        toast(`已创建${kind === 'image' ? '图片' : '视频'}分类「${name}」`);
        refresh();
        return c;
      } catch (e) {
        toast(/duplicate|unique/i.test(e.message) ? '分类已存在' : e.message, 'error');
        return null;
      }
    },
    async renameCategory(id, name) {
      name = name.trim();
      if (!name) return;
      try {
        await store.renameCategory(id, name);
        refresh();
      } catch (e) {
        toast(e.message, 'error');
      }
    },
    async deleteCategory(c) {
      if (!confirm(`删除分类「${c.name}」？\n该分类下的素材不会被删除，将移至「未分类」。`)) return;
      try {
        await store.deleteCategory(c.id);
        if (resolvedRoute.cat === c.id) location.hash = c.kind === 'image' ? '#/images' : '#/videos';
        toast('分类已删除');
        refresh();
      } catch (e) {
        toast(e.message, 'error');
      }
    },
    async deleteVideo(v) {
      const noun = v.media_type === 'image' ? '图片' : '视频';
      if (!confirm(`确定删除${noun}「${v.title}」？此操作不可恢复。`)) return;
      try {
        await store.deleteVideo(v);
        if (resolvedRoute.page === 'watch' && resolvedRoute.id === v.id) {
          location.hash = lastBrowse || (v.media_type === 'image' ? '#/images' : '#/videos');
        }
        toast(`${noun}已删除`);
        refresh();
      } catch (e) {
        toast(e.message, 'error');
      }
    },
    async saveVideo(id, patch) {
      try {
        const cur = items.find((x) => x.id === id);
        await store.updateVideo(id, patch, Boolean(cur?.is_favorite));
        toast('更改已保存');
        setEditing(null);
        refresh();
      } catch (e) {
        toast(e.message, 'error');
      }
    },
    async toggleFavorite(v) {
      const nextFav = !v.is_favorite;
      const prevFav = Boolean(v.is_favorite);
      const prevTs = v.favorited_at || null;
      const nowIso = nextFav ? new Date().toISOString() : null;
      // 乐观更新，星标反馈零延迟
      setItems((list) =>
        list.map((it) => (it.id === v.id ? { ...it, is_favorite: nextFav, favorited_at: nowIso } : it))
      );
      try {
        await store.toggleFavorite(v, nextFav);
        toast(nextFav ? '已加入收藏栏' : '已取消收藏');
      } catch (e) {
        setItems((list) =>
          list.map((it) => (it.id === v.id ? { ...it, is_favorite: prevFav, favorited_at: prevTs } : it))
        );
        toast(`收藏操作失败：${e.message}`, 'error');
      }
    },
  };

  const isWatch = resolvedRoute.page === 'watch';
  const isMinimalHome = resolvedRoute.page === 'brand' && !q;
  const sidebarMode = isWatch || isMinimalHome || !wide ? 'drawer' : railFull ? 'full' : 'mini';
  const activeKind =
    resolvedRoute.page === 'browse'
      ? resolvedRoute.kind
      : isWatch
      ? currentItem?.media_type === 'image'
        ? 'image'
        : 'video'
      : 'video';
  const activeCat =
    resolvedRoute.page === 'browse'
      ? resolvedRoute.cat
      : isWatch
      ? currentItem?.category_id || 'none'
      : null;
  const activeTab =
    resolvedRoute.page === 'brand'
      ? 'brand'
      : resolvedRoute.page === 'favorites'
      ? 'favorites'
      : activeKind;

  const openUpload = (preferKind) => {
    const k = preferKind || (resolvedRoute.page === 'browse' ? resolvedRoute.kind : 'video');
    setUpload({ files: [], kind: k });
  };

  const onMenu = () => (sidebarMode === 'drawer' ? setDrawer((d) => !d) : setRailFull((f) => !f));
  const onSearch = (val, submit = false) => {
    setQ(val);
    if (submit && isWatch) location.hash = '#/';
  };

  const setBrowseTags = useCallback((kind, cat, nextTags) => {
    const base = kind === 'image' ? '#/images' : '#/videos';
    const path = cat && cat !== 'all' ? `${base}/${cat}` : base;
    const qs = nextTags.length ? `?tag=${encodeURIComponent(nextTags.join(','))}` : '';
    const target = `${path}${qs}`;
    if (location.hash !== target) {
      history.replaceState(null, '', `${location.pathname}${location.search}${target}`);
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    }
  }, []);

  const setFavTags = useCallback((filter, nextTags) => {
    const path = filter && filter !== 'all' ? `#/favorites/${filter}` : '#/favorites';
    const qs = nextTags.length ? `?tag=${encodeURIComponent(nextTags.join(','))}` : '';
    const target = `${path}${qs}`;
    if (location.hash !== target) {
      history.replaceState(null, '', `${location.pathname}${location.search}${target}`);
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    }
  }, []);

  const jumpToTag = useCallback((kind, tag) => {
    const base = kind === 'image' ? '#/images' : '#/videos';
    location.hash = `${base}?tag=${encodeURIComponent(tag)}`;
  }, []);

  return (
    <div className={`app sb-${sidebarMode}`}>
      <SplashLoader loading={loading} />
      <Header
        q={q}
        onSearch={onSearch}
        onMenu={onMenu}
        onUpload={() => openUpload()}
        theme={theme}
        onTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
        activeTab={activeTab}
        minimal={isMinimalHome}
      />
      <Sidebar
        mode={sidebarMode}
        open={drawer}
        onClose={() => setDrawer(false)}
        categories={categories}
        counts={counts}
        favorites={favorites}
        activePage={resolvedRoute.page}
        activeKind={activeKind}
        activeCat={activeCat}
        activeFavFilter={resolvedRoute.filter || 'all'}
        activeWatchId={isWatch ? resolvedRoute.id : null}
        actions={actions}
        isCloud={isCloud}
      />
      <main className="main">
        {loadError && (
          <div className="banner error">
            数据加载失败：{loadError}
            <button className="btn sm" onClick={refresh}>
              重试
            </button>
          </div>
        )}
        {resolvedRoute.page === 'brand' ? (
          <BrandHome
            loading={loading}
            items={items}
            categories={categories}
            counts={counts}
            q={q}
            theme={theme}
            onSearch={(val) => onSearch(val, true)}
            clearSearch={() => setQ('')}
            onTagClick={jumpToTag}
            onToggleFav={actions.toggleFavorite}
            onEdit={setEditing}
            onDelete={actions.deleteVideo}
            onUpload={openUpload}
          />
        ) : resolvedRoute.page === 'favorites' ? (
          <FavoritesPage
            filter={resolvedRoute.filter || 'all'}
            loading={loading}
            items={items}
            categories={categories}
            counts={counts}
            activeTags={resolvedRoute.tags || []}
            onChangeTags={(nextTags) => setFavTags(resolvedRoute.filter || 'all', nextTags)}
            q={q}
            clearSearch={() => setQ('')}
            onToggleFav={actions.toggleFavorite}
            onEdit={setEditing}
            onDelete={actions.deleteVideo}
          />
        ) : isWatch ? (
          <WatchPage
            key={resolvedRoute.id}
            video={currentItem}
            loading={loading}
            videos={items}
            categories={categories}
            onTagClick={jumpToTag}
            onToggleFav={actions.toggleFavorite}
            onEdit={setEditing}
            onDelete={actions.deleteVideo}
          />
        ) : (
          <HomePage
            kind={resolvedRoute.kind}
            loading={loading}
            items={items}
            categories={categories}
            counts={counts}
            cat={resolvedRoute.cat}
            activeTags={resolvedRoute.tags || []}
            onChangeTags={(nextTags) => setBrowseTags(resolvedRoute.kind, resolvedRoute.cat, nextTags)}
            q={q}
            clearSearch={() => setQ('')}
            onToggleFav={actions.toggleFavorite}
            onEdit={setEditing}
            onDelete={actions.deleteVideo}
            onUpload={openUpload}
          />
        )}
      </main>

      {upload && (
        <UploadModal
          initialFiles={upload.files}
          initialKind={upload.kind}
          categories={categories}
          defaultCat={resolvedRoute.page === 'browse' ? resolvedRoute.cat : currentItem?.category_id}
          onAddCategory={actions.addCategory}
          onClose={() => setUpload(null)}
          onUploaded={refresh}
        />
      )}
      {editing && (
        <EditModal
          video={editing}
          categories={categories}
          onAddCategory={actions.addCategory}
          onClose={() => setEditing(null)}
          onSave={actions.saveVideo}
        />
      )}
      {dragging && (
        <div className="drop-overlay">
          <div className="drop-box">
            <img src="./logo.png?v=2" alt="" width="56" height="56" className="drop-logo" />
            <strong>松开即可上传素材</strong>
            <span>支持视频（MP4 / MOV / WebM）与图片（PNG / JPG / WebP / GIF）</span>
          </div>
        </div>
      )}
    </div>
  );
}
