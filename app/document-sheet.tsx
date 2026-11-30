'use client';
// The finished document: letterhead, patient details, body, patient-language instructions, signature. Used for the
// on-screen preview and for printing (Print / Save as PDF uses the browser, so every Indian script renders correctly).
import { languages } from '../lib/clinical';
import type { Draft, Kind, Language } from '../lib/clinical';
import { allergyAlerts, frequencyCode } from '../lib/medicines';

export type DocumentDetails = { patient: string; age: string; date: string; doctor: string; reg?: string; allergies?: string };
export type Explanation = { english: string; translated: string; language: Language; flags: string[] };

export const documentTitles: Record<Kind, string> = { scribe: 'Clinical Notes', prescription: 'Prescription', discharge: 'Discharge Summary' };
export const clinicName = process.env.NEXT_PUBLIC_CLINIC_NAME || 'ClinicalVoice Demo Clinic';

export function formatDate(value: string) {
  const date = value ? new Date(value + 'T00:00:00') : new Date();
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function DocumentSheet({ kind, draft, labels, details, language, explanation, approved }: {
  kind: Kind; draft: Draft; labels: readonly string[]; details: DocumentDetails; language?: Language;
  explanation?: Explanation | null; approved: boolean;
}) {
  const medicines = draft.medicines.filter((medicine) => medicine.name.trim());
  const alerts = kind === 'prescription' ? allergyAlerts(medicines.map((m) => m.name), details.allergies ?? '') : [];
  const info: [string, string][] = [
    ['Patient', details.patient || '—'], ['Age', details.age ? details.age + ' y' : '—'], ['Date', formatDate(details.date)],
    ...(language ? [['Language', languages[language].name] as [string, string]] : []),
    ...(kind === 'prescription' ? [['Allergies', details.allergies?.trim() || 'None reported'] as [string, string]] : []),
  ];
  return <article className={'doc-sheet doc-' + kind} aria-label={documentTitles[kind]}>
    <header className="doc-letterhead">
      <div className="doc-brand"><span className="doc-logo" aria-hidden="true"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="#ffffff" strokeWidth="2.6" strokeLinecap="round"><path d="M12 5v14M5 12h14"/></svg></span><div><strong>{clinicName}</strong><span>Voice-first care · Synthetic demonstration</span></div></div>
      <div className="doc-doctor"><strong>{details.doctor || 'Doctor’s name'}</strong><span>Reg. No. {details.reg || '—'}</span></div>
    </header>
    <div className="doc-title-row">
      <h1>{documentTitles[kind]}</h1>
      <span className={'doc-status ' + (approved ? 'ok' : 'draft')}>{approved ? 'Reviewed by doctor' : 'Draft · not yet reviewed'}</span>
    </div>
    <dl className="doc-patient">{info.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>

    {alerts.length > 0 && <div className="doc-alerts">{alerts.map((alert) => <p key={alert.message} className={alert.severity}>⚠ {alert.message}</p>)}</div>}
    {draft.flags.length > 0 && <div className="doc-flags"><strong>To confirm before use</strong><ul>{draft.flags.map((flag) => <li key={flag}>{flag}</li>)}</ul></div>}

    {kind === 'prescription' ? <section className="doc-rx">
      <div className="doc-rx-mark" aria-hidden="true">℞</div>
      {medicines.length ? <table>
        <thead><tr><th>#</th><th>Medicine</th><th>Dose</th><th>Frequency</th><th>Duration</th><th>Instructions</th></tr></thead>
        <tbody>{medicines.map((m, i) => {
          const code = frequencyCode(m.frequency);
          return <tr key={i}>
            <td>{i + 1}</td>
            <td><strong>{m.name}</strong>{m.strength && <span className="doc-sub">{m.strength}</span>}</td>
            <td>{m.dose || <em>confirm</em>}</td>
            <td>{m.frequency || <em>confirm</em>}{code && <span className="doc-code">{code}</span>}</td>
            <td>{m.duration || <em>confirm</em>}</td>
            <td>{m.instructions || '—'}</td>
          </tr>;
        })}</tbody>
      </table> : <p className="doc-empty">No medicines yet.</p>}
    </section> : <section className="doc-sections">
      {labels.map((label, i) => <div key={label} className={'doc-section' + (draft.values[i]?.trim() ? '' : ' doc-section-blank')}>
        <h2><span>{String(i + 1).padStart(2, '0')}</span>{label}</h2>
        <p>{draft.values[i]?.trim() || 'Not documented'}</p>
        {!!draft.evidence?.[i]?.length && <p className="doc-evidence">Source: {draft.evidence[i]!.map((q) => '“' + q + '”').join(' · ')}</p>}
      </div>)}
    </section>}

    {explanation && <section className="doc-patient-lang" lang={languages[explanation.language].locale}>
      <h2>For the patient · {languages[explanation.language].name}</h2>
      <p>{explanation.translated}</p>
      {explanation.flags.length > 0 && <p className="doc-flagged">Translation flagged: confirm with the patient before giving this copy.</p>}
    </section>}

    <footer className="doc-footer">
      <div className="doc-sign"><span className="doc-sign-line" />{details.doctor || 'Doctor'}<small>Signature</small></div>
      <p>AI-assisted draft from voice. {approved ? 'Reviewed by the doctor before export.' : 'Must be reviewed by the doctor before use.'} Synthetic demonstration: not valid for clinical use.</p>
    </footer>
  </article>;
}
