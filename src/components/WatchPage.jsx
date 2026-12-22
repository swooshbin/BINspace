import { useEffect, useMemo, useRef, useState } from 'react';
import { store } from '../store';
import { extLabel, fmtDuration, fmtSize, fmtViews, kindBaseHash, kindLabel, mediaKindOf, timeAgo } from '../utils';
import { fetchAndParseDocument, getCachedDoc, getFileExt } from '../docParser';
import { IconDownload, IconEdit, IconLink, IconTrash, IconExpand, IconClose, IconStar, IconCheck } from '../icons';
import { Thumb, shareUrl } from './VideoCard';
import AppleDocViewer from './AppleDocViewer';
import { useToast } from './Toast';

const viewed = new Set();

export default function WatchPage({
  video,
  loading,
  videos,
  categories,
  isAdmin = false,
  onTagClick,
  onToggleFav,
  onApprove,
  onReject,
  onEdit,
  onDelete,
}) {
  const toast = useToast();
  const [filter, setFilter] = useState('same');
  const [autoNext, setAutoNext] = useState(() => localStorage.getItem('vh-autonext') !== '0');
  const [expanded, setExpanded] = useState(false);
  const [lightbox, setLightbox] = useState(false);
  const playerRef = useRef();

  const kind = mediaKindOf(video);
  const isImg = kind === 'image';
  const isDoc = kind === 'prompt';
  const [parsedDoc, setParsedDoc] = useState(() => (isDoc && video?.video_url ? getCachedDoc(video.video_url) : null));
  const [docLoading, setDocLoading] = useState(() => Boolean(isDoc && video?.video_url && !getCachedDoc(video.video_url)));
  const [docError, setDocError] = useState('');

  useEffect(() => localStorage.setItem('vh-autonext', autoNext ? '1' : '0'), [autoNext]);
  useEffect(() => {
    if (video && !viewed.has(video.id)) {
      viewed.add(video.id);
      store.incrementViews(video.id).catch(() => {});
    }
  }, [video?.id]);

  useEffect(() => {
    if (!isDoc || !video?.video_url) {
      setParsedDoc(null);
      setDocLoading(false);
      setDocError('');
      return;
    }
    const cached = getCachedDoc(video.video_url);
    if (cached) {
      setParsedDoc(cached);
      setDocLoading(false);
      setDocError('');
      return;
    }
    let alive = true;
    setDocLoading(true);
    setDocError('');
    fetchAndParseDocument(video.video_url, video.title, getFileExt(video.video_path))
      .then((d) => {
        if (alive) setParsedDoc(d);
      })
      .catch((e) => {
        if (alive) setDocError(e.message || '文档加载失败');
      })
      .finally(() => {
        if (alive) setDocLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [isDoc, video?.video_url, video?.title]);

  useEffect(() => {
    if (!lightbox) return;
    const esc = (e) => e.key === 'Escape' && setLightbox(false);
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [lightbox]);

  const catMap = useMemo(() => Object.fromEntries(categories.map((c) => [c.id, c])), [categories]);
  const category = video ? catMap[video.category_id] : null;

  const isDraft = Boolean(video?.is_draft);

  const upNext = useMemo(() => {
    if (!video) return [];
    if (isDraft) {
      return videos.filter((v) => v.id !== video.id && Boolean(v.is_draft));
    }
    const sameType = videos.filter((v) => v.id !== video.id && !v.is_draft && mediaKindOf(v) === kind);
    const same = sameType.filter(
      (v) => (v.category_id || null) === (video.category_id || null) || (!catMap[v.category_id] && !category)
    );
    if (filter === 'same') return same;
    return sameType;
  }, [videos, video, isDraft, kind, filter, catMap, category]);

  // 加载中或重定向前不展示报错卡片
  if (!video) {
    return (
      <div className="empty-card">
        <div className="spinner" />
        <p className="muted">{loading ? '正在加载素材…' : '正在返回品牌主页…'}</p>
      </div>
    );
  }

  const catName = category?.name || '未分类';
  const base = kindBaseHash(kind);
  const noun = kindLabel(kind);
  const onEnded = () => {
    if (!isImg && !isDoc && autoNext && upNext[0]) location.hash = `#/watch/${upNext[0].id}`;
  };

  return (
    <div className={`watch ${isDoc ? 'is-doc-watch' : ''}`}>
      <div className="watch-main">
        {isDoc ? (
          <div className="doc-stage">
            {docLoading ? (
              <div className="doc-stage-loading">
                <div className="spinner" />
                <p className="muted">正在加载并排版文档…</p>
              </div>
            ) : docError ? (
              <div className="doc-stage-loading">
                <p className="muted">{docError}</p>
                <a className="btn" href={video.video_url} download={video.title} target="_blank" rel="noreferrer">
                  <IconDownload width="15" height="15" /> 下载原文档
                </a>
              </div>
            ) : (
              <AppleDocViewer
                doc={parsedDoc}
                title={video.title}
                categoryName={catName}
                fileSize={video.size}
                downloadUrl={video.video_url}
              />
            )}
          </div>
        ) : isImg ? (
          <div className="image-stage" onClick={() => setLightbox(true)} title="点击全屏放大预览">
            <img src={video.video_url} alt={video.title} />
            <button
              type="button"
              className="stage-zoom-btn"
              onClick={(e) => {
                e.stopPropagation();
                setLightbox(true);
              }}
            >
              <IconExpand width="15" height="15" /> 全屏放大
            </button>
          </div>
        ) : (
          <div className="player-shell">
            <video
              ref={playerRef}
              src={video.video_url}
              poster={video.thumb_url || undefined}
              controls
              autoPlay
              playsInline
              onEnded={onEnded}
            />
          </div>
        )}

        <h1 className="watch-title">
          {isDraft && <span className="watch-draft-badge">草稿待审核</span>}
          <span>{video.title}</span>
        </h1>

        <div className="watch-bar">
          {isDraft ? (
            <a className="channel" href="#/drafts">
              <div>
                <b>草稿箱 · {catName}</b>
                <small className="muted">返回草稿箱查看全部待审核素材</small>
              </div>
            </a>
          ) : (
            <a className="channel" href={`${base}/${category?.id || 'none'}`}>
              <div>
                <b>{catName}</b>
                <small className="muted">查看同分类全部{noun}</small>
              </div>
            </a>
          )}

          <div className="watch-actions">
            {isDraft ? (
              isAdmin ? (
                <>
                  <button className="pill draft-pass-pill" onClick={() => onApprove?.([video])}>
                    <IconCheck width="16" height="16" /> 通过
                  </button>
                  <button
                    className="pill danger"
                    onClick={async () => {
                      const ok = await onReject?.([video]);
                      if (ok) location.hash = '#/drafts';
                    }}
                  >
                    <IconClose width="16" height="16" /> 不通过
                  </button>
                  <button className="pill" onClick={() => onEdit(video)}>
                    <IconEdit width="16" height="16" /> 编辑
                  </button>
                </>
              ) : (
                <span className="readonly-pill">草稿预览 · 审核通过后可编辑</span>
              )
            ) : (
              <button
                className={`pill fav-pill ${video.is_favorite ? 'active' : ''}`}
                onClick={() => onToggleFav?.(video)}
                aria-pressed={Boolean(video.is_favorite)}
              >
                <IconStar filled={Boolean(video.is_favorite)} width="16" height="16" />
                {video.is_favorite ? '已收藏' : '收藏'}
              </button>
            )}
            {isImg && (
              <button className="pill" onClick={() => setLightbox(true)}>
                <IconExpand width="16" height="16" /> 放大
              </button>
            )}
            <button
              className="pill"
              onClick={() => navigator.clipboard.writeText(shareUrl(video.id)).then(() => toast('分享链接已复制'))}
            >
              <IconLink width="16" height="16" /> 分享
            </button>
            <a className="pill" href={video.video_url} download={video.title} target="_blank" rel="noreferrer">
              <IconDownload width="16" height="16" /> {isImg ? '下载原图' : isDoc ? '下载原文档' : '下载'}
            </a>
            {!isDraft && (
              <>
                <button className="pill" onClick={() => onEdit(video)}>
                  <IconEdit width="16" height="16" /> 编辑
                </button>
                <button className="pill danger" onClick={() => onDelete(video)}>
                  <IconTrash width="16" height="16" /> 删除
                </button>
              </>
            )}
          </div>
        </div>

        <div className={`desc ${expanded ? 'open' : ''}`} onClick={() => !expanded && setExpanded(true)}>
          <div className="desc-head">
            <b>{fmtViews(video.views, kind)}</b>
            <span>·</span>
            <b>{timeAgo(video.created_at)}</b>
            <span className="tag">#{catName}</span>
            <button
              type="button"
              className="desc-toggle"
              onClick={(e) => {
                e.stopPropagation();
                setExpanded((x) => !x);
              }}
            >
              {expanded ? '收起参数' : '展开详情'}
            </button>
          </div>
          {video.tags?.length > 0 && (
            <div className="watch-tags" onClick={(e) => e.stopPropagation()}>
              {video.tags.map((t) => (
                <button
                  key={t}
                  type="button"
                  className="kw-pill lg"
                  onClick={() => onTagClick?.(kind, t)}
                  title={`查看包含「${t}」的全部${noun}`}
                >
                  #{t}
                </button>
              ))}
            </div>
          )}
          <p className="desc-text">
            {video.description ||
              (isDraft && !isAdmin
                ? '暂无素材描述（草稿箱素材待管理员审核通过后可编辑）。'
                : '暂无素材描述，点击上方「编辑」补充说明。')}
          </p>
          <div className="specs">
            {isDoc ? (
              <>
                <div>
                  <span>文档格式</span>
                  <strong>{extLabel(video.video_path) || 'TEXT'}</strong>
                </div>
                <div>
                  <span>字数 / 行数</span>
                  <strong>
                    {parsedDoc?.charCount || video.width
                      ? `${(parsedDoc?.charCount || video.width).toLocaleString()} 字 / ${parsedDoc?.lineCount || video.height || '-'} 行`
                      : '-'}
                  </strong>
                </div>
              </>
            ) : isImg ? (
              <>
                <div>
                  <span>格式</span>
                  <strong>{extLabel(video.video_path) || 'IMAGE'}</strong>
                </div>
                <div>
                  <span>分辨率</span>
                  <strong>{video.width ? `${video.width} × ${video.height}` : '-'}</strong>
                </div>
              </>
            ) : (
              <>
                <div>
                  <span>时长</span>
                  <strong>{fmtDuration(video.duration) || '-'}</strong>
                </div>
                <div>
                  <span>分辨率</span>
                  <strong>{video.width ? `${video.width} × ${video.height}` : '-'}</strong>
                </div>
              </>
            )}
            <div>
              <span>文件大小</span>
              <strong>{fmtSize(video.size)}</strong>
            </div>
            <div>
              <span>上传时间</span>
              <strong>{new Date(video.created_at).toLocaleString('zh-CN')}</strong>
            </div>
          </div>
        </div>
      </div>

      <aside className="watch-side">
        <div className="side-head">
          {isDraft ? (
            <strong className="side-draft-title">其他待审核草稿 ({upNext.length})</strong>
          ) : (
            <div className="segmented" role="tablist">
              <button className={filter === 'same' ? 'active' : ''} onClick={() => setFilter('same')}>
                同分类 · {catName}
              </button>
              <button className={filter === 'all' ? 'active' : ''} onClick={() => setFilter('all')}>
                全部{noun}
              </button>
            </div>
          )}
          {!isImg && !isDoc && (
            <label className="toggle" title="播放结束后自动播放下一个">
              <span>连播</span>
              <input type="checkbox" checked={autoNext} onChange={(e) => setAutoNext(e.target.checked)} />
              <i />
            </label>
          )}
        </div>

        {upNext.length === 0 && (
          <p className="muted pad">{isDraft ? '草稿箱内暂无其他待审核素材' : `该分类下暂无其他${noun}`}</p>
        )}
        <div className="side-list">
          {upNext.map((v) => (
            <a key={v.id} className="side-item" href={`#/watch/${v.id}`}>
              <Thumb v={v} />
              <div className="side-text">
                <h4 title={v.title}>{v.title}</h4>
                <div className="sub">{catMap[v.category_id]?.name || '未分类'}</div>
                <div className="sub">
                  {fmtViews(v.views, v.media_type)} · {timeAgo(v.created_at)}
                </div>
              </div>
            </a>
          ))}
        </div>
      </aside>

      {lightbox && isImg && (
        <div className="lightbox" onClick={() => setLightbox(false)} role="dialog" aria-modal="true" aria-label="全屏图片预览">
          <button type="button" className="lightbox-close" onClick={() => setLightbox(false)} aria-label="关闭全屏">
            <IconClose width="22" height="22" />
          </button>
          <img src={video.video_url} alt={video.title} onClick={(e) => e.stopPropagation()} />
        </div>
      )}
    </div>
  );
}
