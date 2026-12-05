# Hold On: help during a "digital arrest" call

**Domain:** AI-powered impersonation scams (fake police/CBI calls), at the moment of pressure.
**User:** someone scared, on a call, possibly not tech-savvy.

## How it works
1. Tick what the caller is doing, or type it.
2. Fixed rules answer instantly in the browser.
3. Optional Gemini check reads free text (including mixed languages). It can raise risk, never lower it.
4. Actions are fixed text, so the model cannot invent advice. Includes 1930, trusted-person message, read aloud, complaint draft.

## Safety and privacy
- Never reports a call as safe.
- Long digit strings and email/UPI-like IDs are redacted before the model call. Nothing is stored.
- API key stays server-side. Input is length-limited and treated as untrusted.

## Limits
Cannot listen to calls or detect deepfakes. Interface is English only. Keyword rules can miss or over-flag. No rate limiting.

## Run
Run locally with `npm run dev` and run tests with `npm test`. Deploy the repository to Railway and set `GEMINI_API_KEY` (optional `GEMINI_MODEL`). Railway starts `node server.js` and supplies `PORT`; `/health` is the deployment health-check endpoint. Without a Gemini key, the rules still work.
