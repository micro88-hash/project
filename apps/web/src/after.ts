/** What the next tab asks after a practice: how it was, and now and then whether the learner wants the words widget. */
import type { JourneyItem } from '@lolaspeak/data';
import { settings, updateSettings } from './settings.ts';
import { canWidget, widgetOpen } from './widget.tsx';

export const after: { rate: JourneyItem | 'words' | null; widget: boolean } = { rate: null, widget: false };

/** A words practice is finished. After the first one and then after every 15th the widget is offered (WordsInteractor.onResume). */
export function wordsPracticed(fromJourney: boolean): void {
  const n = settings().wordsPractices;
  updateSettings({ wordsPractices: n + 1 });
  if (n % 15 === 0 && canWidget() && !widgetOpen()) after.widget = true;
  if (!fromJourney) after.rate = 'words'; // the Journey itself rates its items
}
