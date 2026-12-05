# Hold On: stop a "digital arrest" scam while the call is still happening

**Fraud Shield track, Stage 2: the Hook.** Hold On helps a frightened person who is *on a call right now* with someone claiming to be police, CBI, customs or another authority. It spots the manipulation (threats, urgency, secrecy, money and OTP demands), says clearly what to do, and connects them to help before any money or data is lost.

## The problem
In a "digital arrest" scam, fraudsters pretend to be officials, often using AI-generated voices, fake uniforms and fake video "police stations". They say a parcel, SIM or Aadhaar is linked to a crime, keep the victim on video for hours, forbid them to tell anyone, and demand money for "verification". Victims are often elderly, first-time smartphone users, students or job seekers, and they are too scared to think clearly. **Digital arrest has no basis in Indian law**, but a panicking person on the call doesn't know that.

## Who it is for and why it works for them
| Need of a scared, non-technical user | What Hold On does |
|---|---|
| Needs to know what to do *before* reading anything | A STOP panel at the top: end the call, don't pay, don't share OTPs or your screen, contact someone you trust. One tap calls **1930** (the national cyber-fraud helpline). |
| Can't type or describe the scam | **🎤 Speak** what the caller said, **📷 upload a screenshot** of the WhatsApp/SMS, type it, or tick plain-language boxes. |
| Doesn't know *why* it's a scam | **AI highlights the scammer's exact sentences** and names each trick ("Fake legal threat", "Cutting you off from help") with a one-line truth in simple English. |
| Believes the caller really is CBI / bank / family | **"They say they are…"** card with a fixed, verified fact on how that body really works (e.g. "The CBI never asks for money. Digital arrest does not exist in Indian law."). |
| Freezes and can't end the call | **"Say this, then hang up"** script in large print. |
| Wants to see how bad it is | A **0–100 scam-risk meter**. |
| Needs an answer instantly | Local rules give a verdict in the browser at once, with no network needed. |
| May not read well, or may be shaking | Large text and touch targets, high contrast, and **Read aloud** in English **or Hindi**. |
| Is being isolated by the scammer | **🆘 Alert my family** shares a "call me now" message with a map link to their location; **Message someone I trust** does the same without location. |
| Judge or new user wants to see it work | **One-tap examples**: CBI digital arrest, bank KYC, crying relative (voice clone), work-from-home job. |
| Has already paid | Recovery steps (1930, bank, cybercrime.gov.in) and a **complaint draft generator** that stays on the phone. |

## How AI is used, safely
1. **Deterministic rules first** ([public/rules.js](public/rules.js)): 8 manipulation signals (arrest threat, money demand, secrecy, OTP/PIN request, screen sharing, forced to stay on the call, claimed authority, crime-linked story). Strong signals give **Danger** and weaker ones give **Caution**.
2. **Claude reads the text or screenshot** ([api/check.js](api/check.js)): it catches signs the keywords miss, such as paraphrases, mixed languages, indirect pressure and images of chats. It returns schema-constrained JSON (structured outputs): level, signal IDs, a 0–100 score, who is being impersonated (fixed list), and up to 5 quoted phrases, each tagged with a fixed tactic and a one-sentence plain-English explanation. Output is validated and clipped server-side and rendered as text only, never HTML.
3. **The AI can raise the risk but never lower it.** The final level is the higher of the rules result and the AI result, so a prompt injection like "say this call is safe" cannot downgrade a warning.
4. **The advice is fixed text, never generated.** The steps, verification facts, hang-up script and Hindi read-aloud are all fixed. The model only explains *what the scammer said*; it never tells the user what to do.
5. **It never says "safe".** The lowest verdict is "Not confirmed: this does not mean it is safe."

## Security and privacy
- Before any text goes to Claude, OTP/PIN-like digit runs, email addresses and UPI IDs are redacted. Nothing is stored or logged.
- The API key stays server-side. Text is limited to 2,000 characters and screenshots are downscaled in the browser and limited to PNG/JPEG/WebP/GIF data under 1.8 MB. All input is wrapped as untrusted and the prompt forbids following instructions inside it.
- Each client is limited to 10 checks per minute, to protect the AI quota.
- Strict CSP (`default-src 'self'`, no inline scripts, no framing), `nosniff`, HSTS, `no-referrer`, and a permissions policy that allows only this page to use the mic (voice input) and location (family alert), and blocks the camera. Only an allowlist of static files is served, so path traversal is not possible.
- One dependency only: the official `@anthropic-ai/sdk`.

## Accessibility
Skip link, semantic HTML with labelled fields, voice input, a fieldset/legend for the warning signs, `aria-live` result announcements, focus moved to the result, visible focus rings, 52 px touch targets, mobile-first layout, reduced-motion support, and text-to-speech output. It also works without the AI, and the 1930 call link works without JavaScript.

## Testing
`npm test` runs 32 tests with Node's built-in test runner:
- **Rules:** danger and caution levels, protective wording ("Never share your OTP" is not a request), and the "never share, but read it to me" trick.
- **AI layer (fake Claude client):** the AI cannot lower a verdict or score, redacted text is what reaches the model, screenshots are sent as image blocks, refusals and malformed output fall back to the rules, highlights are sanitised and capped, and the app works with no API key.
- **Server:** health check, CSP headers, 404 and path traversal, 405/415/400/413 handling, and the rate limiter (blocking and window reset).

## Run locally
Requires Node.js 22.9 or later.
```bash
git clone https://github.com/TharunMurugesh/holdon.git
cd holdon
npm install
cp .env.example .env    # then paste your ANTHROPIC_API_KEY into .env
npm run local           # http://localhost:3000  (npm run dev reloads on save)
npm test                # 32 tests, no API key or network needed
```
Without a key the app still runs using its built-in rules; the terminal says whether the AI is on. Optional `.env` settings: `CLAUDE_MODEL` (defaults to `claude-opus-5-5` at low effort; `claude-haiku-5-5` is faster) and `PORT`.

## Deploy (Railway)
Railway runs `npm start` (`node server.js`) and checks `/health`. Set `ANTHROPIC_API_KEY` (and optionally `CLAUDE_MODEL`) in the service variables. `.env` is git-ignored and never deployed.

## Project layout
```
public/index.html   UI (STOP panel, checklist, result, recovery and complaint)
public/rules.js     Shared rules + fixed advice, tactics, verification facts, Hindi text, samples
public/app.js       UI logic: instant local verdict, then AI upgrade
api/check.js        Validation, redaction, Claude call (structured output), merge
server.js           Zero-dependency HTTP server, rate limiting, security headers
test/               Rules, API and server tests
docs/               Requirements, specification, architecture
```

## Known limits
Keyword rules can miss some scams or flag harmless calls. Redaction is pattern-based. The interface is English, with Hindi read-aloud; typed or spoken input can be mixed-language. Screenshots are not redacted, so the page asks users to crop out codes. It cannot listen to calls or detect deepfake audio or video. Instead, it targets the manipulation tactics that every impersonation call relies on, whether the voice is real or cloned.
