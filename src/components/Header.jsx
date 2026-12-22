import { useEffect, useState } from 'react';
import { IconMenu, IconSearch, IconUpload, IconSun, IconMoon, IconClose, Logo } from '../icons';

export default function Header({ q, onSearch, onMenu, onUpload, theme, onTheme, activeTab, minimal = false }) {
  const [val, setVal] = useState(q);
  useEffect(() => setVal(q), [q]);

  const submit = (e) => {
    e.preventDefault();
    onSearch(val.trim(), true);
  };

  return (
    <header className={`header ${minimal ? 'minimal' : ''}`}>
      <div className="h-left">
        <button className="icon-btn" onClick={onMenu} title="切换侧边栏" aria-label="切换侧边栏">
          <IconMenu />
        </button>
        {!minimal && (
          <>
            <a className="logo" href="#/" onClick={() => onSearch('', false)}>
              <Logo size={28} />
              <span className="logo-word">IF Creative</span>
            </a>
            <nav className="top-nav" aria-label="主栏目">
              <a href="#/" className={activeTab === 'brand' ? 'active' : ''}>
                主页
              </a>
              <a href="#/favorites" className={activeTab === 'favorites' ? 'active' : ''}>
                收藏
              </a>
              <a href="#/videos" className={activeTab === 'video' ? 'active' : ''}>
                视频
              </a>
              <a href="#/images" className={activeTab === 'image' ? 'active' : ''}>
                图片
              </a>
              <a href="#/prompts" className={activeTab === 'prompt' ? 'active' : ''}>
                提示词
              </a>
            </nav>
          </>
        )}
      </div>

      {minimal ? (
        <div className="search-spacer" />
      ) : (
        <form className="search" onSubmit={submit}>
          <div className="search-pill">
            <IconSearch className="search-ico" />
            <input
              value={val}
              onChange={(e) => {
                setVal(e.target.value);
                onSearch(e.target.value.trim(), false);
              }}
              placeholder="搜索视频、图片、提示词、分类或 #关键词"
              aria-label="搜索素材"
            />
            {val && (
              <button
                type="button"
                className="search-clear"
                onClick={() => {
                  setVal('');
                  onSearch('', false);
                }}
                title="清除搜索"
                aria-label="清除搜索"
              >
                <IconClose width="14" height="14" />
              </button>
            )}
          </div>
        </form>
      )}

      <div className="h-right">
        <button
          className="icon-btn"
          onClick={onTheme}
          title={theme === 'dark' ? '切换浅色外观' : '切换深色外观'}
          aria-label={theme === 'dark' ? '切换浅色外观' : '切换深色外观'}
        >
          {theme === 'dark' ? <IconSun /> : <IconMoon />}
        </button>
        {minimal ? (
          <button className="icon-btn" onClick={onUpload} title="上传素材" aria-label="上传素材">
            <IconUpload width="19" height="19" />
          </button>
        ) : (
          <button className="btn accent upload-btn" onClick={onUpload}>
            <IconUpload width="16" height="16" />
            <span>上传素材</span>
          </button>
        )}
      </div>
    </header>
  );
}
