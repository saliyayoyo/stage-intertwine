import { ensembleCardView } from '../game/ensemble/cardView';
import type { EnsembleCardDef } from '../game/ensemble/types';
import { CardFace } from './CardFace';

/** 图鉴【合演】面卡面：与共演 / 巡演面共用同一套 CardFace 与卡框规格。 */
export function EnsembleCardFace({ card }: { card: EnsembleCardDef }) {
  return (
    <div className="ens-codex-card" data-card-id={card.id} title={`${card.name}｜${card.text}`}>
      <CardFace view={ensembleCardView(card)} />
    </div>
  );
}
