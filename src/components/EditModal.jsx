import { useEffect, useMemo, useState } from 'react';
import { IconClose, IconSparkles } from '../icons';
import { autoTag, getAutoTagStatus, onAutoTagStatus } from '../autotag';
import { fetchAndParseDocument, extractDocTags, getFileExt } from '../docParser';
import { mediaKindOf, kindLabel } from '../utils';
import CategorySelect from './CategorySelect';
import TagInput from './TagInput';
import { useToast } from './Toast';

export default function EditModal({ video, categories, onAddCategory, onClose, onSave }) {
  const toast = useToast();
  const kind = mediaKindOf(video);
  const noun = kindLabel(kind);
  const kindCats = useMemo(() => categories.filter((c) => c.kind === kind), [categories, kind]);
  const [title, setTitle] = useState(video.title);
  const [description, setDescription] = useState(video.description || '');
  const [catId, setCatId] = useState(kindCats.some((c) => c.id === video.category_id) ? video.category_id : '');
  const [tags, setTags] = useState(() => (Array.isArray(video.tags) ? video.tags : []));
  const [saving, setSaving] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiStatus, setAiStatus] = useState(() => getAutoTagStatus());

  useEffect(() => onAutoTagStatus(setAiStatus), []);

  const runAiTag = async () => {
    if (kind === 'prompt') {
      setAiBusy(true);
      try {
        const parsed = video.video_url
          ? await fetchAndParseDocument(video.video_url, video.title, getFileExt(video.video_path))
          : null;
        const found = extractDocTags(parsed?.text || description, title, parsed?.ext || '');
        if (found.length) {
          setTags((prev) => (prev.length ? [...new Set([...prev, ...found])].slice(0, 12) : found));
          toast(`已自动提取 ${found.length} 个文档关键词`);
        } else {
          toast('未识别到明显关键词');
        }
      } catch (e) {
        toast(`提取失败：${e?.message || '请稍后重试'}`, 'error');
      } finally {
        setAiBusy(false);
      }
      return;
    }
    const src = video.thumb_url || video.video_url;
    if (!src) return toast('当前素材没有可识别的预览图', 'error');
    setAiBusy(true);
    try {
      const res = await autoTag(
        src,
        kind,
        kindCats.map((c) => c.name)
      );
      if (res.tags?.length) {
        setTags((prev) => (prev.length ? [...new Set([...prev, ...res.tags])].slice(0, 12) : res.tags));
      }
      if (!catId && res.category?.name) {
        const hit = kindCats.find((c) => c.name === res.category.name);
        if (hit) setCatId(hit.id);
      }
      toast(res.tags?.length ? `已识别 ${res.tags.length} 个关键词` : '未识别到明显关键词');
    } catch (e) {
      toast(`识别失败：${e?.message || '请检查网络连接'}`, 'error');
    } finally {
      setAiBusy(false);
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    await onSave(video.id, {
      title: title.trim(),
      description: description.trim(),
      category_id: catId || null,
      tags,
    });
    setSaving(false);
  };

  const aiLabel = aiBusy
    ? aiStatus.state === 'loading'
      ? `加载模型 ${Math.round((aiStatus.progress || 0) * 100)}%`
      : '识别中…'
    : 'AI 自动识别';

  return (
    <div className="modal-bg" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <form className="modal edit-modal" role="dialog" aria-modal="true" onSubmit={submit}>
        <div className="modal-head">
          <h2>编辑{noun}信息</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="关闭">
            <IconClose />
          </button>
        </div>
        <div className="modal-body">
          {video.thumb_url && <img className={`edit-thumb ${kind === 'image' ? 'contain' : ''}`} src={video.thumb_url} alt="" />}
          <label>
            标题
            <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={100} required />
          </label>
          <label>
            {noun}分类
            <CategorySelect
              value={catId}
              onChange={setCatId}
              categories={kindCats}
              onAddCategory={(name) => onAddCategory(name, kind)}
            />
          </label>
          <div className="field-block">
            <div className="field-label-row">
              <span>关键词</span>
              <button
                type="button"
                className="btn xs ai-btn"
                onClick={runAiTag}
                disabled={aiBusy || saving}
                title="使用浏览器本地 CLIP 模型按画面内容识别关键词与分类"
              >
                <IconSparkles width="13" height="13" />
                <span>{aiLabel}</span>
              </button>
            </div>
            <TagInput value={tags} onChange={setTags} disabled={saving} />
          </div>
          <label>
            描述
            <textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} maxLength={2000} />
          </label>
        </div>
        <div className="modal-foot">
          <span />
          <div className="row">
            <button type="button" className="btn" onClick={onClose}>
              取消
            </button>
            <button className="btn accent" disabled={saving}>
              {saving ? '保存中…' : '保存更改'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
