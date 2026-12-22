import { useEffect, useRef, useState } from 'react';
import { colorOf, extLabel, fmtDuration, fmtSize, fmtViews, mediaKindOf, timeAgo } from '../utils';
import { fetchAndParseDocument, getFileExt } from '../docParser';
import {
  IconCheck,
  IconCopy,
  IconDoc,
  IconDownload,
  IconEdit,
  IconEye,
  IconImage,
  IconLink,
  IconMore,
  IconPlay,
  IconStar,
  IconTrash,
} from '../icons';
import { useToast } from './Toast';

export const shareUrl = (id) => `${location.origin}${location.pathname}#/watch/${id}`;

export function FavButton({ active = false, onClick, className = '' }) {
  return (
    <button
      type="button"
      className={`fav-btn ${active ? 'is-fav' : ''} ${className}`.trim()}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onClick?.();
      }}
      title={active ? '取消收藏' : '加入收藏'}
      aria-label={active ? '取消收藏' : '加入收藏'}
      aria-pressed={active}
    >
      <IconStar filled={active} width="16" height="16" />
    </button>
  );
}

export function Thumb({ v, hoverPlay = true, onToggleFav }) {
  const kind = mediaKindOf(v);
  const isImg = kind === 'image';
  const isDoc = kind === 'prompt';
  const [hover, setHover] = useState(false);
  const [playing, setPlaying] = useState(false);
  const timer = useRef();
  const vidRef = useRef();
  useEffect(() => () => clearTimeout(timer.current), []);

  const enter = () => {
    if (isImg || isDoc || !hoverPlay) return;
    timer.current = setTimeout(() => setHover(true), 380);
  };
  const leave = () => {
    clearTimeout(timer.current);
    setHover(false);
    setPlaying(false);
  };
  const progress = () => {
    const el = vidRef.current;
    if (el?.duration) el.parentElement.style.setProperty('--p', `${(el.currentTime / el.duration) * 100}%`);
  };

  const imgBadge = isImg ? (v.width && v.height ? `${v.width}×${v.height}` : extLabel(v.video_path)) : '';
  const docBadge = isDoc ? extLabel(v.video_path) || 'DOC' : '';

  if (isDoc) {
    return (
      <div className="thumb is-doc">
        <div className="thumb-doc-cover">
          <IconDoc width="26" height="26" />
          <span className="thumb-doc-ext">{docBadge}</span>
        </div>
        {onToggleFav && <FavButton active={Boolean(v.is_favorite)} onClick={() => onToggleFav(v)} className="thumb-fav" />}
      </div>
    );
  }

  return (
    <div className={`thumb ${isImg ? 'is-image' : ''}`} onMouseEnter={enter} onMouseLeave={leave}>
      {v.thumb_url ? (
        <img src={v.thumb_url} alt="" loading="lazy" />
      ) : (
        <div className="thumb-fallback" style={{ '--c': colorOf(v.title) }}>
          {isImg ? <IconImage width="38" height="38" /> : <IconPlay width="40" height="40" />}
        </div>
      )}
      {!isImg && hover && v.video_url && (
        <video
          ref={vidRef}
          className={`preview ${playing ? 'on' : ''}`}
          src={v.video_url}
          muted
          autoPlay
          loop
          playsInline
          onPlaying={() => setPlaying(true)}
          onTimeUpdate={progress}
        />
      )}
      {!isImg && playing && (
        <div className="preview-track">
          <div className="preview-bar" />
        </div>
      )}
      {onToggleFav && <FavButton active={Boolean(v.is_favorite)} onClick={() => onToggleFav(v)} className="thumb-fav" />}
      {!isImg && v.duration > 0 && <span className="duration">{fmtDuration(v.duration)}</span>}
      {isImg && imgBadge && <span className="duration">{imgBadge}</span>}
    </div>
  );
}

export function VideoMenu({ v, onToggleFav, onEdit, onDelete, align = 'right', className = '' }) {
  const [open, setOpen] = useState(false);
  const toast = useToast();
  const ref = useRef();
  const kind = mediaKindOf(v);
  const isImg = kind === 'image';
  const isDoc = kind === 'prompt';

  useEffect(() => {
    if (!open) return;
    const close = (e) => !ref.current?.contains(e.target) && setOpen(false);
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  const act = (fn) => (e) => {
    e.preventDefault();
    e.stopPropagation();
    setOpen(false);
    fn();
  };

  return (
    <div
      className={`menu-wrap ${open ? 'open' : ''} ${className}`.trim()}
      ref={ref}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
      }}
    >
      <button className="icon-btn sm more" onClick={() => setOpen((o) => !o)} title="更多操作" aria-label="更多操作">
        <IconMore width="18" height="18" />
      </button>
      {open && (
        <div className={`menu ${align}`}>
          {onToggleFav && (
            <button onClick={act(() => onToggleFav(v))}>
              <IconStar filled={Boolean(v.is_favorite)} width="16" height="16" className={v.is_favorite ? 'star-gold' : ''} />
              {v.is_favorite ? '取消收藏' : '加入收藏'}
            </button>
          )}
          <button onClick={act(() => navigator.clipboard.writeText(shareUrl(v.id)).then(() => toast('分享链接已复制')))}>
            <IconLink width="16" height="16" /> 复制分享链接
          </button>
          <a
            href={v.video_url}
            download={v.title}
            target="_blank"
            rel="noreferrer"
            onClick={(e) => {
              e.stopPropagation();
              setOpen(false);
            }}
          >
            <IconDownload width="16" height="16" /> {isImg ? '下载原图' : isDoc ? '下载原文档' : '下载原视频'}
          </a>
          <button onClick={act(() => onEdit(v))}>
            <IconEdit width="16" height="16" /> 编辑信息 / 关键词
          </button>
          <div className="menu-sep" />
          <button className="danger" onClick={act(() => onDelete(v))}>
            <IconTrash width="16" height="16" /> 删除素材
          </button>
        </div>
      )}
    </div>
  );
}

function CardTags({ tags = [], activeTags = [], onTagClick, limit = 4 }) {
  if (!tags || !tags.length) return null;
  const shown = tags.slice(0, limit);
  const rest = tags.length - shown.length;
  return (
    <div className="card-tags">
      {shown.map((t) => (
        <button
          key={t}
          type="button"
          className={`kw-pill ${activeTags.includes(t) ? 'active' : ''}`}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onTagClick?.(t);
          }}
          title={`按关键词「${t}」筛选`}
        >
          #{t}
        </button>
      ))}
      {rest > 0 && (
        <span className="kw-more" title={tags.slice(limit).map((t) => `#${t}`).join(' ')}>
          +{rest}
        </span>
      )}
    </div>
  );
}

/** Pinterest 风格瀑布流图片卡片：完全按每张图片的真实宽高比展示，无裁切 */
export function PinCard({ v, category, activeTags = [], onTagClick, onToggleFav, onEdit, onDelete }) {
  const catName = category?.name || '未分类';
  const imgSrc = v.thumb_url || v.video_url;
  const hasRatio = Boolean(v.width && v.height);
  const imgBadge = hasRatio ? `${v.width}×${v.height}` : extLabel(v.video_path);

  return (
    <article className="pin-card">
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

        <a className="pin-cat" href={`#/images/${category?.id || 'none'}`} title={`查看「${catName}」分类`}>
          <span className="pin-cat-dot" style={{ '--dot': colorOf(catName) }} />
          <span>{catName}</span>
        </a>

        <div className="pin-top-right">
          {onToggleFav && <FavButton active={Boolean(v.is_favorite)} onClick={() => onToggleFav(v)} className="pin-fav" />}
          <VideoMenu v={v} onToggleFav={onToggleFav} onEdit={onEdit} onDelete={onDelete} className="pin-menu-inline" />
        </div>
      </div>

      <div className="pin-footer">
        <CardTags tags={v.tags} activeTags={activeTags} onTagClick={onTagClick} limit={4} />
        <a className="pin-title" href={`#/watch/${v.id}`} title={v.title}>
          {v.title}
        </a>
      </div>
    </article>
  );
}

/** Apple Newsroom 风格提示词文档卡片：极简 Bento 排版 + 悬停快速预览与一键复制 */
export function PromptCard({ v, category, activeTags = [], onTagClick, onToggleFav, onQuickLook, onEdit, onDelete }) {
  const toast = useToast();
  const [copied, setCopied] = useState(false);
  const catName = category?.name || '未分类';
  const ext = extLabel(v.video_path) || 'TXT';
  const isPdf = ext === 'PDF';

  const copyPrompt = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    try {
      let text = '';
      if (!isPdf && v.video_url) {
        const parsed = await fetchAndParseDocument(v.video_url, v.title, getFileExt(v.video_path));
        text = parsed?.text || '';
      }
      if (!text) text = v.description || v.title;
      await navigator.clipboard.writeText(text);
      setCopied(true);
      toast('提示词全文已复制');
      setTimeout(() => setCopied(false), 1600);
    } catch {
      toast('复制失败，请进入详情页复制', 'error');
    }
  };

  return (
    <article className="prompt-card">
      <div className="prompt-card-top">
        <div className="prompt-badges">
          <span className="prompt-ext-pill">
            <IconDoc width="12" height="12" />
            <span>{ext}</span>
          </span>
          <a
            className="cat-pill"
            href={`#/prompts/${category?.id || 'none'}`}
            onClick={(e) => e.stopPropagation()}
          >
            {catName}
          </a>
        </div>
        <div className="prompt-card-tools">
          {onQuickLook && (
            <button
              type="button"
              className="prompt-ico-btn"
              title="Apple 风格快速预览"
              aria-label="快速预览文档"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onQuickLook(v);
              }}
            >
              <IconEye width="15" height="15" />
            </button>
          )}
          {!isPdf && (
            <button
              type="button"
              className={`prompt-ico-btn ${copied ? 'ok' : ''}`}
              title="一键复制全文"
              aria-label="一键复制全文"
              onClick={copyPrompt}
            >
              {copied ? <IconCheck width="14" height="14" /> : <IconCopy width="14" height="14" />}
            </button>
          )}
          {onToggleFav && (
            <FavButton active={Boolean(v.is_favorite)} onClick={() => onToggleFav(v)} className="prompt-fav" />
          )}
          <VideoMenu v={v} onToggleFav={onToggleFav} onEdit={onEdit} onDelete={onDelete} />
        </div>
      </div>

      <a className="prompt-card-body" href={`#/watch/${v.id}`}>
        <h3 title={v.title}>{v.title}</h3>
        <p className="prompt-excerpt">
          {v.description || (isPdf ? 'PDF 文档 · 点击进入 Apple 风格实时文档预览' : '点击进入 Apple 风格实时阅读与一键复制')}
        </p>
      </a>

      <div className="prompt-card-bottom">
        <CardTags tags={v.tags} activeTags={activeTags} onTagClick={onTagClick} limit={4} />
        <div className="prompt-card-foot">
          <span className="sub">
            {v.width > 0 ? `${v.width.toLocaleString()} 字 · ` : ''}
            {fmtSize(v.size)} · {timeAgo(v.created_at)}
          </span>
          {onQuickLook && (
            <button
              type="button"
              className="prompt-read-link"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onQuickLook(v);
              }}
            >
              快速预览
            </button>
          )}
        </div>
      </div>
    </article>
  );
}

export default function VideoCard({ v, category, activeTags = [], onTagClick, onToggleFav, onEdit, onDelete }) {
  const isImg = v.media_type === 'image';
  const catName = category?.name || '未分类';
  const base = isImg ? '#/images' : '#/videos';
  return (
    <a className="card" href={`#/watch/${v.id}`}>
      <Thumb v={v} onToggleFav={onToggleFav} />
      <div className="card-meta">
        <div className="card-text">
          <h3 title={v.title}>{v.title}</h3>
          <div className="card-foot">
            <span
              className="cat-pill"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                location.hash = `${base}/${category?.id || 'none'}`;
              }}
            >
              {catName}
            </span>
            <span className="sub">
              {fmtViews(v.views, v.media_type)} · {timeAgo(v.created_at)}
            </span>
          </div>
          <CardTags tags={v.tags} activeTags={activeTags} onTagClick={onTagClick} limit={4} />
        </div>
        <VideoMenu v={v} onToggleFav={onToggleFav} onEdit={onEdit} onDelete={onDelete} />
      </div>
    </a>
  );
}
