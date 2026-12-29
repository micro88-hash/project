/** The types of practice in the Journey: icon, color and name (JourneyItemType). */
import type { JourneyItem } from '@lolaspeak/data';
import { t } from '../i18n.ts';

export const KINDS: Record<string, { icon: string; color: string; label: () => string }> = {
  WORDS: { icon: 'ic_journey_new_words_32', color: 'var(--words)', label: () => t('content.kind.new.words') },
  WORDS_IN_PROGRESS: { icon: 'ic_journey_review_words_32', color: 'var(--words)', label: () => t('content.kind.review.words') },
  EPISODES: { icon: 'ic_journey_episode_32', color: 'var(--episodes)', label: () => t('content.kind.episode') },
  TIPS: { icon: 'ic_journey_tips_32', color: 'var(--episodes)', label: () => t('content.kind.tips') },
  PHRASES: { icon: 'ic_journey_pronunciation_32', color: 'var(--pronunciation)', label: () => t('content.kind.pronunciation') },
  WATCH_VIDEO: { icon: 'ic_journey_video_32', color: 'var(--watch)', label: () => t('content.kind.watch') },
  CHATS: { icon: 'ic_journey_chats_32', color: 'var(--chats)', label: () => t('content.kind.chat') },
  GUIDED: { icon: 'ic_journey_guided_speaking_32', color: 'var(--chats)', label: () => t('content.kind.guided.speaking') },
  FREE_SPEAKING: { icon: 'ic_journey_free_speaking_32', color: 'var(--chats)', label: () => t('content.kind.free.speaking') },
};
export const kindOf = (item: Pick<JourneyItem, 'type' | 'isGuidedSpeaking'>) => KINDS[item.type === 'CHATS' && item.isGuidedSpeaking ? 'GUIDED' : item.type]!;
/** Colors of the sections: res/values/colors.xml section_color_1..5. */
export const sectionColor = (position: number) => ['#48c64d', '#eb6eff', '#07c9a6', '#4d68f3', '#c64875'][position % 5]!;
