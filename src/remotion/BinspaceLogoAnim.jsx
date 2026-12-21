import { AbsoluteFill, Easing, interpolate, useCurrentFrame, useVideoConfig } from 'remotion';
import { Player } from '@remotion/player';

export const LOGO_FPS = 60;
export const LOGO_DURATION = 5 * LOGO_FPS; // 5s seamless loop (300 frames @ 60fps)
export const LOGO_WIDTH = 560;
export const LOGO_HEIGHT = 216;

const CLAMP = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' };
const EASE_OUT = Easing.bezier(0.22, 1, 0.36, 1);
const EASE_IN_OUT = Easing.bezier(0.45, 0, 0.55, 1);
const EASE_BOUNCE = Easing.spring({ damping: 12, stiffness: 180, mass: 0.9 });
const EASE_SOFT_SPRING = Easing.spring({ damping: 16, stiffness: 140, mass: 1 });

// 生成 4 角圆润星形路径（完美 90° 对称，旋转 90° 即可无缝循环）
function sparklePath(cx, cy, r, inner = 0.24) {
  const k = r * inner;
  return [
    `M ${cx} ${cy - r}`,
    `Q ${cx + k} ${cy - k} ${cx + r} ${cy}`,
    `Q ${cx + k} ${cy + k} ${cx} ${cy + r}`,
    `Q ${cx - k} ${cy + k} ${cx - r} ${cy}`,
    `Q ${cx - k} ${cy - k} ${cx} ${cy - r}`,
    'Z',
  ].join(' ');
}

// 左侧蓝色 "i" 小人：呼吸、头部弹跳点头、俏皮眨眼、看向星星
function BlueBuddy() {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const phase = (frame / durationInFrames) * Math.PI * 2;
  const breath = Math.sin(phase);

  // 身体弹性随动（在小绿起跳后 + 自己兴奋点头时呼应）
  const bodyScaleY = interpolate(
    frame,
    [2.15 * fps, 2.35 * fps, 2.58 * fps, 2.85 * fps, 3.2 * fps],
    [1, 0.93, 1.06, 0.98, 1],
    {
      ...CLAMP,
      easing: [EASE_IN_OUT, EASE_BOUNCE, EASE_IN_OUT, EASE_OUT],
      output: 'perceptual-scale',
    }
  );
  const bodyScaleX = 2 - bodyScaleY; // 保持体积守恒的挤压拉伸

  // 头部脱离弹跳 + 兴奋歪头点头
  const headJumpY = interpolate(
    frame,
    [2.15 * fps, 2.32 * fps, 2.6 * fps, 2.9 * fps, 3.25 * fps],
    [0, 5, -20, 3, 0],
    {
      ...CLAMP,
      easing: [EASE_IN_OUT, EASE_BOUNCE, EASE_SOFT_SPRING, EASE_OUT],
    }
  );
  const headTilt = interpolate(
    frame,
    [0.35 * fps, 0.95 * fps, 1.65 * fps, 2.2 * fps, 2.55 * fps, 2.95 * fps, 3.55 * fps],
    [0, 5.5, 9, 4, -9.5, 7, 0],
    {
      ...CLAMP,
      easing: [EASE_IN_OUT, EASE_IN_OUT, EASE_IN_OUT, EASE_OUT, EASE_IN_OUT, EASE_OUT],
    }
  );

  // 眼睛：自然眨眼（0.55s）+ 兴奋双眨眼（2.72s & 3.02s）
  const blink1 = interpolate(frame, [0.5 * fps, 0.57 * fps, 0.65 * fps], [1, 0.08, 1], CLAMP);
  const blink2 = interpolate(frame, [2.68 * fps, 2.74 * fps, 2.82 * fps], [1, 0.08, 1], CLAMP);
  const blink3 = interpolate(frame, [2.98 * fps, 3.04 * fps, 3.12 * fps], [1, 0.08, 1], CLAMP);
  const eyeScaleY = Math.min(blink1, blink2, blink3);

  // 视线跟随星星跳跃
  const gazeX = interpolate(frame, [1.1 * fps, 1.6 * fps, 2.4 * fps, 3.4 * fps], [0, 5, 3, 0], {
    ...CLAMP,
    easing: [EASE_OUT, EASE_IN_OUT, EASE_OUT],
  });
  const gazeY = interpolate(frame, [1.1 * fps, 1.6 * fps, 2.4 * fps, 3.4 * fps], [0, -4.5, -2, 0], {
    ...CLAMP,
    easing: [EASE_OUT, EASE_IN_OUT, EASE_OUT],
  });

  const bodyFloatY = breath * 2.5;
  const headFloatY = breath * 4 + headJumpY;

  return (
    <g>
      {/* 蓝色身体（与原 logo.png 一致的斜切圆角梯形） */}
      <g
        transform={`translate(82, 333) translate(0, ${bodyFloatY}) scale(${bodyScaleX}, ${bodyScaleY}) translate(-82, -333)`}
      >
        <path
          d="M 55 144 L 141 144 Q 157 144 155 160 L 135 317 Q 133 333 117 333 L 33 333 Q 17 333 19 317 L 39 160 Q 41 144 55 144 Z"
          fill="#1085FF"
        />
      </g>

      {/* 蓝色圆头 + 双眼 */}
      <g
        transform={`translate(103, 82) translate(0, ${headFloatY}) rotate(${headTilt}) translate(-103, -82)`}
      >
        <rect x="41" y="31" width="123" height="101" rx="50.5" fill="#1085FF" />
        {/* 左眼 */}
        <g transform={`translate(${117 + gazeX}, ${72 + gazeY}) rotate(16) scale(1, ${eyeScaleY})`}>
          <rect x="-8.5" y="-17.5" width="17" height="35" rx="8.5" fill="#FFFFFF" />
        </g>
        {/* 右眼 */}
        <g transform={`translate(${146 + gazeX}, ${88 + gazeY}) rotate(16) scale(1, ${eyeScaleY})`}>
          <rect x="-6.8" y="-15.5" width="13.6" height="31" rx="6.8" fill="#FFFFFF" />
        </g>
      </g>
    </g>
  );
}

// 右侧青绿色 "F" 小人：蓄力下蹲 → 弹跳够星星 → 欢快落地眨眼
function TealBuddy() {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const phase = (frame / durationInFrames) * Math.PI * 2;
  const breath = Math.sin(phase - 0.8);

  const jumpY = interpolate(
    frame,
    [0.98 * fps, 1.24 * fps, 1.54 * fps, 1.88 * fps, 2.1 * fps, 2.38 * fps],
    [0, 9, -34, 6, -3, 0],
    {
      ...CLAMP,
      easing: [EASE_IN_OUT, EASE_BOUNCE, EASE_IN_OUT, EASE_OUT, EASE_OUT],
    }
  );

  const scaleY = interpolate(
    frame,
    [0.98 * fps, 1.24 * fps, 1.48 * fps, 1.88 * fps, 2.12 * fps, 2.38 * fps],
    [1, 0.87, 1.1, 0.91, 1.03, 1],
    {
      ...CLAMP,
      easing: [EASE_IN_OUT, EASE_OUT, EASE_IN_OUT, EASE_OUT, EASE_OUT],
      output: 'perceptual-scale',
    }
  );
  const scaleX = 2 - scaleY;

  const tilt = interpolate(
    frame,
    [1.0 * fps, 1.24 * fps, 1.54 * fps, 1.9 * fps, 2.35 * fps],
    [0, 3.5, -6.5, 2.5, 0],
    {
      ...CLAMP,
      easing: [EASE_IN_OUT, EASE_OUT, EASE_IN_OUT, EASE_OUT],
    }
  );

  // 落地开心眨眼 + 3.45s 回应眨眼
  const blinkLand = interpolate(frame, [1.85 * fps, 1.94 * fps, 2.05 * fps], [1, 0.1, 1], CLAMP);
  const blinkReply = interpolate(frame, [3.42 * fps, 3.49 * fps, 3.58 * fps], [1, 0.08, 1], CLAMP);
  const eyeScaleY = Math.min(blinkLand, blinkReply);

  const eyeLookY = interpolate(frame, [0.95 * fps, 1.3 * fps, 1.85 * fps, 2.25 * fps], [0, -6, -4, 0], CLAMP);
  const eyeLookX = interpolate(frame, [0.95 * fps, 1.45 * fps, 2.2 * fps, 2.8 * fps, 3.5 * fps], [0, 4, 0, -5, 0], CLAMP);

  const totalY = breath * 2.5 + jumpY;

  return (
    <g
      transform={`translate(245, 333) translate(0, ${totalY}) rotate(${tilt}) scale(${scaleX}, ${scaleY}) translate(-245, -333)`}
    >
      {/* 青绿色 F 造型（还原原图右侧两个圆润凹槽） */}
      <path
        d={[
          'M 190 182',
          'L 332 182',
          'Q 349 182 346 199',
          'L 344 214',
          'Q 342 230 326 231',
          'Q 315 232 315 242',
          'Q 315 251 327 252',
          'Q 339 253 337 268',
          'L 335 278',
          'Q 333 292 319 293',
          'Q 310 294 309 306',
          'L 307 319',
          'Q 305 333 290 333',
          'L 172 333',
          'Q 156 333 158 317',
          'L 173 198',
          'Q 175 182 190 182',
          'Z',
        ].join(' ')}
        fill="#00CEA6"
      />
      {/* 左眼 */}
      <g transform={`translate(${206 + eyeLookX}, ${219 + eyeLookY}) scale(1, ${eyeScaleY})`}>
        <rect x="-9.5" y="-20.5" width="19" height="41" rx="9.5" fill="#FFFFFF" />
      </g>
      {/* 右眼 */}
      <g transform={`translate(${242 + eyeLookX}, ${224 + eyeLookY}) scale(1, ${eyeScaleY})`}>
        <rect x="-9.5" y="-21.5" width="19" height="43" rx="9.5" fill="#FFFFFF" />
      </g>
    </g>
  );
}

// 右上金色大星 + 小星 + 碰触时的星光粒子爆发
function GoldenSparkles() {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const phase = (frame / durationInFrames) * Math.PI * 2;
  const twinkle = Math.sin(phase * 2);

  // 被小绿顶到后（1.52s）放大旋转 90°（4 角星对称，90° 完美回到原位无缝循环）
  const bigScale =
    interpolate(
      frame,
      [1.48 * fps, 1.66 * fps, 2.05 * fps, 2.45 * fps],
      [1, 1.26, 0.96, 1],
      {
        ...CLAMP,
        easing: [EASE_BOUNCE, EASE_IN_OUT, EASE_OUT],
        output: 'perceptual-scale',
      }
    ) +
    twinkle * 0.035;

  const bigRot = interpolate(frame, [1.5 * fps, 2.28 * fps], [0, 90], {
    ...CLAMP,
    easing: EASE_BOUNCE,
  });

  const bigLiftY = interpolate(frame, [1.5 * fps, 1.72 * fps, 2.22 * fps], [0, -14, 0], {
    ...CLAMP,
    easing: [EASE_OUT, EASE_SOFT_SPRING],
  });

  // 柔和星晕脉冲
  const glowOpacity = interpolate(
    frame,
    [1.48 * fps, 1.7 * fps, 2.35 * fps],
    [0.14, 0.48, 0.14],
    CLAMP
  );
  const glowScale = interpolate(frame, [1.48 * fps, 1.8 * fps, 2.4 * fps], [0.85, 1.38, 0.85], CLAMP);

  // 右上小星星延迟 4 帧起舞
  const smallScale =
    interpolate(
      frame,
      [1.56 * fps, 1.78 * fps, 2.25 * fps],
      [1, 1.34, 1],
      {
        ...CLAMP,
        easing: [EASE_BOUNCE, EASE_OUT],
        output: 'perceptual-scale',
      }
    ) -
    twinkle * 0.06;

  const smallRot = interpolate(frame, [1.56 * fps, 2.35 * fps], [0, 90], {
    ...CLAMP,
    easing: EASE_BOUNCE,
  });
  const smallLiftY = interpolate(frame, [1.56 * fps, 1.8 * fps, 2.35 * fps], [0, -12, 0], {
    ...CLAMP,
    easing: [EASE_OUT, EASE_SOFT_SPRING],
  });

  // 碰撞迸发的 4 颗微小星尘
  const burst = interpolate(frame, [1.54 * fps, 2.22 * fps], [0, 1], {
    ...CLAMP,
    easing: EASE_OUT,
  });
  const burstOpacity = interpolate(
    frame,
    [1.52 * fps, 1.65 * fps, 2.02 * fps, 2.28 * fps],
    [0, 1, 0.75, 0],
    CLAMP
  );

  const sparks = [
    { dx: -52, dy: -46, r: 9, c: '#FFBB00' },
    { dx: 56, dy: -22, r: 7.5, c: '#00CEA6' },
    { dx: -44, dy: 44, r: 7, c: '#1085FF' },
    { dx: 48, dy: 48, r: 8, c: '#FFBB00' },
  ];

  return (
    <g>
      {/* 金色星光柔晕 */}
      <circle
        cx="256"
        cy={93 + bigLiftY}
        r={58 * glowScale}
        fill="url(#binStarGlow)"
        opacity={glowOpacity}
      />

      {/* 星尘迸发 */}
      {burstOpacity > 0.01 &&
        sparks.map((s, idx) => {
          const sx = 256 + s.dx * burst;
          const sy = 93 + s.dy * burst;
          const sr = s.r * (1 - burst * 0.35);
          return (
            <path
              key={idx}
              d={sparklePath(sx, sy, sr, 0.28)}
              fill={s.c}
              opacity={burstOpacity}
            />
          );
        })}

      {/* 主金色大星 */}
      <g transform={`translate(256, ${93 + bigLiftY}) rotate(${bigRot}) scale(${bigScale})`}>
        <path d={sparklePath(0, 0, 68, 0.25)} fill="#FFBB00" />
      </g>

      {/* 右上金色小星 */}
      <g transform={`translate(321, ${48 + smallLiftY}) rotate(${smallRot}) scale(${smallScale})`}>
        <path d={sparklePath(0, 0, 21, 0.26)} fill="#FFBB00" />
      </g>
    </g>
  );
}

// 品牌字标：承接星光涟漪，逐字轻盈跳动
const BRAND_LETTERS = [
  { ch: 'B', accent: true },
  { ch: 'I', accent: true },
  { ch: 'N', accent: true },
  { ch: 's', accent: false },
  { ch: 'p', accent: false },
  { ch: 'a', accent: false },
  { ch: 'c', accent: false },
  { ch: 'e', accent: false },
];

function AnimatedWordmark({ dark }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'center',
        marginLeft: 10,
        userSelect: 'none',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'baseline',
          fontFamily:
            "-apple-system, BlinkMacSystemFont, 'SF Pro Display', 'PingFang SC', 'Helvetica Neue', sans-serif",
          fontSize: 70,
          fontWeight: 800,
          letterSpacing: '-0.04em',
          lineHeight: 1,
        }}
      >
        {BRAND_LETTERS.map((item, i) => {
          const start = (1.58 + i * 0.045) * fps;
          const peak = start + 0.16 * fps;
          const end = start + 0.42 * fps;
          const dy = interpolate(frame, [start, peak, end], [0, -9, 0], {
            ...CLAMP,
            easing: [EASE_OUT, EASE_SOFT_SPRING],
          });
          const color = item.accent
            ? i === 0
              ? '#1085FF'
              : i === 1
              ? '#00CEA6'
              : '#FFBB00'
            : dark
            ? '#F5F5F7'
            : '#1D1D1F';
          return (
            <span
              key={i}
              style={{
                display: 'inline-block',
                color,
                translate: `0px ${dy}px`,
              }}
            >
              {item.ch}
            </span>
          );
        })}
      </div>
      <div
        style={{
          marginTop: 8,
          fontSize: 15,
          fontWeight: 500,
          letterSpacing: '0.16em',
          color: dark ? '#8E8E93' : '#6E6E73',
          opacity: interpolate(frame, [1.5 * fps, 1.9 * fps, 2.5 * fps], [0.78, 1, 0.78], CLAMP),
        }}
      >
        AI MEDIA SEARCH
      </div>
    </div>
  );
}

// 完整的 Remotion Composition（可用于 @remotion/player 与 Remotion Studio）
export function BinspaceLogoComposition({ dark = false }) {
  return (
    <AbsoluteFill
      style={{
        display: 'flex',
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: 'transparent',
      }}
    >
      <svg
        width="178"
        height="172"
        viewBox="0 0 364 350"
        style={{ overflow: 'visible', flexShrink: 0 }}
        aria-label="BINspace 动态徽标"
      >
        <defs>
          <radialGradient id="binStarGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#FFBB00" stopOpacity="0.9" />
            <stop offset="60%" stopColor="#FFBB00" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#FFBB00" stopOpacity="0" />
          </radialGradient>
        </defs>
        <GoldenSparkles />
        <BlueBuddy />
        <TealBuddy />
      </svg>
      <AnimatedWordmark dark={dark} />
    </AbsoluteFill>
  );
}

// 嵌入前端主页的 Remotion Player 组件：自动无缝循环播放，无播放条，矢量高清透明背景
export default function BinspaceLogoPlayer({ dark = false, className = '' }) {
  return (
    <div className={`remotion-logo-wrap ${className}`.trim()}>
      <Player
        component={BinspaceLogoComposition}
        inputProps={{ dark }}
        durationInFrames={LOGO_DURATION}
        compositionWidth={LOGO_WIDTH}
        compositionHeight={LOGO_HEIGHT}
        fps={LOGO_FPS}
        autoPlay
        loop
        controls={false}
        clickToPlay={false}
        doubleClickToFullscreen={false}
        spaceKeyToPlayOrPause={false}
        moveToBeginningWhenEnded
        style={{
          width: '100%',
          height: 'auto',
          aspectRatio: `${LOGO_WIDTH} / ${LOGO_HEIGHT}`,
          backgroundColor: 'transparent',
        }}
      />
    </div>
  );
}
