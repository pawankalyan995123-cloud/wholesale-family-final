# Telugu Engine A/B — 4.0.1 Addendum (Google vs Azure)

Builds on **4.0 Redesign** (see `REDESIGN_4_REPORT.md`). No business logic, schema, or
migration changes. The single `telugu-stt` Edge Function now serves **two engines** so
Google and Azure can be compared on the same phone, same voice, same shop commands
(see `TELUGU_AB_TEST.md` for the 15-command score sheet).

## What changed

- **`supabase/functions/telugu-stt/index.ts`**
  - Request may carry `engine:'azure'`; `TELUGU_STT_ENGINE` secret sets the default.
    Everything else (origin allowlist, signed-in shop-member + device gate, payload
    validation, 3 MB cap) unchanged and shared.
  - **Google (default):** model `latest_long` → **`latest_short`** (short utterances/
    commands), te-IN + en-IN alternative, shop phrases boost 10 — as before.
  - **Azure (new):** Fast Transcription REST
    (`POST {endpoint}/speechtotext/transcriptions:transcribe?api-version=2025-10-15`,
    multipart audio + definition, `Ocp-Apim-Subscription-Key`). Accepts the recorded
    containers directly (iPhone `audio/mp4`/AAC, Android WebM/Opus, OGG, MP3).
    Definition: `locales:['te-IN','en-IN']`, `profanityFilterMode:'None'`, and
    `phraseList` with the same shop names/villages/products (up to 1000) — so Azure
    gets the same name-biasing advantage as Google. Secrets: `AZURE_SPEECH_KEY` +
    `AZURE_SPEECH_REGION` (either region `*.api.cognitive.microsoft.com` endpoint or an
    optional `AZURE_SPEECH_ENDPOINT` resource URL).
  - Both return `{text, confidence, languageCode:'te-IN', engine}` — the client
    contract is unchanged apart from the additive `engine` field.
- **`js/cloud-speech.js`** — `buildTranscribePayload` adds `engine:'azure'` only when
  requested (Google payload byte-identical to before); `manualCloudSpeech` takes an
  options `{engine}`; Azure-not-configured errors now give the AZURE_SPEECH_* admin
  steps instead of the Google ones.
- **`js/ai.js`** — `cloudSpeechEngine()` reads `wholesale_stt_engine`
  (default `google`) and passes it into the cloud mic; te-IN routing unchanged.
- **`js/app.js`** — `window.__setSttEngine(v)` persists the choice + toast.
- **`js/redesign.js`** — Settings → Preferences gains **Telugu speech engine (mic)**
  select (Google — default / Azure — A/B test) with bilingual help text. Persists
  immediately on change, like the centre-button switch.
- **`sw.js`** — cache bumped to `wholesale-shell-v4.0.1-telugu-ab-1` so installed
  phones pick up the new JS.
- **Tests** — `tests/cloud-speech.test.js` +3 (azure payload flag, azure request flow,
  azure error message → 10/10). New `tests/browser/telugu-engine.spec.js` (azure flag
  reaches payload; default sends none; Settings switch persists).

## Verification (28 Dec 2026, sandbox)

- `deno check supabase/functions/telugu-stt/index.ts` — clean.
- Stubbed end-to-end (fake Supabase auth/shop + fake Google + fake Azure):
  - Azure request → multipart to `/speechtotext/transcriptions:transcribe?api-version=2025-10-15`,
    key header present, `locales:['te-IN','en-IN']`, `phraseList` contains real shop
    names/villages/products, audio file `command.m4a`; response parsed to
    `{text, confidence, engine:'azure'}`.
  - Google request (no engine field) → `model:'latest_short'`, `speechContexts`
    boost 10 with shop phrases; `{engine:'google'}` returned.
  - Azure selected but secrets missing → 503 naming `AZURE_SPEECH_KEY`/`AZURE_SPEECH_REGION`.
  - Bad origin → 403.
- Units: **178/178 pass** (`node --test tests/*.test.js`, incl. SQL).
- Browser: **7/7 pass** — `telugu-engine.spec.js` 3/3, `cloud-telugu.spec.js` 2/2,
  `redesign-orb.spec.js` 2/2.
- `npm run build:web` — pass.
- Not tested here (can't be): live Google/Azure calls and real iPhone microphone —
  that's exactly what the A/B score sheet is for.

## Deploy (user steps)

1. Push this source to GitHub as before (or deploy the function from this folder).
2. Redeploy the **same** `telugu-stt` function (now dual-engine). Existing
   `GOOGLE_STT_API_KEY` secret keeps working; nothing else changes.
3. For Azure: create a free Azure Speech resource (F0), copy Key 1 + Region, add
   Supabase secrets `AZURE_SPEECH_KEY` and `AZURE_SPEECH_REGION`. If F0 rejects fast
   transcription, move the resource to S0 (the 15-command test costs a few cents) —
   details in `TELUGU_AB_TEST.md`.
4. On the phone: Settings → Preferences → Telugu speech engine → run Round 1/2 of
   `TELUGU_AB_TEST.md`, then send me the filled score sheet.
