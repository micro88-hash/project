/** Ports the journey part of SpeakRepository: state is derived on read, completion is written to the item tables. */
import type { JourneySectionInfoInfo, JourneyUnitInfoInfo, JourneyUnitItemInfo } from '../generated/entities.ts';
import { query, transaction } from '../room.ts';
import type { AppStateRepository, StreakRepository } from './state.ts';
import { EPISODE_PHRASES, type Daos } from './util.ts';

export type JourneyState = 'COMPLETED' | 'CURRENT' | 'FUTURE';
export type JourneyItem = Omit<JourneyUnitItemInfo, 'state'> & { state: JourneyState };
export interface JourneyUnit { id: number; name: string | null; completed: boolean; items: JourneyItem[] }
export interface JourneySection { id: number; name: string; position: number; image: string | null; units: JourneyUnit[] }
export interface JourneyNext { id: number; name: string; position: number; image: string | null; description: string | null; numberOfItems: number }
export interface Journey {
  section: JourneySection; next: JourneyNext | null; isCurrentSection: boolean;
  streaksCount: number; streakActivated: boolean; unitsPassedCount: number;
}
export interface JourneySectionPreview {
  id: number; name: string; position: number; image: string | null; description: string | null;
  total: number; completed: number; isCompleted: boolean; locked: boolean;
}

const DISABLED_TYPES_KEY = 'setting:journey-disabled-item-types';
export const MIN_AVAILABLE_ITEM_TYPES = 3;
const isDone = (i: { state: string }) => i.state === 'COMPLETED' || i.state === 'COMPLETED_LOCKED';

/** The item type as the Journey settings name it. */
export function journeySettingsType(type: string, guided: boolean): string {
  switch (type) {
    case 'WORDS': case 'WORDS_IN_PROGRESS': return 'WORDS';
    case 'EPISODES': return 'EPISODE';
    case 'TIPS': return 'TIP';
    case 'PHRASES': return 'PHRASE_PACK';
    case 'CHATS': return guided ? 'GUIDED_CHAT' : 'CHAT';
    default: return type; // WATCH_VIDEO, FREE_SPEAKING
  }
}

function groupBy<T>(list: T[], key: (t: T) => number): Map<number, T[]> {
  const m = new Map<number, T[]>();
  for (const x of list) { const k = key(x); const g = m.get(k); if (g) g.push(x); else m.set(k, [x]); }
  return m;
}

class Snapshot {
  readonly sections: JourneySectionInfoInfo[];
  readonly units: Map<number, JourneyUnitInfoInfo[]>;
  readonly items: Map<number, JourneyUnitItemInfo[]>;
  readonly descriptions: Map<number, string | null>;
  private readonly disabled: Set<string>;

  constructor(d: Daos, level: string, disabled: Set<string>) {
    const byLevel = d.speak.getJourneySectionInfosByLevel(level);
    this.sections = byLevel.length ? byLevel : d.speak.getJourneySectionInfos();
    const ids = new Set(this.sections.map((s) => s.id));
    this.units = groupBy(d.speak.getAllJourneyUnits().filter((u) => ids.has(u.sectionId)), (u) => u.sectionId);
    this.items = groupBy(d.speak.getAllJourneyItems().sort((a, b) =>
      a.position - b.position || a.itemId - b.itemId || (a.type < b.type ? -1 : a.type > b.type ? 1 : 0)), (i) => i.unitId);
    this.descriptions = new Map(d.speak.getJourneySectionDescriptions().map((x) => [x.sectionId, x.description]));
    this.disabled = disabled;
  }
  visible(unitId: number): JourneyUnitItemInfo[] {
    return (this.items.get(unitId) ?? []).filter((i) => !this.disabled.has(journeySettingsType(i.type, i.isGuidedSpeaking === true)));
  }
  sectionItems(sectionId: number): JourneyUnitItemInfo[] {
    return (this.units.get(sectionId) ?? []).flatMap((u) => this.visible(u.id));
  }
  currentSectionId(): number {
    const open = this.sections.find((s) => this.sectionItems(s.id).some((i) => !isDone(i))) ?? this.sections.at(-1);
    if (!open) throw new Error('Journey sections are empty in the local database');
    return open.id;
  }
  /** The sections up to the current one. */
  unlocked(): Set<number> {
    const current = this.currentSectionId();
    const ids = this.sections.map((s) => s.id);
    return new Set(ids.slice(0, ids.indexOf(current) + 1));
  }
  unitsPassed(): number {
    return [...this.units.values()].flat().filter((u) => {
      const items = this.items.get(u.id) ?? [];
      return items.length > 0 && items.every(isDone);
    }).length;
  }
}

export class JourneyRepository {
  private readonly d: Daos;
  private readonly app: AppStateRepository;
  private readonly streaks: StreakRepository;
  constructor(d: Daos, app: AppStateRepository, streaks: StreakRepository) { this.d = d; this.app = app; this.streaks = streaks; }

  private snapshot(): Snapshot { return new Snapshot(this.d, this.app.englishLevel(), this.disabledTypes()); }

  getJourney(sectionId?: number): Journey {
    const s = this.snapshot();
    const current = s.currentSectionId();
    const id = sectionId !== undefined && s.unlocked().has(sectionId) ? sectionId : current;
    const index = s.sections.findIndex((x) => x.id === id);
    const section = s.sections[index]!;
    const next = s.sections[index + 1];
    let assigned = false;
    const units = (s.units.get(id) ?? []).flatMap((u): JourneyUnit[] => {
      const items = s.visible(u.id);
      if (!items.length) return [];
      return [{
        id: u.id, name: u.name, completed: items.every(isDone),
        items: items.map((i): JourneyItem => {
          let state: JourneyState = 'FUTURE';
          if (isDone(i)) state = 'COMPLETED';
          else if (!assigned) { assigned = true; state = 'CURRENT'; }
          return { ...i, state };
        }),
      }];
    });
    return {
      section: { id, name: section.name, position: section.position, image: section.image, units },
      next: next ? {
        id: next.id, name: next.name, position: next.position, image: next.image, description: s.descriptions.get(next.id) ?? null,
        numberOfItems: s.sectionItems(next.id).length,
      } : null,
      isCurrentSection: id === current,
      streaksCount: this.streaks.currentStreak(),
      streakActivated: this.streaks.isTodayActivated(),
      unitsPassedCount: s.unitsPassed(),
    };
  }

  getJourneySections(): JourneySectionPreview[] {
    const s = this.snapshot();
    const unlocked = s.unlocked();
    return s.sections.map((x) => {
      const items = s.sectionItems(x.id);
      const completed = items.filter(isDone).length;
      return {
        id: x.id, name: x.name, position: x.position, image: x.image, description: s.descriptions.get(x.id) ?? null,
        total: items.length, completed, isCompleted: items.length > 0 && completed === items.length, locked: !unlocked.has(x.id),
      };
    });
  }

  markStarted(itemId: number): void { this.d.speak.updateJourneyItemStarted(itemId, true); }

  /** Marks the item done and refreshes the unit and section totals. */
  completeJourneyItem(itemId: number): void {
    this.streaks.markToday(); // on Android every saved journey step counts as practice
    transaction(this.d.db, () => {
      const item = this.d.speak.getJourneyUnitItem(itemId);
      if (!item) return;
      this.d.speak.updateJourneyItemState(itemId, 'COMPLETED');
      const unit = this.d.speak.getJourneyUnit(item.unitId);
      if (!unit) return;
      const unitItems = this.d.speak.getJourneyItemsForUnit(unit.id);
      this.d.speak.updateJourneyUnitCompleted(unit.id, unitItems.length > 0 && unitItems.every(isDone));
      const all = this.d.speak.getJourneyItemsForSection(unit.sectionId);
      const completed = all.filter(isDone).length;
      this.d.speak.updateJourneySectionProgress(unit.sectionId, all.length, completed, all.length > 0 && completed === all.length);
    });
  }

  /**
   * Called when a practice that was opened from the journey closes: the item is completed if the practice was
   * passed. Tips and videos are completed when they are opened, words when their practice completes.
   */
  completeJourneyItemIfFinished(itemId: number): boolean {
    const item = this.d.speak.getJourneyUnitItem(itemId);
    if (!item) return false;
    if (isDone(item)) return true;
    if (!this.isFinished(item)) return false;
    this.completeJourneyItem(itemId);
    return true;
  }
  private isFinished(item: JourneyUnitItemInfo): boolean {
    const s = this.d.speak;
    switch (item.type) {
      case 'EPISODES': {
        const p = s.findEpisodeInfoProgressInfo(item.id);
        return !!p && ((p.trainingQuality ?? 0) > 0 || (p.oscarQuality ?? 0) > 0);
      }
      case 'PHRASES': {
        const r = query(this.d.db, `SELECT COUNT(*) AS n, COUNT(p.phraseId) AS done FROM pronunciation_phrase_info i LEFT JOIN pronunciation_progress p ON p.phraseId = i.id
          WHERE i.packId = :id AND i.id NOT IN (${EPISODE_PHRASES})`, { id: item.id })[0]!;
        return Number(r.n) > 0 && r.n === r.done;
      }
      case 'CHATS': {
        const mine = s.getOrderedChatPhraseInfo(item.id, journeyChatDifficulty(item)).filter((p) => p.isUserPhrase);
        return mine.length > 0 && mine.every((p) => p.progressId !== null);
      }
      // keyed by the topic id, not by the chat id
      case 'FREE_SPEAKING': return s.getFreeSpeakingProgress(item.id)?.completed === true;
      default: return false;
    }
  }

  getJourneyItemTypes(): { type: string; disabled: boolean }[] {
    const disabled = this.disabledTypes();
    const types = [...new Set(this.d.speak.getJourneyItemTypeNames().map((t) => journeySettingsType(t, false)))];
    return types.map((type) => ({ type, disabled: disabled.has(type) }));
  }
  saveJourneyItemType(type: string, off: boolean): void {
    const disabled = this.disabledTypes();
    if (off) disabled.add(type); else disabled.delete(type);
    this.d.words.saveOfflineResponse({ cacheKey: DISABLED_TYPES_KEY, payload: JSON.stringify([...disabled]) });
  }
  private disabledTypes(): Set<string> {
    const row = this.d.words.getOfflineResponse(DISABLED_TYPES_KEY);
    try { return new Set(JSON.parse(row?.payload ?? '[]') as string[]); } catch { return new Set(); }
  }
}

export function journeyChatDifficulty(item: { isGuidedSpeaking: boolean | null; englishLevel: string | null }): string {
  return item.isGuidedSpeaking === true ? 'GUIDED_SPEAKING' : (item.englishLevel || 'BEGINNER');
}
