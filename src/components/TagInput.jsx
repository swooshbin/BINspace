import { useState } from 'react';
import { parseTags } from '../autotag';

export default function TagInput({
  value = [],
  onChange,
  disabled = false,
  compact = false,
  placeholder = '输入关键词后按回车（支持逗号分隔）',
}) {
  const [draft, setDraft] = useState('');

  const commit = (raw) => {
    const added = parseTags(raw);
    if (!added.length) return;
    const next = [...new Set([...value, ...added])].slice(0, 12);
    onChange(next);
    setDraft('');
  };

  const remove = (tag) => {
    if (disabled) return;
    onChange(value.filter((t) => t !== tag));
  };

  const onKeyDown = (e) => {
    if (e.key === 'Enter' || e.key === ',' || e.key === '，') {
      e.preventDefault();
      commit(draft);
    } else if (e.key === 'Backspace' && !draft && value.length) {
      e.preventDefault();
      onChange(value.slice(0, -1));
    }
  };

  return (
    <div className={`tag-editor ${compact ? 'compact' : ''} ${disabled ? 'is-disabled' : ''}`}>
      {value.map((t) => (
        <span className="tag-pill" key={t}>
          #{t}
          {!disabled && (
            <button
              type="button"
              className="tag-pill-x"
              onClick={() => remove(t)}
              aria-label={`移除关键词 ${t}`}
              title={`移除 ${t}`}
            >
              ×
            </button>
          )}
        </span>
      ))}
      {!disabled && value.length < 12 && (
        <input
          type="text"
          className="tag-input"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={onKeyDown}
          onBlur={() => draft.trim() && commit(draft)}
          placeholder={value.length ? (compact ? '+ 关键词' : '继续添加…') : placeholder}
          maxLength={40}
        />
      )}
    </div>
  );
}
