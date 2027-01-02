import type { ReactNode } from 'react';
import { TOUR_ART } from './TourArt';

type TourIconProps = {
  id?: string | null;
  glyph?: ReactNode;
  className?: string;
  /** 无现成尺寸类时使用的方形边长(px) */
  size?: number;
  /** size 模式下的圆角；默认 10 */
  radius?: number | string;
};

/** 巡演道具/特调图标：有定制图显示图片，否则回退为原 Unicode 符号。 */
export function TourIcon({ id, glyph, className, size, radius }: TourIconProps) {
  const src = id ? TOUR_ART[id] : undefined;
  const sizeStyle = size
    ? {
        width: size,
        height: size,
        flex: `0 0 ${size}px`,
        display: 'inline-grid',
        placeItems: 'center' as const,
        verticalAlign: 'middle',
        borderRadius: radius ?? 10,
      }
    : undefined;

  if (src) {
    return (
      <span
        className={`${className ?? ''} tour-icon tour-icon--photo`.trim()}
        style={sizeStyle}
      >
        <img className="tour-icon__img" src={src} alt="" draggable={false} />
      </span>
    );
  }
  return (
    <span className={className} style={sizeStyle}>
      {glyph}
    </span>
  );
}
