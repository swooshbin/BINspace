import { useState } from 'react';
import {
  IconSparkles,
  IconVideo,
  IconImage,
  IconPlus,
  IconEdit,
  IconTrash,
  IconFolder,
  IconCloud,
  IconStar,
  Logo,
  IconMenu,
} from '../icons';
import { colorOf } from '../utils';

function CatRow({ c, kind, count, active, actions }) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(c.name);
  const base = kind === 'image' ? '#/images' : '#/videos';

  if (editing)
    return (
      <form
        className="sb-input-row"
        onSubmit={(e) => {
          e.preventDefault();
          actions.renameCategory(c.id, name);
          setEditing(false);
        }}
      >
        <input
          autoFocus
          value={name}
          onChange={(e) => setName(e.target.value)}
          onBlur={() => setEditing(false)}
          onKeyDown={(e) => e.key === 'Escape' && setEditing(false)}
          maxLength={20}
        />
      </form>
    );
  return (
    <a className={`sb-item cat ${active ? 'active' : ''}`} href={`${base}/${c.id}`} title={c.name}>
      <span className="cat-dot" style={{ '--dot': colorOf(c.name) }}>
        {c.name.slice(0, 1)}
      </span>
      <span className="sb-label">{c.name}</span>
      <span className="sb-count">{count || 0}</span>
      <span className="sb-actions" onClick={(e) => e.preventDefault()}>
        <button
          title="重命名"
          aria-label="重命名分类"
          onClick={() => {
            setName(c.name);
            setEditing(true);
          }}
        >
          <IconEdit width="14" height="14" />
        </button>
        <button title="删除分类" aria-label="删除分类" onClick={() => actions.deleteCategory(c)}>
          <IconTrash width="14" height="14" />
        </button>
      </span>
    </a>
  );
}

function MediaGroup({ kind, title, icon, categories, counts, activeKind, activeCat, actions }) {
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState('');
  const base = kind === 'image' ? '#/images' : '#/videos';
  const allLabel = kind === 'image' ? '全部图片' : '全部视频';
  const isAll = activeKind === kind && activeCat === 'all';
  const isNone = activeKind === kind && activeCat === 'none';

  const submitNew = async (e) => {
    e.preventDefault();
    if (newName.trim()) await actions.addCategory(newName, kind);
    setNewName('');
    setAdding(false);
  };

  return (
    <div className="sb-section">
      <div className="sb-title">
        <span>{title}</span>
        <button
          className="icon-btn xs"
          title={`新建${title}分类`}
          aria-label={`新建${title}分类`}
          onClick={() => setAdding(true)}
        >
          <IconPlus width="15" height="15" />
        </button>
      </div>
      <div className="sb-list">
        <a className={`sb-item ${isAll ? 'active' : ''}`} href={base}>
          {icon}
          <span className="sb-label">{allLabel}</span>
          <span className="sb-count">{counts.all || 0}</span>
        </a>
        {counts.none > 0 && (
          <a className={`sb-item ${isNone ? 'active' : ''}`} href={`${base}/none`}>
            <IconFolder width="17" height="17" />
            <span className="sb-label">未分类</span>
            <span className="sb-count">{counts.none}</span>
          </a>
        )}
        {categories.map((c) => (
          <CatRow
            key={c.id}
            c={c}
            kind={kind}
            count={counts[c.id]}
            active={activeKind === kind && activeCat === c.id}
            actions={actions}
          />
        ))}
      </div>
      {adding ? (
        <form className="sb-input-row" onSubmit={submitNew}>
          <input
            autoFocus
            placeholder={`新${title}分类，回车确认`}
            value={newName}
            maxLength={20}
            onChange={(e) => setNewName(e.target.value)}
            onBlur={submitNew}
            onKeyDown={(e) => e.key === 'Escape' && (setNewName(''), setAdding(false))}
          />
        </form>
      ) : (
        <button className="sb-item add" onClick={() => setAdding(true)}>
          <IconPlus width="16" height="16" />
          <span className="sb-label">新建分类</span>
        </button>
      )}
    </div>
  );
}

export default function Sidebar({
  mode,
  open,
  onClose,
  categories,
  counts,
  favorites = [],
  activePage,
  activeKind,
  activeCat,
  activeFavFilter = 'all',
  activeWatchId = null,
  actions,
  isCloud,
}) {
  const videoCats = categories.filter((c) => c.kind === 'video');
  const imageCats = categories.filter((c) => c.kind === 'image');
  const favCounts = counts.fav || { all: 0, image: 0, video: 0 };

  if (mode === 'mini')
    return (
      <nav className="rail" aria-label="快捷导航">
        <a className={`rail-item ${activePage === 'brand' ? 'active' : ''}`} href="#/" title="主页">
          <IconSparkles />
          <span>主页</span>
        </a>
        <a
          className={`rail-item ${activePage === 'favorites' ? 'active' : ''}`}
          href="#/favorites"
          title={`收藏栏 (${favCounts.all || 0})`}
        >
          <IconStar filled={favCounts.all > 0} className={favCounts.all > 0 ? 'star-gold' : ''} />
          <span>收藏</span>
        </a>
        <a
          className={`rail-item ${activePage === 'browse' && activeKind === 'video' ? 'active' : ''}`}
          href="#/videos"
          title="视频类"
        >
          <IconVideo />
          <span>视频类</span>
        </a>
        <a
          className={`rail-item ${activePage === 'browse' && activeKind === 'image' ? 'active' : ''}`}
          href="#/images"
          title="图片类"
        >
          <IconImage />
          <span>图片类</span>
        </a>
        <div className="rail-cats">
          {(activeKind === 'image' ? imageCats : videoCats).map((c) => (
            <a
              key={c.id}
              className={`rail-item ${activePage === 'browse' && activeCat === c.id ? 'active' : ''}`}
              href={`#/${c.kind === 'image' ? 'images' : 'videos'}/${c.id}`}
              title={`${c.name} (${counts[c.kind]?.[c.id] || 0})`}
            >
              <span className="cat-dot lg" style={{ '--dot': colorOf(c.name) }}>
                {c.name.slice(0, 1)}
              </span>
              <span>{c.name}</span>
            </a>
          ))}
        </div>
      </nav>
    );

  const body = (
    <nav className="sidebar" aria-label="侧边栏">
      {mode === 'drawer' && (
        <div className="drawer-head">
          <button className="icon-btn" onClick={onClose} aria-label="关闭侧边栏">
            <IconMenu />
          </button>
          <a className="logo" href="#/">
            <Logo size={26} />
            <span className="logo-word">IF Creative</span>
          </a>
        </div>
      )}

      <div className="sb-section">
        <a className={`sb-item ${activePage === 'brand' ? 'active' : ''}`} href="#/">
          <IconSparkles width="18" height="18" />
          <span className="sb-label">搜索主页</span>
        </a>
      </div>

      {/* 左侧收藏栏：一键查看全部收藏，并直接列出所有已收藏的素材 */}
      <div className="sb-section sb-fav-section">
        <div className="sb-title">
          <span>收藏栏</span>
          {favCounts.all > 0 && (
            <a className="sb-title-link" href="#/favorites">
              全部
            </a>
          )}
        </div>
        <div className="sb-list">
          <a
            className={`sb-item ${activePage === 'favorites' && activeFavFilter === 'all' ? 'active' : ''}`}
            href="#/favorites"
          >
            <IconStar
              width="17"
              height="17"
              filled={favCounts.all > 0}
              className={favCounts.all > 0 ? 'star-gold' : ''}
            />
            <span className="sb-label">我的收藏</span>
            <span className="sb-count">{favCounts.all || 0}</span>
          </a>
        </div>

        {favorites.length > 0 ? (
          <div className="sb-fav-list" aria-label="已收藏素材列表">
            {favorites.map((v) => (
              <a
                key={v.id}
                className={`sb-fav-item ${activeWatchId === v.id ? 'active' : ''}`}
                href={`#/watch/${v.id}`}
                title={v.title}
              >
                <span className="sb-fav-thumb">
                  {v.thumb_url ? (
                    <img src={v.thumb_url} alt="" loading="lazy" />
                  ) : v.media_type === 'image' ? (
                    <IconImage width="14" height="14" />
                  ) : (
                    <IconVideo width="14" height="14" />
                  )}
                </span>
                <span className="sb-fav-meta">
                  <span className="sb-fav-name">{v.title}</span>
                  <span className="sb-fav-sub">{v.media_type === 'image' ? '图片' : '视频'}</span>
                </span>
                <button
                  type="button"
                  className="sb-fav-remove"
                  title="取消收藏"
                  aria-label={`取消收藏 ${v.title}`}
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    actions.toggleFavorite?.(v);
                  }}
                >
                  <IconStar filled width="13" height="13" />
                </button>
              </a>
            ))}
          </div>
        ) : (
          <p className="sb-fav-empty">点击任意素材的星标即可收藏</p>
        )}
      </div>

      <MediaGroup
        kind="video"
        title="视频类"
        icon={<IconVideo width="18" height="18" />}
        categories={videoCats}
        counts={counts.video}
        activeKind={activePage === 'browse' || activePage === 'watch' ? activeKind : null}
        activeCat={activeCat}
        actions={actions}
      />

      <MediaGroup
        kind="image"
        title="图片类"
        icon={<IconImage width="18" height="18" />}
        categories={imageCats}
        counts={counts.image}
        activeKind={activePage === 'browse' || activePage === 'watch' ? activeKind : null}
        activeCat={activeCat}
        actions={actions}
      />

      <div className="sb-foot">
        <div className={`mode ${isCloud ? 'cloud' : 'local'}`}>
          <i />
          {isCloud ? (
            <>
              <IconCloud width="14" height="14" /> 云端实时同步
            </>
          ) : (
            '当前为本地浏览器存储'
          )}
        </div>
        <p>拖拽视频或图片到窗口即可上传</p>
      </div>
    </nav>
  );

  if (mode === 'drawer')
    return (
      <>
        <div className={`scrim ${open ? 'show' : ''}`} onClick={onClose} />
        <div className={`drawer ${open ? 'open' : ''}`}>{body}</div>
      </>
    );
  return body;
}
