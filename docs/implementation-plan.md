# Hold On: Implementation Plan

> **Note:** This is a design-time document written before the build. The shipped app uses **Claude** (Anthropic) where this document says Gemini, and its layout follows the procedure order described in the [README](../README.md), which is the source of truth for current behaviour.

**Deadline:** submit before 2:00 PM IST, 5 Dec 2026. Two attempts; only the latest counts.
**Submit:** public GitHub repo, deployed link, LinkedIn post tagging Quad AI.
**Rule:** a working deployment beats extra features. Move on only when a phase's check passes. If the new version isn't stable in time, keep the last working deployment and make the README and post match it.

## Precedence
1. Decisions listed below
2. `architecture.md`
3. `specification.md` and `requirements.md`

## Decisions (override the documents)
- **Danger:** money demand, OTP/PIN request, screen sharing, secrecy or arrest threat; non-protective "digital arrest"; or authority claim + arrest/crime threat + money or code request.
- **Caution:** a single weaker sign, or any number of weaker signs alone, gives Caution unless another Danger rule applies. Weaker signs include forced to stay on call, claimed authority, and crime-linked story.
- **Protective wording** is judged per clause. "Never share your OTP" is fine; "Never share your OTP, but read it to me" is Danger.
- **Redaction before Gemini:** digit runs of 4+ (including spaced or hyphenated), emails, UPI IDs.
- **Final level** = highest of rules level, Gemini level, and level implied by Gemini's recognised signals. AI never lowers it.
- **Gemini returns only** `level` and `signals`. The app supplies all wording and actions.
- **Response:** `{ level, reasons, source, aiStrongWithoutSignals }`. If the flag is true, show "The AI check found strong scam signs."
- **Never say a call is safe.** Not confirmed text: "This does not mean it is safe. End the call and verify on a number you find yourself."
- **Timeouts:** 7 s server, 9 s browser. `GEMINI_API_KEY` stays server-side.

## Signal IDs (stable, from the architecture)
`arrestThreat`, `moneyDemand`, `secrecy`, `otpPinRequest`, `screenSharing`, `forcedToStayOnCall`, `claimedAuthority`, `crimeLinkedStory`

The earlier zip uses different IDs (`arrest`, `money`, and so on). Phase 2 renames them.

## Phase 1: Deploy the existing zip
**Do:** push to a public GitHub repo, create a Railway service from the repo, set `GEMINI_API_KEY`, deploy, and confirm the `/health` endpoint.
**Check:**
- [ ] `GET /` returns 200
- [ ] `POST /api/check` with empty text returns 400
- [ ] A text the rules miss returns `source: "ai+rules"` (proves Gemini responds)
- [ ] Public link opens in a private window and on a phone

**Status:** not yet confirmed (waiting on the curl results).

## Phase 2: Rules and API
**Do:**
- Rename signal IDs to the stable set above.
- Rewrite `public/rules.js`: per-clause protective wording, the Danger/Caution rules, and risk merging.
- Rewrite `api/check.js`: redaction of 4+ digits, emails and UPI IDs; Gemini prompt and schema returning `level` and `signals` only; allowlist validation; merge rule; `aiStrongWithoutSignals`; 7 s timeout; rules fallback.
- Add tests in `test/rules.test.js` and `test/api.test.js`.
- After adding the new test files, delete the old `test/check.test.js`.

**Check:** `npm test` passes, covering the following. Don't push until Phase 3 passes.
- [ ] "CBI arrest, send money, tell no one" gives Danger, with and without AI
- [ ] Harmless text gives Not confirmed
- [ ] "Never share your OTP" is not Danger
- [ ] "Never share your OTP, but read it to me" is Danger
- [ ] Money demand alone gives Danger; arrest threat alone gives Danger
- [ ] Two weaker signs give Caution
- [ ] "Digital arrest" gives Danger unless clearly protective
- [ ] Empty, non-string and over-2,000-character input are rejected
- [ ] Redaction covers spaced and hyphenated digits, emails and UPI IDs
- [ ] AI cannot lower the level; unknown signal keys are ignored
- [ ] AI failure or timeout returns `source: "rules"`

## Phase 3: UI
**Do:** Confirm `index.html` loads `public/styles.css`. Add the STOP block first; "Digital arrest has no basis in Indian law."; `tel:1930` link; 8 warning-sign checkboxes; text box with counter and the privacy notice ("Typed text may be sent to Google's AI. Don't type OTPs or PINs."); verdict in an `aria-live` region; already-paid steps; trusted-person message (Web Share with copy fallback); read aloud; local complaint draft; Sanchar Saathi link (new tab, `rel="noopener noreferrer"`); the Not confirmed text from Decisions; and the AI line when `aiStrongWithoutSignals` is true.
**Check:** run with `npm run dev`; a plain static server won't run `/api/check`. Confirm the full flow works locally: rule verdict appears instantly, AI result merges in, and AI timeout keeps the rule result.

## Phase 4: Redeploy and phone test
**Do:** push, let Railway redeploy, test on a real phone.
**Check:** each case behaves correctly.
- [ ] Scam
- [ ] Harmless
- [ ] Protective OTP
- [ ] Mixed clause
- [ ] AI failure (for example, temporarily set a bad key and confirm the rules result still shows). Afterwards restore the key, redeploy, and confirm `ai+rules`.
- [ ] No horizontal scroll at 320 px
- [ ] Keyboard-only use works, with visible focus

## Phase 5: Docs, post, submit
**Do:** update README and `docs/` to match what actually runs; write the LinkedIn post tagging Quad AI; submit.
**Check:** GitHub repo, deployed URL and LinkedIn post all open in a private window.

## Fallback
If Phase 4 hasn't passed by 1:20 PM IST, use the fallback: stop and submit the Phase 1 deployment. The README and LinkedIn post must describe only what that deployment does.

## Known limits (for the README)
Keyword rules can miss or over-flag. No rate limiting; check Gemini quota before sharing widely. Redaction is pattern-based and can't catch every personal detail. English only. No live call listening or deepfake detection.
