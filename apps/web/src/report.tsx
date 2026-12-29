/** "See an issue?" Android sends the text to its makers. There is no server here: it is kept with the progress, and Settings saves all reports as one file. */
import { useState } from 'react';
import { backend } from './backend.ts';
import { t } from './i18n.ts';
import { Icon, Sheet, toast } from './ui.tsx';

/** `what` names the thing on the screen: a word, a phrase, a question. */
export function ReportButton({ where, what }: { where: string; what: () => string }) {
  const [about, setAbout] = useState<string | null>(null), [text, setText] = useState('');
  const send = async () => { await backend.misc.saveReport({ where, what: about!, text: text.trim() }); setAbout(null); setText(''); toast(`${t('banner.issue.gratitude.title')} ${t('web.report.saved')}`); };
  return (
    <><button className="icon-btn" aria-label={t('bottom.modal.see.an.issue')} title={t('bottom.modal.see.an.issue')} onClick={() => setAbout(what())}><Icon name="flag" /></button>
      {about !== null && <Sheet title={t('bottom.modal.see.an.issue')} onClose={() => setAbout(null)}>
        {about && <p className="muted small">{about}</p>}<textarea className="input" rows={5} autoFocus maxLength={2000} placeholder={t('web.report.placeholder')} aria-label={t('web.report.placeholder')} value={text} onChange={(e) => setText(e.target.value)} />
        <button className="btn block" disabled={!text.trim()} onClick={() => void send()}>{t('common.send')}</button></Sheet>}</>);
}
