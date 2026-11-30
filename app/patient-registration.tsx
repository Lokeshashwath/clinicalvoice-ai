'use client';

import { useState } from 'react';
import { Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, TextField } from '@mui/material';
import { languages } from '../lib/clinical';
import type { Language } from '../lib/clinical';

export type PatientRegistration = { name: string; age: string; language: Language; reason: string; history: string; allergies: string };

export function patientIntake(patient: PatientRegistration) {
  return [
    ['Patient-reported reason for visit',patient.reason],
    ['Patient-reported medical history',patient.history],
    ['Patient-reported allergies',patient.allergies],
  ].filter(([,value])=>value).map(([label,value])=>label+': '+value);
}

export function RegisterPatient({existing,onClose,onSave}:{existing:boolean;onClose:()=>void;onSave:(patient:PatientRegistration)=>void}) {
  const [name,setName]=useState('');
  const [age,setAge]=useState('');
  const [language,setLanguage]=useState<Language>('kn');
  const [reason,setReason]=useState('');
  const [history,setHistory]=useState('');
  const [allergies,setAllergies]=useState('');
  const valid=Boolean(name.trim())&&(!age||(/^\d{1,3}$/.test(age)&&Number(age)<=130));
  return <Dialog open onClose={onClose} maxWidth="xs" fullWidth>
    <form onSubmit={event=>{event.preventDefault();if(valid)onSave({name:name.trim(),age,language,reason:reason.trim(),history:history.trim(),allergies:allergies.trim()});}}>
      <DialogTitle>Register a demo patient</DialogTitle>
      <DialogContent className="settings-body">
        <Alert severity="info">Use a fictional patient. Details stay in this browser session. {existing&&'Registering another patient starts a new consultation.'}</Alert>
        <TextField required label="Synthetic patient name" value={name} onChange={event=>setName(event.target.value)} slotProps={{htmlInput:{maxLength:100}}}/>
        <TextField label="Age (optional)" type="number" value={age} onChange={event=>setAge(event.target.value)} slotProps={{htmlInput:{min:0,max:130,step:1}}}/>
        <TextField select label="Preferred language" value={language} onChange={event=>setLanguage(event.target.value as Language)}>
          {Object.entries(languages).map(([code,entry])=><MenuItem key={code} value={code}>{entry.name}</MenuItem>)}
        </TextField>
        <TextField label="Reason for visit (optional)" multiline value={reason} onChange={event=>setReason(event.target.value)} slotProps={{htmlInput:{maxLength:500}}}/>
        <TextField label="Reported medical history (optional)" multiline value={history} onChange={event=>setHistory(event.target.value)} slotProps={{htmlInput:{maxLength:1000}}}/>
        <TextField label="Reported allergies (optional)" multiline value={allergies} onChange={event=>setAllergies(event.target.value)} slotProps={{htmlInput:{maxLength:500}}}/>
      </DialogContent>
      <DialogActions><Button onClick={onClose}>Cancel</Button><Button type="submit" variant="contained" disabled={!valid}>Register patient</Button></DialogActions>
    </form>
  </Dialog>;
}
