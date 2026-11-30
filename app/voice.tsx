'use client';
import { useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Mic, Square, Pause, Play } from 'lucide-react';
import { Button, CircularProgress } from '@mui/material';
import type { Language } from '../lib/clinical';

const ACCESS_KEY='clinicalvoice-access-code';
export function getAccessCode() { return typeof sessionStorage==='undefined'?'':sessionStorage.getItem(ACCESS_KEY)??''; }
export function setAccessCode(code: string) { if(typeof sessionStorage!=='undefined') sessionStorage.setItem(ACCESS_KEY,code.trim()); }
export async function send(action: string, payload: object, signal?: AbortSignal) {
  const form=payload instanceof FormData;
  const headers:Record<string,string>={'x-access-code':getAccessCode()};
  if(!form) headers['Content-Type']='application/json';
  const result=await fetch('/api/'+action,{method:'POST',headers,body:form?payload:JSON.stringify(payload),signal});
  if (!result.ok) {
    const error=await result.json().catch(()=>null);
    throw new Error(error?.error||'The request failed. Please retry.');
  }
  return result;
}

/** One recording, or the segments of a long one (see useRecorder): each is transcribed in turn, then joined. */
export async function transcribe(recordings: Blob | Blob[], language: Language, signal?: AbortSignal) {
  const texts: string[]=[];
  for (const recording of Array.isArray(recordings)?recordings:[recordings]) {
    const type=recording.type.split(';')[0];
    const extension=type.includes('mp4')?'m4a':type.split('/')[1]||'webm';
    const form=new FormData();
    form.append('audio',recording,'recording.'+extension);
    form.append('language',language);
    const {text}=await (await send('transcribe',form,signal)).json();
    texts.push(String(text).trim());
  }
  return texts.filter(Boolean).join(' ');
}

// Speech services take up to 30 s per request, so a long recording is cut into 25 s segments on the same
// microphone stream. Each segment is a complete file; only the few milliseconds between two are not captured.
const SEGMENT_SECONDS=25;

export function useRecorder(onCapture: (recordings: Blob[], signal: AbortSignal)=>Promise<void>, onError: (message:string)=>void) {
  const active=useRef<MediaRecorder|null>(null);
  const processing=useRef<AbortController|null>(null);
  const alive=useRef(false);
  const segments=useRef<Blob[]>([]);
  const rolling=useRef(false);
  const segmentStart=useRef(0);
  const [state,setState]=useState<'Ready'|'Requesting microphone'|'Listening'|'Paused'|'Transcribing'>('Ready');
  const [seconds,setSeconds]=useState(0);
  useEffect(()=>{
    alive.current=true;
    return ()=>{
      alive.current=false;
      processing.current?.abort();
      const recorder=active.current;
      if (recorder) {
        recorder.onstop=null;
        if (recorder.state!=='inactive') recorder.stop();
        recorder.stream.getTracks().forEach(track=>track.stop());
      }
    };
  },[]);
  useEffect(()=>{
    if(state!=='Listening') return;
    const timer=window.setInterval(()=>setSeconds(value=>value+1),1000);
    return ()=>window.clearInterval(timer);
  },[state]);
  useEffect(()=>{
    const recorder=active.current;
    if(recorder?.state!=='recording') return;
    if(seconds>=180) recorder.stop();
    else if(seconds-segmentStart.current>=SEGMENT_SECONDS){rolling.current=true;segmentStart.current=seconds;recorder.stop();}
  },[seconds]);
  function record(stream: MediaStream) {
    const recorder=new MediaRecorder(stream);
    active.current=recorder;
    const chunks:Blob[]=[];
    recorder.ondataavailable=event=>{if(event.data.size) chunks.push(event.data);};
    recorder.onstop=async()=>{
      const audio=new Blob(chunks,{type:recorder.mimeType||chunks[0]?.type||'audio/webm'});
      if(audio.size) segments.current.push(audio);
      if(rolling.current&&alive.current){rolling.current=false;record(stream);return;}
      stream.getTracks().forEach(track=>track.stop());
      active.current=null;
      if(!alive.current) return;
      setState('Transcribing');
      const operation=new AbortController();
      processing.current=operation;
      try {
        if(!segments.current.length) throw new Error('No audio was captured. Try recording again.');
        await onCapture(segments.current,operation.signal);
      } catch(error) { if(alive.current) onError((error as Error).message); }
      finally { processing.current=null; segments.current=[]; if(alive.current) setState('Ready'); }
    };
    recorder.onerror=()=>{
      recorder.onstop=null;
      if(recorder.state!=='inactive') recorder.stop();
      stream.getTracks().forEach(track=>track.stop());
      active.current=null;
      segments.current=[];
      if(alive.current){setState('Ready');onError('Recording stopped unexpectedly. Try again.');}
    };
    recorder.start();
  }
  async function start() {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder==='undefined') {
      onError('Microphone access requires a supported browser on localhost or HTTPS. You can enter text instead.');
      return;
    }
    setState('Requesting microphone');
    let stream:MediaStream|undefined;
    try {
      stream=await navigator.mediaDevices.getUserMedia({audio:true});
      if(!alive.current) {stream.getTracks().forEach(track=>track.stop());return;}
      segments.current=[];
      rolling.current=false;
      segmentStart.current=0;
      record(stream);
      setSeconds(0);
      setState('Listening');
    } catch(error) {
      stream?.getTracks().forEach(track=>track.stop());
      if(!alive.current) return;
      setState('Ready');
      onError((error as Error).name==='NotAllowedError'?'Microphone permission was denied. Allow access in your browser or enter text.':'The microphone could not start. Check your input device or enter text.');
    }
  }
  function toggle() {
    if(active.current && active.current.state!=='inactive') active.current.stop();
    else if(state==='Ready') void start();
  }
  function pause() {
    const recorder=active.current;
    if(recorder?.state==='recording'){recorder.pause();setState('Paused');}
    else if(recorder?.state==='paused'){recorder.resume();setState('Listening');}
  }
  return {state,seconds,toggle,pause};
}

/** A single-key shortcut for recording. Ignored while typing in a field, inside a menu or dialog, with a modifier
 *  key held, or while the key auto-repeats. */
export function useShortcut(key: string, onPress: ()=>void, enabled=true) {
  const latest=useRef(onPress);
  useEffect(()=>{latest.current=onPress;});
  useEffect(()=>{
    if(!enabled) return;
    function onKey(event: KeyboardEvent) {
      if(event.repeat||event.ctrlKey||event.metaKey||event.altKey||event.key.toLowerCase()!==key.toLowerCase()) return;
      const target=event.target as HTMLElement|null;
      if(target&&(target.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)||target.getAttribute('role')==='combobox'
        ||target.closest('[role="dialog"],[role="listbox"],[role="menu"]'))) return;
      event.preventDefault();
      latest.current();
    }
    window.addEventListener('keydown',onKey);
    return ()=>window.removeEventListener('keydown',onKey);
  },[key,enabled]);
}

const heights=[8,14,20,12,23,34,19,27,14,32,39,22,30,15,23,11,17,9,14];
export function Wave({active=false}:{active?:boolean}) {
  const reduced=useReducedMotion();
  return <div className="wave" aria-hidden="true">{heights.map((height,index)=><motion.i key={index} style={{height}} animate={{scaleY:active&&!reduced?[0.45,1.3,0.65]:1}} transition={{duration:.58+(index%4)*.12,repeat:active&&!reduced?Infinity:0}} />)}</div>;
}
export function Recorder({recorder,disabled,label='Record audio',canPause=false,status,shortcut,offline=false}:{recorder:ReturnType<typeof useRecorder>;disabled?:boolean;label?:string;canPause?:boolean;status?:string;shortcut?:{key:string;label:string};offline?:boolean}) {
  const running=recorder.state==='Listening'||recorder.state==='Paused';
  const pending=recorder.state==='Requesting microphone'||recorder.state==='Transcribing';
  const time=Math.floor(recorder.seconds/60).toString().padStart(2,'0')+':'+(recorder.seconds%60).toString().padStart(2,'0');
  return <div className="record-area">
    <Wave active={recorder.state==='Listening'}/>
    <button type="button" className={'mic '+(running?'mic-running':'')} aria-label={running?'Stop recording':label} aria-keyshortcuts={shortcut?.key} onClick={recorder.toggle} disabled={pending||disabled}>{pending?<CircularProgress size={24} color="inherit"/>:running?<Square size={22} fill="currentColor"/>:<Mic size={26}/>}</button>
    <span className="record-label" role="status">{status|| (recorder.state==='Ready'?'Ready':recorder.state)}{(running||recorder.seconds>0)&&' · '+time}</span>
    {shortcut&&<span className={'record-shortcut'+(disabled&&!running?' dim':'')}>{offline?<><kbd>{shortcut.label}</kbd> works in Live AI</>:<>Press <kbd>{shortcut.label}</kbd> to {running?'stop':'talk'}</>}</span>}
    {canPause&&running&&<Button size="small" startIcon={recorder.state==='Paused'?<Play size={15}/>:<Pause size={15}/>} onClick={recorder.pause}>{recorder.state==='Paused'?'Resume':'Pause'}</Button>}
  </div>;
}
export async function copyText(text:string) {
  await navigator.clipboard.writeText(text);
}
