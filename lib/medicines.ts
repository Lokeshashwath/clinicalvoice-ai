// Common medicines in Indian outpatient practice: hints for speech recognition, and drug classes for the allergy
// check. A demonstration list, not a drug database: it cannot prove a medicine is safe, only catch known clashes.

/** Speech-to-text hints (Sarvam saaras:v4 "keyterms", at most 50). "Tablet Amlodipine" was heard as "omeprazole"
 *  without them and correctly with them. */
export const SPEECH_KEYTERMS = [
  'Paracetamol', 'Amlodipine', 'Omeprazole', 'Pantoprazole', 'Metformin', 'Glimepiride', 'Insulin', 'Atorvastatin',
  'Telmisartan', 'Losartan', 'Amoxicillin', 'Amoxiclav', 'Azithromycin', 'Cefixime', 'Ciprofloxacin', 'Doxycycline',
  'Metronidazole', 'Cetirizine', 'Levocetirizine', 'Montelukast', 'Salbutamol', 'Budesonide', 'Ibuprofen',
  'Diclofenac', 'Aceclofenac', 'Aspirin', 'Clopidogrel', 'Ondansetron', 'Domperidone', 'Ranitidine', 'Famotidine',
  'Prednisolone', 'Thyroxine', 'Iron folic acid', 'Vitamin D3', 'ORS', 'Cotrimoxazole', 'Albendazole',
  'milligrams', 'micrograms', 'tablet', 'capsule', 'syrup', 'once daily', 'twice daily', 'three times a day',
  'after food', 'before food', 'at bedtime', 'SOS',
] as const;

type DrugClass = { name: string; members: string[]; allergyWords: string[] };
const CLASSES: DrugClass[] = [
  { name: 'a penicillin', members: ['amoxicillin', 'amoxiclav', 'ampicillin', 'penicillin', 'cloxacillin', 'piperacillin', 'augmentin'], allergyWords: ['penicillin', 'amoxicillin', 'ampicillin'] },
  { name: 'a sulfonamide', members: ['cotrimoxazole', 'sulfamethoxazole', 'sulfasalazine', 'septran'], allergyWords: ['sulfa', 'sulpha', 'sulfonamide', 'sulphonamide', 'cotrimoxazole'] },
  { name: 'an NSAID (painkiller)', members: ['ibuprofen', 'diclofenac', 'aceclofenac', 'aspirin', 'naproxen', 'mefenamic', 'ketorolac', 'piroxicam'], allergyWords: ['nsaid', 'ibuprofen', 'diclofenac', 'aspirin', 'painkiller'] },
  { name: 'a macrolide', members: ['azithromycin', 'clarithromycin', 'erythromycin'], allergyWords: ['macrolide', 'azithromycin', 'erythromycin'] },
  { name: 'a fluoroquinolone', members: ['ciprofloxacin', 'levofloxacin', 'ofloxacin', 'moxifloxacin', 'norfloxacin'], allergyWords: ['quinolone', 'ciprofloxacin', 'levofloxacin', 'ofloxacin'] },
  { name: 'a cephalosporin', members: ['cefixime', 'ceftriaxone', 'cefuroxime', 'cephalexin', 'cefpodoxime', 'cefadroxil'], allergyWords: ['cephalosporin', 'cefixime', 'ceftriaxone'] },
];

export type AllergyAlert = { medicine: string; allergy: string; message: string; severity: 'error' | 'warning' };

/** Compares each medicine with the patient's reported allergies (free text, e.g. "Penicillin, sulfa drugs"). */
export function allergyAlerts(medicines: string[], reportedAllergies: string): AllergyAlert[] {
  const allergies = reportedAllergies.toLowerCase().split(/[,;\n/]+| and /).map((item) => item.trim()).filter(Boolean);
  if (!allergies.length) return [];
  const alerts: AllergyAlert[] = [];
  for (const medicine of medicines.map((name) => name.trim()).filter(Boolean)) {
    const lower = medicine.toLowerCase();
    for (const allergy of allergies) {
      const named = lower.includes(allergy) || allergy.includes(lower.split(/\s+/)[0] ?? lower);
      const cls = CLASSES.find((c) => c.members.some((m) => lower.includes(m)) && c.allergyWords.some((w) => allergy.includes(w)));
      const crossReactive = !cls && allergy.includes('penicillin') && CLASSES[5]!.members.some((m) => lower.includes(m));
      if (named) alerts.push({ medicine, allergy, severity: 'error', message: `${medicine}: the patient reports an allergy to "${allergy}".` });
      else if (cls) alerts.push({ medicine, allergy, severity: 'error', message: `${medicine} is ${cls.name}; the patient reports an allergy to "${allergy}".` });
      else if (crossReactive) alerts.push({ medicine, allergy, severity: 'warning', message: `${medicine} is a cephalosporin; check for cross-reactivity with the reported "${allergy}" allergy.` });
    }
  }
  return alerts;
}

/** The usual Indian prescription shorthand for a spoken frequency (shown beside it, never replacing it). */
export function frequencyCode(frequency: string) {
  const f = frequency.toLowerCase();
  if (/\b(sos|as needed|when needed|if needed)\b/.test(f)) return 'SOS';
  if (/(four times|4 times|qid|every 6 hours)/.test(f)) return 'QID';
  if (/(three times|thrice|3 times|tds|tid|every 8 hours)/.test(f)) return 'TDS';
  if (/(twice|two times|2 times|\bbd\b|\bbid\b|every 12 hours)/.test(f)) return 'BD';
  if (/(once|one time|1 time|\bod\b|daily|every day|at bedtime|at night)/.test(f)) return /(bedtime|at night)/.test(f) ? 'HS' : 'OD';
  return '';
}
