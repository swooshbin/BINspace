import { useEffect, useRef } from 'react';

const PAD_X = 12;
const LEDGE_Y = 118; // 与 .g-search-box 顶部外边缘精确 0px 对齐
const CANVAS_H = 152; // 底部留足 34px，确保左右 26px 圆角肩部的积雪绝不裁切
const BINS = 96;
const FLAKE_COUNT = 38;

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

// 精确复刻 CSS border-radius 胶囊顶部外轮廓（含左右真实圆弧肩线）
function pillRimY(boxX, boxW, radius) {
  const r = Math.min(radius, boxW * 0.5);
  if (boxX < r) {
    const dx = r - boxX;
    return LEDGE_Y + r - Math.sqrt(Math.max(0, r * r - dx * dx));
  }
  if (boxX > boxW - r) {
    const dx = boxX - (boxW - r);
    return LEDGE_Y + r - Math.sqrt(Math.max(0, r * r - dx * dx));
  }
  return LEDGE_Y;
}

// 胶囊顶部法线方向（让圆角肩部的雪层沿外法线厚度渐薄，而不是垂直变形）
function pillNormal(boxX, boxW, radius) {
  const r = Math.min(radius, boxW * 0.5);
  if (boxX < r) {
    const dx = boxX - r; // <= 0
    const dy = -Math.sqrt(Math.max(0.0001, r * r - dx * dx));
    return [dx / r, dy / r];
  }
  if (boxX > boxW - r) {
    const dx = boxX - (boxW - r); // >= 0
    const dy = -Math.sqrt(Math.max(0.0001, r * r - dx * dx));
    return [dx / r, dy / r];
  }
  return [0, -1];
}

function drawCrystal(ctx, x, y, r, rot) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.stroke();
  ctx.restore();
}

/**
 * 搜索框顶部持续飘雪 + 严丝合缝贴合胶囊圆角的自然积雪动画
 * - 实时读取 .g-search-box 真实宽高与 border-radius，沿精确圆弧方程绘制积雪与下缘
 * - 雪花落到搜索框顶部或圆角肩部后自然堆积并平滑融合
 */
export default function SearchSnowOverlay({ dark = false }) {
  const canvasRef = useRef(null);
  const darkRef = useRef(dark);
  darkRef.current = dark;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const getBoxMetrics = () => {
      const box = canvas.parentElement?.querySelector('.g-search-box');
      const boxW = box?.offsetWidth || canvas.parentElement?.clientWidth || 584;
      const boxH = box?.offsetHeight || 52;
      const cs = box ? getComputedStyle(box) : null;
      const parsedR = cs ? parseFloat(cs.borderTopLeftRadius) : 26;
      const radius = Number.isFinite(parsedR) && parsedR > 0 ? Math.min(parsedR, boxH / 2) : boxH / 2;
      return { boxW, boxH, radius };
    };

    let metrics = getBoxMetrics();
    let width = metrics.boxW + PAD_X * 2;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      metrics = getBoxMetrics();
      width = metrics.boxW + PAD_X * 2;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(CANVAS_H * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${CANVAS_H}px`;
    };
    resize();

    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
    const boxEl = canvas.parentElement?.querySelector('.g-search-box');
    if (ro && (boxEl || canvas.parentElement)) ro.observe(boxEl || canvas.parentElement);

    // 初始柔和自然的积雪轮廓：中间饱满，顺着左右圆弧肩线平滑收薄至 0
    const bins = new Float32Array(BINS);
    const targetBase = new Float32Array(BINS);
    for (let i = 0; i < BINS; i++) {
      const u = i / (BINS - 1);
      const env = smoothstep(0.0, 0.09, u) * smoothstep(0.0, 0.09, 1 - u);
      const wave =
        4.2 +
        Math.sin(u * Math.PI * 3.0 + 0.5) * 1.5 +
        Math.sin(u * Math.PI * 7.0 + 1.1) * 0.75 +
        Math.cos(u * Math.PI * 5.0 - 0.4) * 0.9;
      targetBase[i] = Math.max(0, wave * env);
      bins[i] = targetBase[i] * 0.92;
    }

    const makeFlake = (randomY = false) => {
      const isCrystal = Math.random() < 0.3;
      const size = isCrystal ? 2.5 + Math.random() * 2.0 : 1.3 + Math.random() * 2.2;
      return {
        x: PAD_X + Math.random() * Math.max(width - PAD_X * 2, 120),
        y: randomY ? Math.random() * (LEDGE_Y - 6) : -6 - Math.random() * 28,
        r: size,
        vy: 14 + Math.random() * 18 + size * 1.8,
        swayAmp: 6 + Math.random() * 11,
        swayFreq: 0.7 + Math.random() * 1.1,
        phase: Math.random() * Math.PI * 2,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 1.4,
        alpha: 0.58 + Math.random() * 0.4,
        isCrystal,
      };
    };

    const flakes = Array.from({ length: FLAKE_COUNT }, () => makeFlake(true));
    const puffs = [];

    let rafId = 0;
    let lastTs = performance.now();
    let elapsed = 0;

    const frame = (ts) => {
      rafId = requestAnimationFrame(frame);
      if (document.visibilityState === 'hidden') {
        lastTs = ts;
        return;
      }
      const dt = Math.min((ts - lastTs) / 1000, 0.05);
      lastTs = ts;
      elapsed += dt;

      const isDark = darkRef.current;
      // 动态跟踪可能变化的圆角（例如打开下拉联想时 radius 从 26px 变为 24px）
      metrics = getBoxMetrics();
      const { boxW, radius } = metrics;

      // 积雪起止位置：顺着左右圆弧一直贴合到 ~52° 斜坡处（约距左右端点 0.32 * R）自然收尖
      const inset = Math.round(radius * 0.32);
      const spanStart = inset; // 相对 box 左边缘
      const spanEnd = boxW - inset;
      const span = Math.max(spanEnd - spanStart, 60);

      // 1) 更新飘落雪花与落雪积雪物理
      for (const f of flakes) {
        f.y += f.vy * dt;
        f.x += Math.sin(elapsed * f.swayFreq + f.phase) * f.swayAmp * dt;
        f.rot += f.vrot * dt;

        const boxX = f.x - PAD_X;
        const u = (boxX - spanStart) / span;
        let hit = false;
        if (u >= 0.02 && u <= 0.98) {
          const idx = Math.round(u * (BINS - 1));
          const rimY = pillRimY(boxX, boxW, radius);
          const surfaceY = rimY - bins[idx];
          if (f.y >= surfaceY) {
            hit = true;
            const dep = 0.26 + f.r * 0.06;
            for (let k = -3; k <= 3; k++) {
              const j = idx + k;
              if (j > 1 && j < BINS - 2) {
                const w = Math.exp(-(k * k) / 3.4);
                bins[j] = Math.min(11.0, bins[j] + dep * w);
              }
            }
            if (puffs.length < 18) {
              puffs.push({ x: f.x, y: surfaceY, life: 0, maxLife: 0.45, r: 2.0 + f.r * 0.55 });
            }
          }
        } else if (f.y > LEDGE_Y + 12) {
          hit = true;
        }

        if (hit) {
          Object.assign(f, makeFlake(false));
        }
      }

      // 2) 积雪平滑扩散与动态平衡
      for (let i = 1; i < BINS - 1; i++) {
        const u = i / (BINS - 1);
        const env = smoothstep(0.0, 0.09, u) * smoothstep(0.0, 0.09, 1 - u);
        const avg = (bins[i - 1] + bins[i + 1]) * 0.5;
        bins[i] += (avg - bins[i]) * Math.min(1, dt * 3.4);
        const maxH = 10.5 * env;
        if (bins[i] > maxH) bins[i] = maxH;
        const eq = targetBase[i] * 1.1;
        if (bins[i] > eq) {
          bins[i] -= (bins[i] - eq) * dt * 0.15;
        } else if (bins[i] < targetBase[i] * 0.88) {
          bins[i] += (targetBase[i] * 0.88 - bins[i]) * dt * 0.22;
        }
      }
      bins[0] = 0;
      bins[BINS - 1] = 0;

      for (let i = puffs.length - 1; i >= 0; i--) {
        puffs[i].life += dt;
        if (puffs[i].life >= puffs[i].maxLife) puffs.splice(i, 1);
      }

      // 3) 渲染 Canvas
      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, width, CANVAS_H);

      // 3a) 渲染飘落雪花
      for (const f of flakes) {
        const fadeIn = smoothstep(-4, 26, f.y);
        const fadeOut = 1 - smoothstep(LEDGE_Y - 4, LEDGE_Y + 10, f.y);
        const a = f.alpha * fadeIn * fadeOut;
        if (a <= 0.02) continue;

        if (f.isCrystal) {
          ctx.lineWidth = 1.1;
          ctx.lineCap = 'round';
          ctx.strokeStyle = isDark
            ? `rgba(240, 248, 255, ${a * 0.92})`
            : `rgba(122, 178, 238, ${a * 0.82})`;
          drawCrystal(ctx, f.x, f.y, f.r, f.rot);
          ctx.fillStyle = `rgba(255, 255, 255, ${a})`;
          ctx.beginPath();
          ctx.arc(f.x, f.y, f.r * 0.28, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = isDark
            ? `rgba(186, 224, 255, ${a * 0.25})`
            : `rgba(138, 192, 246, ${a * 0.46})`;
          ctx.beginPath();
          ctx.arc(f.x, f.y, f.r * (isDark ? 1.5 : 1.35), 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = `rgba(255, 255, 255, ${a * 0.96})`;
          ctx.beginPath();
          ctx.arc(f.x, f.y, f.r * 0.85, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 3b) 渲染严丝合缝的胶囊顶部积雪层：
      //     - 底部轮廓紧贴真实 pillRimY（加 1px 盖住搜索框 1px 边框 + 柔和微垂雪檐）
      //     - 顶部轮廓沿胶囊外法线生长，左右顺着 26px 圆弧自然收尖归零
      const ptsTop = [];
      const ptsBot = [];
      for (let i = 0; i < BINS; i++) {
        const u = i / (BINS - 1);
        const boxX = spanStart + u * span;
        const cx = PAD_X + boxX;
        const rimY = pillRimY(boxX, boxW, radius);
        const [nx, ny] = pillNormal(boxX, boxW, radius);
        const env = smoothstep(0.0, 0.09, u) * smoothstep(0.0, 0.09, 1 - u);
        const thick = bins[i];

        // 外轮廓沿法线偏移，确保左右圆角处的积雪像披在圆弧上的真雪一样贴合
        ptsTop.push([cx + nx * thick * 0.45, rimY + ny * thick]);

        // 内下缘：至少覆盖 +1.2px 盖住搜索框 1px 上边框，再叠加细腻波浪雪檐
        const ripple = (1.35 + Math.sin(u * Math.PI * 10 + 0.6) * 0.85 + Math.cos(u * Math.PI * 16) * 0.35) * env;
        const innerX = cx - nx * Math.min(1.2, ripple * 0.4);
        const innerY = rimY + 0.8 * env + ripple;
        ptsBot.push([innerX, innerY]);
      }

      ctx.beginPath();
      ctx.moveTo(ptsTop[0][0], ptsTop[0][1]);
      for (let i = 1; i < ptsTop.length - 1; i++) {
        const mx = (ptsTop[i][0] + ptsTop[i + 1][0]) * 0.5;
        const my = (ptsTop[i][1] + ptsTop[i + 1][1]) * 0.5;
        ctx.quadraticCurveTo(ptsTop[i][0], ptsTop[i][1], mx, my);
      }
      ctx.lineTo(ptsTop[ptsTop.length - 1][0], ptsTop[ptsTop.length - 1][1]);

      for (let i = ptsBot.length - 1; i > 0; i--) {
        const mx = (ptsBot[i][0] + ptsBot[i - 1][0]) * 0.5;
        const my = (ptsBot[i][1] + ptsBot[i - 1][1]) * 0.5;
        ctx.quadraticCurveTo(ptsBot[i][0], ptsBot[i][1], mx, my);
      }
      ctx.closePath();

      const grad = ctx.createLinearGradient(0, LEDGE_Y - 10, 0, LEDGE_Y + 8);
      if (isDark) {
        grad.addColorStop(0, '#FFFFFF');
        grad.addColorStop(0.55, '#EEF6FF');
        grad.addColorStop(1, '#C9E1FB');
      } else {
        grad.addColorStop(0, '#FFFFFF');
        grad.addColorStop(0.55, '#F2F8FF');
        grad.addColorStop(1, '#D6E9FF');
      }

      ctx.save();
      ctx.shadowColor = isDark ? 'rgba(175, 218, 255, 0.32)' : 'rgba(90, 140, 204, 0.25)';
      ctx.shadowBlur = isDark ? 6 : 5;
      ctx.shadowOffsetY = 1.5;
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.restore();

      // 顶部柔和冰晶高光描边
      ctx.beginPath();
      ctx.moveTo(ptsTop[0][0], ptsTop[0][1]);
      for (let i = 1; i < ptsTop.length - 1; i++) {
        const mx = (ptsTop[i][0] + ptsTop[i + 1][0]) * 0.5;
        const my = (ptsTop[i][1] + ptsTop[i + 1][1]) * 0.5;
        ctx.quadraticCurveTo(ptsTop[i][0], ptsTop[i][1], mx, my);
      }
      ctx.lineTo(ptsTop[ptsTop.length - 1][0], ptsTop[ptsTop.length - 1][1]);
      ctx.lineWidth = 0.9;
      ctx.strokeStyle = isDark ? 'rgba(255, 255, 255, 0.7)' : 'rgba(148, 194, 242, 0.55)';
      ctx.stroke();

      // 3c) 落雪微光涟漪
      for (const p of puffs) {
        const prog = p.life / p.maxLife;
        const a = (1 - prog) * 0.72;
        ctx.fillStyle = isDark ? `rgba(255, 255, 255, ${a})` : `rgba(148, 200, 252, ${a})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y - prog * 2, p.r * (0.6 + prog * 0.75), 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    };

    rafId = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(rafId);
      ro?.disconnect();
    };
  }, []);

  return <canvas ref={canvasRef} className="g-snow-canvas" aria-hidden="true" />;
}
