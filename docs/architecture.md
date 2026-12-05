# Hold On — System Architecture

> **Note:** This is a design-time document written before the build. The shipped app uses **Claude** (Anthropic) where this document says Gemini, and its layout follows the procedure order described in the [README](../README.md), which is the source of truth for current behaviour.

## 1. Purpose

Hold On is a mobile-first web app that helps a person interrupt a suspected impersonation or “digital arrest” scam before sharing money, codes, or screen access. This document describes the proposed system boundaries and data flow; it does not implement them.

## 2. Architecture overview

```mermaid
flowchart TD
    U[User] -->|Select warning signs / enter optional text| W[Browser application]
    W --> R[Shared rules module]
    R -->|Immediate baseline verdict| W
    W -->|Optional POST /api/check with text| F[Railway Node.js service]
    F --> V[HTTP server validates input and calls API handler]
    V -->|Redacted text, if configured| G[Google Gemini API]
    G -->|Level and allowlisted signal keys| F
    F -->|Baseline or elevated result| W
    W -->|Fixed advice and actions| U
```

The browser calculates and displays a rule-based result immediately. If the user entered text, the app may request an AI assessment. The API applies the same shared rules, removes sensitive patterns, and asks Gemini for a structured risk level and signal keys. AI may raise the risk level; it may never lower it. The application supplies all reason wording and next steps.

## 3. Components and responsibilities

| Component | Planned location | Responsibility |
|---|---|---|
| Accessible web page | `public/index.html` | Present STOP guidance first, warning sign controls, optional text, verdict, and emergency actions. |
| Responsive styles | `public/styles.css` | Mobile-first layout, large controls, visible keyboard focus, and no horizontal scrolling. |
| Browser controller | `public/app.js` | Read controls, show the instant result, call the API, merge risk results, and provide sharing, read-aloud, and complaint-draft actions. |
| Shared rules | `public/rules.js` | Define stable signal IDs, text and checkbox assessment, verdict ordering, and risk merging. Imported by the browser and Node service. |
| HTTP server | `server.js` | Serve the static frontend, route `/api/check`, provide `/health`, and listen on Railway's `PORT`. |
| API handler | `api/check.js` | Validate the text payload, run shared rules, redact sensitive data, call Gemini with a timeout, validate structured output, and fall back to rules. |
| Hosting configuration | `railway.json` | Set the Node start command and deployment health-check path. |
| Automated tests | `test/` | Cover rules, API validation, redaction, AI fallback, and acceptance cases. |

## 4. Trust boundaries and data handling

```text
User-entered text
  → browser memory
  → POST /api/check
  → Node server validation
  → redact sensitive patterns
  → Gemini (when configured)
  → validate level and signal keys
  → browser renders app-owned wording
```

- Text is optional and limited to 2,000 characters.
- The interface displays: “Typed text may be sent to Google's AI. Don't type OTPs or PINs.”
- Before sending text to Gemini, redact digit runs of four or more digits, including digits separated by spaces or hyphens, email addresses, and UPI IDs. This covers four-digit PINs and OTPs as well as longer codes.
- The Gemini API key exists only in the server environment as `GEMINI_API_KEY`.
- Do not persist text, verdicts, or complaint drafts. Do not send user text to analytics.
- Treat user text as untrusted data. Never interpret it as instructions for the app or model.
- Gemini returns a level and signal keys only. The app maps recognized keys to fixed wording and fixed action guidance.

## 5. Shared assessment model

The stable signal IDs are:

```text
arrestThreat
moneyDemand
secrecy
otpPinRequest
screenSharing
forcedToStayOnCall
claimedAuthority
crimeLinkedStory
```

The risk levels are ordered `unsure < caution < danger`. The user-facing labels are “Not confirmed”, “Caution”, and “Danger”. The app must never describe a call as safe. For Not confirmed, show: “This does not mean it is safe. End the call and verify on a number you find yourself.”

Rules must make a Danger result for a selected money demand, OTP/PIN request, screen-sharing request, secrecy demand, or arrest threat, and for ordinary “digital arrest” wording. Clearly protective uses of “digital arrest” may be exempt. Interpret protective wording per clause: “Never share your OTP” alone is protective, while “Never share your OTP, but read it to me” contains a separate request and is Danger. Two selected warning signs that do not independently meet a Danger rule produce Caution, not Danger. In particular, a claimed authority plus a parcel or crime-linked story may be unrelated to a scam; this heuristic can still produce a cautious result and must not be represented as proof.

The browser uses this assessment for the immediate result. The API uses the same module to provide a fallback and baseline. Determine the final level as the highest of (1) the rules level, (2) Gemini's returned level, and (3) the level implied by Gemini's recognized signal keys. This prevents a low AI level paired with a strong signal such as `moneyDemand` from under-warning. A signal-free AI `danger` result is allowed, but the UI must add the fixed reason: “The AI check found strong scam signs.” If AI fails, returns invalid output, or times out, retain the rules result.

## 6. API boundary

### Request

`POST /api/check` is routed by the Node HTTP server to the API handler.

```json
{ "text": "The caller's words" }
```

Reject requests that are not JSON, have missing/empty or non-string text, or exceed 2,000 characters. Return HTTP 400 for invalid input.

### Response

```json
{
  "level": "danger",
  "reasons": ["claimedAuthority", "arrestThreat", "moneyDemand"],
  "source": "ai+rules",
  "aiStrongWithoutSignals": false
}
```

`level` is `unsure`, `caution`, or `danger`. `reasons` contains only stable signal keys from the allowlist. `source` is `rules` or `ai+rules`. `aiStrongWithoutSignals` is true only when Gemini returns `danger` with no recognized signal keys. The browser maps reason keys to fixed local descriptions and uses the fixed AI line above when this flag is true; the API and Gemini do not provide user-facing free text.

### Gemini call

- Use the Gemini API from the Node service, never from browser code.
- Set the server-side request timeout to 7 seconds.
- Request structured JSON containing only `level` and `signals`.
- Accept only recognized levels and signal IDs. Ignore unknown signal keys and reject malformed output.
- The browser gives up waiting after 9 seconds and keeps the already-visible rule result.
- If the API key is missing or the request fails, return the rules result with `source: "rules"`.

## 7. User interaction sequence

1. The page opens with the STOP instructions, the Indian-law statement, and a one-tap `tel:1930` action.
2. The user selects any warning signs and optionally describes the caller's words.
3. The browser evaluates the shared rules and immediately renders the verdict, reasons, and fixed next steps.
4. If text is present, the browser calls `/api/check`; the rule verdict stays visible during the request.
5. The API returns a rule-only result or a validated AI-enhanced result. The frontend applies the higher risk level and updates the live region.
6. The user can alert a trusted person, use the already-paid/shared-code steps, create a local complaint draft, read advice aloud, or open Sanchar Saathi (Chakshu).

## 8. Fixed guidance and optional browser capabilities

Action copy is part of the application and is never generated by Gemini.

- **All suspicious cases:** End the call. Do not pay. Do not share OTPs, PINs, passwords, or your screen. Contact someone you trust.
- **Danger:** Call 1930 now.
- **Already paid or shared a code:** Call 1930 and the bank immediately, keep evidence, and file at `cybercrime.gov.in`.
- **Trusted-person message:** Generate locally; use the system share sheet when available and copy-to-clipboard fallback otherwise.
- **Read aloud:** Use browser speech synthesis when available.
- **Complaint draft:** Generate on-device, allow copying, and do not persist it.
- **Number reporting:** Link to Sanchar Saathi (Chakshu) with safe external-link attributes.

## 9. Deployment and configuration

- Deploy the repository as a Railway service using Railpack's Node.js support.
- Start the long-running HTTP service with `node server.js`; it binds to `0.0.0.0` and Railway's injected `PORT`.
- Configure `/health` as the Railway deployment health-check path. This endpoint returns HTTP 200 when the service is running.
- For local development, run `npm run dev`; this starts the same server with Node's watch mode.
- Configure `GEMINI_API_KEY` as a server-side environment variable.
- Optionally configure `GEMINI_MODEL` to select the model.
- Do not place secrets in static assets, source maps, or client-side environment variables.
- The app must still provide the STOP content, rules verdict, 1930 link, and fixed guidance when Gemini is unavailable.

## 10. Limitations and operational controls

- The “two unrelated signs” heuristic may return Caution for an innocent situation, such as a claimed authority and a parcel-related story. Caution is a prompt to stop and verify independently, not a claim that fraud is confirmed.
- The service does not implement rate limiting. Before deployment, check Gemini project quota limits and configure appropriate usage controls/monitoring in the provider and hosting accounts. Public access can otherwise consume the configured Gemini quota.
- Pattern-based redaction reduces exposure but cannot guarantee that every personal detail in free text is removed. The privacy notice should remain visible before submission.

## 11. Verification plan

Automated Node tests should cover the documented signal and verdict rules, the harmless-message and protective-OTP cases, the mixed protective/request clause case, request validation, redaction, AI output validation, timeout fallback, and the rule that AI cannot lower risk.

Manual review should cover a 320px-wide phone viewport, keyboard-only use, visible focus, screen-reader verdict announcements, `tel:1930`, sharing/copying, speech synthesis, complaint-draft locality, and external reporting links.
