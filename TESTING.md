# Manual acceptance tests

Automated: `npm run lint && npm run typecheck && npm test && npm run build && npm run eval:dry` (and `npm run eval` with a live key).

Run these against the **live URL** with a **brand-new account** before submitting. Use Chrome or Edge for Voice/Video.

## Layer 1: Text loop (any browser)
1. Open `/dashboard` while signed out → redirected to `/login`.
2. Sign up (email) → land on the dashboard showing the welcome/empty state.
3. *Add my project* → paste a 1-paragraph summary → **Analyse** → the editable profile appears → fix a field → **Save**.
4. Session setup: pick **Text**, any confidence (1-5) → **Begin examination**.
5. Answer a question with one vague line → expect low scores and a **follow-up**. Answer the follow-up properly.
6. After feedback, press **Retry this question** → the same question returns; new scores show **+/-** deltas.
7. Continue to the end (6-8 main questions) → confidence-after dialog → summary page with scores, strengths, improvements, practice plan.
8. Reload mid-session (`/session/<id>`) → the **same** unanswered question is shown (no skip, no duplicate).
9. Dashboard shows the session, trend chart, averages. **Delete** the session; then **Delete all my data**.
10. Start more than `DAILY_SESSION_LIMIT` sessions → friendly limit message.

## Layer 2: Voice only (Chrome)
1. Choose **Voice only** → the question is shown as text (the examiner does not speak).
2. Press **Speak**, answer, **Stop** → transcript appears once (never doubled) and is editable; **Type instead** works. Pick **اردو + English mixed** in the "I will speak in" menu and speak Urdu, or Urdu mixed with English → it appears in Urdu script.
3. Feedback shows WPM, pauses, filler words. **No camera permission is requested.**
4. Deny the microphone (site settings) → banner offers **Continue in Text mode**; the session continues.
5. Language **Urdu-English** → questions are in Roman Urdu/English; typed Roman Urdu or spoken Urdu answers are scored on content.

## Layer 3: Video (Chrome, HTTPS)
1. Choose **Video** → consent dialog (decline → falls back to Voice).
2. The camera picture appears right away with a "Camera on" chip (face analysis loads in the background); then *Face detected / Lighting OK / Centred* appear; cover the lens or dim the room to see the hints; press **Start** (2-second calibration).
3. Answer while **looking at the screen**, then repeat a question while **looking away** → eye-contact numbers should clearly differ (tune at `/dev/video`).
4. Feedback shows the DeliveryCard and an optional **replay** (download/discard). Nothing is uploaded (check the Network tab: no video requests).
5. Deny camera access → **Continue in Voice mode**; the saved session's practice mode is `voice`, with a "started in video" badge.

## Extras
- Summary → ask the coach "Why did I get 2 on structure?" (limit of 10 messages) · export `.md` · create/revoke a share link (open it in a private window: scores only) · "Was this useful?" form.
- Phone-size window: session screen usable; keyboard-only: all controls reachable.
