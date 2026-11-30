import { z } from 'zod';

// Sarvam AI hears and speaks all eleven (locale = Sarvam's language code; Odia is "od-IN"). Without SARVAM_API_KEY,
// playback is offered only where OpenAI's voice is verified (openai: true); lib/ai.ts refuses the rest.
export const languages = {
  en: { name: 'English', locale: 'en-IN', audio: true, openai: true },
  hi: { name: 'Hindi', locale: 'hi-IN', audio: true, openai: true },
  kn: { name: 'Kannada', locale: 'kn-IN', audio: true, openai: true },
  ta: { name: 'Tamil', locale: 'ta-IN', audio: true, openai: true },
  te: { name: 'Telugu', locale: 'te-IN', audio: true, openai: false },
  ml: { name: 'Malayalam', locale: 'ml-IN', audio: true, openai: false },
  mr: { name: 'Marathi', locale: 'mr-IN', audio: true, openai: false },
  bn: { name: 'Bengali', locale: 'bn-IN', audio: true, openai: false },
  gu: { name: 'Gujarati', locale: 'gu-IN', audio: true, openai: false },
  pa: { name: 'Punjabi', locale: 'pa-IN', audio: true, openai: false },
  or: { name: 'Odia', locale: 'od-IN', audio: true, openai: false },
} as const;
export const languageSchema = z.enum(['en','hi','kn','ta','te','ml','mr','bn','gu','pa','or']);
export type Language = z.infer<typeof languageSchema>;
export const translationSchema = z.object({ text: z.string().min(1), flags: z.array(z.string()) });
export const sections = {
  scribe: ['Chief complaint','History of present illness','Relevant medical history','Reported symptoms','Examination findings','Doctor-stated assessment','Treatment plan','Follow-up instructions'],
  soap: ['Subjective','Objective','Assessment','Plan'],
  discharge: ['Patient information','Admission details','Reason for admission','Doctor-stated diagnosis','Investigations','Treatment provided','Hospital course','Condition at discharge','Discharge medications','Follow-up instructions'],
} as const;
export const medicineFields = ['Medicine name','Strength','Dose','Frequency','Duration','Instructions'] as const;
export type Kind = 'scribe' | 'prescription' | 'discharge';
export const draftSchema = z.object({ values: z.array(z.string()), medicines: z.array(z.object({
  name: z.string(), strength: z.string(), dose: z.string(), frequency: z.string(), duration: z.string(), instructions: z.string(),
})), flags: z.array(z.string()),
  // Per section: short quotes from the source that support it (notes and discharge summaries; see groundEvidence).
  evidence: z.array(z.array(z.string())).optional(),
  // Questions that would complete the record (missing information only; never diagnoses, tests or treatment).
  questions: z.array(z.string()).optional() });
export type Draft = z.infer<typeof draftSchema>;
export const medicineKeys = ['name','strength','dose','frequency','duration','instructions'] as const;
export const emptyMedicine = { name:'', strength:'', dose:'', frequency:'', duration:'', instructions:'' };
export const textInput = z.string().trim().min(1).max(12000);
export const documentInput = z.object({ text: textInput, soap: z.boolean().optional() });
export const translationInput = z.object({ text: textInput, from: languageSchema, to: languageSchema });
export const speechInput = z.object({ text: textInput.max(4000), language: languageSchema });

const medicineSchema = z.object({ name: z.string(), strength: z.string(), dose: z.string(), frequency: z.string(), duration: z.string(), instructions: z.string() });
export const sectionKey = (label: string) => label.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
export function sectionLabels(kind: Kind, soap = false): readonly string[] {
  return kind === 'prescription' ? [] : soap && kind === 'scribe' ? sections.soap : sections[kind];
}
/** The model's output format for one workflow: one named field per section, so none can go missing or shift. */
export function modelSchema(kind: Kind, soap = false) {
  const labels = sectionLabels(kind, soap);
  if (kind === 'prescription') return z.object({ medicines: z.array(medicineSchema), flags: z.array(z.string()) });
  const section = z.object({ text: z.string(), evidence: z.array(z.string()) });
  return z.object({ sections: z.object(Object.fromEntries(labels.map(label => [sectionKey(label), section]))), flags: z.array(z.string()), questions: z.array(z.string()) });
}
/** Back to the app's Draft shape, in section order. Medicines exist only on prescriptions. */
export function toDraft(output: unknown, kind: Kind, soap = false): Draft {
  const parsed = modelSchema(kind, soap).parse(output) as { sections?: Record<string, { text: string; evidence: string[] }>; medicines?: Draft['medicines']; flags: string[]; questions?: string[] };
  // A model sometimes writes filler for a section nobody spoke about; that section must stay visibly blank.
  const filler = /^(un ?specified|not (specified|mentioned|stated|provided|documented|available)|n\/?a|none (stated|mentioned)|-+)\.?$/i;
  const labels = sectionLabels(kind, soap);
  const values = labels.map(label => {
    const value = (parsed.sections?.[sectionKey(label)]?.text ?? '').trim();
    return filler.test(value) ? '' : value;
  });
  const evidence = labels.map((label, i) => values[i] ? (parsed.sections?.[sectionKey(label)]?.evidence ?? []).map(q => q.trim()).filter(Boolean) : []);
  const draft = { values, medicines: kind === 'prescription' ? parsed.medicines ?? [] : [], flags: parsed.flags, ...(kind === 'prescription' ? {} : { evidence, questions: (parsed.questions ?? []).map(q => q.trim()).filter(Boolean).slice(0, 4) }) };
  return validateDraft(draft, kind, soap);
}

export function validateDraft(draft: Draft, kind: Kind, soap = false) {
  const expected = kind === 'prescription' ? 0 : (soap && kind === 'scribe' ? sections.soap : sections[kind]).length;
  if (draft.values.length !== expected || (kind !== 'prescription' && draft.medicines.length)) {
    throw new Error('The draft format was incomplete. Please regenerate it.');
  }
  return draft;
}

// For matching a value against the source: case, spacing and punctuation ignored. A full stop counts only inside a
// number (2.5 mg); at the end of a sentence ("for 30 days.") it is punctuation.
export const normalizeForMatch = (value: string) => (' '+value.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}.]+/gu,' ').replace(/\.(?!\d)|(?<!\d)\./g,' ').replace(/\s+/g,' ').trim()+' ');

/** Keeps only evidence quotes that really occur in the source. A filled-in section left with no supporting quote is
 *  flagged: the doctor checks it against the source before approving. */
export function groundEvidence(draft: Draft, source: string, labels: readonly string[]): Draft {
  if (!draft.evidence) return draft;
  const normalizedSource = normalizeForMatch(source);
  const flags = [...draft.flags];
  const evidence = draft.evidence.map((quotes, i) => {
    const kept = quotes.filter(q => normalizeForMatch(q).trim().length >= 3 && normalizedSource.includes(normalizeForMatch(q)));
    if (draft.values[i]?.trim() && !kept.length) flags.push((labels[i] ?? 'A section')+': no supporting words were found in the source. Check it before approving.');
    return kept.slice(0, 3);
  });
  return { ...draft, evidence, flags };
}

export function groundPrescription(draft: Draft, source: string): Draft {
  const normalize = normalizeForMatch;
  const normalizedSource = normalize(source);
  const flags = [...draft.flags];
  const medicines = draft.medicines.flatMap((medicine,index) => {
    if (!medicine.name.trim() || !normalizedSource.includes(normalize(medicine.name))) {
      flags.push('An extracted medicine name could not be matched to the dictation. Confirm the name and dictate it again.');
      return [];
    }
    const checked = {...medicine};
    for (const [fieldIndex,key] of medicineKeys.entries()) {
      if (checked[key].trim() && !normalizedSource.includes(normalize(checked[key]))) {
        checked[key]='';
        flags.push('Confirm '+medicineFields[fieldIndex].toLowerCase()+' for dictation item '+(index+1)+'.');
      }
    }
    return [checked];
  });
  return {...draft,medicines,flags};
}

// Digits in Kannada, Devanagari, Tamil and Telugu script, read as 0-9.
const NATIVE_DIGITS = [0x0CE6, 0x0966, 0x0BE6, 0x0C66];
function asciiDigits(text: string) {
  return text.replace(/[೦-೯०-९௦-௯౦-౯]/g, (digit) => {
    const code = digit.charCodeAt(0);
    const base = NATIVE_DIGITS.find((start) => code >= start && code <= start + 9) ?? code;
    return String(code - base);
  });
}
/** The numbers (doses, frequencies, durations) written as digits in a text, in any of the supported scripts. */
export function numbersIn(text: string) {
  return (asciiDigits(text).match(/\d+(?:\.\d+)?/g) ?? []).map(Number).sort((a, b) => a - b);
}
// Numbers said in words, which a translation may rightly write as digits ("one tablet twice a day" -> 1 ... 2).
const NUMBER_WORDS: Record<string, number> = {
  one: 1, once: 1, two: 2, twice: 2, three: 3, thrice: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  half: 0.5, 'ಒಂದು': 1, 'ಒಮ್ಮೆ': 1, 'ಎರಡು': 2, 'ಮೂರು': 3, 'ನಾಲ್ಕು': 4, 'ಐದು': 5, 'ಆರು': 6, 'ಏಳು': 7, 'ಎಂಟು': 8,
  'ಒಂಬತ್ತು': 9, 'ಹತ್ತು': 10, 'ಅರ್ಧ': 0.5, 'एक': 1, 'दो': 2, 'तीन': 3, 'चार': 4, 'पांच': 5, 'पाँच': 5, 'छह': 6,
  'सात': 7, 'आठ': 8, 'नौ': 9, 'दस': 10, 'आधा': 0.5,
};
function wordNumbers(text: string) {
  const lower = text.toLowerCase();
  return Object.entries(NUMBER_WORDS).filter(([word]) => /^[a-z]+$/.test(word) ? new RegExp(`\\b${word}\\b`).test(lower) : lower.includes(word)).map(([, n]) => n);
}
/** A translation must keep every number of the original (none dropped or changed), and may add a number only
 *  where the original said it in words. Anything else is flagged for confirmation, never ignored. */
export function numbersMatch(original: string, translation: string) {
  const left = [...numbersIn(original)];
  const allowed = new Set([...left, ...wordNumbers(original)]);
  for (const n of numbersIn(translation)) {
    const i = left.indexOf(n);
    if (i >= 0) left.splice(i, 1);
    else if (!allowed.has(n)) return false;
  }
  return left.length === 0;
}
