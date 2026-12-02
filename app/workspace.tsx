'use client';
import { useState } from 'react';
import { Alert, AppBar, Button, Chip, CssBaseline, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, MenuItem, TextField, ThemeProvider, createTheme } from '@mui/material';
import { AppRouterCacheProvider } from '@mui/material-nextjs/v15-appRouter';
import { Activity, ArrowDownUp, ArrowRight, AudioLines, ChevronDown, ChevronRight, CircleHelp, ClipboardList, FileText, FlaskConical, HeartPulse, Hospital, Languages, LayoutGrid, Menu, Mic, Pill, RotateCcw, Settings, ShieldCheck, Sparkles, Stethoscope, X } from 'lucide-react';
import { Translator } from './translator';
import { Documents } from './documents';
import { patientIntake, RegisterPatient } from './patient-registration';
import type { PatientRegistration } from './patient-registration';
import { conversation, sharedConversation } from '../lib/samples';
import type { Turn } from '../lib/samples';
import type { Kind, Language } from '../lib/clinical';
import { getAccessCode, setAccessCode } from './voice';
import { clearSaved, useHydrated, usePersistentState } from './persist';

export type Mode='Sample demo'|'Live AI';
type Page='overview'|'translator'|Kind;
const name=process.env.NEXT_PUBLIC_PRODUCT_NAME||'ClinicalVoice AI';
const tagline=process.env.NEXT_PUBLIC_PRODUCT_TAGLINE||'Less typing. More patient care.';
const theme=createTheme({
  palette:{primary:{main:'#2563EB'},secondary:{main:'#0D9488'},background:{default:'#F8FAFC'},text:{primary:'#0F172A',secondary:'#64748B'}},
  typography:{fontFamily:'"Inter Variable",Inter,sans-serif',button:{textTransform:'none',fontWeight:650}},
  shape:{borderRadius:12},
  components:{
    MuiButton:{defaultProps:{disableElevation:true}},
    MuiTextField:{defaultProps:{size:'small',slotProps:{inputLabel:{shrink:true}}}},
  },
});
const workflows=[
  {id:'translator',nav:'Voice Translator',title:'Doctor–Patient Voice Translator',description:'Help doctors and patients speak in their preferred languages with two-way voice translation.',action:'Open translator',icon:Languages,color:'blue'},
  {id:'scribe',nav:'Medical Scribe',title:'AI Medical Scribe',description:'Turn consultation conversations into structured, editable clinical notes.',action:'Open scribe',icon:ClipboardList,color:'teal'},
  {id:'prescription',nav:'Voice Prescription',title:'Voice-to-Prescription',description:'Dictate medication instructions and review them in an editable prescription draft.',action:'Open prescription',icon:Pill,color:'purple'},
  {id:'discharge',nav:'Discharge Summary',title:'Voice-to-Discharge Summary',description:'Generate a structured discharge summary from your dictated notes.',action:'Open discharge',icon:FileText,color:'amber'},
] as const;
const benefits=[
  {who:'For patients',title:'Speak in your own language',text:'Kannada, Hindi, Tamil, Telugu or English. The doctor reads what you said, and you hear the answer in your language.',icon:Languages,color:'teal'},
  {who:'For doctors',title:'Talk instead of typing',text:'The conversation becomes clinical notes; a dictation becomes a prescription or a discharge summary. Unclear doses are flagged, never guessed.',icon:Stethoscope,color:'blue'},
  {who:'For hospitals',title:'Every patient understood, every draft reviewed',text:'Fewer language barriers in OPD and the wards, less time on paperwork, and no AI draft leaves the system without a clinician’s review.',icon:Hospital,color:'purple'},
] as const;
const navigation=[{id:'overview',nav:'Overview',icon:LayoutGrid},...workflows] as const;
const scenarios=[
  {id:'shared',page:'translator',label:'Same-language consultation'},
  {id:'kn',page:'translator',label:'English ↔ Kannada consultation'},
  {id:'hi',page:'translator',label:'English ↔ Hindi consultation'},
  {id:'scribe',page:'scribe',label:'Medical consultation notes'},
  {id:'prescription',page:'prescription',label:'Doctor-dictated prescription'},
  {id:'discharge',page:'discharge',label:'Hospital discharge summary'},
] as const;
/** The saved session exists only in the browser, so the workspace renders after hydration (see app/persist.ts). */
function Hydrated({children}:{children:React.ReactNode}) {
  return useHydrated()?children:<div className="hydrating" aria-busy="true"/>;
}
export default function Workspace({liveConfigured,accessRequired=false}:{liveConfigured:boolean;accessRequired?:boolean}) {
  return <AppRouterCacheProvider options={{enableCssLayer:true}}><ThemeProvider theme={theme}><CssBaseline/><Hydrated><Shell liveConfigured={liveConfigured} accessRequired={accessRequired}/></Hydrated></ThemeProvider></AppRouterCacheProvider>;
}
function Shell({liveConfigured,accessRequired}:{liveConfigured:boolean;accessRequired:boolean}) {
  // The Live AI access code a visitor entered, kept for this browser tab only (see app/voice.tsx).
  const [accessCode,setAccessCodeState]=useState(getAccessCode);
  const [page,setPage]=usePersistentState<Page>('page','overview');
  // Opens in Live AI whenever a server key exists; the new storage key moves browsers that saved the old Sample demo default.
  const [mode,setMode]=usePersistentState<Mode>('modeDefaultLive',liveConfigured?'Live AI':'Sample demo');
  const [scenario,setScenario]=usePersistentState('scenario','');
  const [launch,setLaunch]=usePersistentState('launch','kn');
  const [revision,setRevision]=usePersistentState('revision',0);
  const [panel,setPanel]=useState<'settings'|'profile'|null>(null);
  const [menuOpen,setMenuOpen]=useState(false);
  const [registering,setRegistering]=useState(false);
  const [registered,setRegistered]=usePersistentState<PatientRegistration|null>('registered',null);
  const [turns,setTurns]=usePersistentState<Turn[]>('turns',[]);
  const [doctorLanguage,setDoctorLanguage]=usePersistentState<Language>('doctorLanguage','en');
  const [patientLanguage,setPatientLanguage]=usePersistentState<Language>('patientLanguage','kn');
  const [consultationReport,setConsultationReport]=usePersistentState<string|null>('consultationReport',null);
  const [prescriptionSource,setPrescriptionSource]=usePersistentState('prescriptionSource','');
  function navigate(next:Page, sample='') {
    setConsultationReport(null);setPrescriptionSource('');setPage(next);setScenario(sample);setRevision(value=>value+1);setMenuOpen(false);
  }
  function launchDemo() {
    const selected=scenarios.find(item=>item.id===launch)||scenarios[1];
    if(selected.id==='shared'||selected.id==='kn'||selected.id==='hi'){
      setRegistered(null);setDoctorLanguage('en');setPatientLanguage(selected.id==='shared'?'en':selected.id);
      setTurns(selected.id==='shared'?sharedConversation:conversation(selected.id));
    }else{
      setRegistered(null);setTurns([]);
    }
    setMode('Sample demo');navigate(selected.page,selected.id);
  }
  function reset() {clearSaved();setRegistered(null);setScenario('');setConsultationReport(null);setPrescriptionSource('');setRevision(value=>value+1);setTurns([]);setDoctorLanguage('en');setPatientLanguage('kn');setMode(liveConfigured?'Live AI':'Sample demo');setLaunch('kn');setPanel(null);navigate('overview');}
  function openReport() {
    const dialogue=turns.filter(turn=>!turn.flags.length).map(turn=>turn.speaker+': '+turn.original+(turn.translated?'\nTranslation ('+turn.to+'): '+turn.translated:''));
    const intake=registered&&mode==='Live AI'?patientIntake(registered):[];
    const source=[...intake,...dialogue].join('\n\n');
    navigate('scribe');
    setConsultationReport(source);
  }
  const current=navigation.find(item=>item.id===page)!;
  return <div className="shell">
    {menuOpen&&<button className="mobile-overlay" aria-label="Close menu" onClick={()=>setMenuOpen(false)}/>}
    <aside className={'sidebar '+(menuOpen?'sidebar-open':'')}>
      <a className="brand" href="#" onClick={event=>{event.preventDefault();navigate('overview');}}><span className="brand-mark"><Activity size={23}/></span><span>{name}<small>Clinical workspace</small></span></a>
      <div className="side-label">WORKSPACE</div>
      <nav aria-label="Workspace">{navigation.map(item=><button key={item.id} className={page===item.id?'nav-link selected':'nav-link'} aria-current={page===item.id?'page':undefined} onClick={()=>navigate(item.id)}><item.icon size={18}/><span>{item.nav}</span>{page===item.id&&<ChevronRight className="nav-arrow" size={15}/>}</button>)}</nav>
      <div className="side-bottom"><div className="side-note"><ShieldCheck size={18}/><div><strong>Demonstration workspace</strong><span>Use synthetic patient information only. Saved in this browser until you reset the demo.</span></div></div><button className="nav-link" onClick={reset}><RotateCcw size={17}/>Reset demo</button></div>
    </aside>
    <div className="main-shell">
      <AppBar position="sticky" elevation={0} color="inherit" className="topbar"><div className="topbar-inner"><div className="topbar-title"><IconButton className="mobile-menu" aria-label="Open menu" onClick={()=>setMenuOpen(true)}><Menu size={21}/></IconButton><span>{current.nav}</span></div><div className="top-actions">
      <button className={'mode-chip '+(mode==='Live AI'?'live':'')} onClick={()=>setPanel('settings')}><i/>{mode}</button>
      <IconButton aria-label="Settings" onClick={()=>setPanel('settings')}><Settings size={19}/></IconButton>
      <button className="profile" onClick={()=>setPanel('profile')} aria-label="Doctor workspace profile"><span className="avatar">DR</span><span className="profile-text">Doctor Workspace</span><ChevronDown size={14} className="profile-text"/></button>
      </div></div></AppBar>
      <main className="content" id="main">
        {page==='overview'?<>
          <section className="hero">
            <div className="hero-content"><div className="hero-kicker"><Sparkles size={14}/> VOICE AI FOR HEALTHCARE</div><h1>{tagline}</h1><p>Experience how voice AI transforms everyday clinical workflows.</p><Button variant="contained" size="large" endIcon={<ArrowRight size={17}/>} onClick={()=>navigate('translator')}>Try Voice Translator</Button></div>
            <div className="hero-art" aria-hidden="true"><div className="orbit orbit-one"/><div className="orbit orbit-two"/><div className="orbit orbit-three"/><span className="hero-mic"><Mic size={36}/></span><span className="hero-float hero-wave"><AudioLines size={26}/></span><span className="hero-float hero-heart"><HeartPulse size={23}/></span><span className="hero-dot dot-one"/><span className="hero-dot dot-two"/><span className="hero-dot dot-three"/></div>
          </section>
          <section className="feature-section" aria-labelledby="why-voice"><div className="section-heading"><div><h2 id="why-voice">Why voice</h2><p>What changes when doctors and patients can simply talk.</p></div></div><div className="why-grid">{benefits.map(item=><article key={item.who} className="feature-card why-card"><div className={'feature-icon '+item.color}><item.icon size={23}/></div><span className="why-who">{item.who}</span><h3>{item.title}</h3><p>{item.text}</p></article>)}</div></section>
          <section className="feature-section" aria-labelledby="tools"><div className="section-heading"><div><h2 id="tools">Clinical tools</h2><p>Choose a workflow to get started.</p></div><span className="section-count">4 workflows</span></div>
          <div className="feature-grid">{workflows.map(item=><article key={item.id} className="feature-card"><div className={'feature-icon '+item.color}><item.icon size={23}/></div><h3>{item.title}</h3><p>{item.description}</p><Button endIcon={<ArrowRight size={16}/>} onClick={()=>navigate(item.id)}>{item.action}</Button></article>)}</div></section>
          <div className="overview-bottom"><section className="card workflow-card"><div className="section-heading"><div><h2>How it works</h2><p>From speech to a clinician-reviewed result.</p></div></div><div className="steps">{[{icon:Mic,label:'Speak'},{icon:AudioLines,label:'Understand'},{icon:ArrowDownUp,label:'Translate or generate'},{icon:ShieldCheck,label:'Review'}].map((step,index)=><div className="step" key={step.label}><span className="step-icon"><step.icon size={18}/></span><strong>{step.label}</strong>{index<3&&<ChevronRight size={15} className="step-arrow"/>}</div>)}</div></section>
          <section className="card scenario-card"><div className="section-heading"><div><h2><FlaskConical size={19}/> Demo scenarios</h2><p>Explore a synthetic example in one click.</p></div></div><div className="launch"><TextField select size="small" value={launch} onChange={event=>setLaunch(event.target.value)} aria-label="Select demo scenario" slotProps={{select:{inputProps:{'aria-label':'Select demo scenario'}}}}>{scenarios.map(item=><MenuItem key={item.id} value={item.id}>{item.label}</MenuItem>)}</TextField><Button variant="outlined" endIcon={<ArrowRight size={16}/>} onClick={launchDemo}>Launch</Button></div></section></div>
        </>:page==='translator'?<Translator key={revision} mode={mode} liveConfigured={liveConfigured} registered={registered} history={turns} setHistory={setTurns} doctor={doctorLanguage} patient={patientLanguage} setDoctor={setDoctorLanguage} setPatient={setPatientLanguage} onRegister={()=>setRegistering(true)} onReport={openReport} onPrescription={source=>{navigate('prescription');setPrescriptionSource(source);}}/>:<Documents key={revision} revision={revision} patientLanguage={patientLanguage} mode={mode} kind={page} scenario={scenario} liveConfigured={liveConfigured} registered={registered} consultationReport={consultationReport} prescriptionSource={prescriptionSource}/>}
        <footer><ShieldCheck size={15}/> Demonstration prototype · Synthetic data only · Clinician review required.</footer>
      </main>
    </div>
    <Dialog open={panel!==null} onClose={()=>setPanel(null)} fullWidth maxWidth="xs"><DialogTitle className="dialog-title">{panel==='settings'?'Workspace settings':'Doctor workspace'}<IconButton aria-label="Close dialog" onClick={()=>setPanel(null)}><X size={19}/></IconButton></DialogTitle><DialogContent>
      {panel==='settings'?<div className="settings-body"><TextField select label="Operating mode" value={mode} fullWidth onChange={event=>{if(event.target.value!==mode){setMode(event.target.value as Mode);setTurns([]);navigate(page);}}}><MenuItem value="Sample demo">Sample demo</MenuItem><MenuItem value="Live AI">Live AI</MenuItem></TextField>{accessRequired&&<TextField type="password" label="Live AI access code" value={accessCode} fullWidth autoComplete="off" helperText="Given to judges and invited guests. Sample demo needs no code." onChange={event=>{setAccessCodeState(event.target.value);setAccessCode(event.target.value);}}/>}<Alert severity={liveConfigured?'success':'info'}>{liveConfigured?'Live AI server credentials are configured.':'Live AI requires a server API key. Sample scenarios work without credentials.'}</Alert><Button startIcon={<RotateCcw size={17}/>} onClick={reset}>Reset demo</Button></div>:<div className="profile-dialog"><span className="feature-icon blue"><Stethoscope size={23}/></span><p>Clinical demonstration workspace for reviewing synthetic conversations and drafts.</p><Chip icon={<CircleHelp size={16}/>} label={mode} size="small"/></div>}
    </DialogContent><DialogActions><Button onClick={()=>setPanel(null)}>Done</Button></DialogActions></Dialog>
    {registering&&<RegisterPatient existing={Boolean(registered||turns.length)} onClose={()=>setRegistering(false)} onSave={patient=>{setRegistered(patient);setPatientLanguage(patient.language);setTurns([]);setRegistering(false);navigate('translator');}}/>}
  </div>;
}
