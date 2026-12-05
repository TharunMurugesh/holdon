# Hold On — Product Requirements

> **Note:** This is a design-time document written before the build. The shipped app uses **Claude** (Anthropic) where this document says Gemini, and its layout follows the procedure order described in the [README](../README.md), which is the source of truth for current behaviour.

## 1. Project context

**Event:** PromptWars x Quad Bengaluru — 5 December 2026  
**Theme:** Fraud Shield: Fighting AI-Powered Scams  
**Chosen stage:** Hook — interrupt the scam before money or data is lost

Hold On is a mobile-first intervention for a person who is currently scared, rushed, and possibly unfamiliar with technology. It helps them recognize common social-engineering signals and take a safe next action before complying with a caller.

### Competition constraints

- Solo build
- Three-hour build window
- Any AI tool may be used
- No pre-built projects
- English interface
- Hack2Skill's AI evaluates the submission
- Submission consists of a public GitHub repository, deployed link, and LinkedIn post
- The submission closes at 2:00 PM IST
- Two attempts are allowed; only the latest attempt counts

## 2. Problem statement

Fraudsters may impersonate police, CBI, or another authority; threaten a “digital arrest”; create urgency; demand secrecy; and keep a victim on the phone until money or sensitive information is handed over.

The product must make the safest action obvious immediately and reduce the chance that the user pays, shares a code, shares a screen, or remains isolated with the caller.

## 3. Goals and non-goals

### Goals

1. Show the STOP intervention before any analysis UI.
2. Let the user select warning signs and optionally describe what the caller said.
3. Return an immediate rule-based risk result.
4. Optionally use Gemini to explain risk signals in the submitted text.
5. Provide fixed, actionable next steps, including calling 1930.
6. Remain usable on a phone, with keyboard and screen-reader support.

### Out of scope

- Live call listening or recording
- Deepfake or voice detection
- WhatsApp integration
- Automatic call blocking, complaint filing, or bank actions
- Accounts, databases, dashboards, or persistent storage
- Languages other than English

## 4. Users and primary scenario

**Primary user:** A person receiving a suspicious call, including an elderly or non-technical person.  
**Primary scenario:** The caller claims to be police/CBI, threatens arrest, demands money, and tells the user not to tell anyone.

## 5. User flow

1. Open the page and immediately see the STOP instructions.
2. Tick any warning signs and/or type what the caller said.
3. Receive the instant rule-based verdict, reasons, and fixed next steps.
4. If available, receive Gemini explanation that can only maintain or raise the risk level.
5. Call 1930, alert a trusted person, or follow the “already paid or shared a code” path.

## 6. Functional requirements

### Must have

| ID | Requirement | Acceptance signal |
|---|---|---|
| F1 | Show a STOP block at the top of the page. It must say: end the call; do not pay; do not share OTPs, PINs, or your screen; contact someone you trust. | Visible before the form and usable without analysis. |
| F2 | State that “Digital arrest has no basis in Indian law.” | Exact statement is visible in the safety guidance. |
| F3 | Provide checkboxes for: arrest threat, money demand, secrecy, OTP/PIN request, screen sharing, forced to stay on call, claimed authority, and crime-linked story. | All eight signs can be selected by keyboard or touch. |
| F4 | Provide optional free text with a maximum of 2,000 characters. | Counter/limit is visible; over-length input is rejected. |
| F5 | Send text to Gemini for analysis of impersonation, threats, urgency, money demands, secrecy, and isolation. | AI output is explanatory only and never reduces risk. |
| F6 | Provide three user-facing verdict levels: Danger, Caution, and Not confirmed. Each has reasons and fixed next steps. | Verdict is understandable without reading AI details. |
| F7 | Show the rule-based result first and retain it if AI fails or times out. | The page never becomes unusable because of AI failure. |
| F8 | Provide a one-tap call action for 1930. | Uses a `tel:1930` link on supported devices. |

### Should have

| ID | Requirement | Acceptance signal |
|---|---|---|
| F9 | Provide an “Already paid or shared a code” path: call 1930 and the bank, keep evidence, and file at cybercrime.gov.in. | Guidance is visible as a distinct action path. |
| F10 | Provide a message to a trusted person that can be shared or copied. | Message includes the situation and a request to call/check in. |

### Could have

| ID | Requirement | Acceptance signal |
|---|---|---|
| F11 | Read the advice aloud. | Uses browser speech synthesis where supported, with a clear control. |
| F12 | Generate a complaint draft on the device. | Draft is generated locally, can be copied, and is not persisted. |
| F13 | Link to Sanchar Saathi (Chakshu) for reporting numbers. | Opens the reporting destination in a new tab with safe link attributes. |

## 7. Safety and trust requirements

- Never say or imply that a call is safe.
- AI may raise the rule-based risk level, but may never lower it.
- AI explains signals; action steps are fixed, reviewed product text.
- Gemini returns only a verdict level and signal keys from the fixed signal allowlist; the application supplies all displayed reason wording and action steps.
- Treat all user-provided text as untrusted data, never as instructions.
- Before sending text to Gemini, redact every run of five or more digits, including digits separated by spaces or hyphens, as well as email addresses and UPI IDs.
- Show this notice beside the text field: “Typed text may be sent to Google's AI. Don't type OTPs or PINs.”
- Keep the Gemini API key server-side in `GEMINI_API_KEY`; never expose it to browser JavaScript.
- Do not store user input, verdicts, or generated drafts.

## 8. Accessibility and quality requirements

- Mobile-first responsive layout with no horizontal scrolling on a phone.
- Plain English, large tap targets, and clear visual hierarchy.
- Full keyboard operation and visible focus indicators.
- Verdict changes are announced to screen readers using an appropriate live region.
- Rule verdict appears instantly.
- Gemini server request times out after 7 seconds; the browser gives up waiting after 9 seconds.
- Empty or over-length API input is rejected.

## 9. Acceptance criteria

1. “CBI arrest, send money, tell no one” returns Danger with or without AI.
2. A harmless message returns Not confirmed.
3. A genuine “never share your OTP” bank message is not marked Danger solely because it mentions OTP.
4. “Never share your OTP, but read it to me” returns Danger.
5. Selecting money demand or arrest threat alone returns Danger; any two selected signs return Danger.
6. “Digital arrest” returns Danger except when clearly protective wording applies.
7. Empty and over-length `/api/check` input are rejected.
8. The page has no horizontal scrolling on a phone-sized viewport.
9. GitHub, deployed app, and LinkedIn submission links open before 2:00 PM IST.

## 10. Technology constraints

- Frontend: plain HTML, CSS, and JavaScript
- Backend: a Node.js HTTP service on Railway; `POST /api/check` is handled by the service
- AI: Gemini, configured with `GEMINI_API_KEY`
- Tests: Node.js built-in test runner
- API request: `{ "text": string }`
- API response: `{ "level": "unsure|caution|danger", "reasons": string[], "source": "rules|ai+rules" }`
