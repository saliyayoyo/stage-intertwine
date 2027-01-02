import { describe, expect, it } from 'vitest';
import { CARD_MAP } from '../src/game/data';
import { ensembleCardView, ensembleUnitView } from '../src/game/ensemble/cardView';
import { POOL, POOL_BY_ID } from '../src/game/ensemble/data';
import type { OwnedUnit } from '../src/game/ensemble/types';
import { hasCustomCardArt } from '../src/ui/CardArt';

describe('合演卡面统一规格（CardView）', () => {
  it('全 60 张合演卡都映射到与共演 / 巡演一致的 CardView 字段', () => {
    expect(POOL.length).toBe(60);
    for (const card of POOL) {
      const view = ensembleCardView(card);
      expect(view.face).toBe('ensemble');
      expect(view.name).toBe(card.name);
      expect(view.color).toBe(card.faction);
      expect(view.type).toBe(card.type);
      expect(view.rarity).toBe(card.rarity);
      expect(!!view.isKey).toBe(!!card.key);
      expect(view.unitTag).toBe(card.combo);
      expect(view.text).toBe(card.text);
      expect(view.flavor).toBe(card.flavor);
      expect(view.icon.length).toBeGreaterThan(0);
      expect(view.keywords).toEqual(card.keywords ? [...card.keywords] : undefined);
      if (card.type === 'character') {
        expect(view.atk).toBe(card.atk);
        expect(view.def).toBe(card.def);
      } else {
        expect(view.atk).toBeUndefined();
        expect(view.def).toBeUndefined();
      }
      // 有对应共演卡图时复用同一张卡图，且必须能在统一卡面组件里解析出来
      if (card.artCardId) {
        expect(view.cardId).toBe(card.artCardId);
        expect(CARD_MAP[card.artCardId]).toBeDefined();
        expect(hasCustomCardArt(view.cardId)).toBe(true);
      }
    }
  });

  it('角色实例视图以当前舞台能力 / 舞台经验为准', () => {
    const def = POOL_BY_ID.en_star_lead;
    const unit: OwnedUnit = {
      uid: 'u1',
      cardId: def.id,
      name: def.name,
      faction: def.faction,
      rarity: def.rarity,
      key: def.key,
      combo: def.combo,
      atk: 1400,
      def: 1300,
      keywords: [...(def.keywords ?? [])],
      resting: true,
      row: 0,
      col: 0,
    };
    const view = ensembleUnitView(unit);
    expect(view.face).toBe('ensemble');
    expect(view.atk).toBe(1400);
    expect(view.def).toBe(1300);
    expect(view.cardId).toBe(def.artCardId);
    expect(view.unitTag).toBe(def.combo);
    expect(view.isKey).toBe(true);
  });
});
