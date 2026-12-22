import { useEffect, useState } from 'react';
import AppleDocViewer from './AppleDocViewer';
import { fetchAndParseDocument, getCachedDoc, getFileExt } from '../docParser';

/** Apple Quick Look 风格快速文档预览弹层（点击任意提示词卡片的「快速预览」即可 0 跳转展开） */
export default function QuickLookModal({ item, categoryName = '', localDoc = null, onClose }) {
  const [doc, setDoc] = useState(() => localDoc || getCachedDoc(item?.video_url) || null);
  const [loading, setLoading] = useState(!localDoc && !getCachedDoc(item?.video_url));
  const [error, setError] = useState('');

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose?.();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    if (localDoc) {
      setDoc(localDoc);
      setLoading(false);
      setError('');
      return;
    }
    if (!item?.video_url) return;
    let alive = true;
    setLoading(true);
    setError('');
    fetchAndParseDocument(item.video_url, item.title, getFileExt(item.video_path))
      .then((parsed) => {
        if (alive) setDoc(parsed);
      })
      .catch((e) => {
        if (alive) setError(e.message || '文档预览加载失败');
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [item?.video_url, item?.title, localDoc]);

  return (
    <div className="ql-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose?.()}>
      <div className="ql-sheet" role="dialog" aria-modal="true" aria-label={item?.title || '文档快速预览'}>
        {loading ? (
          <div className="ql-loading">
            <div className="spinner" />
            <p className="muted">正在排版渲染文档…</p>
          </div>
        ) : error ? (
          <div className="ql-loading">
            <p className="muted">{error}</p>
            <button type="button" className="btn" onClick={onClose}>
              关闭
            </button>
          </div>
        ) : (
          <AppleDocViewer
            doc={doc}
            title={item?.title || ''}
            categoryName={categoryName}
            fileSize={item?.size || 0}
            downloadUrl={item?.video_url || ''}
            onClose={onClose}
          />
        )}
      </div>
    </div>
  );
}
