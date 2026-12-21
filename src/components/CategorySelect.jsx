import { useState } from 'react';

export default function CategorySelect({ value, onChange, categories, onAddCategory, disabled }) {
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');

  if (creating)
    return (
      <div className="cat-create">
        <input
          autoFocus
          value={name}
          maxLength={20}
          placeholder="新分类名称"
          onChange={(e) => setName(e.target.value)}
          onKeyDown={async (e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              const c = await onAddCategory(name);
              if (c) onChange(c.id);
              setCreating(false);
              setName('');
            } else if (e.key === 'Escape') setCreating(false);
          }}
        />
        <button
          type="button"
          className="btn sm primary"
          onClick={async () => {
            const c = await onAddCategory(name);
            if (c) onChange(c.id);
            setCreating(false);
            setName('');
          }}
        >
          创建
        </button>
        <button type="button" className="btn sm" onClick={() => setCreating(false)}>取消</button>
      </div>
    );

  return (
    <select
      value={value || ''}
      disabled={disabled}
      onChange={(e) => (e.target.value === '__new' ? setCreating(true) : onChange(e.target.value))}
    >
      <option value="">未分类</option>
      {categories.map((c) => (
        <option key={c.id} value={c.id}>{c.name}</option>
      ))}
      <option value="__new">＋ 新建分类…</option>
    </select>
  );
}
