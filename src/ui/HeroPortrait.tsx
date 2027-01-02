import heroKihou from '../assets/heroes/hero_kihou.jpg?inline';
import heroRinne from '../assets/heroes/hero_rinne.jpg?inline';
import heroNagisa from '../assets/heroes/hero_nagisa.jpg?inline';
import heroMio from '../assets/heroes/hero_mio.jpg?inline';
import heroAkane from '../assets/heroes/hero_akane.jpg?inline';

/**
 * 英雄头像：优先使用已登记的预存头像；未登记的英雄回退到英雄符号图标。
 */
const HERO_PORTRAITS: Record<string, string> = {
  hero_kihou: heroKihou,
  hero_rinne: heroRinne,
  hero_nagisa: heroNagisa,
  hero_mio: heroMio,
  hero_akane: heroAkane,
};

export function HeroAvatar({
  heroId,
  fallback,
  className = '',
  fallbackClassName,
}: {
  heroId: string;
  fallback: string;
  className?: string;
  fallbackClassName?: string;
}) {
  const src = HERO_PORTRAITS[heroId];
  if (!src) {
    return fallbackClassName ? <span className={fallbackClassName}>{fallback}</span> : <>{fallback}</>;
  }
  return (
    <span className={`hero-avatar-img ${className}`.trim()} aria-hidden="true">
      <img src={src} alt="" draggable={false} />
    </span>
  );
}
