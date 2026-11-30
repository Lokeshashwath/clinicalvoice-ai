import type { Draft, Kind, Language } from './clinical';
export type Turn = { speaker: 'Doctor' | 'Patient' | 'Consultation'; from: Language; to: Language; original: string; translated: string; flags: string[] };
export const sharedConversation: Turn[] = [
  {speaker:'Consultation',from:'en',to:'en',original:'Doctor: When did the cough start?\nPatient: The cough started three days ago.',translated:'',flags:[]},
];
export function consultationDraft(soap: boolean): Draft {
  return {values:soap?['Patient reports a cough that started three days ago.','','','']:['Cough','The patient reports that the cough began three days ago.','','Cough','','','',''],medicines:[],flags:[]};
}
export const conversation = (patient: 'kn' | 'hi'): Turn[] => [
  {speaker:'Doctor',from:'en',to:patient,original:'When did the cough start?',translated:patient==='kn'?'ಕೆಮ್ಮು ಯಾವಾಗ ಪ್ರಾರಂಭವಾಯಿತು?':'खाँसी कब शुरू हुई?',flags:[]},
  {speaker:'Patient',from:patient,to:'en',original:patient==='kn'?'ಮೂರು ದಿನಗಳ ಹಿಂದೆ ಕೆಮ್ಮು ಪ್ರಾರಂಭವಾಯಿತು.':'खाँसी तीन दिन पहले शुरू हुई।',translated:'The cough started three days ago.',flags:[]},
];
export const sampleText: Record<Kind,string> = {
  scribe:'Patient reports a dry cough for three days and denies fever or shortness of breath. Doctor reports lungs clear on examination. Doctor asks the patient to follow up in one week if cough continues.',
  prescription:'For synthetic patient Maya Rao, age 34: Cetirizine, strength 10 mg, take one tablet by mouth once nightly for three days.',
  discharge:'Synthetic patient Arun Shah. Admitted 12 March for observation after dehydration. Doctor-stated diagnosis: dehydration. Electrolytes checked. Oral fluids provided. Oral intake improved. Stable at discharge on 13 March. No discharge medicines prescribed. Clinic follow-up in one week.',
};
export function sampleDraft(kind: Kind, soap: boolean): Draft {
  if (kind==='prescription') return {values:[],medicines:[{name:'Cetirizine',strength:'10 mg',dose:'One tablet',frequency:'Once nightly',duration:'Three days',instructions:'By mouth'}],flags:[]};
  if (kind==='discharge') return {values:['Arun Shah (synthetic)','Admitted 12 March. Discharged 13 March.','Observation after dehydration','Dehydration','Electrolytes checked','Oral fluids','Oral intake improved','Stable','No discharge medicines prescribed','Clinic follow-up in one week'],medicines:[],flags:[]};
  return {values:soap?['Dry cough for three days. Denies fever and shortness of breath.','Lungs clear on examination.','','Follow up in one week if cough continues.']:['Dry cough','Dry cough for three days.','','Denies fever and shortness of breath.','Lungs clear on examination.','','','Follow up in one week if cough continues.'],medicines:[],flags:[]};
}
