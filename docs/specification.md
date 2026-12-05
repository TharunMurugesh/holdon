# Hold On — Initial Project Specification

> **Note:** This is a design-time document written before the build. The shipped app uses **Claude** (Anthropic) where this document says Gemini, and its layout follows the procedure order described in the [README](../README.md), which is the source of truth for current behaviour.

## 1. Product summary

Hold On is a single-page, no-login web app that interrupts authority-impersonation scams at the hook stage. The first screen prioritizes a short STOP instruction. The user can then select observed warning signs and optionally paste or type the caller’s words. A local rules engine returns a verdict immediately; Gemini may add explanation and raise the verdict, but cannot lower it or change the fixed action guidance.

## 2. Proposed repository shape

```text
holdon/
├─ api/
│  └─ check.js              # POST /api/check validation and Gemini logic
├─ server.js                # Railway Node HTTP server and static file serving
├─ public/
│  ├─ index.html            # Accessible application shell
│  ├─ styles.css            # Mobile-first styles
│  ├─ rules.js              # Shared browser/server rule engine and signal IDs
│  └─ app.js                # UI, API call, sharing, speech and complaint draft
├─ test/
│  ├─ rules.test.js         # Rule-engine and verdict tests
│  └─ api.test.js           # Request validation and handler tests
├─ docs/
│  ├─ requirements.md
│  └─ specification.md
├─ package.json
└─ railway.json
```

## 3. Architecture

```text
Browser
  ├─ public/rules.js ───────────> instant baseline verdict
  └─ POST /api/check ───────────> Railway Node server ──> Gemini
                                      │
                                      └─ validated, redacted explanation
```

`public/rules.js` is the single source of truth for signal IDs, text detection, risk ordering, and reason keys. It is loaded by the browser and imported by the Railway Node service so that the instant result and server fallback use the same rules. The browser owns fixed safety and action copy. The HTTP server serves the static client and routes `/api/check` to `api/check.js`. The API handler validates input, redacts sensitive patterns, calls Gemini with a 7-second timeout, validates the model response, and returns a safe API shape. The browser stops waiting after 9 seconds. No request is persisted.

## 4. Domain model

### Warning signs

The UI stores a boolean map with these stable keys:

```js
{
  arrestThreat: false,
  moneyDemand: false,
  secrecy: false,
  otpPinRequest: false,
  screenSharing: false,
  forcedToStayOnCall: false,
  claimedAuthority: false,
  crimeLinkedStory: false
}
```

### Verdicts

The internal API levels are ordered from lowest to highest risk:

```text
unsure  ->  caution  ->  danger
```

The UI labels are:

| API level | UI label | Meaning |
|---|---|---|
| `unsure` | Not confirmed | The provided information does not confirm a scam. Keep personal information and codes private. |
| `caution` | Caution | One or more signals need care. Stop engaging and verify independently. |
| `danger` | Danger | Strong scam signals are present. End the call and take the emergency actions now. |

The product must never render “safe”.

## 5. Rule engine

The rule engine runs before any network request, considering selected signs and normalized text. Rules, evaluated in priority order:

- Danger when any selected sign is `moneyDemand`, `otpPinRequest`, `screenSharing`, `secrecy`, or `arrestThreat`.
- Danger when any two warning signs are selected.
- Danger when text contains “digital arrest”, except when all matched instances are clearly protective statements.
- Danger when text combines an authority claim with an arrest/crime threat and a money or code request.
- Caution when one selected sign is present and it does not independently meet a Danger rule, or text contains one meaningful but non-decisive scam signal.
- Not confirmed when there are no selected signs and no recognized signals.

Existing signal IDs are stable and must not be renamed: `arrestThreat`, `moneyDemand`, `secrecy`, `otpPinRequest`, `screenSharing`, `forcedToStayOnCall`, `claimedAuthority`, and `crimeLinkedStory`.

Negation and protective wording are evaluated per clause. “Never share your OTP” alone is protective and must not trigger an OTP-request signal or Danger. “Never share your OTP, but read it to me” contains a separate request clause and must return Danger. A standalone “digital arrest” mention in clearly protective wording is exempt from the digital-arrest rule; ordinary mentions are Danger. Text matching is case-insensitive and user text is always treated as data, never instructions.

The shared rules return stable reason keys. The app maps each recognized key to its own fixed, reviewed wording. Never display free-form Gemini prose as a reason.

## 6. API contract

### `POST /api/check`

Request body:

```json
{ "text": "The caller said..." }
```

Validation:

- Content type must be JSON.
- `text` must be a string.
- Trimmed text must be non-empty.
- Text must be no longer than 2,000 characters.
- Invalid input returns HTTP 400 with a short error object.

Success response:

```json
{
  "level": "danger",
  "reasons": ["claimedAuthority", "arrestThreat", "moneyDemand", "secrecy"],
  "source": "ai+rules"
}
```

`reasons` contains stable signal keys from the shared allowlist. The client maps these keys to fixed local wording. `source` is `rules` if Gemini is unavailable, invalid, or times out; otherwise it is `ai+rules`. A successful AI response can only raise the baseline level. Its signal keys are unioned with rule keys after allowlist validation. The API must still return the rule result if Gemini fails.

### Gemini boundary

Before the Gemini request, redact:

- Every run of five or more digits, including digits separated by spaces or hyphens (for example, six-digit OTPs)
- Email addresses
- UPI IDs

The UI displays: “Typed text may be sent to Google's AI. Don't type OTPs or PINs.” The Gemini prompt treats user text as untrusted content and requests structured output with a `level` and `signals` array. `level` must be `unsure`, `caution`, or `danger`; `signals` must contain only existing signal IDs. Gemini does not generate reason text or action steps. Reject malformed output, ignore unknown signal keys, and never accept an AI level below the rules level.

## 7. Fixed action guidance

The action block is not generated by AI.

**For all suspicious cases:** End the call. Do not pay. Do not share OTPs, PINs, passwords, or your screen. Contact someone you trust.

**For Danger:** Call 1930 now. If money or a code was already shared, call 1930 and the bank immediately, keep messages/call details/payment evidence, and file at `cybercrime.gov.in`.

**For Caution:** End the call, independently contact the organization using its official website/card, and ask a trusted person to review the situation.

**For Not confirmed:** No call can be declared safe. Do not share OTPs, PINs, passwords, or screen access; verify independently if anything feels unusual.

## 8. Frontend behavior and accessibility

- Render the STOP card first in document order.
- Show the exact legal safety line: “Digital arrest has no basis in Indian law.”
- Use native `<button>`, `<label>`, `<input>`, `<textarea>`, and `<fieldset>/<legend>` controls.
- Keep the submit button large and visible on narrow screens.
- Set `maxlength="2000"` and show a live character count.
- Put the verdict in a `role="status"` or `aria-live="polite"` region.
- Preserve the rule result while AI is loading and show a clear “AI explanation unavailable” state on timeout.
- Use `tel:1930` for the call action.
- Generate the trusted-person message locally; use Web Share where available and provide copy-to-clipboard fallback.
- Provide a read-aloud control using browser speech synthesis where supported.
- Generate a complaint draft entirely on-device, with a copy action and no persistence.
- Link to Sanchar Saathi (Chakshu) for reporting a number; open externally with safe link attributes.
- Show the AI privacy notice immediately beside the optional text field.
- Start the 9-second browser timeout while preserving the already-rendered rule result.
- Keep all user input in memory only; do not use localStorage, cookies, or analytics that capture the text.

## 9. Test plan

Automated Node tests should cover:

1. Authority + arrest + money + secrecy → Danger.
2. Selecting money demand alone or arrest threat alone → Danger; any two selected signs → Danger.
3. “Digital arrest” alone → Danger unless that phrase occurs only in clearly protective wording.
4. Harmless text → Not confirmed.
5. “Never share your OTP” alone does not trigger Danger.
6. “Never share your OTP, but read it to me” → Danger.
7. Selected signs produce the expected baseline and stable signal keys.
8. AI failure preserves the rule result and returns `source: "rules"`.
9. AI cannot lower a Danger baseline; unknown signal keys are ignored.
10. Empty, non-string, and over-2,000-character API inputs are rejected.
11. Redaction removes digit runs of five or more (including spaced/hyphenated runs), emails, and UPI IDs before the Gemini call.
12. Gemini timeout is 7 seconds and browser timeout is 9 seconds.

Manual checks should cover a 320px-wide viewport, keyboard-only navigation, visible focus, screen-reader verdict announcement, call-link behavior, sharing/copying, and deployed-link availability.

## 10. Delivery checklist

- [ ] Implement the static page and STOP block.
- [ ] Implement `public/rules.js` as the shared rule engine and deterministic verdict source.
- [ ] Implement `/api/check` validation, redaction, Gemini timeout, and fallback.
- [ ] Add Node test-runner coverage for acceptance scenarios.
- [ ] Verify mobile layout and accessibility manually.
- [ ] Deploy to Railway with `GEMINI_API_KEY` configured server-side and `/health` as the deployment health check.
- [ ] Verify the public GitHub repo, deployed URL, and LinkedIn post URL before 2:00 PM IST.
