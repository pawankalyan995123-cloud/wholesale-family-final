# Telugu Engine A/B Test — Google vs Azure (your real voice, your real shop)

Decides **Google (`latest_short`, default)** vs **Azure (Fast Transcription, te-IN)** for the
in-app Telugu mic, using the same 15 commands, the same phone, the same place and noise.
Whichever engine gets **names + numbers** right more often wins. Benchmarks can't answer this —
your voice saying your customers' names can.

## Setup (one time)

1. Deploy the updated `telugu-stt` Edge Function (it now serves both engines).
2. Google engine: keep the `GOOGLE_STT_API_KEY` secret as already planned.
3. Azure engine: create a free Azure Speech resource, then in Supabase
   **Project Settings → Edge Functions → Secrets** add:
   - `AZURE_SPEECH_KEY` — Key 1 from the Azure resource (Keys and Endpoint page)
   - `AZURE_SPEECH_REGION` — the resource region, e.g. `centralindia`
4. In the app: **Settings → Preferences → Telugu speech engine** picks the engine per device.
   Both engines receive your shop names/villages/products as biasing phrases automatically.

## How to run the test (15 minutes)

1. **Round 1 — Google:** set engine = Google. Stand where you normally use the mic.
2. For each command below: open the voice mic, say the command, press **Stop**, and write
   down **exactly what text the app shows** (don't fix it). Judge it right there:
   `name ✓/✗` and `number ✓/✗`.
3. **Round 2 — Azure:** switch engine to Azure, repeat the same 15 commands from the
   same spot, same phone distance, similar shop noise.
4. Replace the bracketed names with **your own** customer/vendor/village/product names —
   testing with your real shop names is the point (both engines get those names as hints).
5. Don't re-say a command just because it failed — one try each, like real shop use.
   Note any command where the app showed nothing at all as `empty`.

## The 15 commands

| # | Say this | Listen for |
|---|---|---|
| 1 | **[రాములు]** కి **50** బస్తాల బియ్యం విక్రయించాను | name + 50 |
| 2 | **కొనుగోలు** గ్రామం నుంచి **250** కేజీల వరి వచ్చింది | village + 250 |
| 3 | **[సీత]** గారికి **1000** రూపాయలు బాకీ ఉంది | name + 1000 |
| 4 | ఈరోజు **నూనె** స్టాక్ ఎంత ఉంది? | product query |
| 5 | **[వెంకటేష్]** **25** బాక్సులు చక్కెర కొన్నాడు | name + 25 |
| 6 | రేపు ఉదయం **10** గంటలకు డెలివరీ చెయ్యాలి | time 10 |
| 7 | **మాచర్ల** నుంచి **3** క్వింటాళ్ల పత్తి కొన్నాం | village + 3 |
| 8 | **[కృష్ణ]** గారు **రెండున్నర వేలు** చెల్లించారు | name + 2500 |
| 9 | **500** గ్రాముల కాఫీ పొడి కావాలి | 500 |
| 10 | **[అనిత]** ఫోన్ నెంబర్ చూపించు | name query |
| 11 | **హైదరాబాద్** నుంచి **100** బ్యాగులు తెప్పించాలి | city + 100 |
| 12 | నిన్నటి కొనుగోలు మొత్తం ఎంత? | query, no number |
| 13 | **[రాజు]** కి **ఒక క్వింటాల్ యాభై కేజీలు** ఇవ్వండి | name + 1 quintal 50 kg (hard one) |
| 14 | సూపర్ మార్కెట్ బిల్లు **7850** రూపాయలు | 7850 |
| 15 | **15** రోజుల తర్వాత రిమైండ్ చెయ్యి | 15 days |

## Score sheet

Mark each cell like `✓✓` (name + number right), `✓✗ heard: 15` (name right, number wrong —
write what it heard), or `empty`.

| # | Google heard (name/number ✓✗) | Azure heard (name/number ✓✗) |
|---|---|---|
| 1 | | |
| 2 | | |
| 3 | | |
| 4 | | |
| 5 | | |
| 6 | | |
| 7 | | |
| 8 | | |
| 9 | | |
| 10 | | |
| 11 | | |
| 12 | | |
| 13 | | |
| 14 | | |
| 15 | | |
| **Total** | **__ / 15** | **__ / 15** |

## Reading the result

- **Names wrong but numbers right** → biasing phrases are doing their job differently;
  tell me which names failed and I'll adjust the phrase list handling for that engine.
- **Numbers wrong** (50 heard as 15, etc.) → that engine is weaker for shop quantities.
- **Empty results on iPhone** → check the exact on-screen message and send it to me;
  for Azure that usually means the F0 resource tier or a missing/wrong secret.
- Close score (within 1–2)? Prefer **Azure** — its free tier gives ~5× the free minutes,
  and switch the default in Settings → Preferences. Google ahead clearly? Stay on Google;
  the 60 free minutes/month (~240 short commands) covers light daily use.

## Free-tier note for Azure

Azure's F0 free tier includes 5 audio-hours/month of real-time transcription with a hard
cap (can't overcharge). This build calls Azure's **Fast Transcription** API because it
accepts the iPhone's recorded audio format directly and supports shop-name phrase lists.
If your F0 resource rejects fast transcription, switch the resource to **S0**
(pay-as-you-go, ~$1/audio-hour): this 15-command test is ~3 minutes of audio ≈ a few
cents, and new Azure accounts usually carry signup credit. Send me the exact error
message if anything fails and I'll adjust.
