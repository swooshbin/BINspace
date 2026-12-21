import { useEffect, useMemo, useRef, useState } from 'react';
import VideoCard, { PinCard } from './VideoCard';
import MasonryGrid from './MasonryGrid';
import BinspaceLogoPlayer from '../remotion/BinspaceLogoAnim';
import {
  IconUpload,
  IconVideo,
  IconImage,
  IconSearch,
  IconClose,
  IconPlus,
  IconSparkles,
  Logo,
} from '../icons';
import { colorOf } from '../utils';

export default function BrandHome({
  items,
  categories,
  counts,
  q,
  theme = 'light',
  onSearch,
  clearSearch,
  onTagClick,
  onEdit,
  onDelete,
  onUpload,
}) {
  const [draft, setDraft] = useState(q);
  const [focused, setFocused] = useState(false);
  const boxRef = useRef(null);

  useEffect(() => setDraft(q), [q]);

  useEffect(() => {
    const close = (e) => {
      if (!boxRef.current?.contains(e.target)) setFocused(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  const catMap = useMemo(() => Object.fromEntries(categories.map((c) => [c.id, c])), [categories]);

  // 统计全站热门关键词（记录最多出现于图片还是视频，以便点击精准跳转）
  const hotTags = useMemo(() => {
    const stats = new Map();
    for (const v of items) {
      const k = v.media_type === 'image' ? 'image' : 'video';
      for (const t of v.tags || []) {
        const cur = stats.get(t) || { tag: t, total: 0, image: 0, video: 0 };
        cur.total++;
        cur[k]++;
        stats.set(t, cur);
      }
    }
    return [...stats.values()].sort((a, b) => b.total - a.total);
  }, [items]);

  // Chrome 风格快捷方式：图片瀑布流 + 视频库 + 数量最多的前 5 个分类
  const shortcuts = useMemo(() => {
    const rankedCats = categories
      .map((c) => ({ ...c, n: counts[c.kind]?.[c.id] || 0 }))
      .filter((c) => c.n > 0)
      .sort((a, b) => b.n - a.n)
      .slice(0, 5);
    return rankedCats;
  }, [categories, counts]);

  // 输入联想（类似 Google 搜索即时建议）
  const suggestions = useMemo(() => {
    const kw = draft.trim().toLowerCase();
    if (!kw) return { tags: [], items: [] };
    const matchedTags = hotTags.filter((t) => t.tag.toLowerCase().includes(kw)).slice(0, 5);
    const matchedItems = items
      .filter((v) =>
        `${v.title} ${v.description || ''} ${catMap[v.category_id]?.name || ''} ${(v.tags || []).join(' ')}`
          .toLowerCase()
          .includes(kw)
      )
      .slice(0, 5);
    return { tags: matchedTags, items: matchedItems };
  }, [draft, hotTags, items, catMap]);

  const searchResults = useMemo(() => {
    if (!q) return null;
    const k = q.toLowerCase();
    return items.filter((v) =>
      `${v.title} ${v.description || ''} ${catMap[v.category_id]?.name || ''} ${(v.tags || []).join(' ')}`
        .toLowerCase()
        .includes(k)
    );
  }, [items, q, catMap]);

  const submitSearch = (e) => {
    e.preventDefault();
    const val = draft.trim();
    setFocused(false);
    if (val) onSearch?.(val);
    else clearSearch?.();
  };

  const feelingLucky = () => {
    if (!items.length) return;
    const pick = items[Math.floor(Math.random() * items.length)];
    location.hash = `#/watch/${pick.id}`;
  };

  // 搜索结果页（保持类似 Google 结果页的清爽体验）
  if (searchResults) {
    const matchedVideos = searchResults.filter((v) => v.media_type !== 'image');
    const matchedImages = searchResults.filter((v) => v.media_type === 'image');
    return (
      <div className="home">
        <div className="home-head">
          <div className="home-title-group">
            <h1>搜索结果</h1>
            <p className="muted">
              共找到 {searchResults.length} 个匹配 “{q}” 的素材 ·{' '}
              <button className="link" onClick={clearSearch}>
                返回搜索主页
              </button>
            </p>
          </div>
        </div>
        {searchResults.length ? (
          <div className="search-sections">
            {matchedVideos.length > 0 && (
              <section className="showcase-sec">
                {matchedImages.length > 0 && (
                  <div className="sec-head">
                    <h2>视频 ({matchedVideos.length})</h2>
                  </div>
                )}
                <div className="grid">
                  {matchedVideos.map((v) => (
                    <VideoCard
                      key={v.id}
                      v={v}
                      category={catMap[v.category_id]}
                      onTagClick={(t) => onTagClick?.('video', t)}
                      onEdit={onEdit}
                      onDelete={onDelete}
                    />
                  ))}
                </div>
              </section>
            )}
            {matchedImages.length > 0 && (
              <section className="showcase-sec">
                {matchedVideos.length > 0 && (
                  <div className="sec-head">
                    <h2>图片 ({matchedImages.length})</h2>
                  </div>
                )}
                <MasonryGrid
                  items={matchedImages}
                  renderItem={(v) => (
                    <PinCard
                      key={v.id}
                      v={v}
                      category={catMap[v.category_id]}
                      onTagClick={(t) => onTagClick?.('image', t)}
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
            <div className="empty-logo-wrap">
              <Logo size={68} />
            </div>
            <h2>没有找到匹配的素材</h2>
            <p className="muted">换个关键词试试，或返回搜索主页浏览视频与图片库。</p>
            <button className="btn accent" onClick={clearSearch}>
              返回搜索主页
            </button>
          </div>
        )}
      </div>
    );
  }

  const showSuggest =
    focused && draft.trim().length > 0 && (suggestions.tags.length > 0 || suggestions.items.length > 0);

  return (
    <div className="g-home">
      <div className="g-center">
        {/* 搜索框顶部：Remotion 60fps 矢量循环动效 Logo */}
        <div className="g-logo-stage" aria-label="BINspace 动态 Logo">
          <BinspaceLogoPlayer dark={theme === 'dark'} />
        </div>

        {/* 谷歌风格胶囊搜索框 + 即时联想下拉 */}
        <div className={`g-search-wrap ${showSuggest ? 'has-suggest' : ''}`} ref={boxRef}>
          <form className="g-search-box" onSubmit={submitSearch} role="search">
            <IconSearch className="g-search-ico" width="20" height="20" />
            <input
              type="text"
              value={draft}
              onFocus={() => setFocused(true)}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => e.key === 'Escape' && setFocused(false)}
              placeholder="在 BINspace 中搜索视频、图片、分类或 #关键词"
              aria-label="搜索素材"
              autoComplete="off"
            />
            {draft && (
              <button
                type="button"
                className="g-search-act"
                onClick={() => setDraft('')}
                title="清空输入"
                aria-label="清空输入"
              >
                <IconClose width="16" height="16" />
              </button>
            )}
            <span className="g-search-sep" aria-hidden="true" />
            <button
              type="button"
              className="g-search-act upload"
              onClick={() => onUpload?.('image')}
              title="上传图片或视频（支持 AI 自动分类与打关键词）"
              aria-label="上传素材"
            >
              <IconUpload width="18" height="18" />
            </button>
          </form>

          {showSuggest && (
            <div className="g-suggest" role="listbox">
              {suggestions.tags.length > 0 && (
                <div className="g-suggest-tags">
                  {suggestions.tags.map((t) => (
                    <button
                      key={t.tag}
                      type="button"
                      className="g-suggest-tag"
                      onClick={() => {
                        setFocused(false);
                        onTagClick?.(t.image >= t.video ? 'image' : 'video', t.tag);
                      }}
                    >
                      <IconSparkles width="13" height="13" />
                      <span>#{t.tag}</span>
                      <em>{t.total}</em>
                    </button>
                  ))}
                </div>
              )}
              {suggestions.items.map((v) => (
                <a
                  key={v.id}
                  className="g-suggest-item"
                  href={`#/watch/${v.id}`}
                  onClick={() => setFocused(false)}
                >
                  {v.thumb_url ? (
                    <img className="g-suggest-thumb" src={v.thumb_url} alt="" />
                  ) : (
                    <span className="g-suggest-thumb fallback">
                      {v.media_type === 'image' ? <IconImage width="15" height="15" /> : <IconVideo width="15" height="15" />}
                    </span>
                  )}
                  <span className="g-suggest-meta">
                    <b>{v.title}</b>
                    <small>
                      {catMap[v.category_id]?.name || '未分类'}
                      {v.tags?.length ? ` · ${v.tags.slice(0, 3).map((x) => `#${x}`).join(' ')}` : ''}
                    </small>
                  </span>
                </a>
              ))}
            </div>
          )}
        </div>

        {/* 谷歌风格双动作按钮 */}
        <div className="g-actions">
          <button
            type="button"
            className="g-btn"
            onClick={() => (draft.trim() ? onSearch?.(draft.trim()) : (location.hash = '#/images'))}
          >
            {draft.trim() ? 'BINspace 搜索' : `图片瀑布流 (${counts.image.all || 0})`}
          </button>
          <a className="g-btn" href="#/videos">
            视频素材库 ({counts.video.all || 0})
          </a>
          <button type="button" className="g-btn" onClick={feelingLucky} disabled={!items.length}>
            手气不错
          </button>
        </div>

        {/* Chrome 新标签页风格圆形快捷方式 */}
        <div className="g-shortcuts" aria-label="快捷入口">
          <a className="g-tile" href="#/images">
            <span className="g-tile-ico image">
              <IconImage width="21" height="21" />
            </span>
            <span className="g-tile-label">图片总览</span>
          </a>
          <a className="g-tile" href="#/videos">
            <span className="g-tile-ico video">
              <IconVideo width="21" height="21" />
            </span>
            <span className="g-tile-label">全部视频</span>
          </a>
          {shortcuts.map((c) => (
            <a key={c.id} className="g-tile" href={`#/${c.kind === 'image' ? 'images' : 'videos'}/${c.id}`}>
              <span className="g-tile-ico cat" style={{ '--dot': colorOf(c.name) }}>
                {c.name.slice(0, 1)}
              </span>
              <span className="g-tile-label">{c.name}</span>
            </a>
          ))}
          <button type="button" className="g-tile" onClick={() => onUpload?.('image')}>
            <span className="g-tile-ico add">
              <IconPlus width="21" height="21" />
            </span>
            <span className="g-tile-label">上传素材</span>
          </button>
        </div>

        {/* 底部极简热门关键词快捷筛选 */}
        {hotTags.length > 0 && (
          <div className="g-hot-tags" aria-label="热门关键词">
            <span className="g-hot-label">热门关键词</span>
            {hotTags.slice(0, 8).map((t) => (
              <button
                key={t.tag}
                type="button"
                className="kw-pill"
                onClick={() => onTagClick?.(t.image >= t.video ? 'image' : 'video', t.tag)}
              >
                #{t.tag}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
