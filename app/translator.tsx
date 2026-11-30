'use client';
import { useEffect, useRef, useState } from 'react';
import { Alert, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, MenuItem, Skeleton, TextField } from '@mui/material';
import { ArrowLeftRight, AudioLines, Copy, FlaskConical, Languages, MessageSquare, Play, Stethoscope, Trash2, User, Volume2 } from 'lucide-react';
import { languages } from '../lib/clinical';
import type { Language } from '../lib/clinical';
import { conversation, sharedConversation } from '../lib/samples';
import type { Turn } from '../lib/samples';
import type { Mode } from './workspace';
import type { PatientRegistration } from './patient-registration';
import type { Dispatch, SetStateAction } from 'react';
import { copyText, Recorder, send, transcribe, useRecorder, useShortcut } from './voice';

type TranslatorProps = {
  mode: Mode;
  liveConfigured: boolean;
  registered: PatientRegistration | null;
  history: Turn[];
  setHistory: Dispatch<SetStateAction<Turn[]>>;
  doctor: Language;
  patient: Language;
  setDoctor: (language: Language)=>void;
  setPatient: (language: Language)=>void;
  onRegister: ()=>void;
  onReport: ()=>void;
  onPrescription: (source: string)=>void;
};
export function Translator({mode,liveConfigured,registered,history,setHistory,doctor,patient,setDoctor,setPatient,onRegister,onReport,onPrescription}:TranslatorProps) {
  const sample=mode==='Sample demo';
  const shared=doctor===patient;
  const [manual,setManual]=useState('');
  const [speaker,setSpeaker]=useState<Turn['speaker']>('Doctor');
  const [busy,setBusy]=useState('');
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  const [clearOpen,setClearOpen]=useState(false);
  const controller=useRef<AbortController|null>(null);
  const playing=useRef<HTMLAudioElement|null>(null);
  useEffect(()=>()=>{controller.current?.abort();playing.current?.pause();if('speechSynthesis' in window) window.speechSynthesis.cancel();},[]);

  async function speak(text:string,language:Language,signal:AbortSignal) {
    if(sample){
      if(!('speechSynthesis' in window)) throw new Error('Sample audio playback is unavailable in this browser.');
      const voices=window.speechSynthesis.getVoices();
      const voice=voices.find(item=>item.lang.toLowerCase().startsWith(language));
      if(!voice&&language!=='en') throw new Error('This device has no '+languages[language].name+' voice. The sample translation is available as text.');
      const utterance=new SpeechSynthesisUtterance(text);
      utterance.lang=languages[language].locale;
      if(voice) utterance.voice=voice;
      await new Promise<void>((resolve,reject)=>{
        function stop(){window.speechSynthesis.cancel();resolve();}
        signal.addEventListener('abort',stop,{once:true});
        utterance.onend=()=>{signal.removeEventListener('abort',stop);resolve();};
        utterance.onerror=()=>{signal.removeEventListener('abort',stop);reject(new Error('Audio playback was unavailable.'));};
        window.speechSynthesis.speak(utterance);
      });
      return;
    }
    const response=await send('speech',{text,language},signal);
    const source=URL.createObjectURL(await response.blob());
    const audio=new Audio(source);
    playing.current=audio;
    try{
      await new Promise<void>((resolve,reject)=>{
        signal.addEventListener('abort',()=>{audio.pause();resolve();},{once:true});
        audio.onended=()=>resolve();
        audio.onerror=()=>reject(new Error('Could not play the audio. Select Replay to try again.'));
        audio.play().catch(()=>reject(new Error('Playback was blocked. Select Replay to try again.')));
      });
    }finally{URL.revokeObjectURL(source);playing.current=null;}
  }
  async function replay(text:string,language:Language) {
    const operation=new AbortController();
    controller.current=operation;
    setError('');setBusy('Playing translation');
    try{await speak(text,language,operation.signal);}
    catch(e){if(!operation.signal.aborted) setError((e as Error).message);}
    finally{if(!operation.signal.aborted) setBusy('');}
  }
  async function translate(text:string,who:Turn['speaker']) {
    const from=who==='Doctor'?doctor:patient;
    const to=who==='Doctor'?patient:doctor;
    if(from===to){
      setHistory(previous=>[...previous,{speaker:who,from,to,original:text,translated:'',flags:[]}]);
      setManual('');setError('');setNotice('');
      return;
    }
    const operation=new AbortController();
    controller.current=operation;
    setError('');setNotice('');setBusy('Translating');
    let translated=false;
    try{
      const result=await (await send('translate',{text,from,to},operation.signal)).json() as {text:string;flags:string[]};
      setHistory(previous=>[...previous,{speaker:who,from,to,original:text,translated:result.text,flags:result.flags}]);
      translated=true;
      setManual('');
      if(result.flags.length){setNotice('Confirm the flagged wording before playing the translation.');return;}
      if(!languages[to].audio){setNotice('Translated text is ready. Live Telugu playback is unverified.');return;}
      setBusy('Playing translation');
      await speak(result.text,to,operation.signal);
    }catch(e){
      if(!operation.signal.aborted){
        if(!translated)setHistory(previous=>[...previous,{speaker:who,from,to,original:text,translated:'',flags:['Translation unavailable']}]);
        setError((e as Error).message);
      }
    }
    finally{if(!operation.signal.aborted) setBusy('');}
  }
  const doc=useRecorder(async (audio,signal)=>{
    const text=await transcribe(audio,doctor,signal);
    if(!signal.aborted) await translate(text,shared?'Consultation':'Doctor');
  },setError);
  const pat=useRecorder(async (audio,signal)=>{
    const text=await transcribe(audio,patient,signal);
    if(!signal.aborted) await translate(text,'Patient');
  },setError);
  const active=Boolean(busy)||doc.state!=='Ready'||pat.state!=='Ready';
  // Keyboard: ← doctor, → patient (as in AI Clinical Copilot); R for the single same-language recorder.
  const live=!sample&&liveConfigured;
  // In Sample demo the keys explain how to record instead of doing nothing.
  const offline=()=>setNotice('Recording works in Live AI: open Settings, enter the access code if asked, and choose Live AI.');
  useShortcut('ArrowLeft',live?doc.toggle:offline,!shared&&!busy&&pat.state==='Ready');
  useShortcut('ArrowRight',live?pat.toggle:offline,!shared&&!busy&&doc.state==='Ready');
  useShortcut('r',live?doc.toggle:offline,shared&&!busy);
  function loadSample(language:'kn'|'hi'|'en') {
    setDoctor('en');setPatient(language);setHistory(language==='en'?sharedConversation:conversation(language));setError('');setNotice('');
  }
  async function copy(value:string) {
    try{await copyText(value);setNotice('Copied to clipboard.');}catch{setError('Clipboard access is unavailable. You can select and copy the text.');}
  }
  function languagePicker(who:'Doctor'|'Patient',language:Language,showLabel=false) {
    return <TextField select label={showLabel?who+' language':undefined} value={language} disabled={active||sample} onChange={event=>(who==='Doctor'?setDoctor:setPatient)(event.target.value as Language)} slotProps={{select:{inputProps:{'aria-label':who+' language'}}}}>{Object.entries(languages).map(([code,item])=><MenuItem key={code} value={code}>{item.name}{!item.audio?' (no playback)':''}</MenuItem>)}</TextField>;
  }
  function languagePanel(who:'Doctor'|'Patient',language:Language) {
    const isDoctor=who==='Doctor';
    const recorder=isDoctor?doc:pat;
    const latest=history.findLast(turn=>Boolean(turn.translated));
    const own=latest?.speaker===who;
    const text=own?latest?.original:latest?.translated;
    const textLanguage=own?latest?.from:latest?.to;
    const disabled=sample||!liveConfigured||Boolean(busy)||(isDoctor?pat:doc).state!=='Ready';
    return <section className={'card translate-panel '+(isDoctor?'doctor':'patient')}>
      <div className="panel-header"><span className={'feature-icon '+(isDoctor?'blue':'teal')}>{isDoctor?<Stethoscope size={22}/>:<User size={22}/>}</span><div><h2>{who}</h2><p>{isDoctor?'Clinician channel':'Patient channel'}</p></div>
      {languagePicker(who,language)}</div>
      <Recorder recorder={recorder} disabled={disabled} label={'Record '+who.toLowerCase()+' audio'} offline={sample||!liveConfigured} shortcut={isDoctor?{key:'ArrowLeft',label:'←'}:{key:'ArrowRight',label:'→'}} status={sample?'Switch to Live AI in Settings to record':!liveConfigured?'Live AI needs a server API key':undefined}/>
      <div className="panel-output"><div className="output-label">{own?'ORIGINAL TRANSCRIPT':'TRANSLATED TRANSCRIPT'}</div>{busy==='Translating'?<Skeleton variant="text" width="85%"/>:<p>{text||'The transcript will appear here.'}</p>}<div className="output-actions"><Button size="small" startIcon={<Volume2 size={16}/>} disabled={!text||active||!textLanguage||Boolean(latest?.flags.length)||(!sample&&!languages[textLanguage].audio)} onClick={()=>{if(text&&textLanguage)void replay(text,textLanguage);}}>Play audio</Button><Button size="small" startIcon={<Copy size={15}/>} disabled={!text} onClick={()=>{if(text)void copy(text);}}>Copy</Button></div></div>
    </section>;
  }
  return <><header className="page-heading"><div className="feature-icon blue"><Languages size={24}/></div><div><h1>Voice Translator</h1><p>Two-way voice translation for doctor–patient conversations.</p></div><p className="shortcut-legend" aria-label="Keyboard shortcuts">{shared?<><kbd>R</kbd> record</>:<><kbd>←</kbd> doctor <kbd>→</kbd> patient</>}</p></header>
    <div className="inline-banner"><User size={19}/><span>{registered?<><strong>{registered.name}</strong>{registered.age&&' · Age '+registered.age}</>:'No demo patient registered'}</span><Button size="small" disabled={active} onClick={onRegister}>{registered?'Register another patient':'Register patient'}</Button></div>
    {sample?<div className="inline-banner"><FlaskConical size={19}/><span><strong>Sample demo</strong> · Choose a synthetic consultation.</span><div><Button size="small" disabled={active} onClick={()=>loadSample('en')}>Same language</Button><Button size="small" disabled={active} onClick={()=>loadSample('kn')}>English–Kannada</Button><Button size="small" disabled={active} onClick={()=>loadSample('hi')}>English–Hindi</Button></div></div>:!liveConfigured?<Alert severity="info">Configure a server API key to transcribe recordings or translate text in Live AI mode.</Alert>:null}
    {shared?<section className="card translate-panel"><div className="section-heading"><div><h2>Same-language recording</h2><p>Use one microphone for the consultation. The transcript stays in {languages[doctor].name}.</p></div></div><div className="language-fields">{languagePicker('Doctor',doctor,true)}{languagePicker('Patient',patient,true)}</div><Recorder recorder={doc} canPause label="Record consultation audio" disabled={sample||!liveConfigured} offline={sample||!liveConfigured} shortcut={{key:'R',label:'R'}} status={sample?'Switch to Live AI in Settings to record':undefined}/></section>:<div className="translation-grid">{languagePanel('Doctor',doctor)}<IconButton className="swap-button" aria-label="Swap doctor and patient languages" disabled={active||sample} onClick={()=>{setDoctor(patient);setPatient(doctor);}}><ArrowLeftRight size={20}/></IconButton>{languagePanel('Patient',patient)}</div>}
    {!shared&&<div className="translation-status"><span role="status"><AudioLines size={17}/> {busy||(doc.state!=='Ready'?doc.state:pat.state)}</span><span>Playback uses synthetic speech.</span></div>}
    {error&&<Alert severity="warning" onClose={()=>setError('')}>{error}</Alert>}{notice&&<Alert severity="info" onClose={()=>setNotice('')}>{notice}</Alert>}
    {!sample&&<form className="card manual" onSubmit={event=>{event.preventDefault();if(manual.trim())void translate(manual.trim(),speaker);}}><h2>Enter text manually</h2><div className="manual-grid"><TextField select size="small" value={speaker} label="Speaker" onChange={event=>setSpeaker(event.target.value as Turn['speaker'])}><MenuItem value="Doctor">Doctor</MenuItem><MenuItem value="Patient">Patient</MenuItem></TextField><TextField size="small" value={manual} onChange={event=>setManual(event.target.value)} label="Synthetic conversation text" slotProps={{htmlInput:{maxLength:12000}}}/><Button type="submit" variant="contained" disabled={!manual.trim()||active||(!shared&&!liveConfigured)}>{shared?'Add to transcript':'Translate'}</Button></div></form>}
    <section className="card history"><div className="history-heading"><div><h2><MessageSquare size={19}/> Conversation history</h2><p>Review the transcript before preparing the clinical report.</p></div><Button color="inherit" size="small" startIcon={<Trash2 size={16}/>} disabled={!history.length||active} onClick={()=>setClearOpen(true)}>Clear</Button></div>
    {history.length?history.map((turn,index)=><article key={index} className="turn"><div className="turn-title"><Chip label={turn.speaker} size="small" color={turn.speaker==='Doctor'?'primary':'secondary'} variant="outlined"/><span>{languages[turn.from].name}{turn.translated&&' → '+languages[turn.to].name}</span>{turn.translated&&<Button size="small" startIcon={<Play size={14}/>} disabled={active||turn.flags.length>0||(!sample&&!languages[turn.to].audio)} onClick={()=>void replay(turn.translated,turn.to)}>Replay</Button>}</div><div className={turn.translated?'turn-text':'turn-text single-transcript'}><div><small>Original</small><p>{turn.original}</p></div>{turn.translated&&<div><small>Translation</small><p>{turn.translated}</p></div>}</div>{!!turn.flags.length&&<Alert severity="warning">{turn.flags.join(' · ')}. Confirm the wording with the speaker and enter a corrected turn.</Alert>}</article>):<div className="empty"><MessageSquare size={26}/><p>No conversation yet</p><small>{sample?'Load a sample above to begin.':'Record the consultation or enter a typed message.'}</small></div>}
    <div className="document-actions"><Button variant="contained" disabled={active||!history.some(turn=>!turn.flags.length)} onClick={onReport}>Prepare consultation report</Button><Button variant="outlined" disabled={active} onClick={()=>onPrescription('')}>Open doctor’s prescription draft</Button></div>
    {!sample&&history.some(turn=>turn.speaker==='Doctor'&&!turn.flags.length)&&<TextField select label="Review a doctor turn for prescription" value="" disabled={active} onChange={event=>onPrescription(history[Number(event.target.value)].original)} className="review-turn-field" slotProps={{select:{displayEmpty:true,renderValue:()=> <span className="field-placeholder">Select a doctor turn</span>}}}>{history.map((turn,index)=>turn.speaker==='Doctor'&&!turn.flags.length?<MenuItem key={index} value={index}>{turn.original.slice(0,80)}</MenuItem>:null)}</TextField>}
    {history.some(turn=>turn.flags.length>0)&&<small className="muted">Flagged turns are excluded from the report. Add corrected wording to include it.</small>}
    </section>
    <Dialog open={clearOpen} onClose={()=>setClearOpen(false)}><DialogTitle>Clear this conversation?</DialogTitle><DialogContent>The recorded conversation will be removed from this session.</DialogContent><DialogActions><Button onClick={()=>setClearOpen(false)}>Cancel</Button><Button color="error" onClick={()=>{setHistory([]);setClearOpen(false);setNotice('');setError('');}}>Clear conversation</Button></DialogActions></Dialog>
  </>;
}
