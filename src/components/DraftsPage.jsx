import { useEffect, useMemo, useState } from 'react';
import MasonryGrid from './MasonryGrid';
import { Thumb } from './VideoCard';
import BatchEditModal from './BatchEditModal';
import {
  IconCheck,
  IconClose,
  IconDoc,
  IconEdit,
  IconEye,
  IconImage,
  IconInbox,
  IconShield,
  IconUpload,
} from '../icons';
import { colorOf, extLabel, fmtSize, mediaKindOf, timeAgo } from '../utils';

const DRAFT_SORTS = {
  new: ['最新提交', (a, b) => b.created_at.localeCompare(a.created_at)],
  old: ['最早提交', (a, b) => a.created_at.localeCompare(b.created_at)],
};

function DraftImageCard({ v, category, isAdmin, selected, busy, onToggleSelect, onApprove, onReject, onEdit }) {
  const catName = category?.name || '未分类';
  const imgSrc = v.thumb_url || v.video_url;
  const hasRatio = Boolean(v.width && v.height);
  const imgBadge = hasRatio ? `${v.width}×${v.height}` : extLabel(v.video_path);

  return (
    <article className={`pin-card draft-card ${selected ? 'is-selected' : ''}`}>
      <div className="pin-frame">
        <a
          className="pin-media"
          href={`#/watch/${v.id}`}
          style={hasRatio ? { aspectRatio: `${v.width} / ${v.height}` } : undefined}
        >
          {imgSrc ? (
            <img src={imgSrc} alt={v.title} loading="lazy" decoding="async" />
          ) : (
            <div className="thumb-fallback" style={{ '--c': colorOf(v.title), minHeight: 160 }}>
              <IconImage width="36" height="36" />
            </div>
          )}
          <div className="pin-scrim" aria-hidden="true" />
          {imgBadge && <span className="pin-res">{imgBadge}</span>}
        </a>

        {isAdmin ? (
          <button
            type="button"
            className={`draft-check ${selected ? 'checked' : ''}`}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onToggleSelect(v.id);
            }}
            aria-label={selected ? '取消选中' : '选中草稿'}
            aria-pressed={selected}
          >
            {selected && <IconCheck width="14" height="14" />}
          </button>
        ) : (
          <span className="draft-pill-badge">待审核</span>
        )}

        <span className="pin-cat static">
          <span className="pin-cat-dot" style={{ '--dot': colorOf(catName) }} />
          <span>{catName}</span>
        </span>
      </div>

      <div className="pin-footer">
        {v.tags?.length > 0 && (
          <div className="card-tags">
            {v.tags.slice(0, 4).map((t) => (
              <span key={t} className="kw-pill static">
                #{t}
              </span>
            ))}
            {v.tags.length > 4 && <span className="kw-more">+{v.tags.length - 4}</span>}
          </div>
        )}
        <a className="pin-title" href={`#/watch/${v.id}`} title={v.title}>
          {v.title}
        </a>
      </div>

      {isAdmin && (
        <div className="draft-card-actions">
          <button
            type="button"
            className="draft-act pass"
            disabled={busy}
            onClick={() => onApprove([v])}
          >
            <IconCheck width="14" height="14" /> 通过
          </button>
          <button
            type="button"
            className="draft-act reject"
            disabled={busy}
            onClick={() => onReject([v])}
          >
            <IconClose width="14" height="14" /> 不通过
          </button>
          <button
            type="button"
            className="draft-act edit-ico"
            disabled={busy}
            title="编辑信息 / 分类 / 关键词"
            aria-label="编辑草稿"
            onClick={() => onEdit(v)}
          >
            <IconEdit width="14" height="14" />
          </button>
        </div>
      )}
    </article>
  );
}

function DraftVideoCard({ v, category, isAdmin, selected, busy, onToggleSelect, onApprove, onReject, onEdit }) {
  const catName = category?.name || '未分类';

  return (
    <article className={`card draft-card ${selected ? 'is-selected' : ''}`}>
      <div className="draft-thumb-wrap">
        <a href={`#/watch/${v.id}`}>
          <Thumb v={v} />
        </a>
        {isAdmin ? (
          <button
            type="button"
            className={`draft-check ${selected ? 'checked' : ''}`}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onToggleSelect(v.id);
            }}
            aria-label={selected ? '取消选中' : '选中草稿'}
            aria-pressed={selected}
          >
            {selected && <IconCheck width="14" height="14" />}
          </button>
        ) : (
          <span className="draft-pill-badge">待审核</span>
        )}
      </div>

      <div className="card-meta">
        <div className="card-text">
          <a href={`#/watch/${v.id}`}>
            <h3 title={v.title}>{v.title}</h3>
          </a>
          <div className="card-foot">
            <span className="cat-pill static">{catName}</span>
            <span className="sub">{timeAgo(v.created_at)}</span>
          </div>
          {v.tags?.length > 0 && (
            <div className="card-tags">
              {v.tags.slice(0, 4).map((t) => (
                <span key={t} className="kw-pill static">
                  #{t}
                </span>
              ))}
              {v.tags.length > 4 && <span className="kw-more">+{v.tags.length - 4}</span>}
            </div>
          )}
        </div>
      </div>

      {isAdmin && (
        <div className="draft-card-actions">
          <button
            type="button"
            className="draft-act pass"
            disabled={busy}
            onClick={() => onApprove([v])}
          >
            <IconCheck width="14" height="14" /> 通过
          </button>
          <button
            type="button"
            className="draft-act reject"
            disabled={busy}
            onClick={() => onReject([v])}
          >
            <IconClose width="14" height="14" /> 不通过
          </button>
          <button
            type="button"
            className="draft-act edit-ico"
            disabled={busy}
            title="编辑信息 / 分类 / 关键词"
            aria-label="编辑草稿"
            onClick={() => onEdit(v)}
          >
            <IconEdit width="14" height="14" />
          </button>
        </div>
      )}
    </article>
  );
}

function DraftPromptCard({
  v,
  category,
  isAdmin,
  selected,
  busy,
  onToggleSelect,
  onQuickLook,
  onApprove,
  onReject,
  onEdit,
}) {
  const catName = category?.name || '未分类';
  const ext = extLabel(v.video_path) || 'TXT';

  return (
    <article className={`prompt-card draft-card ${selected ? 'is-selected' : ''}`}>
      <div className="prompt-card-top">
        <div className="prompt-badges">
          {isAdmin ? (
            <button
              type="button"
              className={`draft-check inline ${selected ? 'checked' : ''}`}
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onToggleSelect(v.id);
              }}
              aria-label={selected ? '取消选中' : '选中草稿'}
              aria-pressed={selected}
            >
              {selected && <IconCheck width="13" height="13" />}
            </button>
          ) : (
            <span className="draft-pill-badge inline">待审核</span>
          )}
          <span className="prompt-ext-pill">
            <IconDoc width="12" height="12" />
            <span>{ext}</span>
          </span>
          <span className="cat-pill static">{catName}</span>
        </div>
        {onQuickLook && (
          <button
            type="button"
            className="prompt-ico-btn"
            title="快速预览文档"
            aria-label="快速预览文档"
            onClick={() => onQuickLook(v)}
          >
            <IconEye width="15" height="15" />
          </button>
        )}
      </div>

      <a className="prompt-card-body" href={`#/watch/${v.id}`}>
        <h3 title={v.title}>{v.title}</h3>
        <p className="prompt-excerpt">{v.description || '点击预览完整提示词文档内容'}</p>
      </a>

      <div className="prompt-card-bottom">
        {v.tags?.length > 0 && (
          <div className="card-tags">
            {v.tags.slice(0, 4).map((t) => (
              <span key={t} className="kw-pill static">
                #{t}
              </span>
            ))}
            {v.tags.length > 4 && <span className="kw-more">+{v.tags.length - 4}</span>}
          </div>
        )}
        <div className="prompt-card-foot">
          <span className="sub">
            {v.width > 0 ? `${v.width.toLocaleString()} 字 · ` : ''}
            {fmtSize(v.size)} · {timeAgo(v.created_at)}
          </span>
          {onQuickLook && (
            <button type="button" className="prompt-read-link" onClick={() => onQuickLook(v)}>
              快速预览
            </button>
          )}
        </div>
      </div>

      {isAdmin && (
        <div className="draft-card-actions">
          <button type="button" className="draft-act pass" disabled={busy} onClick={() => onApprove([v])}>
            <IconCheck width="14" height="14" /> 通过
          </button>
          <button type="button" className="draft-act reject" disabled={busy} onClick={() => onReject([v])}>
            <IconClose width="14" height="14" /> 不通过
          </button>
          <button
            type="button"
            className="draft-act edit-ico"
            disabled={busy}
            title="编辑信息 / 分类 / 关键词"
            aria-label="编辑草稿"
            onClick={() => onEdit(v)}
          >
            <IconEdit width="14" height="14" />
          </button>
        </div>
      )}
    </article>
  );
}

export default function DraftsPage({
  filter = 'all',
  loading,
  items,
  categories,
  counts,
  isAdmin,
  onToggleAdmin,
  q,
  clearSearch,
  onQuickLook,
  onApprove,
  onReject,
  onEdit,
  onBatchSave,
  onUpload,
}) {
  const [sort, setSort] = useState('new');
  const [selectedIds, setSelectedIds] = useState(() => new Set());
  const [batchOpen, setBatchOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const catMap = useMemo(() => Object.fromEntries(categories.map((c) => [c.id, c])), [categories]);

  const list = useMemo(() => {
    let l = items.filter((v) => Boolean(v.is_draft));
    if (filter !== 'all') l = l.filter((v) => mediaKindOf(v) === filter);
    if (q) {
      const k = q.toLowerCase();
      l = l.filter((v) =>
        `${v.title} ${v.description || ''} ${catMap[v.category_id]?.name || ''} ${(v.tags || []).join(' ')}`
          .toLowerCase()
          .includes(k)
      );
    }
    return [...l].sort((DRAFT_SORTS[sort] || DRAFT_SORTS.new)[1]);
  }, [items, filter, q, catMap, sort]);

  // 自动清理已不存在的选中项
  useEffect(() => {
    const valid = new Set(list.map((v) => v.id));
    setSelectedIds((prev) => {
      let changed = false;
      const next = new Set();
      for (const id of prev) {
        if (valid.has(id)) next.add(id);
        else changed = true;
      }
      return changed ? next : prev;
    });
  }, [list]);

  // 退出管理员视图时清空多选
  useEffect(() => {
    if (!isAdmin) {
      setSelectedIds(new Set());
      setBatchOpen(false);
    }
  }, [isAdmin]);

  const draftVideos = useMemo(() => list.filter((v) => mediaKindOf(v) === 'video'), [list]);
  const draftImages = useMemo(() => list.filter((v) => mediaKindOf(v) === 'image'), [list]);
  const draftPrompts = useMemo(() => list.filter((v) => mediaKindOf(v) === 'prompt'), [list]);
  const multiDraft = [draftVideos.length > 0, draftImages.length > 0, draftPrompts.length > 0].filter(Boolean).length > 1;
  const selectedList = useMemo(() => list.filter((v) => selectedIds.has(v.id)), [list, selectedIds]);
  const allSelected = list.length > 0 && selectedList.length === list.length;

  const toggleSelect = (id) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleAll = () => {
    if (allSelected) setSelectedIds(new Set());
    else setSelectedIds(new Set(list.map((v) => v.id)));
  };

  const runApprove = async (targets) => {
    if (!targets.length || busy) return;
    setBusy(true);
    try {
      await onApprove(targets);
      setSelectedIds((prev) => {
        const next = new Set(prev);
        targets.forEach((t) => next.delete(t.id));
        return next;
      });
    } finally {
      setBusy(false);
    }
  };

  const runReject = async (targets) => {
    if (!targets.length || busy) return;
    setBusy(true);
    try {
      const ok = await onReject(targets);
      if (ok) {
        setSelectedIds((prev) => {
          const next = new Set(prev);
          targets.forEach((t) => next.delete(t.id));
          return next;
        });
      }
    } finally {
      setBusy(false);
    }
  };

  const draftCounts = counts.draft || { all: 0, image: 0, video: 0, prompt: 0 };
  const chips = [
    { id: 'all', name: '全部草稿', href: '#/drafts', n: draftCounts.all },
    { id: 'image', name: '图片草稿', href: '#/drafts/image', n: draftCounts.image },
    { id: 'video', name: '视频草稿', href: '#/drafts/video', n: draftCounts.video },
    { id: 'prompt', name: '提示词草稿', href: '#/drafts/prompt', n: draftCounts.prompt },
  ];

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
            <span className="draft-head-badge">
              <IconInbox width="20" height="20" />
            </span>
            <span>
              {filter === 'image' ? '图片草稿' : filter === 'video' ? '视频草稿' : filter === 'prompt' ? '提示词草稿' : '草稿箱'}
            </span>
          </h1>
          <p className="muted">
            共 {list.length} 个待审核素材 ·{' '}
            {isAdmin
              ? '管理员审核模式：可多选、批量编辑，审核通过后将发布至视频/图片/提示词栏'
              : '所有人均可预览，无法编辑；管理员审核通过后将显示在视频/图片/提示词栏'}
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

        <div className="draft-head-tools">
          <label className={`admin-switch ${isAdmin ? 'on' : ''}`} title="切换管理员审核模式">
            <IconShield width="15" height="15" />
            <span>管理员视图</span>
            <span className="toggle">
              <input type="checkbox" checked={isAdmin} onChange={(e) => onToggleAdmin(e.target.checked)} />
              <i />
            </span>
          </label>

          <button className="btn sm" onClick={() => onUpload(filter === 'video' ? 'video' : filter === 'prompt' ? 'prompt' : 'image')}>
            <IconUpload width="14" height="14" /> 上传草稿
          </button>

          <label className="sort">
            <span>排序</span>
            <select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="排序方式">
              {Object.entries(DRAFT_SORTS).map(([k, [label]]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      {isAdmin && list.length > 0 && (
        <div className="draft-bulk-bar" role="region" aria-label="批量审核工具栏">
          <div className="bulk-left">
            <label className="bulk-select-all">
              <input type="checkbox" checked={allSelected} onChange={toggleAll} />
              <span>{allSelected ? '取消全选' : '全选'}</span>
            </label>
            <span className="bulk-stat">
              已选 <b>{selectedList.length}</b> / {list.length} 项
            </span>
            {selectedList.length > 0 && (
              <button type="button" className="link" onClick={() => setSelectedIds(new Set())}>
                清空选择
              </button>
            )}
          </div>

          <div className="bulk-right">
            <button
              type="button"
              className="btn sm"
              disabled={!selectedList.length || busy}
              onClick={() => setBatchOpen(true)}
            >
              <IconEdit width="14" height="14" /> 批量编辑
            </button>
            <button
              type="button"
              className="btn sm draft-pass-btn"
              disabled={!selectedList.length || busy}
              onClick={() => runApprove(selectedList)}
            >
              <IconCheck width="15" height="15" /> 通过{selectedList.length ? ` (${selectedList.length})` : ''}
            </button>
            <button
              type="button"
              className="btn sm draft-reject-btn"
              disabled={!selectedList.length || busy}
              onClick={() => runReject(selectedList)}
            >
              <IconClose width="15" height="15" /> 不通过{selectedList.length ? ` (${selectedList.length})` : ''}
            </button>
          </div>
        </div>
      )}

      {loading ? (
        <div className="empty-card">
          <div className="spinner" />
          <p className="muted">正在加载草稿箱…</p>
        </div>
      ) : list.length ? (
        <div className="search-sections">
          {draftPrompts.length > 0 && (
            <section className="showcase-sec">
              {multiDraft && (
                <div className="sec-head">
                  <h2>待审核提示词 ({draftPrompts.length})</h2>
                </div>
              )}
              <div className="prompt-grid">
                {draftPrompts.map((v) => (
                  <DraftPromptCard
                    key={v.id}
                    v={v}
                    category={catMap[v.category_id]}
                    isAdmin={isAdmin}
                    selected={selectedIds.has(v.id)}
                    busy={busy}
                    onToggleSelect={toggleSelect}
                    onQuickLook={onQuickLook}
                    onApprove={runApprove}
                    onReject={runReject}
                    onEdit={onEdit}
                  />
                ))}
              </div>
            </section>
          )}

          {draftVideos.length > 0 && (
            <section className="showcase-sec">
              {multiDraft && (
                <div className="sec-head">
                  <h2>待审核视频 ({draftVideos.length})</h2>
                </div>
              )}
              <div className="grid">
                {draftVideos.map((v) => (
                  <DraftVideoCard
                    key={v.id}
                    v={v}
                    category={catMap[v.category_id]}
                    isAdmin={isAdmin}
                    selected={selectedIds.has(v.id)}
                    busy={busy}
                    onToggleSelect={toggleSelect}
                    onApprove={runApprove}
                    onReject={runReject}
                    onEdit={onEdit}
                  />
                ))}
              </div>
            </section>
          )}

          {draftImages.length > 0 && (
            <section className="showcase-sec">
              {multiDraft && (
                <div className="sec-head">
                  <h2>待审核图片 ({draftImages.length})</h2>
                </div>
              )}
              <MasonryGrid
                items={draftImages}
                renderItem={(v) => (
                  <DraftImageCard
                    key={v.id}
                    v={v}
                    category={catMap[v.category_id]}
                    isAdmin={isAdmin}
                    selected={selectedIds.has(v.id)}
                    busy={busy}
                    onToggleSelect={toggleSelect}
                    onApprove={runApprove}
                    onReject={runReject}
                    onEdit={onEdit}
                  />
                )}
              />
            </section>
          )}
        </div>
      ) : (
        <div className="empty-card">
          <div className="draft-empty-ico">
            <IconInbox width="34" height="34" />
          </div>
          <h2>{q ? '没有找到匹配的草稿' : '草稿箱为空'}</h2>
          <p className="muted">
            {q
              ? '换个关键词试试，或清除搜索。'
              : '新上传的视频和图片都会先进入草稿箱，所有人可预览，管理员审核通过后进入正式库。'}
          </p>
          {q ? (
            <button className="btn" onClick={clearSearch}>
              清除搜索
            </button>
          ) : (
            <button
              className="btn accent"
              onClick={() => onUpload(filter === 'video' ? 'video' : filter === 'prompt' ? 'prompt' : 'image')}
            >
              <IconUpload width="16" height="16" /> 上传素材到草稿箱
            </button>
          )}
        </div>
      )}

      {batchOpen && selectedList.length > 0 && (
        <BatchEditModal
          selectedItems={selectedList}
          categories={categories}
          onClose={() => setBatchOpen(false)}
          onSave={onBatchSave}
        />
      )}
    </div>
  );
}
