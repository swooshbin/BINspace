import { useMemo, useState } from 'react';
import VideoCard, { PinCard, PromptCard } from './VideoCard';
import MasonryGrid from './MasonryGrid';
import { IconDoc, IconImage, IconStar, IconVideo } from '../icons';
import { mediaKindOf } from '../utils';

const FAV_SORTS = {
  fav: ['最近收藏', (a, b) => (b.favorited_at || b.created_at).localeCompare(a.favorited_at || a.created_at)],
  new: ['最新上传', (a, b) => b.created_at.localeCompare(a.created_at)],
  old: ['最早上传', (a, b) => a.created_at.localeCompare(b.created_at)],
  views: ['最多浏览', (a, b) => (b.views || 0) - (a.views || 0)],
};

export default function FavoritesPage({
  filter = 'all', // all | image | video | prompt
  loading,
  items,
  categories,
  counts,
  activeTags = [],
  onChangeTags,
  q,
  clearSearch,
  onToggleFav,
  onQuickLook,
  onEdit,
  onDelete,
}) {
  const [sort, setSort] = useState('fav');
  const [tagsExpanded, setTagsExpanded] = useState(false);

  const catMap = useMemo(() => Object.fromEntries(categories.map((c) => [c.id, c])), [categories]);

  const baseList = useMemo(() => {
    let l = items.filter((v) => Boolean(v.is_favorite));
    if (filter !== 'all') l = l.filter((v) => mediaKindOf(v) === filter);
    if (q) {
      const k = q.toLowerCase();
      l = l.filter((v) =>
        `${v.title} ${v.description || ''} ${catMap[v.category_id]?.name || ''} ${(v.tags || []).join(' ')}`
          .toLowerCase()
          .includes(k)
      );
    }
    return l;
  }, [items, filter, q, catMap]);

  const tagStats = useMemo(() => {
    const map = new Map();
    for (const v of baseList) {
      for (const t of v.tags || []) map.set(t, (map.get(t) || 0) + 1);
    }
    for (const t of activeTags) {
      if (!map.has(t)) map.set(t, 0);
    }
    return [...map.entries()].sort((a, b) => {
      const aSel = activeTags.includes(a[0]) ? 1 : 0;
      const bSel = activeTags.includes(b[0]) ? 1 : 0;
      if (aSel !== bSel) return bSel - aSel;
      if (b[1] !== a[1]) return b[1] - a[1];
      return a[0].localeCompare(b[0], 'zh-CN');
    });
  }, [baseList, activeTags]);

  const list = useMemo(() => {
    let l = baseList;
    if (activeTags.length) {
      l = l.filter((v) => {
        const vt = v.tags || [];
        return activeTags.every((t) => vt.includes(t));
      });
    }
    return [...l].sort((FAV_SORTS[sort] || FAV_SORTS.fav)[1]);
  }, [baseList, activeTags, sort]);

  const favVideos = useMemo(() => list.filter((v) => mediaKindOf(v) === 'video'), [list]);
  const favImages = useMemo(() => list.filter((v) => mediaKindOf(v) === 'image'), [list]);
  const favPrompts = useMemo(() => list.filter((v) => mediaKindOf(v) === 'prompt'), [list]);
  const multiFav = [favVideos.length > 0, favImages.length > 0, favPrompts.length > 0].filter(Boolean).length > 1;

  const toggleTag = (tag) => {
    const next = activeTags.includes(tag) ? activeTags.filter((t) => t !== tag) : [...activeTags, tag];
    onChangeTags?.(next);
  };
  const clearTags = () => onChangeTags?.([]);

  const favCounts = counts.fav || { all: 0, image: 0, video: 0, prompt: 0 };
  const chips = [
    { id: 'all', name: '全部收藏', href: '#/favorites', n: favCounts.all },
    { id: 'image', name: '收藏图片', href: '#/favorites/image', n: favCounts.image },
    { id: 'video', name: '收藏视频', href: '#/favorites/video', n: favCounts.video },
    { id: 'prompt', name: '收藏提示词', href: '#/favorites/prompt', n: favCounts.prompt },
  ];

  const hasFilter = Boolean(q || activeTags.length);
  const COLLAPSE_LIMIT = 18;
  const visibleTags = tagsExpanded ? tagStats : tagStats.slice(0, COLLAPSE_LIMIT);

  return (
    <div className="home">
      <div className="chips-bar">
        <div className="chips">
          {chips.map((c) => (
            <a key={c.id} href={c.href} className={`chip ${filter === c.id ? 'active' : ''}`}>
              <span>{c.name}</span>
              <em>{c.n || 0}</em>
            </a>
          ))}
        </div>
      </div>

      <div className="home-head">
        <div className="home-title-group">
          <h1>
            <span className="fav-head-badge">
              <IconStar filled width="20" height="20" />
            </span>
            <span>
              {filter === 'image' ? '收藏图片' : filter === 'video' ? '收藏视频' : filter === 'prompt' ? '收藏提示词' : '我的收藏'}
            </span>
          </h1>
          <p className="muted">
            共 {list.length} 个收藏素材
            {activeTags.length > 0 && (
              <>
                {' '}· 关键词：{activeTags.map((t) => `#${t}`).join(' ')}{' '}
                <button className="link" onClick={clearTags}>
                  清除关键词
                </button>
              </>
            )}
            {q && (
              <>
                {' '}· 搜索 “{q}”{' '}
                <button className="link" onClick={clearSearch}>
                  清除搜索
                </button>
              </>
            )}
          </p>
        </div>
        <label className="sort">
          <span>排序</span>
          <select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="排序方式">
            {Object.entries(FAV_SORTS).map(([k, [label]]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>
        </label>
      </div>

      {tagStats.length > 0 && (
        <div className="tag-bar" aria-label="按关键词筛选收藏">
          <div className="tag-list">
            <span className="tag-bar-label">关键词</span>
            {visibleTags.map(([tag, n]) => {
              const active = activeTags.includes(tag);
              return (
                <button
                  key={tag}
                  type="button"
                  className={`tag-chip ${active ? 'active' : ''}`}
                  onClick={() => toggleTag(tag)}
                >
                  <span>#{tag}</span>
                  <em>{n}</em>
                </button>
              );
            })}
            {tagStats.length > COLLAPSE_LIMIT && (
              <button type="button" className="tag-more" onClick={() => setTagsExpanded((e) => !e)}>
                {tagsExpanded ? '收起' : `展开全部 (${tagStats.length})`}
              </button>
            )}
            {activeTags.length > 0 && (
              <button type="button" className="tag-clear" onClick={clearTags}>
                重置筛选
              </button>
            )}
          </div>
        </div>
      )}

      {loading ? (
        <div className="empty-card">
          <div className="spinner" />
          <p className="muted">正在加载收藏…</p>
        </div>
      ) : list.length ? (
        <div className="search-sections">
          {favPrompts.length > 0 && (
            <section className="showcase-sec">
              {multiFav && (
                <div className="sec-head">
                  <h2>收藏提示词 ({favPrompts.length})</h2>
                </div>
              )}
              <div className="prompt-grid">
                {favPrompts.map((v) => (
                  <PromptCard
                    key={v.id}
                    v={v}
                    category={catMap[v.category_id]}
                    activeTags={activeTags}
                    onTagClick={toggleTag}
                    onToggleFav={onToggleFav}
                    onQuickLook={onQuickLook}
                    onEdit={onEdit}
                    onDelete={onDelete}
                  />
                ))}
              </div>
            </section>
          )}
          {favVideos.length > 0 && (
            <section className="showcase-sec">
              {multiFav && (
                <div className="sec-head">
                  <h2>收藏视频 ({favVideos.length})</h2>
                </div>
              )}
              <div className="grid">
                {favVideos.map((v) => (
                  <VideoCard
                    key={v.id}
                    v={v}
                    category={catMap[v.category_id]}
                    activeTags={activeTags}
                    onTagClick={toggleTag}
                    onToggleFav={onToggleFav}
                    onEdit={onEdit}
                    onDelete={onDelete}
                  />
                ))}
              </div>
            </section>
          )}
          {favImages.length > 0 && (
            <section className="showcase-sec">
              {multiFav && (
                <div className="sec-head">
                  <h2>收藏图片 ({favImages.length})</h2>
                </div>
              )}
              <MasonryGrid
                items={favImages}
                renderItem={(v) => (
                  <PinCard
                    key={v.id}
                    v={v}
                    category={catMap[v.category_id]}
                    activeTags={activeTags}
                    onTagClick={toggleTag}
                    onToggleFav={onToggleFav}
                    onEdit={onEdit}
                    onDelete={onDelete}
                  />
                )}
              />
            </section>
          )}
        </div>
      ) : (
        <div className="empty-card">
          <div className="fav-empty-ico">
            <IconStar width="34" height="34" />
          </div>
          <h2>{hasFilter ? '没有找到匹配的收藏素材' : '收藏栏还是空的'}</h2>
          <p className="muted">
            {hasFilter
              ? '换个关键词试试，或清除筛选查看全部收藏。'
              : '点击任意图片或视频右上角的星标按钮，即可将心仪的灵感素材加入收藏栏。'}
          </p>
          {hasFilter ? (
            <div className="row">
              {activeTags.length > 0 && (
                <button className="btn accent" onClick={clearTags}>
                  清除关键词
                </button>
              )}
              {q && (
                <button className="btn" onClick={clearSearch}>
                  清除搜索
                </button>
              )}
            </div>
          ) : (
            <div className="row">
              <a className="btn accent" href="#/images">
                <IconImage width="16" height="16" /> 浏览图片瀑布流
              </a>
              <a className="btn" href="#/videos">
                <IconVideo width="16" height="16" /> 浏览视频库
              </a>
              <a className="btn" href="#/prompts">
                <IconDoc width="16" height="16" /> 浏览提示词
              </a>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
