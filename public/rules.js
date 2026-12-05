// Shared deterministic rules. IDs are part of the API contract; keep them stable.
export const SIGNALS = Object.freeze([
  { id: 'arrestThreat', label: 'They threatened arrest or said this is a digital arrest.', reason: 'The caller used an arrest or legal threat.', strength: 'strong', pattern: /\b(arrest(?:ed)?|jail|custody|warrant|digital arrest)\b/i },
  { id: 'moneyDemand', label: 'They demanded money or a transfer.', reason: 'The caller asked for money or a transfer.', strength: 'strong', pattern: /\b(send|transfer|pay|deposit|withdraw|wire)\b.{0,55}\b(money|cash|funds|rupees?|rs\.?|₹|account|upi|payment|fee|fine|bail)\b|\b(safe|secret|verification) account\b/i },
  { id: 'secrecy', label: 'They told me to keep this secret.', reason: 'The caller tried to stop you from asking others for help.', strength: 'strong', pattern: /\b(do not|don't|dont|never)\s+(tell|inform|share this with|discuss)|\bkeep\s+(this|it)\s+(a\s+)?(secret|confidential)\b/i },
  { id: 'otpPinRequest', label: 'They asked for an OTP, PIN, password, or verification code.', reason: 'The caller requested an OTP, PIN, or verification code.', strength: 'strong', pattern: /\b(otp|one[- ]time password|upi pin|atm pin|pin|passcode|verification code|cvv|net ?banking password|card number)\b/i },
  { id: 'screenSharing', label: 'They asked me to share my screen or install an app.', reason: 'The caller asked for screen or remote access.', strength: 'strong', pattern: /\b(anydesk|teamviewer|quick ?support|screen[- ]?shar\w*|share your screen|remote access|\.apk)\b/i },
  { id: 'forcedToStayOnCall', label: 'They forced me to stay on the call.', reason: 'The caller pressured you to stay on the call.', strength: 'weak', pattern: /\b(do not|don't|dont)\s+(hang up|disconnect|cut the call|switch off)|\bstay on (the )?(call|line|video)|\bkeep (your )?camera on\b/i },
  { id: 'claimedAuthority', label: 'They claimed to be police, CBI, or another authority.', reason: 'The caller claimed to represent an authority.', strength: 'weak', pattern: /\b(police|cbi|enforcement directorate|\bed\b|rbi|customs|trai|narcotics|cyber ?crime (branch|department|officer)|officer|investigator)\b/i },
  { id: 'crimeLinkedStory', label: 'They linked my parcel, identity, SIM, or account to a crime.', reason: 'The caller linked you or your property to a crime or investigation.', strength: 'weak', pattern: /\b(parcel|courier|aadhaar|sim card|money laundering|drugs?|crime|investigation|case)\b/i },
]);

export const SIGNAL_IDS = Object.freeze(SIGNALS.map(({ id }) => id));
// Temporary compatibility for the existing UI until its planned Phase 3 update.
export const FLAGS = SIGNALS.map((signal) => ({ ...signal, why: signal.reason }));
export const LEVELS = Object.freeze(['unsure', 'caution', 'danger']);
const strongIds = new Set(SIGNALS.filter((signal) => signal.strength === 'strong').map(({ id }) => id));
const rank = Object.freeze({ unsure: 0, caution: 1, danger: 2 });

function clauses(text) {
  return String(text ?? '').toLowerCase()
    .split(/[,.;!?\n]+|\bbut\b|\bhowever\b|\balthough\b|\bthen\b/)
    .map((part) => part.trim()).filter(Boolean);
}

function isProtective(clause, signalId) {
  if (signalId === 'otpPinRequest') {
    return /\b(never share|do not share|don't share|never give|do not give|don't give)\b.{0,45}\b(otp|one[- ]time password|upi pin|atm pin|pin|passcode|verification code)\b/i.test(clause);
  }
  if (signalId === 'arrestThreat') {
    return /\b(no basis|not real|fake|scam warning|warning about|protect yourself)\b/i.test(clause);
  }
  return false;
}

export function matchText(text) {
  const parts = clauses(text);
  const matched = new Set();
  for (const signal of SIGNALS) {
    if (parts.some((part) => signal.pattern.test(part) && !isProtective(part, signal.id))) matched.add(signal.id);
  }
  // Carry an OTP/code reference into a following request clause (e.g. “Never
  // share your OTP, but read it to me”) without treating the warning clause as a request.
  const otpWarningThenRequest = parts.some((part, index) =>
    isProtective(part, 'otpPinRequest') && parts.slice(index + 1).some((next) =>
      /\b(read|tell|give|send|share|repeat|say)\s+(it|that|the code)\b|\b(read|tell|give|send|share|repeat)\s+(me|it)\b/i.test(next)));
  if (otpWarningThenRequest) matched.add('otpPinRequest');
  return [...matched];
}

export function analyzeText(text) {
  return assess(matchText(text));
}

export function levelForSignals(ids = []) {
  const valid = [...new Set(ids.filter((id) => SIGNAL_IDS.includes(id)))];
  if (valid.some((id) => strongIds.has(id))) return 'danger';
  if (valid.length) return 'caution';
  return 'unsure';
}

export function assess(ids = []) {
  const valid = [...new Set(ids.filter((id) => SIGNAL_IDS.includes(id)))];
  const level = levelForSignals(valid);
  const reasons = SIGNALS.filter(({ id }) => valid.includes(id)).map(({ reason }) => reason);
  return { level, reasons, signals: valid };
}

export function highest(...levels) {
  return levels.filter((level) => LEVELS.includes(level)).sort((a, b) => rank[b] - rank[a])[0] ?? 'unsure';
}

export function mergeAssessment(rules, ai) {
  const validAiSignals = Array.isArray(ai?.signals) ? [...new Set(ai.signals.filter((id) => SIGNAL_IDS.includes(id)))] : [];
  const impliedLevel = levelForSignals(validAiSignals);
  const level = highest(rules.level, ai?.level, impliedLevel);
  return {
    level,
    reasons: [...new Set([...rules.reasons, ...assess(validAiSignals).reasons])],
    signals: [...new Set([...rules.signals, ...validAiSignals])],
    aiStrongWithoutSignals: ai?.level === 'danger' && validAiSignals.length === 0,
  };
}

// Fixed advice. The AI response is never used to generate these actions.
export const VERDICTS = Object.freeze({
  danger: { title: 'Danger — strong scam signs.', steps: ['End the call now.', 'Do not pay or share OTPs, PINs, passwords, or your screen.', 'Contact someone you trust.', 'Call 1930.'] },
  caution: { title: 'Caution — warning signs need checking.', steps: ['End the call.', 'Do not pay or share anything.', 'Verify using a number you find yourself.', 'Ask someone you trust.'] },
  unsure: { title: 'Not confirmed.', steps: ['This does not mean it is safe. End the call and verify on a number you find yourself.'] },
});

export function complaintDraft({ amount, when, reference, contact, story } = {}) {
  const field = (value) => String(value ?? '').trim() || '[not known]';
  return [
    'Subject: Complaint of suspected cyber fraud (impersonation of authorities)', '',
    `Date and time of incident: ${field(when)}`,
    `Amount lost: ${field(amount)}`,
    `Transaction reference (UTR): ${field(reference)}`,
    `Caller number or account used: ${field(contact)}`,
    `What happened: ${field(story)}`, '',
    'I request that this complaint be investigated.',
  ].join('\n');
}
