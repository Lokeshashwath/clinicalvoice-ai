// Sarvam AI speech (https://docs.sarvam.ai): speech-to-text for Indian languages and natural Indian voices.
// Used only when SARVAM_API_KEY is set. Server-side only; nothing here logs audio or text.
import { languages } from './clinical';
import type { Language } from './clinical';
import { SPEECH_KEYTERMS } from './medicines';

const BASE = 'https://api.sarvam.ai';
// Persona per language (bulbul:v4-flash). Override with SARVAM_TTS_VOICES='{"kn":"..."}'.
// Sarvam has no Malayalam or Odia persona; any v4 persona speaks the language given by language_code.
const VOICES: Record<Language, string> = {
  en: 'simran_en_customer', hi: 'shubh_hi_customer', kn: 'chaitra_kn_conversation', ta: 'gokul_ta_narration',
  te: 'kavitha_te_conversation', ml: 'kavitha_te_conversation', mr: 'nilesh_mr_conversation', bn: 'arnab_bn_conversation',
  gu: 'bhavik_gu_conversation', pa: 'anand_pa_conversation', or: 'kavitha_te_conversation',
};

export class SarvamError extends Error {
  constructor(message: string, public status = 502) { super(message); }
}

export const sarvamKey = () => process.env.SARVAM_API_KEY?.trim() || '';
/** With a key, all speech goes to Sarvam, which also handles Indian-accented English well.
 *  English falls back to OpenAI if Sarvam cannot take a recording (see lib/ai.ts). */
export const sarvamListens = () => Boolean(sarvamKey());
export const sarvamSpeaks = () => Boolean(sarvamKey());

async function call(path: string, init: RequestInit, signal: AbortSignal) {
  let response: Response;
  try {
    response = await fetch(BASE + path, {
      ...init,
      headers: { 'api-subscription-key': sarvamKey(), ...(init.headers ?? {}) },
      signal: AbortSignal.any([signal, AbortSignal.timeout(30_000)]),
    });
  } catch (error) {
    if ((error as Error).name === 'TimeoutError') throw new SarvamError('Sarvam AI timed out. Please retry.', 504);
    throw new SarvamError('The server could not connect to Sarvam AI. Check its outbound network access.', 503);
  }
  if (response.ok) return response.json() as Promise<Record<string, unknown>>;
  // The provider's own error description (never the audio or text sent), for the server log.
  console.error('[sarvam' + path + ']', response.status, (await response.text().catch(() => '')).slice(0, 300));
  if (response.status === 401 || response.status === 403) throw new SarvamError('Sarvam AI rejected the server API key. Update SARVAM_API_KEY and restart the server.', 503);
  if (response.status === 429) throw new SarvamError('Sarvam AI is rate limiting this account. Wait briefly and retry.', 429);
  if (response.status === 400 || response.status === 422) throw new SarvamError(path === '/speech-to-text'
    ? 'Sarvam AI could not use this recording. Keep each recording under 30 seconds and try again.'
    : 'Sarvam AI could not speak this text. The translation is shown as text.', 422);
  throw new SarvamError('Sarvam AI could not complete this request. Retry or switch to Sample demo.', 502);
}

export async function sarvamTranscribe(file: File, language: Language, signal: AbortSignal) {
  const form = new FormData();
  // Browsers label recordings "audio/webm;codecs=opus"; Sarvam accepts only the bare type ("audio/webm").
  const bare = new Blob([await file.arrayBuffer()], { type: file.type.split(';')[0]?.trim() || 'audio/webm' });
  form.append('file', bare, file.name || 'recording.webm');
  const model = process.env.SARVAM_STT_MODEL || 'saaras:v4';
  form.append('model', model);
  // English: "transcribe" (numbers as digits: 650). Indian languages: "codemix", which keeps English medicine
  // names in English letters inside Kannada or Hindi speech.
  form.append('mode', language === 'en' ? 'transcribe' : 'codemix');
  // Medicine names and dosing words as hints: they turn sound-alikes ("omeprazole") back into what was said.
  if (model.startsWith('saaras:v4')) form.append('keyterms', JSON.stringify(SPEECH_KEYTERMS));
  form.append('language_code', languages[language].locale);
  const body = await call('/speech-to-text', { method: 'POST', body: form }, signal);
  return String(body.transcript ?? '').trim();
}

/** Speech as MP3. Text over Sarvam's 2,500-character limit is sent in sentence-sized parts and joined. */
export async function sarvamSpeak(text: string, language: Language, signal: AbortSignal) {
  let voices = VOICES;
  try { voices = { ...VOICES, ...JSON.parse(process.env.SARVAM_TTS_VOICES || '{}') }; } catch { /* keep defaults */ }
  const parts: string[] = [];
  let current = '';
  for (const sentence of text.match(/[^.!?।]+[.!?।]*\s*/g) ?? [text]) {
    if ((current + sentence).length > 2400 && current) { parts.push(current); current = ''; }
    current += sentence;
  }
  if (current.trim()) parts.push(current);
  const audio: Buffer[] = [];
  for (const part of parts) {
    const body = await call('/text-to-speech', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: part.slice(0, 2500), language_code: languages[language].locale,
        model: process.env.SARVAM_TTS_MODEL || 'bulbul:v4-flash', speaker: voices[language],
        pace: 0.95, speech_sample_rate: 24000, output_audio_codec: 'mp3', enable_preprocessing: true,
      }),
    }, signal);
    const first = Array.isArray(body.audios) ? body.audios[0] : undefined;
    if (typeof first !== 'string' || !first) throw new SarvamError('Sarvam AI returned no audio. Please retry.');
    audio.push(Buffer.from(first, 'base64'));
  }
  return Buffer.concat(audio);
}
