import type { CSSProperties } from 'react';
import { ICONS, type IconName } from './icons';

/**
 * 统一图标组件：使用「570+图标 v1.0.3」单色 SVG 作为 CSS 蒙版，
 * 颜色跟随父级 currentColor，因此在亮色 / 暗场主题与各色按钮上都能自动适配。
 * 许可证：个人 / 商业可用、无需署名；禁止转售图标包（见 src/assets/icons/LICENSE.txt）。
 */
export function Icon({
  name,
  size = 16,
  className = '',
  style,
}: {
  name: IconName;
  size?: number | string;
  className?: string;
  style?: CSSProperties;
}) {
  const src = ICONS[name];
  const vars = { '--icon-url': `url("${src}")` } as CSSProperties;
  return (
    <span
      className={`ui-icon ${className}`.trim()}
      aria-hidden="true"
      style={{ width: size, height: size, ...vars, ...style }}
    />
  );
}
