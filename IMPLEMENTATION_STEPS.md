# Wholesale Family 3.1 update

1. Back up and resolve pending sync in existing app.
2. Extract the source ZIP. Existing initialized 3.0 shop: run UPDATE_EXISTING_3_0.sql (005–007) in the exact Supabase project used by the app and deployed function. Do not rerun setup-shop.sql or initialize an existing shop again.
3. Redeploy device-link to that project. Keep gateway/Drive secrets private and unchanged.
4. Install the Windows/Android updates without clearing data; iPhone requires native rebuild/personal signing.
5. Admin → Advanced setup → Check device connection permissions: four true values required. Generate a fresh member device invitation; no service key in app fields.
6. Admin → Dashboard Design: select profile, drag handle/reorder/resize, scroll the actual shared-renderer preview, Save or Cancel. Connected-device delivery is authorized Realtime/polling, not guaranteed closed-app push.
7. Complete live physical-device checklist in WHATS_NEW_3_1.md. Read STATUS_AND_TESTS.md and the architecture report for exact tested/unverified scope. New Ideas are a separate authorized table; export/back up them and preference/Auth infrastructure independently from the preserved financial ZIP backup.
