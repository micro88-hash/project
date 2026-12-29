/** "How was your experience?" after a step of the Journey. Port of FiveStarRateModal: three stars or less offer to turn this type of practice off. */
import { journeySettingsType, MIN_AVAILABLE_ITEM_TYPES, type JourneyItem } from '@lolaspeak/data';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { backend } from '../backend.ts';
import { t } from '../i18n.ts';
import { Icon, Sheet, toast } from '../ui.tsx';
import { kindOf } from './kinds.ts';

/** `words`: a words practice outside the Journey, which has no type to turn off. */
export function RateSheet({ item, onClose }: { item: JourneyItem | 'words'; onClose: (typeChanged: boolean) => void }) {
  const navigate = useNavigate();
  const [stars, setStars] = useState(0), [keep, setKeep] = useState(true);
  const type = item === 'words' ? null : item, kind = type && kindOf(type), words = type?.type.startsWith('WORDS');
  const rate = (n: number) => { if (stars) return; setStars(n); if (n > 3 || !type) setTimeout(() => onClose(false), 700); };
  const done = async () => {
    if (!keep && type) {
      const active = (await backend.journey.getJourneyItemTypes()).filter((x) => !x.disabled).length;
      if (active <= MIN_AVAILABLE_ITEM_TYPES) { toast(t('screen.journey.settings.alert.text', MIN_AVAILABLE_ITEM_TYPES)); return; }
      await backend.journey.saveJourneyItemType(journeySettingsType(type.type, type.isGuidedSpeaking === true), true);
    }
    onClose(!keep);
  };
  return (
    <Sheet onClose={() => onClose(false)}><h2 className="center">{t(stars > 3 || (stars && !type) ? 'banner.issue.gratitude.title' : 'thumbs.up.down.modal.header')}</h2>
      <div className="row stars" role="group" aria-label={t('thumbs.up.down.modal.header')}>{[1, 2, 3, 4, 5].map((n) => <button key={n} aria-label={`${n}/5`} aria-pressed={n <= stars} disabled={stars > 0 && n > stars} onClick={() => rate(n)}>★</button>)}</div>
      {stars > 0 && stars < 4 && kind && <>
        <div className="card col"><b>{t('screen.journey.settings.modal.hint')}</b><label className="row"><Icon name={words ? 'ic_journey_new_words_32' : kind.icon} color={kind.color} /><span className="grow" style={{ color: kind.color }}>{words ? t('content.kind.settings.words') : kind.label()}</span><input type="checkbox" className="switch" checked={keep} onChange={(e) => setKeep(e.target.checked)} /></label></div>
        <button className="btn second block" onClick={() => { onClose(false); navigate('/journey/settings'); }}><Icon name="ic_setting" />{t('screen.settings.journey.settings')}</button>
        <button className="btn block" onClick={() => void done()}>{t('common.continue')}</button></>}
    </Sheet>);
}
