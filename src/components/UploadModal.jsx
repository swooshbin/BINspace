import { useEffect, useMemo, useRef, useState } from 'react';
import { store, MAX_UPLOAD_MB, isCloud } from '../store';
import {
  probeMedia,
  isImageFile,
  isVideoFile,
  isDocumentFile,
  stripExt,
  fmtSize,
  fmtDuration,
  kindLabel,
} from '../utils';
import { getFileExt } from '../docParser';
import { autoTag, autoTagEnabled, setAutoTagEnabled, getAutoTagStatus, onAutoTagStatus } from '../autotag';
import { IconClose, IconUpload, IconPlay, IconImage, IconSparkles, IconDoc, IconEye } from '../icons';
import { useToast } from './Toast';
import CategorySelect from './CategorySelect';
import TagInput from './TagInput';
import AppleDocViewer from './AppleDocViewer';

let seq = 0;

function detectUploadKind(file, fallbackKind = 'video') {
  if (isImageFile(file)) return 'image';
  if (isVideoFile(file)) return 'video';
  if (isDocumentFile(file) || fallbackKind === 'prompt') return 'prompt';
  return fallbackKind;
}

export default function UploadModal({
  initialFiles,
  initialKind = 'video',
  categories,
  defaultCat,
  onAddCategory,
  onClose,
  onUploaded,
}) {
  const toast = useToast();
  const inferredKind = useMemo(() => {
    if (initialFiles?.length) return detectUploadKind(initialFiles[0], initialKind);
    return initialKind === 'image' || initialKind === 'prompt' ? initialKind : 'video';
  }, [initialFiles, initialKind]);

  const [kind, setKind] = useState(inferredKind);
  const [items, setItems] = useState([]);
  const [previewKey, setPreviewKey] = useState(null);
  const [dzActive, setDzActive] = useState(false);
  const kindCats = useMemo(() => categories.filter((c) => c.kind === kind), [categories, kind]);
  const [catId, setCatId] = useState(() =>
    defaultCat && categories.some((c) => c.id === defaultCat && c.kind === inferredKind) ? defaultCat : ''
  );
  const [desc, setDesc] = useState('');
  const [busy, setBusy] = useState(false);
  const [aiOn, setAiOn] = useState(() => autoTagEnabled());
  const [aiStatus, setAiStatus] = useState(() => getAutoTagStatus());
  const inputRef = useRef();
  const added = useRef(new Set());
  const taggingRef = useRef(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => onAutoTagStatus(setAiStatus), []);

  const isImg = kind === 'image';
  const isDoc = kind === 'prompt';
  const noun = kindLabel(kind);

  // 切换大类时，若已选分类不属于新大类则重置
  useEffect(() => {
    if (catId && !kindCats.some((c) => c.id === catId)) setCatId('');
  }, [kind, kindCats, catId]);

  const patch = (key, updater) =>
    setItems((l) =>
      l.map((it) => {
        if (it.key !== key) return it;
        const p = typeof updater === 'function' ? updater(it) : updater;
        return { ...it, ...p };
      })
    );

  const toggleAi = (checked) => {
    setAiOn(checked);
    setAutoTagEnabled(checked);
    if (checked) {
      setItems((l) => l.map((it) => (it.tagState === 'error' ? { ...it, tagState: 'idle', tagError: '' } : it)));
    }
  };

  const handleBatchCatChange = (nextCatId) => {
    setCatId(nextCatId);
    if (!nextCatId) return;
    setItems((l) =>
      l.map((it) =>
        it.mediaType === kind && it.status !== 'done'
          ? { ...it, categoryId: nextCatId, catManual: true }
          : it
      )
    );
  };

  const addFiles = (files, forceTabKind = '') => {
    for (const file of files) {
      if (added.current.has(file)) continue;
      added.current.add(file);
      const key = ++seq;
      const fileKind = forceTabKind === 'prompt' && !isImageFile(file) && !isVideoFile(file)
        ? 'prompt'
        : detectUploadKind(file, kind);
      const tooBig = file.size > MAX_UPLOAD_MB * 1024 * 1024;
      const presetCat =
        fileKind === kind && catId
          ? catId
          : defaultCat && categories.some((c) => c.id === defaultCat && c.kind === fileKind)
          ? defaultCat
          : '';
      setItems((l) => [
        ...l,
        {
          key,
          file,
          mediaType: fileKind,
          title: stripExt(file.name) || file.name,
          categoryId: presetCat,
          catManual: Boolean(presetCat),
          tags: [],
          tagsManual: false,
          tagState: fileKind === 'prompt' ? 'done' : 'idle', // idle | tagging | done | error
          tagError: '',
          status: tooBig ? 'error' : 'probing',
          error: tooBig ? `超过单文件 ${MAX_UPLOAD_MB}MB 上限` : '',
          progress: 0,
        },
      ]);
      if (!tooBig) {
        probeMedia(file, fileKind)
          .then((meta) => {
            if (!mountedRef.current) return;
            const thumb = meta.thumbBlob
              ? URL.createObjectURL(meta.thumbBlob)
              : fileKind === 'image'
              ? URL.createObjectURL(file)
              : null;
            patch(key, (cur) => ({
              meta,
              thumb,
              status: 'ready',
              tags:
                fileKind === 'prompt' && !cur.tagsManual && meta.parsedDoc?.tags?.length
                  ? meta.parsedDoc.tags
                  : cur.tags,
            }));
            if (fileKind === 'prompt') {
              setPreviewKey((prev) => prev || key);
            }
          })
          .catch((e) => {
            if (!mountedRef.current) return;
            patch(key, { status: 'error', error: e?.message || '文档解析失败' });
          });
      }
    }
  };

  useEffect(() => {
    addFiles(initialFiles || []);
  }, [initialFiles]);

  // 串行执行 CLIP 自动识别队列（仅对图片与视频生效；提示词文档在 probeDocument 时已完成毫秒级本地关键词提取）
  useEffect(() => {
    if (!aiOn || taggingRef.current) return;
    const next = items.find(
      (it) =>
        it.mediaType !== 'prompt' &&
        it.status === 'ready' &&
        it.tagState === 'idle' &&
        (it.meta?.thumbBlob || it.mediaType === 'image')
    );
    if (!next) return;

    taggingRef.current = true;
    patch(next.key, { tagState: 'tagging', tagError: '' });

    const itemCats = categories.filter((c) => c.kind === next.mediaType);
    const src = next.meta?.thumbBlob || next.file;

    autoTag(
      src,
      next.mediaType,
      itemCats.map((c) => c.name)
    )
      .then((res) => {
        if (!mountedRef.current) return;
        const matchedCat = res.category?.name ? itemCats.find((c) => c.name === res.category.name) : null;
        patch(next.key, (cur) => ({
          tagState: 'done',
          tags: cur.tagsManual ? cur.tags : res.tags || [],
          categoryId: !cur.catManual && !cur.categoryId && matchedCat ? matchedCat.id : cur.categoryId,
        }));
      })
      .catch((e) => {
        if (!mountedRef.current) return;
        patch(next.key, { tagState: 'error', tagError: e?.message || '模型加载失败' });
      })
      .finally(() => {
        taggingRef.current = false;
      });
  }, [items, aiOn, categories]);

  useEffect(() => {
    const esc = (e) => e.key === 'Escape' && !busy && onClose();
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [busy, onClose]);

  const docItems = useMemo(() => items.filter((it) => it.mediaType === 'prompt' && it.meta?.parsedDoc), [items]);
  const activePreviewItem = useMemo(() => {
    if (!docItems.length) return null;
    return docItems.find((it) => it.key === previewKey) || docItems[0];
  }, [docItems, previewKey]);

  const hasLiveDocPreview = Boolean(activePreviewItem?.meta?.parsedDoc);

  const ready = items.filter((i) => i.status === 'ready');
  const failedItems = items.filter((i) => i.status === 'error');
  const doneCount = items.filter((i) => i.status === 'done').length;
  const taggingCount = items.filter((i) => i.tagState === 'tagging').length;
  const allDone = items.length > 0 && items.every((i) => i.status === 'done' || i.status === 'error');

  const start = async (targets = ready) => {
    if (busy || !targets.length) return;
    setBusy(true);
    let ok = 0;
    for (const it of targets) {
      patch(it.key, { status: 'uploading', progress: 0, error: '' });
      const effectiveCat = it.categoryId || (it.mediaType === kind ? catId || null : null);
      const effectiveDesc =
        desc.trim() || (it.mediaType === 'prompt' ? it.meta?.parsedDoc?.excerpt || '' : '');
      try {
        await store.uploadVideo(
          {
            file: it.file,
            thumbBlob: it.meta?.thumbBlob,
            parsedDoc: it.meta?.parsedDoc,
            media_type: it.mediaType,
            title: it.title.trim() || stripExt(it.file.name) || it.file.name,
            description: effectiveDesc,
            category_id: effectiveCat,
            tags: it.tags || [],
            is_draft: true,
            duration: it.meta?.duration || 0,
            width: it.meta?.width || null,
            height: it.meta?.height || null,
          },
          (p) => patch(it.key, { progress: p })
        );
        patch(it.key, { status: 'done', progress: 1 });
        ok++;
        onUploaded?.();
      } catch (e) {
        patch(it.key, { status: 'error', error: e.message || '上传失败，请重试' });
      }
    }
    setBusy(false);
    if (ok) toast(`已上传 ${ok} 个素材到「草稿箱」，点击前往草稿箱预览或审核`);
  };

  const retryFailed = () => {
    const retryable = failedItems.filter((it) => it.file.size <= MAX_UPLOAD_MB * 1024 * 1024);
    if (retryable.length) start(retryable);
  };

  const goToDrafts = () => {
    const filterPath = kind === 'prompt' ? '#/drafts/prompt' : kind === 'image' ? '#/drafts/image' : kind === 'video' ? '#/drafts/video' : '#/drafts';
    onClose();
    location.hash = filterPath;
  };

  const previewCatName = activePreviewItem
    ? categories.find((c) => c.id === activePreviewItem.categoryId)?.name || '提示词'
    : '提示词';

  return (
    <div className="modal-bg" onMouseDown={(e) => e.target === e.currentTarget && !busy && onClose()}>
      <div
        className={`modal upload-modal ${hasLiveDocPreview ? 'with-doc-preview' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label="上传素材"
      >
        <div className="modal-head">
          <h2>上传素材</h2>
          <div className="segmented" role="tablist">
            <button
              type="button"
              className={kind === 'video' ? 'active' : ''}
              disabled={busy}
              onClick={() => setKind('video')}
            >
              视频类
            </button>
            <button
              type="button"
              className={kind === 'image' ? 'active' : ''}
              disabled={busy}
              onClick={() => setKind('image')}
            >
              图片类
            </button>
            <button
              type="button"
              className={kind === 'prompt' ? 'active' : ''}
              disabled={busy}
              onClick={() => setKind('prompt')}
            >
              提示词
            </button>
          </div>
          <button className="icon-btn" onClick={onClose} disabled={busy} aria-label="关闭">
            <IconClose />
          </button>
        </div>

        <div className={`upload-workspace ${hasLiveDocPreview ? 'split' : ''}`}>
          <div className="modal-body">
            <div
              className={`dropzone ${hasLiveDocPreview ? 'compact' : ''} ${dzActive ? 'drag-over' : ''}`}
              onClick={() => inputRef.current.click()}
              onDragEnter={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setDzActive(true);
              }}
              onDragOver={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setDzActive(true);
              }}
              onDragLeave={(e) => {
                e.preventDefault();
                e.stopPropagation();
                if (!e.currentTarget.contains(e.relatedTarget)) setDzActive(false);
              }}
              onDrop={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setDzActive(false);
                if (e.dataTransfer?.files?.length) {
                  addFiles([...e.dataTransfer.files], kind);
                }
              }}
            >
              <div className="dz-icon">
                {isDoc ? <IconDoc /> : <IconUpload />}
              </div>
              <b>{isDoc ? '点击选择或拖拽任意文本文档（本地实时预览）' : `点击选择或拖拽${noun}文件到此处`}</b>
              <span className="muted">
                {isDoc
                  ? `支持 MD / TXT / DOCX / DOC / PDF / RTF / JSON / CSV / YAML / 代码等全部文本文档 · ≤ ${MAX_UPLOAD_MB}MB`
                  : isImg
                  ? `支持 PNG / JPG / WebP / GIF / SVG，可多选 · 单文件不超过 ${MAX_UPLOAD_MB}MB`
                  : `支持 MP4 / WebM / MOV 等，可多选 · 单文件不超过 ${MAX_UPLOAD_MB}MB`}
              </span>
              <input
                ref={inputRef}
                type="file"
                accept={isDoc ? undefined : isImg ? 'image/*' : 'video/*,.mkv,.mov,.m4v'}
                multiple
                hidden
                onChange={(e) => {
                  addFiles([...e.target.files], kind);
                  e.target.value = '';
                }}
              />
            </div>

            {!isDoc && (
              <div className="ai-bar">
                <label className="ai-toggle-label">
                  <span className="ai-title">
                    <IconSparkles width="15" height="15" />
                    <span>自动按内容分类并生成关键词</span>
                  </span>
                  <span className="toggle">
                    <input type="checkbox" checked={aiOn} disabled={busy} onChange={(e) => toggleAi(e.target.checked)} />
                    <i />
                  </span>
                </label>
                <div className="ai-sub">
                  {aiOn ? (
                    aiStatus.state === 'loading' ? (
                      <span className="ai-pill loading">
                        正在加载本地 CLIP 视觉模型 {Math.round((aiStatus.progress || 0) * 100)}%（首次约 90MB，之后缓存）
                      </span>
                    ) : aiStatus.state === 'ready' ? (
                      <span className="ai-pill ready">CLIP 模型已就绪 · 免费本地识别，不消耗 API</span>
                    ) : aiStatus.state === 'error' ? (
                      <span className="ai-pill err">模型加载失败（可手动填写关键词或直接上传）</span>
                    ) : (
                      <span>浏览器端 CLIP 零样本识别（首次使用自动下载约 90MB 模型并缓存，无需 API Key）</span>
                    )
                  ) : (
                    <span>已关闭自动识别，可下方手动选择分类与关键词</span>
                  )}
                </div>
              </div>
            )}

            {allDone && doneCount > 0 ? (
              <div className="upload-done-banner">
                ✓ 已成功上传 <b>{doneCount}</b> 个素材至「草稿箱」（所有上传默认先入草稿箱，管理员审核通过后显示在{noun}栏）。
              </div>
            ) : (
              <div className="upload-draft-note">
                {isDoc
                  ? '选择文档后右侧即刻本地实时预览（UTF-8 / GBK 自动识别，零乱码）；上传后进入「草稿箱」，审核通过后展示在提示词栏。'
                  : '新上传的素材将进入「草稿箱」，所有人均可预览，管理员审核通过后显示在视频/图片/提示词栏。'}
              </div>
            )}

            {items.length > 0 && (
              <>
                <div className="form-row">
                  <label>
                    批量指定{noun}分类（留空则自动匹配）
                    <CategorySelect
                      value={catId}
                      onChange={handleBatchCatChange}
                      categories={kindCats}
                      onAddCategory={(name) => onAddCategory(name, kind)}
                      disabled={busy}
                    />
                  </label>
                  <label className="grow">
                    描述（可选{isDoc ? '，留空将自动提取文档摘要' : '，应用到本次所有素材'}）
                    <input
                      value={desc}
                      onChange={(e) => setDesc(e.target.value)}
                      placeholder={
                        isDoc
                          ? '例如：Midjourney 运动视觉主提示词模板（留空自动提取首段）'
                          : isImg
                          ? '例如：参考图、概念设定、灵感收集'
                          : '例如：4K 航拍，适合片头'
                      }
                      disabled={busy}
                    />
                  </label>
                </div>

                <ul className="up-list">
                  {items.map((it) => {
                    const itemCats = categories.filter((c) => c.kind === it.mediaType);
                    const isItemDoc = it.mediaType === 'prompt';
                    const isPreviewing = activePreviewItem?.key === it.key;
                    const extBadge = isItemDoc ? (getFileExt(it.file.name) || 'TXT').toUpperCase() : '';
                    return (
                      <li
                        key={it.key}
                        className={`up-item ${it.status} ${isPreviewing ? 'is-previewing' : ''}`}
                        onClick={() => isItemDoc && it.meta?.parsedDoc && setPreviewKey(it.key)}
                      >
                        <div className={`up-thumb ${isItemDoc ? 'is-doc' : ''}`}>
                          {isItemDoc ? (
                            <div className="up-doc-badge">
                              <IconDoc width="22" height="22" />
                              <span>{extBadge}</span>
                            </div>
                          ) : it.thumb ? (
                            <img src={it.thumb} alt="" />
                          ) : it.mediaType === 'image' ? (
                            <IconImage />
                          ) : (
                            <IconPlay />
                          )}
                          {it.mediaType === 'video' && it.meta?.duration > 0 && (
                            <span className="duration">{fmtDuration(it.meta.duration)}</span>
                          )}
                          {it.mediaType === 'image' && <span className="duration">图片</span>}
                        </div>
                        <div className="up-info">
                          <div className="up-top-row">
                            <input
                              value={it.title}
                              onClick={(e) => e.stopPropagation()}
                              onChange={(e) => patch(it.key, { title: e.target.value })}
                              disabled={busy || it.status === 'done'}
                              placeholder="素材标题"
                            />
                            <select
                              className="up-cat-select"
                              value={it.categoryId}
                              onClick={(e) => e.stopPropagation()}
                              disabled={busy || it.status === 'done'}
                              aria-label="单文件分类"
                              onChange={(e) => patch(it.key, { categoryId: e.target.value, catManual: true })}
                            >
                              <option value="">未分类</option>
                              {itemCats.map((c) => (
                                <option key={c.id} value={c.id}>
                                  {c.name}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div onClick={(e) => e.stopPropagation()}>
                            <TagInput
                              compact
                              value={it.tags}
                              disabled={busy || it.status === 'done'}
                              placeholder={it.tagState === 'tagging' ? 'AI 识别关键词中…' : '添加关键词（回车确认）'}
                              onChange={(next) => patch(it.key, { tags: next, tagsManual: true })}
                            />
                          </div>

                          <div className="up-sub">
                            <span>{fmtSize(it.file.size)}</span>
                            {isItemDoc && it.meta?.parsedDoc?.charCount > 0 ? (
                              <span>
                                {it.meta.parsedDoc.charCount.toLocaleString()} 字 · {it.meta.parsedDoc.lineCount} 行
                              </span>
                            ) : !isItemDoc && it.meta?.width ? (
                              <span>
                                {it.meta.width}×{it.meta.height}
                              </span>
                            ) : null}
                            {isItemDoc && it.meta?.parsedDoc && (
                              <button
                                type="button"
                                className={`up-preview-pill ${isPreviewing ? 'active' : ''}`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setPreviewKey(it.key);
                                }}
                              >
                                <IconEye width="12" height="12" />
                                <span>{isPreviewing ? '正在预览' : '实时预览'}</span>
                              </button>
                            )}
                            {!isItemDoc && it.tagState === 'tagging' && <span className="st ai">✨ AI 识别中…</span>}
                            {!isItemDoc && it.tagState === 'done' && it.tags.length > 0 && (
                              <span className="st ai-done">✨ 已自动匹配</span>
                            )}
                            {!isItemDoc && it.tagState === 'error' && (
                              <span className="st muted" title={it.tagError}>
                                自动识别跳过
                              </span>
                            )}
                            <span className={`st ${it.status}`}>
                              {
                                {
                                  probing: '解析中…',
                                  ready: '待上传',
                                  uploading: `上传中 ${Math.round(it.progress * 100)}%`,
                                  done: '✓ 已完成',
                                  error: it.error,
                                }[it.status]
                              }
                            </span>
                          </div>
                          {(it.status === 'uploading' || it.status === 'done') && (
                            <div className="progress">
                              <i style={{ width: `${it.progress * 100}%` }} />
                            </div>
                          )}
                        </div>
                        {!busy && it.status !== 'done' && (
                          <button
                            className="icon-btn sm"
                            title="移除"
                            onClick={(e) => {
                              e.stopPropagation();
                              setItems((l) => l.filter((x) => x.key !== it.key));
                            }}
                          >
                            <IconClose />
                          </button>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </>
            )}
            {!isCloud && <p className="hint">当前为浏览器本地模式：素材保存在本机浏览器。</p>}
          </div>

          {/* 本地实时 Apple 文档预览面板：选中文件即刻排版呈现，无需等待上传 */}
          {hasLiveDocPreview && (
            <div className="upload-preview-pane">
              <AppleDocViewer
                doc={activePreviewItem.meta.parsedDoc}
                title={activePreviewItem.title}
                categoryName={previewCatName}
                fileSize={activePreviewItem.file.size}
                compact={false}
              />
            </div>
          )}
        </div>

        <div className="modal-foot">
          <span className="muted">
            {items.length
              ? `共 ${items.length} 个文件${doneCount ? ` · 已完成 ${doneCount}` : ''}${failedItems.length ? ` · 失败 ${failedItems.length}` : ''}${taggingCount ? ' · 正在识别内容…' : ''}`
              : ''}
          </span>
          <div className="row">
            {allDone ? (
              <>
                {failedItems.some((it) => it.file.size <= MAX_UPLOAD_MB * 1024 * 1024) && (
                  <button type="button" className="btn" onClick={retryFailed}>
                    重试失败项
                  </button>
                )}
                <button type="button" className="btn" onClick={onClose}>
                  留在当前页
                </button>
                {doneCount > 0 && (
                  <button type="button" className="btn accent" onClick={goToDrafts}>
                    前往草稿箱预览 / 审核 →
                  </button>
                )}
              </>
            ) : (
              <button type="button" className="btn accent" disabled={busy || !ready.length} onClick={() => start()}>
                {busy ? '上传中…' : ready.length ? `上传 ${ready.length} 个${noun}` : `上传${noun}`}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
