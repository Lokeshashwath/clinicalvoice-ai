'use client';
// "Explain to the patient": the prescription or discharge plan in plain sentences, translated into the patient's
// language and read aloud. The translation goes through the same number check as the live translator; a flagged
// translation is shown but not played.
import { useRef, useState } from 'react';
import { Alert, Button, CircularProgress } from '@mui/material';
import { Languages, Volume2 } from 'lucide-react';
import { languages, sections } from '../lib/clinical';
import type { Draft, Kind, Language } from '../lib/clinical';
import type { Explanation } from './document-sheet';
import { send } from './voice';

/** Plain English, one sentence per medicine or instruction: the text that is translated for the patient. */
export function plainInstructions(kind: Kind, draft: Draft) {
  if (kind === 'prescription') {
    return draft.medicines.filter((m) => m.name.trim()).map((m) => {
      const parts = [m.dose && 'take ' + m.dose, m.frequency, m.duration && 'for ' + m.duration.replace(/^for\s+/i, ''), m.instructions].filter(Boolean);
      return `${m.name}${m.strength ? ' ' + m.strength : ''}: ${parts.join(', ')}.`;
    }).join(' ');
  }
  if (kind === 'discharge') {
    const at = (label: string) => draft.values[sections.discharge.indexOf(label as (typeof sections.discharge)[number])]?.trim();
    return [
      at('Condition at discharge') && 'Your condition at discharge: ' + at('Condition at discharge'),
      at('Discharge medications') && 'Medicines: ' + at('Discharge medications'),
      at('Follow-up instructions') && 'Follow-up: ' + at('Follow-up instructions'),
    ].filter(Boolean).map((line) => (line as string).replace(/\.?$/, '.')).join(' ');
  }
  return '';
}

export function PatientExplain({ kind, draft, language, explanation, onExplained, disabled }: {
  kind: Kind; draft: Draft; language: Language; explanation: Explanation | null;
  onExplained: (explanation: Explanation) => void; disabled?: boolean;
}) {
  const [busy, setBusy] = useState<'' | 'Translating' | 'Speaking'>('');
  const [error, setError] = useState('');
  const audio = useRef<HTMLAudioElement | null>(null);
  const english = plainInstructions(kind, draft);
  const current = explanation && explanation.english === english && explanation.language === language ? explanation : null;
  const name = languages[language].name;

  async function speak(text: string) {
    setBusy('Speaking');
    try {
      const response = await send('speech', { text, language });
      const url = URL.createObjectURL(await response.blob());
      audio.current?.pause();
      audio.current = new Audio(url);
      await new Promise<void>((resolve, reject) => {
        audio.current!.onended = () => resolve();
        audio.current!.onerror = () => reject(new Error('Could not play the audio.'));
        audio.current!.play().catch(() => reject(new Error('Playback was blocked. Select Play again.')));
      }).finally(() => URL.revokeObjectURL(url));
    } finally { setBusy(''); }
  }
  async function explain() {
    setError('');
    try {
      let result: Explanation = { english, translated: english, language, flags: [] };
      if (language !== 'en') {
        setBusy('Translating');
        const translated = await (await send('translate', { text: english, from: 'en', to: language })).json() as { text: string; flags: string[] };
        result = { english, translated: translated.text, language, flags: translated.flags };
      }
      onExplained(result);
      if (!result.flags.length) await speak(result.translated);
    } catch (e) { setError((e as Error).message); setBusy(''); }
  }

  if (!english) return null;
  return <section className="explain-card" aria-label="Explain to the patient">
    <div className="explain-head">
      <span className="feature-icon teal"><Languages size={20} /></span>
      <div><h3>Explain to the patient</h3><p>The plan in plain words, in {name}, read aloud. Added to the document.</p></div>
    </div>
    {current && <div className="explain-text" lang={languages[language].locale}>{current.translated}</div>}
    {current?.flags.map((flag) => <Alert key={flag} severity="warning">{flag}. Not read aloud: confirm the wording first.</Alert>)}
    {error && <Alert severity="warning" onClose={() => setError('')}>{error}</Alert>}
    <div className="explain-actions">
      <Button variant="contained" color="secondary" startIcon={busy ? <CircularProgress size={15} color="inherit" /> : <Languages size={16} />} disabled={disabled || !!busy} onClick={() => void explain()}>
        {busy || (current ? 'Explain again' : `Explain in ${name}`)}
      </Button>
      {current && !current.flags.length && <Button startIcon={<Volume2 size={16} />} disabled={!!busy} onClick={() => void speak(current.translated).catch((e) => setError((e as Error).message))}>Play</Button>}
    </div>
  </section>;
}
