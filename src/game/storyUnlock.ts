/**
 * 剧情解锁卡判定模块（不修改 data.ts 纯函数签名默认行为，前端/UI 与本地校验统一调用）。
 * ─ 解锁条件：玩家曾在放映馆首次完整看完该卡绑定的剧集（记入 StoryProgress.completedEver）。
 * ─ completedEver 一旦写入永不因「重新放映 / 中途回看」而移除，保证「首次看完解锁后永久解锁」。
 * ─ 非浏览器环境（Node 测试 / 联机服务端）安全降级为空已解锁集合。
 */
import { CARDS } from './data';
import { loadStoryProgress, type StoryProgress } from './story';

export const STORY_UNLOCK_EPISODE_TITLES: Record<string, string> = {
  ep_990_mio_01: '月城澪篇 01',
};

/** 单张卡在给定的历史完播剧集集合下是否已解锁构筑（普通卡恒为 true） */
export function isStoryCardUnlocked(
  card: { id?: string; unlockEpisodeId?: string },
  completedEver: string[],
): boolean {
  if (!card.unlockEpisodeId) return true;
  return completedEver.includes(card.unlockEpisodeId);
}

/** 由剧情进度计算当前所有已解锁构筑的剧情卡 id 列表（兼容只有 completed 字段的旧对象） */
export function unlockedStoryCardIds(
  progress: Pick<StoryProgress, 'completedEver'> & { completed?: string[] },
): string[] {
  const ever = new Set<string>([...(progress.completedEver ?? []), ...(progress.completed ?? [])]);
  const out: string[] = [];
  for (const card of CARDS) {
    if (card.unlockEpisodeId && ever.has(card.unlockEpisodeId)) out.push(card.id);
  }
  return out;
}

/** 浏览器环境从 localStorage 读取当前已解锁的剧情卡 id（服务端 / 测试无 localStorage 时返回空） */
export function loadUnlockedStoryCardIds(): string[] {
  try {
    if (typeof localStorage === 'undefined') return [];
    return unlockedStoryCardIds(loadStoryProgress());
  } catch {
    return [];
  }
}

/** 某张剧情卡的解锁条件说明文本（普通卡返回空串） */
export function storyCardUnlockHint(card: { unlockEpisodeId?: string }): string {
  if (!card.unlockEpisodeId) return '';
  const title = STORY_UNLOCK_EPISODE_TITLES[card.unlockEpisodeId] ?? '对应剧集';
  return `在放映馆完整看完《${title}》后解锁构筑`;
}
