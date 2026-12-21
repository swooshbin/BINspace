import { useEffect, useState } from 'react';
import { Logo } from '../icons';

// 首次进入时的 Apple 风格 Logo 动态加载页
export default function SplashLoader({ loading }) {
  const [minElapsed, setMinElapsed] = useState(false);
  const [maxElapsed, setMaxElapsed] = useState(false);
  const [gone, setGone] = useState(false);

  useEffect(() => {
    const t1 = setTimeout(() => setMinElapsed(true), 780);
    const t2 = setTimeout(() => setMaxElapsed(true), 2400);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, []);

  const hiding = maxElapsed || (!loading && minElapsed);

  useEffect(() => {
    if (!hiding) return;
    const t = setTimeout(() => setGone(true), 460);
    return () => clearTimeout(t);
  }, [hiding]);

  if (gone) return null;

  return (
    <div className={`splash ${hiding ? 'hide' : ''}`} aria-live="polite" aria-label="IF Creative 正在加载">
      <div className="splash-inner">
        <div className="splash-logo-stage">
          <div className="splash-aura" />
          <div className="splash-ring" />
          <Logo size={84} className="splash-logo" />
        </div>
        <div className="splash-brand">IF Creative</div>
        <div className="splash-sub">视频与图片创意素材空间</div>
        <div className="splash-bar">
          <i />
        </div>
      </div>
    </div>
  );
}
