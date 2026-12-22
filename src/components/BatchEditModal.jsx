import { useMemo, useState } from 'react';
import { IconClose } from '../icons';
import TagInput from './TagInput';

export default function BatchEditModal({ selectedItems = [], categories = [], onClose, onSave }) {
  const videoCats = useMemo(() => categories.filter((c) => c.kind === 'video'), [categories]);
  const imageCats = useMemo(() => categories.filter((c) => c.kind === 'image'), [categories]);
  const promptCats = useMemo(() => categories.filter((c) => c.kind === 'prompt'), [categories]);

  const videoCount = useMemo(() => selectedItems.filter((v) => v.media_type !== 'image' && v.media_type !== 'prompt').length, [selectedItems]);
  const imageCount = useMemo(() => selectedItems.filter((v) => v.media_type === 'image').length, [selectedItems]);
  const promptCount = useMemo(() => selectedItems.filter((v) => v.media_type === 'prompt').length, [selectedItems]);

  const [videoCat, setVideoCat] = useState('__keep__');
  const [imageCat, setImageCat] = useState('__keep__');
  const [promptCat, setPromptCat] = useState('__keep__');
  const [tagMode, setTagMode] = useState('keep'); // keep | append | replace
  const [tags, setTags] = useState([]);
  const [updateDesc, setUpdateDesc] = useState(false);
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);

  const hasChanges =
    (videoCount > 0 && videoCat !== '__keep__') ||
    (imageCount > 0 && imageCat !== '__keep__') ||
    (promptCount > 0 && promptCat !== '__keep__') ||
    (tagMode !== 'keep' && (tagMode === 'replace' || tags.length > 0)) ||
    updateDesc;

  const submit = async (e) => {
    e.preventDefault();
    if (!hasChanges || saving) return;
    setSaving(true);
    try {
      await onSave(selectedItems, {
        videoCat,
        imageCat,
        promptCat,
        tagMode,
        tags,
        updateDesc,
        description: description.trim(),
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const summaryParts = [
    imageCount > 0 ? `图片 ${imageCount} 张` : '',
    videoCount > 0 ? `视频 ${videoCount} 个` : '',
    promptCount > 0 ? `提示词 ${promptCount} 篇` : '',
  ].filter(Boolean);

  return (
    <div className="modal-bg" onMouseDown={(e) => e.target === e.currentTarget && !saving && onClose()}>
      <form className="modal edit-modal" role="dialog" aria-modal="true" aria-label="批量编辑草稿" onSubmit={submit}>
        <div className="modal-head">
          <h2>批量编辑 ({selectedItems.length} 项)</h2>
          <button type="button" className="icon-btn" onClick={onClose} disabled={saving} aria-label="关闭">
            <IconClose />
          </button>
        </div>

        <div className="modal-body">
          <p className="hint">
            已选中 {selectedItems.length} 个草稿素材（{summaryParts.join(' · ')}），未修改的字段将保留原值。
          </p>

          {imageCount > 0 && (
            <label>
              图片分类（应用于选中的 {imageCount} 张图片）
              <select value={imageCat} onChange={(e) => setImageCat(e.target.value)} disabled={saving}>
                <option value="__keep__">保持原分类不变</option>
                <option value="">设为未分类</option>
                {imageCats.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
          )}

          {videoCount > 0 && (
            <label>
              视频分类（应用于选中的 {videoCount} 个视频）
              <select value={videoCat} onChange={(e) => setVideoCat(e.target.value)} disabled={saving}>
                <option value="__keep__">保持原分类不变</option>
                <option value="">设为未分类</option>
                {videoCats.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
          )}

          {promptCount > 0 && (
            <label>
              提示词分类（应用于选中的 {promptCount} 篇文档）
              <select value={promptCat} onChange={(e) => setPromptCat(e.target.value)} disabled={saving}>
                <option value="__keep__">保持原分类不变</option>
                <option value="">设为未分类</option>
                {promptCats.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
          )}

          <div className="field-block">
            <div className="field-label-row">
              <span>关键词</span>
              <div className="segmented sm" role="tablist">
                <button type="button" className={tagMode === 'keep' ? 'active' : ''} onClick={() => setTagMode('keep')}>
                  不修改
                </button>
                <button
                  type="button"
                  className={tagMode === 'append' ? 'active' : ''}
                  onClick={() => setTagMode('append')}
                >
                  追加
                </button>
                <button
                  type="button"
                  className={tagMode === 'replace' ? 'active' : ''}
                  onClick={() => setTagMode('replace')}
                >
                  替换
                </button>
              </div>
            </div>
            {tagMode !== 'keep' && (
              <TagInput
                value={tags}
                onChange={setTags}
                disabled={saving}
                placeholder={tagMode === 'append' ? '输入要批量追加的关键词，按回车' : '输入要替换为的新关键词，按回车'}
              />
            )}
          </div>

          <div className="field-block">
            <label className="batch-check-row">
              <input
                type="checkbox"
                checked={updateDesc}
                onChange={(e) => setUpdateDesc(e.target.checked)}
                disabled={saving}
              />
              <span>同时批量更新描述</span>
            </label>
            {updateDesc && (
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="输入统一描述（留空则清空所选素材描述）"
                maxLength={2000}
                disabled={saving}
              />
            )}
          </div>
        </div>

        <div className="modal-foot">
          <span className="muted">{hasChanges ? '将应用到所选草稿' : '请先选择要修改的项'}</span>
          <div className="row">
            <button type="button" className="btn" onClick={onClose} disabled={saving}>
              取消
            </button>
            <button className="btn accent" disabled={saving || !hasChanges}>
              {saving ? '保存中…' : `应用到 ${selectedItems.length} 项`}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
