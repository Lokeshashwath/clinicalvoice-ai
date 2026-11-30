import test from 'node:test';
import assert from 'node:assert/strict';
import { draftSchema,groundPrescription,translationInput,validateDraft } from '../lib/clinical.ts';
import { consultationDraft,conversation,sampleDraft,sharedConversation } from '../lib/samples.ts';

test('both supported sample conversations preserve the speaker and language direction',()=>{
  for(const language of ['kn','hi'] as const){
    const [question,answer]=conversation(language);
    assert.deepEqual([question.speaker,question.from,question.to],['Doctor','en',language]);
    assert.deepEqual([answer.speaker,answer.from,answer.to],['Patient',language,'en']);
    assert.match(answer.translated,/three days/);
  }
});
test('all predefined drafts pass structural validation',()=>{
  for(const kind of ['scribe','prescription','discharge'] as const){
    const draft=sampleDraft(kind,false);
    assert.deepEqual(validateDraft(draftSchema.parse(draft),kind),draft);
  }
  assert.equal(validateDraft(sampleDraft('scribe',true),'scribe',true).values.length,4);
});

test('the same-language sample contains an original transcript and only supported report findings',()=>{
  const [turn]=sharedConversation;
  assert.equal(turn.from,turn.to);
  assert.equal(turn.translated,'');
  assert.match(turn.original,/three days ago/);
  const structured=validateDraft(consultationDraft(false),'scribe');
  assert.equal(structured.values[4],'');
  assert.equal(structured.values[5],'');
  assert.equal(structured.values[6],'');
  assert.deepEqual(structured.medicines,[]);
});
test('invalid languages, oversized text and malformed draft sections are rejected',()=>{
  assert.equal(translationInput.safeParse({from:'xx',to:'en',text:'Hello'}).success,false);
  assert.equal(translationInput.safeParse({from:'en',to:'kn',text:'a'.repeat(12001)}).success,false);
  assert.throws(()=>validateDraft({values:[],medicines:[],flags:[]},'scribe'));
});

test('prescription grounding removes unsupported medication names and doses',()=>{
  const draft=sampleDraft('prescription',false);
  draft.medicines[0].dose='Two tablets';
  draft.medicines.push({...draft.medicines[0],name:'Unsupported medication'});
  const checked=groundPrescription(draft,'Cetirizine, strength 10 mg, take one tablet by mouth once nightly for three days');
  assert.equal(checked.medicines.length,1);
  assert.equal(checked.medicines[0].dose,'');
  assert.equal(checked.medicines[0].strength,'10 mg');
  assert.equal(checked.flags.length,2);
});

test('model output maps to sections in order, with blanks for unstated sections and no stray medicines', async () => {
  const { toDraft, sections, sectionKey } = await import('../lib/clinical.ts');
  const output = { sections: Object.fromEntries(sections.discharge.map((label, i) => [sectionKey(label), { text: i === 3 ? 'Acute gastroenteritis' : '', evidence: i === 3 ? ['Diagnosis acute gastroenteritis'] : [] }])), flags: [], questions: ['When were you admitted?'] };
  const draft = toDraft(output, 'discharge');
  assert.equal(draft.values.length, sections.discharge.length);
  assert.equal(draft.values[3], 'Acute gastroenteritis');
  assert.equal(draft.values[0], '');
  assert.deepEqual(draft.medicines, []);
  assert.deepEqual(draft.questions, ['When were you admitted?']);
  const rx = toDraft({ medicines: [{ name: 'Amlodipine', strength: '5 mg', dose: 'one tablet', frequency: 'once daily', duration: '30 days', instructions: '' }], flags: [] }, 'prescription');
  assert.equal(rx.values.length, 0);
  assert.equal(rx.medicines[0]?.name, 'Amlodipine');
  assert.throws(() => toDraft({ sections: {}, flags: [], questions: [] }, 'scribe'));
});

test('filler such as "Unspecified" is turned back into a blank section, real content is kept', async () => {
  const { toDraft, sections, sectionKey } = await import('../lib/clinical.ts');
  const fill = (value: string) => ({ sections: Object.fromEntries(sections.discharge.map((label) => [sectionKey(label), { text: value, evidence: [] }])), flags: [], questions: [] });
  for (const value of ['Unspecified', 'Not mentioned.', 'N/A', 'not documented']) assert.equal(toDraft(fill(value), 'discharge').values[4], '');
  assert.equal(toDraft(fill('No discharge medicines prescribed'), 'discharge').values[8], 'No discharge medicines prescribed');
});

test('numbers must survive translation, in any script', async () => {
  const { numbersMatch, numbersIn } = await import('../lib/clinical.ts');
  assert.deepEqual(numbersIn('ಪ್ಯಾರಾಸಿಟಮಾಲ್ ೬೫೦ ಮಿಲಿಗ್ರಾಂ ೩ ದಿನ'), [3, 650]);
  assert.ok(numbersMatch('Paracetamol 650 mg for 3 days', 'ಪ್ಯಾರಾಸಿಟಮಾಲ್ 650 ಮಿಗ್ರಾಂ 3 ದಿನಗಳು'));
  assert.ok(numbersMatch('Paracetamol 650 mg for 3 days', 'ಪ್ಯಾರಾಸಿಟಮಾಲ್ ೬೫೦ ಮಿಗ್ರಾಂ ೩ ದಿನಗಳು'));
  assert.ok(!numbersMatch('Paracetamol 650 mg for 3 days', 'ಪ್ಯಾರಾಸಿಟಮಾಲ್ 650 ಮಿಗ್ರಾಂ 5 ದಿನಗಳು'));
  assert.ok(!numbersMatch('Take 2 tablets', 'ಮಾತ್ರೆ ತೆಗೆದುಕೊಳ್ಳಿ'));
  // words written as digits are fine; a number that appears from nowhere is not
  assert.ok(numbersMatch('Take paracetamol 650 mg, one tablet twice a day for 3 days', 'ಪ್ಯಾರಾಸಿಟಮಾಲ್ 650 ಮಿಗ್ರಾಂ 1 ಮಾತ್ರೆ ದಿನಕ್ಕೆ 2 ಬಾರಿ 3 ದಿನ'));
  assert.ok(numbersMatch('ನನಗೆ ಮೂರು ದಿನದಿಂದ ಜ್ವರ ಇದೆ', 'I have had fever for 3 days'));
  assert.ok(!numbersMatch('Take paracetamol 650 mg for 3 days', 'ಪ್ಯಾರಾಸಿಟಮಾಲ್ 650 ಮಿಗ್ರಾಂ 2 ಮಾತ್ರೆ 3 ದಿನ'));
});

test('a value at the end of a spoken sentence still matches the dictation; decimals keep their point', () => {
  const draft = { values: [], flags: [], medicines: [{ name: 'amlodipine', strength: '2.5 milligrams', dose: 'one tablet', frequency: 'once daily', duration: '30 days', instructions: 'after breakfast' }] };
  const checked = groundPrescription(draft, 'Prescribed tablet amlodipine, 2.5 milligrams, one tablet once daily after breakfast for 30 days.');
  assert.equal(checked.medicines[0]?.duration, '30 days');
  assert.equal(checked.medicines[0]?.strength, '2.5 milligrams');
  assert.equal(checked.flags.length, 0);
  assert.equal(groundPrescription({ ...draft, medicines: [{ ...draft.medicines[0]!, strength: '25 milligrams' }] }, 'amlodipine 2.5 milligrams one tablet once daily after breakfast for 30 days').medicines[0]?.strength, '');
});

test('allergy check catches the named drug and its class; shorthand follows the spoken frequency', async () => {
  const { allergyAlerts, frequencyCode, SPEECH_KEYTERMS } = await import('../lib/medicines.ts');
  assert.ok(SPEECH_KEYTERMS.length <= 50);
  const alerts = allergyAlerts(['Amoxicillin', 'Paracetamol', 'Cefixime'], 'Penicillin');
  assert.equal(alerts.length, 2);
  assert.equal(alerts[0]?.severity, 'error');
  assert.match(alerts[0]!.message, /penicillin/);
  assert.equal(alerts[1]?.severity, 'warning');
  assert.equal(allergyAlerts(['Ibuprofen'], 'sulfa, NSAIDs').length, 1);
  assert.equal(allergyAlerts(['Paracetamol'], 'Penicillin').length, 0);
  assert.equal(allergyAlerts(['Amoxicillin'], '').length, 0);
  assert.deepEqual(['twice a day', 'once daily in the morning', 'three times a day', 'at bedtime', 'when needed for fever', 'weekly'].map(frequencyCode), ['BD', 'OD', 'TDS', 'HS', 'SOS', '']);
});

test('evidence quotes must occur in the source; an unsupported section is flagged', async () => {
  const { groundEvidence, sections } = await import('../lib/clinical.ts');
  const labels = sections.discharge;
  const values = labels.map((_, i) => (i === 3 ? 'Acute gastroenteritis' : i === 5 ? 'IV fluids for 2 days' : ''));
  const evidence = labels.map((_, i) => (i === 3 ? ['Diagnosis, acute gastroenteritis.'] : i === 5 ? ['given antibiotics for a week'] : []));
  const checked = groundEvidence({ values, medicines: [], flags: [], evidence }, 'Diagnosis acute gastroenteritis. She was given IV fluids for 2 days.', labels);
  assert.deepEqual(checked.evidence?.[3], ['Diagnosis, acute gastroenteritis.']);
  assert.deepEqual(checked.evidence?.[5], []);
  assert.equal(checked.flags.length, 1);
  assert.match(checked.flags[0]!, /Treatment provided/);
});
