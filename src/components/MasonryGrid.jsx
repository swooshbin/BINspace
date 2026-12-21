import { useEffect, useMemo, useRef, useState } from 'react';

function calcCols(width, maxCols) {
  if (width >= 1340) return Math.min(5, maxCols);
  if (width >= 1040) return Math.min(4, maxCols);
  if (width >= 720) return Math.min(3, maxCols);
  if (width >= 420) return Math.min(2, maxCols);
  return 1;
}

/**
 * Pinterest 风格最短列瀑布流：
 * 保持每张图片原始宽高比（无裁切），按从左到右顺序自动放入当前最短列。
 */
export default function MasonryGrid({ items, maxCols = 5, renderItem }) {
  const ref = useRef(null);
  const [cols, setCols] = useState(() =>
    typeof window !== 'undefined' ? calcCols(Math.max(window.innerWidth - 260, 360), maxCols) : Math.min(4, maxCols)
  );

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => {
      const w = el.clientWidth;
      if (w > 0) setCols(calcCols(w, maxCols));
    };
    update();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(update);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, [maxCols]);

  const columns = useMemo(() => {
    const buckets = Array.from({ length: cols }, () => []);
    const heights = new Array(cols).fill(0);
    for (const item of items) {
      let minIdx = 0;
      for (let i = 1; i < cols; i++) {
        if (heights[i] < heights[minIdx]) minIdx = i;
      }
      buckets[minIdx].push(item);
      const ratio = item.width && item.height ? item.height / item.width : 1;
      // 限制极端长图的估算权值，但渲染仍使用真实比例；加 0.24 估算底部标签区高度
      heights[minIdx] += Math.min(Math.max(ratio, 0.28), 2.8) + 0.24;
    }
    return buckets;
  }, [items, cols]);

  return (
    <div className="masonry" ref={ref}>
      {columns.map((col, idx) => (
        <div className="masonry-col" key={idx}>
          {col.map((item) => renderItem(item))}
        </div>
      ))}
    </div>
  );
}

const SKELETON_RATIOS = [1.22, 0.72, 1.48, 0.85, 1.05, 0.56, 1.32, 0.94, 1.18, 0.68];

export function MasonrySkeleton({ count = 10, maxCols = 5 }) {
  const fakeItems = useMemo(
    () => Array.from({ length: count }, (_, i) => ({ id: i, width: 100, height: Math.round(SKELETON_RATIOS[i % SKELETON_RATIOS.length] * 100) })),
    [count]
  );
  return (
    <MasonryGrid
      items={fakeItems}
      maxCols={maxCols}
      renderItem={(it) => (
        <div className="pin-card skeleton" key={it.id}>
          <div className="pin-media" style={{ aspectRatio: `${it.width} / ${it.height}` }} />
          <div className="pin-footer">
            <div className="line short" style={{ marginBottom: 0, height: 12 }} />
          </div>
        </div>
      )}
    />
  );
}
