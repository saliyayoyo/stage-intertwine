import { Icon } from './Icon';
import type { IconName } from './icons';

export type DockKey = 'home' | 'modes' | 'builder' | 'collection' | 'settings';

const DOCK_ITEMS: { key: DockKey; label: string; en: string; icon: IconName }[] = [
  { key: 'home', label: '首页', en: 'HOME', icon: 'home' },
  { key: 'modes', label: '模式', en: 'STAGE', icon: 'gamepad' },
  { key: 'builder', label: '构筑', en: 'DECK', icon: 'pencil' },
  { key: 'collection', label: '图鉴', en: 'CARDS', icon: 'cards-multi' },
  { key: 'settings', label: '设置', en: 'SET', icon: 'settings' },
];

/**
 * 手机端底部快捷栏（偶像手游式主导航）：在小屏上随时一键切换 首页 / 模式 / 构筑 / 图鉴 / 设置，
 * 不必滚回页面顶部。仅在 ≤980px 显示，桌面端由 CSS 隐藏。
 */
export function MobileDock({
  active,
  onNavigate,
}: {
  active: DockKey;
  onNavigate: (key: DockKey) => void;
}) {
  return (
    <>
      <nav className="mobile-dock" aria-label="快捷分栏导航">
        <div className="mobile-dock__inner">
          {DOCK_ITEMS.map((item) => {
            const on = item.key === active;
            return (
              <button
                key={item.key}
                type="button"
                className={`mobile-dock__btn ${on ? 'is-active' : ''}`}
                aria-current={on ? 'page' : undefined}
                onClick={() => {
                  if (!on) onNavigate(item.key);
                }}
              >
                <span className="mobile-dock__icon">
                  <Icon name={item.icon} size={19} />
                </span>
                <span className="mobile-dock__label">{item.label}</span>
                <small>{item.en}</small>
              </button>
            );
          })}
        </div>
      </nav>
      <div className="mobile-dock-spacer" aria-hidden="true" />
    </>
  );
}
