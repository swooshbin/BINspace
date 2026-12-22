import { useEffect, useMemo, useRef, useState } from 'react';
import VideoCard, { PinCard, PromptCard } from './VideoCard';
import MasonryGrid from './MasonryGrid';
import BinspaceLogoPlayer from '../remotion/BinspaceLogoAnim';
import SearchSnowOverlay from './SearchSnowOverlay';
import { mediaKindOf } from '../utils';
import {
  IconUpload,
  IconVideo,
  IconImage,
  IconDoc,
  IconSearch,
  IconClose,
  IconSparkles,
  Logo,
} from '../icons';

export default function BrandHome({
  items,
  categories,
  q,
  theme = 'light',
  onSearch,
  clearSearch,
  onTagClick,
  onToggleFav,
  onQuickLook,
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

  const hotTags = useMemo(() => {
    const stats = new Map();
    for (const v of items) {
      const k = mediaKindOf(v);
      for (const t of v.tags || []) {
        const cur = stats.get(t) || { tag: t, total: 0, image: 0, video: 0, prompt: 0 };
        cur.total++;
        cur[k]++;
        stats.set(t, cur);
      }
    }
    return [...stats.values()].sort((a, b) => b.total - a.total);
  }, [items]);

  // 输入联想（仅在用户输入时优雅浮现，平时保持极致极简）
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

  if (searchResults) {
    const matchedVideos = searchResults.filter((v) => mediaKindOf(v) === 'video');
    const matchedImages = searchResults.filter((v) => mediaKindOf(v) === 'image');
    const matchedPrompts = searchResults.filter((v) => mediaKindOf(v) === 'prompt');
    const multiKind = [matchedVideos.length > 0, matchedImages.length > 0, matchedPrompts.length > 0].filter(Boolean).length > 1;
    return (
      <div className="home">
        <div className="home-head">
          <div className="home-title-group">
            <h1>搜索结果</h1>
            <p className="muted">
              共找到 {searchResults.length} 个匹配 “{q}” 的素材 ·{' '}
              <button className="link" onClick={clearSearch}>
                返回主页
              </button>
            </p>
          </div>
        </div>
        {searchResults.length ? (
          <div className="search-sections">
            {matchedPrompts.length > 0 && (
              <section className="showcase-sec">
                {multiKind && (
                  <div className="sec-head">
                    <h2>提示词 ({matchedPrompts.length})</h2>
                  </div>
                )}
                <div className="prompt-grid">
                  {matchedPrompts.map((v) => (
                    <PromptCard
                      key={v.id}
                      v={v}
                      category={catMap[v.category_id]}
                      onTagClick={(t) => onTagClick?.('prompt', t)}
                      onToggleFav={onToggleFav}
                      onQuickLook={onQuickLook}
                      onEdit={onEdit}
                      onDelete={onDelete}
                    />
                  ))}
                </div>
              </section>
            )}
            {matchedVideos.length > 0 && (
              <section className="showcase-sec">
                {multiKind && (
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
                      onToggleFav={onToggleFav}
                      onEdit={onEdit}
                      onDelete={onDelete}
                    />
                  ))}
                </div>
              </section>
            )}
            {matchedImages.length > 0 && (
              <section className="showcase-sec">
                {multiKind && (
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
            <div className="empty-logo-wrap">
              <Logo size={68} />
            </div>
            <h2>没有找到匹配的素材</h2>
            <p className="muted">换个关键词试试，或返回主页。</p>
            <button className="btn accent" onClick={clearSearch}>
              返回主页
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
        {/* 搜索框顶部：Remotion 60fps 循环动效 IF Creative Logo */}
        <div className="g-logo-stage" aria-label="IF Creative 动态 Logo">
          <BinspaceLogoPlayer dark={theme === 'dark'} />
        </div>

        {/* 极致极简搜索框 + 顶部飘雪积雪持续小动画 */}
        <div className={`g-search-wrap ${showSuggest ? 'has-suggest' : ''}`} ref={boxRef}>
          <SearchSnowOverlay dark={theme === 'dark'} />
          <form className="g-search-box" onSubmit={submitSearch} role="search">
            <IconSearch className="g-search-ico" width="19" height="19" />
            <input
              type="text"
              value={draft}
              onFocus={() => setFocused(true)}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => e.key === 'Escape' && setFocused(false)}
              placeholder="搜索视频、图片、提示词或 #关键词"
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
            <button
              type="button"
              className="g-search-act upload"
              onClick={() => onUpload?.('image')}
              title="上传素材"
              aria-label="上传素材"
            >
              <IconUpload width="17" height="17" />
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
                        const topKind =
                          t.prompt >= t.image && t.prompt >= t.video
                            ? 'prompt'
                            : t.image >= t.video
                            ? 'image'
                            : 'video';
                        onTagClick?.(topKind, t.tag);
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
                      {v.media_type === 'image' ? (
                        <IconImage width="15" height="15" />
                      ) : v.media_type === 'prompt' ? (
                        <IconDoc width="15" height="15" />
                      ) : (
                        <IconVideo width="15" height="15" />
                      )}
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

        {/* 极致极简入口按钮 —— 视频 / 图片 / 提示词 */}
        <div className="g-actions">
          <a className="g-btn" href="#/videos">
            <IconVideo width="16" height="16" />
            <span>视频</span>
          </a>
          <a className="g-btn" href="#/images">
            <IconImage width="16" height="16" />
            <span>图片</span>
          </a>
          <a className="g-btn" href="#/prompts">
            <IconDoc width="16" height="16" />
            <span>提示词</span>
          </a>
        </div>
      </div>
    </div>
  );
}
