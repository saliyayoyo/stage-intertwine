// 图标来源：资源预存/图标/570+图标-v1.0.3（单色 SVG；许可证见 src/assets/icons/LICENSE.txt）
// 以 ?inline 引入为 data URI，用作 CSS mask，颜色跟随 currentColor，离线单文件同样可用。
import arrowLeft from '../assets/icons/arrow-left.svg?inline';
import arrowRight from '../assets/icons/arrow-right.svg?inline';
import settings from '../assets/icons/settings.svg?inline';
import lock from '../assets/icons/lock.svg?inline';
import close from '../assets/icons/close.svg?inline';
import refresh from '../assets/icons/refresh.svg?inline';
import search from '../assets/icons/search.svg?inline';
import user from '../assets/icons/user.svg?inline';
import grid from '../assets/icons/grid.svg?inline';
import rest from '../assets/icons/rest.svg?inline';
import volume from '../assets/icons/volume.svg?inline';
import mute from '../assets/icons/mute.svg?inline';
import music from '../assets/icons/music.svg?inline';
import mic from '../assets/icons/mic.svg?inline';
import display from '../assets/icons/display.svg?inline';
import gamepad from '../assets/icons/gamepad.svg?inline';
import pencil from '../assets/icons/pencil.svg?inline';
import star from '../assets/icons/star.svg?inline';
import sparkle from '../assets/icons/sparkle.svg?inline';
import cards from '../assets/icons/cards.svg?inline';
import cardsMulti from '../assets/icons/cards-multi.svg?inline';
import tower from '../assets/icons/tower.svg?inline';
import shop from '../assets/icons/shop.svg?inline';
import trophy from '../assets/icons/trophy.svg?inline';
import level from '../assets/icons/level.svg?inline';
import heart from '../assets/icons/heart.svg?inline';
import book from '../assets/icons/book.svg?inline';
import backpack from '../assets/icons/backpack.svg?inline';
import chest from '../assets/icons/chest.svg?inline';
import potion from '../assets/icons/potion.svg?inline';
import crown from '../assets/icons/crown.svg?inline';
import compass from '../assets/icons/compass.svg?inline';
import sparkles from '../assets/icons/sparkles.svg?inline';
import coins from '../assets/icons/coins.svg?inline';
import pause from '../assets/icons/pause.svg?inline';
import plus from '../assets/icons/plus.svg?inline';
import double from '../assets/icons/double.svg?inline';
import rank from '../assets/icons/rank.svg?inline';
import info from '../assets/icons/info.svg?inline';
import home from '../assets/icons/home.svg?inline';
import dice from '../assets/icons/dice.svg?inline';
import dicePair from '../assets/icons/dice-pair.svg?inline';
import suitSpade from '../assets/icons/suit-spade.svg?inline';
import suitHeart from '../assets/icons/suit-heart.svg?inline';
import suitClub from '../assets/icons/suit-club.svg?inline';
import suitDiamond from '../assets/icons/suit-diamond.svg?inline';
import shield from '../assets/icons/shield.svg?inline';
import megaphone from '../assets/icons/megaphone.svg?inline';
import check from '../assets/icons/check.svg?inline';
import alert from '../assets/icons/alert.svg?inline';
import exp from '../assets/icons/exp.svg?inline';
import calendar from '../assets/icons/calendar.svg?inline';
import alarm from '../assets/icons/alarm.svg?inline';
import keyIcon from '../assets/icons/key.svg?inline';
import skull from '../assets/icons/skull.svg?inline';
import puzzle from '../assets/icons/puzzle.svg?inline';
import flame from '../assets/icons/flame.svg?inline';
import medkit from '../assets/icons/medkit.svg?inline';
import idol from '../assets/icons/idol.svg?inline';
import mapIcon from '../assets/icons/map.svg?inline';
import share from '../assets/icons/share.svg?inline';
import help from '../assets/icons/help.svg?inline';
import warning from '../assets/icons/warning.svg?inline';
import trash from '../assets/icons/trash.svg?inline';

export const ICONS = {
  'arrow-left': arrowLeft,
  'arrow-right': arrowRight,
  'settings': settings,
  'lock': lock,
  'close': close,
  'refresh': refresh,
  'search': search,
  'user': user,
  'grid': grid,
  'rest': rest,
  'volume': volume,
  'mute': mute,
  'music': music,
  'mic': mic,
  'display': display,
  'gamepad': gamepad,
  'pencil': pencil,
  'star': star,
  'sparkle': sparkle,
  'cards': cards,
  'cards-multi': cardsMulti,
  'tower': tower,
  'shop': shop,
  'trophy': trophy,
  'level': level,
  'heart': heart,
  'book': book,
  'backpack': backpack,
  'chest': chest,
  'potion': potion,
  'crown': crown,
  'compass': compass,
  'sparkles': sparkles,
  'coins': coins,
  'pause': pause,
  'plus': plus,
  'double': double,
  'rank': rank,
  'info': info,
  'home': home,
  'dice': dice,
  'dice-pair': dicePair,
  'suit-spade': suitSpade,
  'suit-heart': suitHeart,
  'suit-club': suitClub,
  'suit-diamond': suitDiamond,
  'shield': shield,
  'megaphone': megaphone,
  'check': check,
  'alert': alert,
  'exp': exp,
  'calendar': calendar,
  'alarm': alarm,
  'key': keyIcon,
  'skull': skull,
  'puzzle': puzzle,
  'flame': flame,
  'medkit': medkit,
  'idol': idol,
  'map': mapIcon,
  'share': share,
  'help': help,
  'warning': warning,
  'trash': trash,
} as const;

export type IconName = keyof typeof ICONS;

/** 巡演地图节点 → 图标 */
export const NODE_ICONS = {
  performance: 'mic',
  elite: 'skull',
  rehearsal: 'pencil',
  rest: 'rest',
  shop: 'shop',
  event: 'dice',
  chest: 'chest',
  mystery: 'dice-pair',
  boss: 'crown',
} as const satisfies Record<string, IconName>;

export type TourNodeIconKey = keyof typeof NODE_ICONS;

/** 三属性 → 图标 */
export const PERF_ICONS = {
  vo: 'mic',
  da: 'music',
  vi: 'star',
} as const satisfies Record<string, IconName>;
