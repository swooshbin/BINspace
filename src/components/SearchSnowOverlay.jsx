import { useEffect, useRef } from 'react';

const PAD_X = 12;
const LEDGE_Y = 114; // 与搜索框顶部边缘精确对齐
const CANVAS_H = 130; // 底部多留 16px 供积雪自然垂挂在搜索框圆角上缘
const BINS = 72;
const FLAKE_COUNT = 36;

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

// 模拟胶囊搜索框顶部圆角肩线，让积雪贴合圆角自然收尾
function pillTopY(u, span) {
  const r = 16;
  const distLeft = u * span;
  const distRight = (1 - u) * span;
  const edge = Math.min(distLeft, distRight);
  if (edge >= r) return LEDGE_Y;
  const dx = r - edge;
  const dy = r - Math.sqrt(Math.max(0, r * r - dx * dx));
  return LEDGE_Y + dy * 0.25;
}

function drawCrystal(ctx, x, y, r, rot) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    const cx = Math.cos(a) * r;
    const cy = Math.sin(a) * r;
    ctx.moveTo(0, 0);
    ctx.lineTo(cx, cy);
  }
  ctx.stroke();
  ctx.restore();
}

/**
 * 搜索框顶部持续飘雪 + 自然堆积积雪小动画（参考冬季提示词框下雪积雪效果）
 * - 实时物理飘落与风摆，雪花落在搜索框上沿后缓慢堆积并平滑融合
 * - 针对浅色/深色主题分别优化冰蓝/月白高光，浅色极简背景下依然清晰通透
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

    let width = canvas.parentElement?.clientWidth || 616;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      const parentW = canvas.parentElement?.clientWidth || 616;
      width = parentW + PAD_X * 2;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(CANVAS_H * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${CANVAS_H}px`;
    };
    resize();

    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
    if (ro && canvas.parentElement) ro.observe(canvas.parentElement);

    // 初始自然积雪轮廓（打开页面即可看到柔和起伏的雪顶，随后随飘雪持续微增/融整）
    const bins = new Float32Array(BINS);
    const targetBase = new Float32Array(BINS);
    for (let i = 0; i < BINS; i++) {
      const u = i / (BINS - 1);
      const env = smoothstep(0.0, 0.08, u) * smoothstep(0.0, 0.08, 1 - u);
      const wave =
        4.6 +
        Math.sin(u * Math.PI * 3.0 + 0.4) * 1.9 +
        Math.sin(u * Math.PI * 7.0 + 1.2) * 0.9 +
        Math.cos(u * Math.PI * 5.0 - 0.5) * 1.1;
      targetBase[i] = Math.max(0, wave * env);
      bins[i] = targetBase[i] * 0.85;
    }

    const makeFlake = (randomY = false) => {
      const isCrystal = Math.random() < 0.3;
      const size = isCrystal ? 2.6 + Math.random() * 2.1 : 1.4 + Math.random() * 2.3;
      return {
        x: PAD_X + Math.random() * Math.max(width - PAD_X * 2, 120),
        y: randomY ? Math.random() * (LEDGE_Y - 6) : -6 - Math.random() * 28,
        r: size,
        vy: 14 + Math.random() * 18 + size * 1.8,
        swayAmp: 6 + Math.random() * 12,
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
      const spanLeft = PAD_X + 22;
      const spanRight = width - PAD_X - 22;
      const span = Math.max(spanRight - spanLeft, 60);

      // 1) 更新飘落雪花与落雪积雪物理
      for (const f of flakes) {
        f.y += f.vy * dt;
        f.x += Math.sin(elapsed * f.swayFreq + f.phase) * f.swayAmp * dt;
        f.rot += f.vrot * dt;

        const u = (f.x - spanLeft) / span;
        let hit = false;
        if (u >= 0.02 && u <= 0.98) {
          const idx = Math.round(u * (BINS - 1));
          const surfaceY = pillTopY(u, span) - bins[idx];
          if (f.y >= surfaceY) {
            hit = true;
            // 在落点产生柔和高斯积雪增量
            const dep = 0.28 + f.r * 0.07;
            for (let k = -3; k <= 3; k++) {
              const j = idx + k;
              if (j > 1 && j < BINS - 2) {
                const w = Math.exp(-(k * k) / 3.2);
                bins[j] = Math.min(12.5, bins[j] + dep * w);
              }
            }
            if (puffs.length < 18) {
              puffs.push({ x: f.x, y: surfaceY, life: 0, maxLife: 0.48, r: 2.2 + f.r * 0.6 });
            }
          }
        } else if (f.y > LEDGE_Y + 8) {
          hit = true;
        }

        if (hit) {
          const nf = makeFlake(false);
          Object.assign(f, nf);
        }
      }

      // 2) 积雪平滑扩散与自然微沉（始终保持蓬松饱满且不过高）
      for (let i = 1; i < BINS - 1; i++) {
        const u = i / (BINS - 1);
        const env = smoothstep(0.0, 0.08, u) * smoothstep(0.0, 0.08, 1 - u);
        const avg = (bins[i - 1] + bins[i + 1]) * 0.5;
        bins[i] += (avg - bins[i]) * Math.min(1, dt * 3.2);
        const maxH = 11.8 * env;
        if (bins[i] > maxH) bins[i] = maxH;
        // 超出基础厚度的部分缓慢压实融化，保证长期循环动态平衡
        const eq = targetBase[i] * 1.12;
        if (bins[i] > eq) {
          bins[i] -= (bins[i] - eq) * dt * 0.14;
        } else if (bins[i] < targetBase[i] * 0.85) {
          bins[i] += (targetBase[i] * 0.85 - bins[i]) * dt * 0.2;
        }
      }
      bins[0] = 0;
      bins[BINS - 1] = 0;

      // 更新落雪微光粒子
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
        const fadeIn = smoothstep(-4, 24, f.y);
        const fadeOut = 1 - smoothstep(LEDGE_Y - 6, LEDGE_Y + 8, f.y);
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
          if (!isDark) {
            // 浅色背景先画极淡冰蓝光晕，再画纯白雪核，确保纯白页面清晰可见
            ctx.fillStyle = `rgba(138, 192, 246, ${a * 0.48})`;
            ctx.beginPath();
            ctx.arc(f.x, f.y, f.r * 1.38, 0, Math.PI * 2);
            ctx.fill();
          } else {
            ctx.fillStyle = `rgba(186, 224, 255, ${a * 0.26})`;
            ctx.beginPath();
            ctx.arc(f.x, f.y, f.r * 1.55, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.fillStyle = `rgba(255, 255, 255, ${a * 0.96})`;
          ctx.beginPath();
          ctx.arc(f.x, f.y, f.r * 0.85, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 3b) 渲染搜索框顶部积雪层（顶部平滑雪坡 + 底部自然微垂波浪雪檐）
      const ptsTop = [];
      const ptsBot = [];
      for (let i = 0; i < BINS; i++) {
        const u = i / (BINS - 1);
        const x = spanLeft + u * span;
        const baseY = pillTopY(u, span);
        const env = smoothstep(0.0, 0.08, u) * smoothstep(0.0, 0.08, 1 - u);
        ptsTop.push([x, baseY - bins[i]]);
        const drape = (1.6 + Math.sin(u * Math.PI * 9 + 0.5) * 1.35 + Math.cos(u * Math.PI * 15) * 0.55) * env;
        ptsBot.push([x, baseY + drape]);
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

      // 积雪主体渐变 + 柔和落影
      const grad = ctx.createLinearGradient(0, LEDGE_Y - 12, 0, LEDGE_Y + 4);
      if (isDark) {
        grad.addColorStop(0, '#FFFFFF');
        grad.addColorStop(0.65, '#EAF4FF');
        grad.addColorStop(1, '#C5DFFB');
      } else {
        grad.addColorStop(0, '#FFFFFF');
        grad.addColorStop(0.55, '#F3F8FF');
        grad.addColorStop(1, '#D8EAFF');
      }

      ctx.save();
      ctx.shadowColor = isDark ? 'rgba(170, 215, 255, 0.35)' : 'rgba(90, 140, 204, 0.28)';
      ctx.shadowBlur = isDark ? 8 : 6;
      ctx.shadowOffsetY = 2;
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.restore();

      // 积雪顶部细腻冰蓝描边（让浅色模式下白雪轮廓依然清透立体）
      ctx.beginPath();
      ctx.moveTo(ptsTop[0][0], ptsTop[0][1]);
      for (let i = 1; i < ptsTop.length - 1; i++) {
        const mx = (ptsTop[i][0] + ptsTop[i + 1][0]) * 0.5;
        const my = (ptsTop[i][1] + ptsTop[i + 1][1]) * 0.5;
        ctx.quadraticCurveTo(ptsTop[i][0], ptsTop[i][1], mx, my);
      }
      ctx.lineWidth = 1;
      ctx.strokeStyle = isDark ? 'rgba(255, 255, 255, 0.65)' : 'rgba(148, 194, 242, 0.58)';
      ctx.stroke();

      // 3c) 落雪微光涟漪
      for (const p of puffs) {
        const prog = p.life / p.maxLife;
        const a = (1 - prog) * 0.72;
        ctx.fillStyle = isDark
          ? `rgba(255, 255, 255, ${a})`
          : `rgba(148, 200, 252, ${a})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y - prog * 2, p.r * (0.6 + prog * 0.8), 0, Math.PI * 2);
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
