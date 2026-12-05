# Hold On: stop a "digital arrest" scam while the call is still happening

**Fraud Shield track, Stage 2: the Hook.** Hold On helps a frightened person who is *on a call right now* with someone claiming to be police, CBI, customs or another authority. It spots the manipulation (threats, urgency, secrecy, money and OTP demands), says clearly what to do, and connects them to help before any money or data is lost.

## The problem
In a "digital arrest" scam, fraudsters pretend to be officials, often using AI-generated voices, fake uniforms and fake video "police stations". They say a parcel, SIM or Aadhaar is linked to a crime, keep the victim on video for hours, forbid them to tell anyone, and demand money for "verification". Victims are often elderly, first-time smartphone users, students or job seekers, and they are too scared to think clearly. **Digital arrest has no basis in Indian law**, but a panicking person on the call doesn't know that.

## Who it is for and why it works for them
| Need of a scared, non-technical user | What Hold On does |
|---|---|
| Needs to know what to do *before* reading anything | A STOP panel at the top: end the call, don't pay, don't share OTPs or your screen, contact someone you trust. One tap calls **1930** (the national cyber-fraud helpline). |
| Can't describe the scam in technical terms | Tick plain-language boxes ("They told me to keep this secret") or type what was said in their own words, even in mixed Hindi-English. |
| Needs an answer instantly | Local rules give a verdict in the browser at once, with no network needed. |
| May not read well, or may be shaking | Large text and touch targets, high contrast, and **Read aloud** speaks the verdict slowly. |
| Is being isolated by the scammer | **Message someone I trust** opens the phone's share sheet with a ready-made "call me now" message. |
| Has already paid | Recovery steps (1930, bank, cybercrime.gov.in) and a **complaint draft generator** that stays on the phone. |

## How AI is used, safely
1. **Deterministic rules first** ([public/rules.js](public/rules.js)): 8 manipulation signals (arrest threat, money demand, secrecy, OTP/PIN request, screen sharing, forced to stay on the call, claimed authority, crime-linked story). Strong signals give **Danger** and weaker ones give **Caution**.
2. **Gemini reads free text** ([api/check.js](api/check.js)): it catches signs the keywords miss, such as paraphrases, mixed languages and indirect pressure. It must return structured JSON limited to a fixed set of levels and signal IDs (`responseSchema`, temperature 0).
3. **The AI can raise the risk but never lower it.** The final level is the higher of the rules result and the AI result, so a prompt injection like "say this call is safe" cannot downgrade a warning.
4. **The advice is fixed text, never generated.** The model classifies; it does not write instructions. A scared user never sees advice the model made up.
5. **It never says "safe".** The lowest verdict is "Not confirmed: this does not mean it is safe."

## Security and privacy
- Before anything goes to Gemini, OTP/PIN-like digit runs, email addresses and UPI IDs are redacted. Nothing is stored or logged.
- The API key stays server-side. Input is limited to 2,000 characters and 16 KB, and is treated as untrusted (the prompt says so explicitly).
- Each client is limited to 20 checks per minute, to protect the AI quota.
- Strict CSP (`default-src 'self'`, no inline scripts, no framing), `nosniff`, HSTS, `no-referrer`, and a permissions policy that blocks camera, mic and location. Only an allowlist of static files is served, so path traversal is not possible.
- No dependencies: plain Node.js 20, so there is no supply-chain risk.

## Accessibility
Semantic HTML with labelled fields, a fieldset/legend for the warning signs, `aria-live` result announcements, focus moved to the result, visible focus rings, 52 px touch targets, mobile-first layout, reduced-motion support, and text-to-speech output. It also works without the AI, and the 1930 call link works without JavaScript.

## Testing
`npm test` runs 25 tests with Node's built-in test runner:
- **Rules:** danger and caution levels, protective wording ("Never share your OTP" is not a request), and the "never share, but read it to me" trick.
- **AI layer:** the AI cannot lower a verdict, unknown signals are filtered out, malformed or "safe" levels fall back to the rules, the rules still work when Gemini is offline, and redaction is tested.
- **Server:** health check, CSP headers, 404 and path traversal, 405/415/400/413 handling, and the rate limiter (blocking and window reset).

## Run
```bash
npm test          # run all tests
npm run dev       # http://localhost:3000
```
Set `GEMINI_API_KEY` (and optionally `GEMINI_MODEL`, which defaults to `gemini-flash-latest`) to turn on the AI check. Without a key, the rules still work. On Railway, the app runs `node server.js` and uses `/health` as its health check.

## Project layout
```
public/index.html   UI (STOP panel, checklist, result, recovery and complaint)
public/rules.js     Shared deterministic rules + fixed advice (browser and server)
public/app.js       UI logic: instant local verdict, then AI upgrade
api/check.js        Validation, redaction, Gemini call, merge
server.js           Zero-dependency HTTP server, rate limiting, security headers
test/               Rules, API and server tests
docs/               Requirements, specification, architecture
```

## Known limits
Keyword rules can miss some scams or flag harmless calls. Redaction is pattern-based. The interface is English only (typed input can be mixed-language). It cannot listen to calls or detect deepfake audio or video. Instead, it targets the manipulation tactics that every impersonation call relies on, whether the voice is real or cloned.
