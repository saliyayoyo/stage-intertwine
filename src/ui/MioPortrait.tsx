/**
 * 月城澪 · 放映馆立绘组件（支持按场景默认立绘 + 按台词 expr 情绪差分切换）
 * ─ 性格基调：温柔平和的白月光；日常以长裙微笑立绘为主，羞涩时切换腮红差分。
 * ─ 传 expr 时优先取 MIO_EXPR_SPRITES 中对应的表情立绘；未传则按 scene 场景映射。
 */
import type { StorySceneBg } from '../game/story';
import mioRain from '../assets/story/mio_rain.png?inline';
import mioStage from '../assets/story/mio_stage.png?inline';
import mioRehearsal from '../assets/story/mio_rehearsal.png?inline';
import mioCurtain from '../assets/story/mio_curtain.png?inline';
import mioDefault from '../assets/story/mio_default.png?inline';
import mioDefault2 from '../assets/story/mio_default2.png?inline';
import mioShy from '../assets/story/mio_shy.png?inline';
import mioSoft from '../assets/story/mio_soft.png?inline';

export const MIO_EXPR_SPRITES: Record<string, string> = {
  gentle: mioRehearsal,
  smile: mioDefault,
  bright: mioDefault2,
  shy: mioShy,
  soft: mioSoft,
  sing: mioStage,
  stage: mioCurtain,
  quiet: mioRain,
};

const MIO_SPRITES: Record<StorySceneBg, string> = {
  rain_night: mioRain,
  empty_stage: mioStage,
  rehearsal: mioRehearsal,
  curtain_call: mioCurtain,
  campus_winter: mioRehearsal,
  audition_stage: mioStage,
  club_room: mioRehearsal,
};

export function MioPortrait({
  scene,
  expr,
  speaking,
}: {
  scene: StorySceneBg;
  expr?: string;
  speaking: boolean;
}) {
  const src = (expr && MIO_EXPR_SPRITES[expr]) || MIO_SPRITES[scene] || mioRehearsal;
  return (
    <div className={`story-portrait__art ${speaking ? 'is-speaking' : 'is-listening'}`} aria-hidden="true">
      <img className="story-portrait__img" src={src} alt="" draggable={false} />
    </div>
  );
}
