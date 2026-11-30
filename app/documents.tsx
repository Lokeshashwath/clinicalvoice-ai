'use client';
import { useEffect, useRef, useState } from 'react';
import { Alert, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, MenuItem, Skeleton, TextField } from '@mui/material';
import { Check, ClipboardList, Copy, Download, Eye, FileText, FlaskConical, Pill, Plus, Printer, RefreshCw, Sparkles, Trash2 } from 'lucide-react';
import { emptyMedicine, languages, medicineFields, medicineKeys, sections } from '../lib/clinical';
import { allergyAlerts, frequencyCode } from '../lib/medicines';
import { clinicName, DocumentSheet, documentTitles } from './document-sheet';
import type { DocumentDetails, Explanation } from './document-sheet';
import { PatientExplain } from './patient-explain';
import type { Draft, Kind, Language } from '../lib/clinical';
import { downloadDocument } from '../lib/pdf';
import { consultationDraft, sampleDraft, sampleText } from '../lib/samples';
import type { Mode } from './workspace';
import { patientIntake } from './patient-registration';
import type { PatientRegistration } from './patient-registration';
import { usePersistentState } from './persist';
import { copyText, Recorder, send, transcribe, useRecorder, useShortcut } from './voice';

const config={
  scribe:{title:'Medical Scribe',draft:'Clinical Notes',description:'Turn a consultation into structured notes for clinician review.',label:'Consultation transcript',icon:ClipboardList,color:'teal'},
  prescription:{title:'Voice Prescription',draft:'Prescription',description:'Extract only the medication instructions provided by the doctor.',label:'Doctor’s dictation',icon:Pill,color:'purple'},
  discharge:{title:'Discharge Summary',draft:'Discharge Summary',description:'Organize your dictated admission and discharge details into a reviewable summary.',label:'Admission and discharge notes',icon:FileText,color:'amber'},
};
const blankPatient:DocumentDetails={patient:'',age:'',date:'',doctor:'',reg:'',allergies:''};
export function Documents({kind,revision=0,mode,scenario,liveConfigured,registered,consultationReport,prescriptionSource,patientLanguage='kn'}:{kind:Kind;revision?:number;patientLanguage?:Language;mode:Mode;scenario:string;liveConfigured:boolean;registered:PatientRegistration|null;consultationReport:string|null;prescriptionSource:string}) {
  // Saved per page and per hand-off (revision): new content pushed into this page starts fresh.
  const saved=(name:string)=>'doc:'+kind+':'+revision+':'+name;
  const settings=config[kind];
  const sample=mode==='Sample demo';
  const [input,setInput]=usePersistentState(saved('input'),consultationReport??(scenario?sampleText[kind]:prescriptionSource));
  const [draft,setDraft]=usePersistentState<Draft|null>(saved('draft'),scenario?sampleDraft(kind,false):null);
  const [soap,setSoap]=usePersistentState(saved('soap'),false);
  const [busy,setBusy]=useState(false);
  const [approved,setApproved]=usePersistentState(saved('approved'),false);
  const [preview,setPreview]=useState(false);
  const [review,setReview]=useState(false);
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  // Patient and doctor details shown on every document (allergies feed the prescription's allergy check).
  const detailFields:{key:keyof DocumentDetails;label:string}[]=[{key:'patient',label:'Patient name'},{key:'age',label:'Age'},{key:'date',label:'Date'},{key:'doctor',label:'Doctor name'},{key:'reg',label:'Doctor reg. no.'},...(kind==='prescription'?[{key:'allergies' as const,label:'Allergies'}]:[])];
  const [explanation,setExplanation]=usePersistentState<Explanation|null>(saved('explain'),null);
  const explainLanguage:Language=registered?.language??patientLanguage;
  const [patient,setPatient]=usePersistentState<DocumentDetails>(saved('patient'),registered?{...blankPatient,patient:registered.name,age:registered.age,allergies:registered.allergies}:scenario&&kind==='prescription'?{...blankPatient,patient:'Maya Rao',age:'34'}:blankPatient);
  const sampleSource=consultationReport??sampleText[kind];
  const getSampleDraft=(soapFormat:boolean)=>consultationReport!==null?consultationDraft(soapFormat):sampleDraft(kind,soapFormat);
  const pending=useRef<AbortController|null>(null);
  useEffect(()=>()=>pending.current?.abort(),[]);
  const recorder=useRecorder(async (recording,signal)=>{
    setError('');
    const transcript=await transcribe(recording,'en',signal);
    if(signal.aborted)return;
    setInput(value=>[value,transcript].filter(Boolean).join('\n'));
    setDraft(null);setApproved(false);
  },setError);
  // Keyboard: R starts and stops recording (not while typing in a field).
  useShortcut('r',!sample&&liveConfigured?recorder.toggle:()=>setNotice('Recording works in Live AI: open Settings, enter the access code if asked, and choose Live AI.'),!busy);
  const recording=recorder.state!=='Ready';
  const labels=kind==='prescription'?[]:soap&&kind==='scribe'?sections.soap:sections[kind];
  const missingFields=draft?.medicines.flatMap((med,index)=>{
    const missing=medicineKeys.flatMap((key,i)=>!med[key].trim()?[medicineFields[i]]:[]);
    return missing.length?['Medication '+(index+1)+' missing '+missing.join(', ')]:[];
  })||[];
  const canGenerate=!busy&&!recording&&!!input.trim()&&(sample?input===sampleSource:liveConfigured&&input.length<=12000);

  function loadSample() {
    setInput(sampleSource);setDraft(getSampleDraft(soap));setApproved(false);setError('');setNotice('');
    if(kind==='prescription'&&!registered)setPatient({...blankPatient,patient:'Maya Rao',age:'34'});
  }
  async function generate() {
    if(!canGenerate)return;
    setBusy(true);setApproved(false);setError('');setNotice('');
    const controller=new AbortController();
    pending.current=controller;
    try {
      const result=sample?getSampleDraft(soap):await (await send(kind,{text:input,soap},controller.signal)).json() as Draft;
      setDraft(result);
    }catch(e){if(!controller.signal.aborted)setError((e as Error).message);}
    finally{if(!controller.signal.aborted)setBusy(false);}
  }
  function update(next:Draft) {setDraft(next);setApproved(false);setNotice('');}
  function documentText() {
    if(!draft)return '';
    if(kind==='prescription'){
      const header=Object.entries(patient).flatMap(([key,value])=>value.trim()?[key.charAt(0).toUpperCase()+key.slice(1)+': '+value]:[]);
      const rows=draft.medicines.map((med,index)=>'Medicine '+(index+1)+'\n'+medicineKeys.flatMap((key,i)=>med[key].trim()?[medicineFields[i]+': '+med[key]]:[]).join('\n'));
      return [header.join('\n'),...rows,...missingFields].filter(Boolean).join('\n\n');
    }
    const body=labels.flatMap((label,index)=>draft.values[index]?.trim()?[label+'\n'+draft.values[index]]:[]);
    if(kind==='scribe'&&registered&&body.length)body.unshift('Demo patient: '+registered.name+(registered.age?', age '+registered.age:''),...patientIntake(registered));
    return body.join('\n\n');
  }
  async function copy() {
    try{await copyText('DEMONSTRATION DRAFT · '+mode+'\n\n'+documentText());setNotice('Copied to clipboard.');}
    catch{setError('Clipboard access is unavailable. You can copy from the preview.');}
  }
  async function exportPdf() {
    try{if(!draft)return;await downloadDocument({kind,title:documentTitles[kind],clinic:clinicName,approved,languageName:languages[explainLanguage].name,details:patient,draft,labels,patientLanguageNote:explanation&&explanation.language!=='en'?'Instructions for the patient in '+languages[explanation.language].name+' are on the printed copy (Preview, then Print / Save as PDF).':undefined});}
    catch{setError('The PDF could not be downloaded. Please retry.');}
  }
  return <>
    <header className="page-heading"><div className={'feature-icon '+settings.color}><settings.icon size={24}/></div><div><h1>{settings.title}</h1><p>{settings.description}</p></div><p className="shortcut-legend" aria-label="Keyboard shortcut"><kbd>R</kbd> record</p></header>
    {registered&&<Alert severity="info">Demo patient {registered.name}{registered.age&&' · Age '+registered.age}</Alert>}
    {consultationReport!==null&&<Alert severity="info">This report uses the consultation transcript. Check the source and review the draft before exporting.</Alert>}
    {prescriptionSource&&<Alert severity="info">Confirm that the selected doctor turn contains an explicit medication order. Edit the source before generating the draft.</Alert>}
    {sample?<div className="inline-banner"><FlaskConical size={19}/><span><strong>Sample demo</strong> · Load a predefined synthetic example to see the resulting draft.</span><Button size="small" disabled={busy} onClick={loadSample}>Load sample</Button></div>:!liveConfigured?<Alert severity="info">Configure a server API key to record or generate a draft in Live AI mode.</Alert>:null}
    {error&&<Alert severity="warning" onClose={()=>setError('')}>{error}</Alert>}{notice&&<Alert severity="success" onClose={()=>setNotice('')}>{notice}</Alert>}
    <div className={'document-grid '+(kind==='prescription'?'prescription-grid':'')}>
      <section className="card input-card"><div className="section-heading"><div><h2>{kind==='scribe'?'Consultation workspace':'Source details'}</h2><p>Record your voice or enter synthetic information manually.</p></div></div>
        <div className="patient-fields">{detailFields.map(field=><TextField key={field.key} size="small" type={field.key==='date'?'date':field.key==='age'?'number':'text'} label={field.label} value={patient[field.key]??''} disabled={busy} onChange={event=>{setPatient({...patient,[field.key]:event.target.value});setApproved(false);}} slotProps={field.key==='date'?{inputLabel:{shrink:true}}:undefined}/>)}</div>
        <Recorder recorder={recorder} disabled={sample||!liveConfigured||busy} canPause={kind==='scribe'} offline={sample||!liveConfigured} shortcut={{key:'R',label:'R'}} status={sample?'Switch to Live AI in Settings to record':undefined}/>
        {kind==='scribe'&&<TextField select fullWidth size="small" label="Note format" value={soap?'soap':'structured'} disabled={busy||recording} onChange={event=>{const next=event.target.value==='soap';setSoap(next);setApproved(false);setDraft(sample&&input===sampleSource?getSampleDraft(next):null);}}><MenuItem value="structured">Structured clinical note</MenuItem><MenuItem value="soap">SOAP</MenuItem></TextField>}
        <TextField multiline minRows={5} fullWidth label={settings.label} value={input} disabled={busy||recording} onChange={event=>{setInput(event.target.value);setDraft(null);setApproved(false);}} error={!sample&&input.length>12000} helperText={kind==='prescription'?'Enter only medication orders confirmed by the doctor.':!sample&&input.length>12000?'Shorten the source to 12,000 characters before generating.':undefined} slotProps={{htmlInput:{readOnly:sample}}}/>
        <Button variant="contained" startIcon={<Sparkles size={17}/>} disabled={!canGenerate} onClick={()=>void generate()}>{busy?'Generating…':kind==='prescription'?'Generate prescription':kind==='discharge'?'Generate discharge summary':'Generate notes'}</Button>
      </section>
      <section className="card output-card"><div className="section-heading"><div><h2>{settings.draft} draft</h2><p>{sample?'Predefined sample · Synthetic data':'AI-generated draft · Clinician review required'}</p></div>{approved&&<Chip size="small" color="success" label="Reviewed"/>}</div>
      {busy?<div aria-label="Generating draft" role="status"><Skeleton height={54}/><Skeleton height={54}/><Skeleton height={54}/></div>:draft?<div className="document-result">
        {draft.flags.map((flag,index)=><Alert key={index} severity="warning">{flag}</Alert>)}
        {missingFields.map(message=><Alert key={message} severity="warning">{message}</Alert>)}
        {kind==='prescription'?<>
          {!draft.medicines.length&&<Alert severity="info">No explicitly ordered medicines were found.</Alert>}{allergyAlerts(draft.medicines.map(medicine=>medicine.name),patient.allergies??'').map(alert=><Alert key={alert.message} severity={alert.severity}><strong>Allergy check:</strong> {alert.message}</Alert>)}
          {draft.medicines.length>0&&<div className="medicine-scroll"><table><thead><tr>{medicineFields.map(label=><th key={label} scope="col">{label}</th>)}<th scope="col">Remove</th></tr></thead><tbody>{draft.medicines.map((med,row)=><tr key={row}>{medicineKeys.map((key,index)=><td key={key}><TextField size="small" value={med[key]} slotProps={{htmlInput:{'aria-label':medicineFields[index]+' for medicine '+(row+1)}}} onChange={event=>update({...draft,medicines:draft.medicines.map((item,i)=>i===row?{...item,[key]:event.target.value}:item)})}/>{key==='frequency'&&frequencyCode(med.frequency)&&<span className="freq-code">{frequencyCode(med.frequency)}</span>}</td>)}<td><IconButton aria-label={'Remove medicine '+(row+1)} onClick={()=>update({...draft,medicines:draft.medicines.filter((_,index)=>index!==row)})}><Trash2 size={16}/></IconButton></td></tr>)}</tbody></table></div>}
          <Button startIcon={<Plus size={16}/>} onClick={()=>update({...draft,medicines:[...draft.medicines,{...emptyMedicine}]})}>Add medicine row</Button>
          <small className="muted">Demonstration draft only. Invalid as a clinical prescription.</small>
        </>:<div className="draft-fields">{labels.map((label,index)=><div key={label} className="draft-field"><TextField label={label} size="small" multiline fullWidth value={draft.values[index]||''} placeholder="Unspecified" slotProps={{inputLabel:{shrink:true}}} onChange={event=>update({...draft,values:draft.values.map((value,i)=>i===index?event.target.value:value)})}/>{!!draft.evidence?.[index]?.length&&<p className="evidence"><span>Source</span>{draft.evidence[index]!.map(quote=><q key={quote}>{quote}</q>)}</p>}</div>)}</div>}
        {!!draft.questions?.length&&<section className="questions-card" aria-label="Questions to complete the record"><h3>Questions to complete the record</h3><p>Missing information only. Not a diagnosis or advice.</p><ol>{draft.questions.map(question=><li key={question}>{question}</li>)}</ol></section>}{(kind==='prescription'||kind==='discharge')&&!sample&&liveConfigured&&<PatientExplain kind={kind} draft={draft} language={explainLanguage} explanation={explanation} onExplained={setExplanation} disabled={busy}/>}<div className="document-actions"><Button size="small" startIcon={<Copy size={16}/>} disabled={!documentText()} onClick={()=>void copy()}>Copy</Button><Button size="small" startIcon={<RefreshCw size={16}/>} disabled={!canGenerate} onClick={()=>void generate()}>Regenerate</Button><Button size="small" startIcon={<Eye size={16}/>} disabled={!documentText()} onClick={()=>setPreview(true)}>Preview</Button><Button size="small" variant="contained" startIcon={<Check size={16}/>} disabled={approved||!documentText()||(kind==='prescription'&&!draft.medicines.some(medicine=>medicine.name.trim()))} onClick={()=>setReview(true)}>Review and approve</Button><Button size="small" variant="outlined" startIcon={<Download size={16}/>} disabled={!approved} onClick={()=>void exportPdf()}>Download PDF</Button></div>
      </div>:<div className="empty document-empty"><span className={'feature-icon '+settings.color}><settings.icon size={24}/></span><p>Your draft will appear here</p><small>{sample?'Load a sample to preview the workflow.':'Provide source details, then generate a draft.'}</small></div>}
      </section>
    </div>
    <Dialog open={preview||review} onClose={()=>{setPreview(false);setReview(false);}} maxWidth="md" fullWidth className="document-dialog"><DialogTitle>{review?'Review demonstration draft':settings.draft+' preview'}</DialogTitle><DialogContent><Alert severity="info">Synthetic data only. {review?'Confirm that you reviewed each section against the source and resolved any flagged details.':'Demonstration draft for clinician review.'}</Alert>{draft&&<DocumentSheet kind={kind} draft={draft} labels={labels} details={patient} language={explainLanguage} explanation={explanation&&explanation.english?explanation:null} approved={approved}/>}</DialogContent><DialogActions><Button startIcon={<Printer size={16}/>} onClick={()=>window.print()}>Print / Save as PDF</Button><Button onClick={()=>{setPreview(false);setReview(false);}}>Close</Button>{review&&<Button variant="contained" onClick={()=>{setApproved(true);setReview(false);setNotice('Draft reviewed. PDF export is ready.');}}>Confirm review</Button>}</DialogActions></Dialog>
  </>;
}
