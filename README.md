# ClinicalVoice AI

**Voice-first clinical workspace for India.** A patient speaks any of eleven Indian languages (Hindi, Kannada, Tamil, Telugu, Malayalam,
Marathi, Bengali, Gujarati, Punjabi, Odia or English); the doctor
reads it in their own language and answers by voice; the patient hears the answer in theirs. When the visit ends,
the doctor's voice becomes the paperwork: clinical notes, prescriptions and discharge summaries, drafted for review.

> Built for **India Runs on Voice** (Scaler × Wispr Flow), Healthcare track: voice-first patient intake in regional
> languages.
>
> **Demonstration only.** Use synthetic (made-up) patients. Drafts require clinician review; nothing here diagnoses
> or prescribes on its own, and no regulatory certification is claimed.

- **Live demo:** https://voice.wamigo.cloud opens in *Live AI* (real microphone), which asks for an access code,
  given with the hackathon submission, so the AI credits are not open to the internet. *Sample demo* (Settings) works
  for everyone.
- **Demo video:** see the submission (real speech through the live app; voices are synthetic).

## Why voice

| For | What changes |
|---|---|
| **Patients** | Speak in your own language. The doctor reads what you said, and you hear the answer spoken back in your language. At the end, the prescription and discharge instructions are explained to you, aloud, in your language. |
| **Doctors** | Talk instead of typing. The conversation becomes clinical notes; a dictation becomes a prescription or a discharge summary. Unclear doses are flagged, never guessed. |
| **Hospitals** | Fewer language barriers in OPD and the wards, less time on paperwork, and no AI draft leaves the system without a clinician's review. |

## What it does

| Workflow | Voice in | Out |
|---|---|---|
| **Voice Translator** | Doctor and patient each press their microphone (or **←** / **→**) and speak | Transcript in the original language, translation for the other side, spoken playback |
| **Medical Scribe** | The translated conversation, or a recording | Structured or SOAP note; every section shows the exact words it came from; blank where nothing was said; questions that would complete the record |
| **Voice Prescription** | The doctor dictates (or presses **R**) | Medicine, strength, dose, frequency (with OD/BD/TDS shorthand), duration, instructions, each checked against the doctor's own words; allergy check against the patient's reported allergies; explained to the patient in their language |
| **Discharge Summary** | A dictation of any length (cut into 25-second parts automatically) | Ten-section summary with the source of every line, gaps flagged, discharge instructions explained to the patient in their language |

### Keyboard shortcuts

| Key | Where | Action |
|---|---|---|
| **←** | Voice Translator | Doctor's microphone: start, then stop and translate |
| **→** | Voice Translator | Patient's microphone: start, then stop and translate |
| **R** | Same-language consultation, Scribe, Prescription, Discharge | Start or stop recording |

Shortcuts are ignored while typing in a field or using a menu.

### Documents

Notes, prescriptions and discharge summaries are designed documents: clinic letterhead with the doctor's name and
registration number, a patient strip (name, age, date, language, allergies), a ℞ table or numbered sections, the
patient's instructions in their own language, and a signature block. **Preview** shows it; **Print / Save as PDF**
keeps every Indian script; **Download PDF** gives an English PDF with the same design.

## Tested with real speech

Synthetic Kannada and English voices were played into the live app as the microphone (Chrome, 30 Nov 2026):

| Spoken | Heard | Translated |
|---|---|---|
| Patient, Kannada: "Doctor, I've had fever and cough for three days" | ನನಗೆ 3 ದಿನದಿಂದ ಜ್ವರ ಮತ್ತು ಕೆಮ್ಮು ಇದೆ (exact) | "I've had a fever and a cough for 3 days." |
| Doctor, English: "Take paracetamol 650 milligrams, one tablet twice a day after food for 3 days…" | Exact | Kannada with **1 tablet, 2 times a day, 3 days** intact |
| Patient, Kannada: "No breathing trouble, but a sore throat" | Exact | "No, I'm not having trouble breathing, but I have a sore throat." |
| Doctor, 35-second discharge dictation | Two 25-second parts, joined | Ten-section summary; "admission year not stated" flagged |

Each turn takes about 0.5 s to transcribe, 2–3.5 s to translate and 1–2.5 s to speak.

What did not work first time, and why the providers below were chosen: OpenAI Whisper wrote spoken Kannada in Tamil
and Devanagari script and the translation invented symptoms ("pain in the lower abdomen"); `gpt-4.1-mini` once
translated "one tablet twice a day" as "two tablets once a day". A sound-alike medicine is still a real risk with
voice ("Tablet Amlodipine" was once heard as "omeprazole"), which is why every medicine needs the doctor's review.

## Safety by design

- **Numbers must survive translation.** If a dose, frequency or duration is dropped or changed (checked across
  Kannada, Devanagari, Tamil and Telugu digits and English, Kannada and Hindi number words), the turn is flagged.
- **Flagged translations are not spoken aloud** until the wording is confirmed with the speaker.
- **Nothing is invented.** Every document section is its own field: a section nobody spoke about stays blank. Each
  filled section must quote the words it came from; a quote that is not in the source is dropped and the section is
  flagged.
- **Allergy check.** Each medicine is compared with the patient's reported allergies, by name and by drug class
  (a penicillin allergy flags amoxicillin; cephalosporins get a cross-reactivity caution).
- **Questions, not diagnoses.** The scribe lists questions that would complete the record (how long, which medicines,
  allergies). It never suggests a diagnosis, test or treatment.
- **Prescriptions are grounded.** Each medicine field must appear in the doctor's own words, or it is cleared and
  flagged for confirmation.
- **Review before export.** Every document is an AI draft until the clinician reviews and approves it.
- **Privacy.** The workspace (transcripts, drafts, form fields; never audio) is saved only in your own browser, so a
  refresh loses nothing; **Reset demo** clears it. Nothing is stored on the server; server logs record the request
  type, status and time, never audio, text or model output. Keys stay on the server.

## How it works

```mermaid
flowchart LR
  M[Microphone<br/>25 s parts] --> T[/api/transcribe<br/>Sarvam saaras:v4/]
  T --> X[/api/translate<br/>OpenAI + number check/]
  X -->|flagged| C[Confirm with speaker]
  X -->|clear| S[/api/speech<br/>Sarvam bulbul voices/]
  T --> D[/api/scribe · prescription · discharge<br/>OpenAI, one field per section/]
  D --> R[Clinician review] --> P[PDF]
```

| Step | Provider | Why |
|---|---|---|
| Speech to text | **Sarvam AI** `saaras:v4`, with medicine names as hints (OpenAI as fallback for English) | Exact Kannada, Marathi, Malayalam and Bengali and Indian-accented English where Whisper failed; the hints turned a misheard "omeprazole" back into "Amlodipine" |
| Translation and drafting | **OpenAI** (`OPENAI_TRANSLATION_MODEL`, `OPENAI_TEXT_MODEL`; tested with `gpt-6.2-sol`, low reasoning effort) | Kept doses intact in every test run |
| Spoken playback | **Sarvam AI** `bulbul:v4-flash` Indian voices | Natural voices for all five languages, including Telugu |

Stack: Next.js 16 (App Router), React 19, MUI, TypeScript, zod-validated AI outputs, PDFKit in the browser.

## Run locally

Node.js 22.18 or newer.

```sh
npm install
cp .env.example .env.local    # add OPENAI_API_KEY and SARVAM_API_KEY
npm run build && npm start    # http://localhost:3000
```

With keys configured the app opens in **Live AI**; use localhost or HTTPS so the browser allows the microphone.
Without keys, **Sample demo** shows every workflow with built-in synthetic scenarios.

## Deploy

```sh
docker build -t clinicalvoice .
docker run -d -p 127.0.0.1:3030:3000 --env-file .env.production --memory 512m clinicalvoice
```

Put it behind an HTTPS reverse proxy. Set `LIVE_ACCESS_CODE` on a public deployment: Live AI, still the default mode, then
requires that code (entered in Settings), while Sample demo stays open to everyone.

| Variable | Purpose |
|---|---|
| `OPENAI_API_KEY` | Translation and drafting (required for Live AI) |
| `SARVAM_API_KEY` | Indian-language speech to text and voices (strongly recommended) |
| `OPENAI_TRANSLATION_MODEL`, `OPENAI_TEXT_MODEL`, `OPENAI_REASONING_EFFORT` | Models (see `.env.example`) |
| `LIVE_ACCESS_CODE` | Optional code that protects Live AI on a public deployment |
| `NEXT_PUBLIC_PRODUCT_NAME`, `NEXT_PUBLIC_PRODUCT_TAGLINE` | Branding (build time) |

## Verify

```sh
npm run lint && npm run typecheck && npm test && npm run build
```

Eleven unit tests cover draft validation, prescription grounding, evidence grounding, number checks across scripts, the allergy check and frequency shorthand, and the section mapping.

## Limitations

- A demonstration: no accounts, no database; the session is saved in the browser it was used in.
- Drug interactions and dose ranges are not checked, and the allergy check knows only common drug classes; medicine
  names are not matched to a catalogue.
- Kannada and Hindi output should be reviewed by native speakers before clinical use.
- PDFs use built-in fonts best suited to English text.

A fuller hospital version (accounts, multi-clinic isolation, consent, approvals, EHR sync) is developed separately as
[AI Clinical Copilot](https://github.com/Lokeshashwath/voicefirstclinic).
