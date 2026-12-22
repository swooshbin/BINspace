import { useMemo, useState } from 'react';
import VideoCard, { PinCard, PromptCard } from './VideoCard';
import MasonryGrid, { MasonrySkeleton } from './MasonryGrid';
import { IconInbox, IconUpload, Logo } from '../icons';
import { colorOf, kindBaseHash, kindLabel, mediaKindOf } from '../utils';

const VIDEO_SORTS = {
  new: ['最新上传', (a, b) => b.created_at.localeCompare(a.created_at)],
  old: ['最早上传', (a, b) => a.created_at.localeCompare(b.created_at)],
  views: ['最多播放', (a, b) => (b.views || 0) - (a.views || 0)],
  long: ['时长最长', (a, b) => (b.duration || 0) - (a.duration || 0)],
  short: ['时长最短', (a, b) => (a.duration || 0) - (b.duration || 0)],
};

const IMAGE_SORTS = {
  new: ['最新上传', (a, b) => b.created_at.localeCompare(a.created_at)],
  old: ['最早上传', (a, b) => a.created_at.localeCompare(b.created_at)],
  views: ['最多浏览', (a, b) => (b.views || 0) - (a.views || 0)],
  big: ['分辨率最高', (a, b) => (b.width || 0) * (b.height || 0) - (a.width || 0) * (a.height || 0)],
};

const PROMPT_SORTS = {
  new: ['最新上传', (a, b) => b.created_at.localeCompare(a.created_at)],
  old: ['最早上传', (a, b) => a.created_at.localeCompare(b.created_at)],
  views: ['最多阅读', (a, b) => (b.views || 0) - (a.views || 0)],
  long: ['字数最多', (a, b) => (b.width || 0) - (a.width || 0)],
};

export default function HomePage({
  kind = 'video',
  loading,
  items,
  categories,
  counts,
  cat,
  activeTags = [],
  onChangeTags,
  q,
  clearSearch,
  onToggleFav,
  onQuickLook,
  onEdit,
  onDelete,
  onUpload,
}) {
  const isImg = kind === 'image';
  const isDoc = kind === 'prompt';
  const SORTS = isImg ? IMAGE_SORTS : isDoc ? PROMPT_SORTS : VIDEO_SORTS;
  const [sort, setSort] = useState('new');
  const [tagsExpanded, setTagsExpanded] = useState(false);
  const activeSort = SORTS[sort] ? sort : 'new';

  const kindCats = useMemo(() => categories.filter((c) => c.kind === kind), [categories, kind]);
  const catMap = useMemo(() => Object.fromEntries(kindCats.map((c) => [c.id, c])), [kindCats]);
  const current = cat === 'all' ? null : cat === 'none' ? { id: 'none', name: '未分类' } : catMap[cat];

  // 先按大类 + 分类 + 搜索词过滤（用来统计当前视野内的热门关键词）
  const baseList = useMemo(() => {
    let l = items.filter((v) => mediaKindOf(v) === kind);
    if (cat === 'none') l = l.filter((v) => !v.category_id || !catMap[v.category_id]);
    else if (cat !== 'all') l = l.filter((v) => v.category_id === cat);
    if (q) {
      const k = q.toLowerCase();
      l = l.filter((v) =>
        `${v.title} ${v.description || ''} ${catMap[v.category_id]?.name || ''} ${(v.tags || []).join(' ')}`
          .toLowerCase()
          .includes(k)
      );
    }
    return l;
  }, [items, kind, cat, q, catMap]);

  // 统计当前列表里的所有关键词及出现次数（已选关键词排在最前）
  const tagStats = useMemo(() => {
    const map = new Map();
    for (const v of baseList) {
      for (const t of v.tags || []) {
        map.set(t, (map.get(t) || 0) + 1);
      }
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

  // 再叠加关键词筛选（多选为“且”关系）与排序
  const list = useMemo(() => {
    let l = baseList;
    if (activeTags.length) {
      l = l.filter((v) => {
        const vt = v.tags || [];
        return activeTags.every((t) => vt.includes(t));
      });
    }
    return [...l].sort(SORTS[activeSort][1]);
  }, [baseList, activeTags, activeSort, SORTS]);

  const toggleTag = (tag) => {
    const next = activeTags.includes(tag) ? activeTags.filter((t) => t !== tag) : [...activeTags, tag];
    onChangeTags?.(next);
  };
  const clearTags = () => onChangeTags?.([]);

  const base = kindBaseHash(kind);
  const kindCounts = counts[kind] || { all: 0, none: 0 };
  const chips = [
    { id: 'all', name: isImg ? '全部图片' : isDoc ? '全部提示词' : '全部视频' },
    ...kindCats,
    ...(kindCounts.none ? [{ id: 'none', name: '未分类' }] : []),
  ];

  const noun = kindLabel(kind);
  const pendingDrafts = counts.draft?.[kind] || 0;
  const hasFilter = Boolean(q || activeTags.length);
  const COLLAPSE_LIMIT = 18;
  const visibleTags = tagsExpanded ? tagStats : tagStats.slice(0, COLLAPSE_LIMIT);

  return (
    <div className="home">
      <div className="chips-bar">
        <div className="chips">
          {chips.map((c) => (
            <a
              key={c.id}
              href={c.id === 'all' ? base : `${base}/${c.id}`}
              className={`chip ${cat === c.id ? 'active' : ''}`}
            >
              <span>{c.name}</span>
              <em>{kindCounts[c.id] || 0}</em>
            </a>
          ))}
        </div>
      </div>

      <div className="home-head">
        <div className="home-title-group">
          <h1>
            {current && (
              <span className="cat-dot xl" style={{ '--dot': colorOf(current.name) }}>
                {current.name.slice(0, 1)}
              </span>
            )}
            <span>
              {current ? current.name : cat === 'all' ? (isImg ? '图片总览' : isDoc ? '提示词库' : '视频类') : '分类不存在'}
            </span>
          </h1>
          <p className="muted">
            共 {list.length} {isImg ? '张图片' : isDoc ? '篇提示词文档' : '个视频'}
            {isImg && !hasFilter && ' · 按原图比例瀑布流展示'}
            {isDoc && !hasFilter && ' · 支持全部文本文档本地实时预览与一键复制'}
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
          <select value={activeSort} onChange={(e) => setSort(e.target.value)} aria-label="排序方式">
            {Object.entries(SORTS).map(([k, [label]]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>
        </label>
      </div>

      {pendingDrafts > 0 && (
        <div className="draft-pending-bar">
          <span className="draft-pending-left">
            <IconInbox width="15" height="15" />
            <span>
              草稿箱中有 <b>{pendingDrafts}</b> {isImg ? '张' : isDoc ? '篇' : '个'}待审核{noun}
              （所有人可预览，管理员审核通过后显示在此栏）
            </span>
          </span>
          <a className="draft-pending-link" href={`#/drafts/${kind}`}>
            前往草稿箱预览 / 审核 →
          </a>
        </div>
      )}

      {tagStats.length > 0 && (
        <div className="tag-bar" aria-label="按关键词筛选">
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
        isImg ? (
          <MasonrySkeleton count={12} />
        ) : isDoc ? (
          <div className="prompt-grid">
            {Array.from({ length: 6 }).map((_, i) => (
              <div className="prompt-card skeleton" key={i}>
                <div className="line short" />
                <div className="line" />
                <div className="line" />
                <div className="line short" />
              </div>
            ))}
          </div>
        ) : (
          <div className="grid">
            {Array.from({ length: 8 }).map((_, i) => (
              <div className="card skeleton" key={i}>
                <div className="thumb" />
                <div className="card-meta">
                  <div className="card-text">
                    <div className="line" />
                    <div className="line short" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        )
      ) : list.length ? (
        isImg ? (
          <MasonryGrid
            items={list}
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
        ) : isDoc ? (
          <div className="prompt-grid">
            {list.map((v) => (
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
        ) : (
          <div className="grid">
            {list.map((v) => (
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
        )
      ) : (
        <div className="empty-card">
          <div className="empty-logo-wrap">
            <Logo size={72} />
          </div>
          <h2>{hasFilter ? `没有找到匹配的${noun}` : current ? `「${current.name}」暂无${noun}` : `还没有上传${noun}`}</h2>
          <p className="muted">
            {hasFilter
              ? '换个关键词或组合试试，或清除筛选查看全部内容。'
              : isImg
              ? '上传本地高清图片（PNG / JPG / WebP / GIF / SVG），自动识别关键词并按原图比例瀑布流展示。'
              : isDoc
              ? '上传任意文本文档（MD / TXT / DOCX / PDF / RTF / JSON / CSV / YAML / 代码），本地实时排版预览并一键复制提示词。'
              : '上传本地视频，自动生成封面与内容关键词，支持悬停预览与实时分类管理。'}
          </p>
          {hasFilter ? (
            <div className="row">
              {activeTags.length > 0 && (
                <button className="btn accent" onClick={clearTags}>
                  清除关键词筛选
                </button>
              )}
              {q && (
                <button className="btn" onClick={clearSearch}>
                  清除搜索
                </button>
              )}
            </div>
          ) : (
            <div className="empty-actions">
              <div className="row">
                <button className="btn accent lg" onClick={() => onUpload(kind)}>
                  <IconUpload width="17" height="17" />
                  <span>
                    上传{noun}
                    {current && cat !== 'none' ? `到「${current.name}」` : ''}
                  </span>
                </button>
                {pendingDrafts > 0 && (
                  <a className="btn lg" href={`#/drafts/${kind}`}>
                    <IconInbox width="16" height="16" />
                    <span>查看 {pendingDrafts} 个待审核草稿</span>
                  </a>
                )}
              </div>
              <span className="empty-tip">或直接拖拽本地{noun}文件到此窗口</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
