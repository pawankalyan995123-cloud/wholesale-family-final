# Claude / AI provider setup — read this before entering any key

## Which key do you have?
- **Anthropic direct keys** look like `sk-ant-...` and are used with base URL
  `https://api.anthropic.com`, format **anthropic**, headers `x-api-key` +
  `anthropic-version` (this app’s backend already sends exactly that).
- Your key reportedly begins **`sk-cs4-`**. That is **not** Anthropic’s standard
  format, so it is almost certainly a key issued by a **gateway/relay service**
  (the app’s built-in default gateway host is an example). A gateway key only works
  with **that gateway’s** base URL + model id + format. Pairing it with
  `api.anthropic.com` will fail authentication — that does not mean the key is “bad”,
  it means the pairing is wrong.
- A key can never be judged valid/invalid from its prefix. Only the provider’s
  own authentication test decides.

## Where the key must live (never elsewhere)
✅ Backend only, in one of these two existing places:
1. **App Admin UI** (recommended): sign in as Admin → Admin → AI & Messaging →
   add provider → enter name, **base URL**, **model**, **format**, paste the key
   **once** → **Test** → set **Active**. The key is AES-GCM sealed on the backend
   (`INTEGRATION_MASTER_KEY`); it is never stored in browser storage or source code.
2. **Supabase secrets** (legacy deployment): `CLAUDE_KEY`, `CLAUDE_BASE_URL`,
   `CLAUDE_MODEL`, `CLAUDE_FORMAT` set in the Supabase dashboard / CLI — never in a file in this repo.

❌ Never paste the key into chat, into the app’s Settings text fields for
“AI base URL/key” demo boxes, into `.env.example`, or into any ZIP you share.
If the key was ever pasted anywhere public, rotate it in the issuer’s dashboard.

## Step-by-step verification
1. Apply migrations **001–012** to your existing Supabase project (SQL Editor,
   in order; 012 is additive). Redeploy Edge Functions (`claude-agent`,
   `integration-admin`, `system-health`).
2. Ensure backend secrets exist: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`
   (already used by the app), `INTEGRATION_MASTER_KEY` (32 random bytes, base64 —
   set once, never overwrite later or saved providers become unreadable),
   and `AI_ALLOWED_HOSTS` containing your provider’s exact hostname
   (e.g. `api.anthropic.com` is pre-allowed).
3. Admin → AI providers → add provider with the **issuer-matched** trio:
   - Anthropic direct: base `https://api.anthropic.com`, model `claude-sonnet-4-5`
     (or your console’s model id), format `anthropic`.
   - Gateway/relay: base = the gateway’s HTTPS host given when you bought the key,
     model = the exact model id shown in its dashboard, format = whatever its
     docs say (`anthropic` or `openai`).
4. Click **Test**. Success here = authentication verified against the official
   provider endpoint. Then send a test command in **Enter Command** while signed
   into the cloud shop — you should get a reviewable draft, never an auto-save.
5. If Test fails with 401/403: the key↔host/model pairing is wrong, the key was
   revoked, or credit is empty. Fix the pairing in the provider record; do not
   switch providers silently — the app shows this guidance in the popup.

## What the app does with AI
The backend sends only the command text + product/party/village lists needed to
map fields. It never sends API keys as content, never sends your phone address
book, and every financial result still goes through the editable review popup
and explicit Save. Daily AI usage is capped server-side (`claim_ai_call`).
