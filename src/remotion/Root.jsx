import { Composition } from 'remotion';
import {
  BinspaceLogoComposition,
  LOGO_DURATION,
  LOGO_FPS,
  LOGO_HEIGHT,
  LOGO_WIDTH,
} from './BinspaceLogoAnim';

export function RemotionRoot() {
  return (
    <Composition
      id="BinspaceLogo"
      component={BinspaceLogoComposition}
      durationInFrames={LOGO_DURATION}
      fps={LOGO_FPS}
      width={LOGO_WIDTH}
      height={LOGO_HEIGHT}
      defaultProps={{ dark: false }}
    />
  );
}
