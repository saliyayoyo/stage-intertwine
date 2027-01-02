/**
 * 桐生茜 · 放映馆立绘组件（支持按场景默认立绘 + 按台词 expr 情绪差分切换）
 * ─ 性格基调：冷静高傲、有点小傲娇；日常以西装冷静/平淡立绘为主，被戳穿心事时切换脸红与别扭差分。
 * ─ 传 expr 时优先取 AKANE_EXPR_SPRITES 中对应的表情立绘；未传则按 scene 场景映射。
 */
import type { StorySceneBg } from '../game/story';
import akaneSuit from '../assets/story/akane_suit.png?inline';
import akaneSuitSoft from '../assets/story/akane_suit_soft.png?inline';
import akaneStage from '../assets/story/akane_stage.png?inline';
import akaneStageWink from '../assets/story/akane_stage_wink.png?inline';
import akanePlain from '../assets/story/akane_plain.png?inline';
import akaneShy from '../assets/story/akane_shy.png?inline';
import akaneTsun from '../assets/story/akane_tsun.png?inline';
import akaneSigh from '../assets/story/akane_sigh.png?inline';

export const AKANE_EXPR_SPRITES: Record<string, string> = {
  calm: akaneSuit,
  plain: akanePlain,
  serious: akaneStage,
  soft: akaneSuitSoft,
  tsun: akaneTsun,
  shy: akaneShy,
  sigh: akaneSigh,
  smirk: akaneStageWink,
};

const AKANE_SPRITES: Record<StorySceneBg, string> = {
  rain_night: akaneSuit,
  empty_stage: akaneStage,
  rehearsal: akaneSuitSoft,
  curtain_call: akaneStageWink,
  campus_winter: akanePlain,
  audition_stage: akaneStage,
  club_room: akaneSuit,
};

export function AkanePortrait({
  scene,
  expr,
  speaking,
}: {
  scene: StorySceneBg;
  expr?: string;
  speaking: boolean;
}) {
  const src = (expr && AKANE_EXPR_SPRITES[expr]) || AKANE_SPRITES[scene] || akaneSuit;
  return (
    <div className={`story-portrait__art ${speaking ? 'is-speaking' : 'is-listening'}`} aria-hidden="true">
      <img className="story-portrait__img" src={src} alt="" draggable={false} />
    </div>
  );
}
