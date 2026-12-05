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

export function scoreFloor(level) {
  return { danger: 80, caution: 50, unsure: 10 }[level] ?? 10;
}

// Fixed labels for the manipulation tactics the AI may point out.
export const TACTICS = Object.freeze({
  fakeAuthority: 'Pretending to be an official',
  legalThreat: 'Fake legal threat',
  urgency: 'Rushing you',
  isolation: 'Cutting you off from help',
  moneyDemand: 'Asking for money',
  credentialTheft: 'Stealing codes or passwords',
  remoteAccess: 'Taking over your phone',
  fear: 'Scaring you',
  falsePromise: 'Too good to be true',
  emotionalPressure: 'Playing on your emotions',
});
export const TACTIC_IDS = Object.freeze(Object.keys(TACTICS));

// Fixed, verified guidance for whoever the caller claims to be.
export const IMPERSONATION = Object.freeze({
  police: { label: 'Police', verify: 'Real police never question or arrest anyone over a video call. Call 112 or visit your local police station.' },
  cbi: { label: 'CBI', verify: 'The CBI never asks for money or keeps people on video calls. "Digital arrest" does not exist in Indian law.' },
  ed: { label: 'Enforcement Directorate (ED)', verify: 'The ED sends written summons. It never asks you to transfer money to "verify" it.' },
  customs: { label: 'Customs', verify: 'Customs never asks you to pay a fine over the phone or by UPI. Check with the courier company on its official website.' },
  rbi: { label: 'Reserve Bank of India', verify: 'The RBI does not call members of the public or hold anyone\'s money.' },
  bank: { label: 'A bank', verify: 'Banks never ask for your OTP, PIN or password. Call the number printed on the back of your card.' },
  courier: { label: 'A courier company', verify: 'Courier companies do not hand cases to the police over the phone. Track your parcel on the official website yourself.' },
  telecom: { label: 'TRAI or a telecom company', verify: 'TRAI does not disconnect numbers by phone. Check your SIMs on sancharsaathi.gov.in.' },
  employer: { label: 'An employer or recruiter', verify: 'Real jobs never ask you to pay a fee or to "complete tasks" for money first.' },
  investment: { label: 'An investment adviser', verify: 'Guaranteed high returns are a sign of a scam. Check SEBI registration at sebi.gov.in.' },
  family: { label: 'A family member', verify: 'Voices can be cloned with AI. Hang up and call your relative back on the number you already have.' },
  government: { label: 'A government official', verify: 'Government offices send written notices. They never demand urgent payment over the phone.' },
  other: { label: 'Someone you do not know', verify: 'Hang up and contact the organisation using a number you find yourself.' },
  none: null,
});

export const HANGUP_SCRIPT = 'I will verify this myself at my local police station or bank. I am ending this call now.';

// Fixed reply to read out, chosen by who the caller claims to be.
const OFFICIAL = 'Send me a written notice. I will go to my local police station in person to check it. I am ending this call now.';
export const SCRIPTS = Object.freeze({
  police: OFFICIAL,
  cbi: OFFICIAL,
  ed: OFFICIAL,
  customs: 'I have not sent any illegal parcel. I will check with the courier company on its official website. I am ending this call now.',
  government: OFFICIAL,
  rbi: 'The RBI does not call people. I will speak to my own bank in person. Goodbye.',
  bank: 'I will call my bank myself on the number printed on my card. I will not share any code. Goodbye.',
  courier: 'I will track my parcel myself on the official website. I am ending this call now.',
  telecom: 'I will check my SIM myself on Sanchar Saathi or at my operator\'s store. Goodbye.',
  employer: 'I do not pay money to get a job. Please do not contact me again.',
  investment: 'I do not invest through phone calls or messages. Please do not contact me again.',
  family: 'I am hanging up and calling you back right now on your usual number.',
  other: HANGUP_SCRIPT,
  none: HANGUP_SCRIPT,
});

/** Pick the reply script; without an AI identity, fall back on the rule signals. */
export function scriptFor(impersonating, signals = []) {
  if (impersonating && impersonating !== 'none' && impersonating !== 'other') return SCRIPTS[impersonating] || HANGUP_SCRIPT;
  if (signals.includes('otpPinRequest') || signals.includes('screenSharing')) return SCRIPTS.bank;
  if (signals.includes('claimedAuthority') || signals.includes('arrestThreat')) return OFFICIAL;
  return HANGUP_SCRIPT;
}

// Fixed Hindi versions of the verdicts, for read-aloud.
export const HINDI = Object.freeze({
  danger: 'ख़तरा। यह धोखाधड़ी लगती है। अभी कॉल काटें। पैसे न भेजें। ओटीपी, पिन या स्क्रीन किसी को न दें। किसी भरोसेमंद व्यक्ति को बताएं। 1930 पर कॉल करें। डिजिटल अरेस्ट जैसा कोई क़ानून नहीं है।',
  caution: 'सावधान। चेतावनी के संकेत हैं। कॉल काटें। कुछ भी न भेजें। खुद ढूंढे गए नंबर से जांच करें। किसी भरोसेमंद व्यक्ति से पूछें।',
  unsure: 'पुष्टि नहीं हुई। इसका मतलब यह नहीं कि कॉल सुरक्षित है। कॉल काटें और खुद ढूंढे गए नंबर से जांच करें।',
});

// Realistic sample scripts so anyone can try the AI in one tap.
export const SAMPLES = Object.freeze([
  { id: 'digital-arrest', label: 'CBI "digital arrest"', text: 'Hello, I am Inspector Sharma from CBI Mumbai. A parcel in your name with drugs and fake passports was seized by customs. Your Aadhaar is linked to money laundering. You are under digital arrest. Stay on this video call and do not tell your family, this is a confidential investigation. To prove your innocence transfer your savings to the RBI verification account within 1 hour or a warrant will be issued.' },
  { id: 'bank-kyc', label: 'Bank KYC block', text: 'Dear customer this is SBI head office. Your account will be blocked today because your KYC is not updated. Please install the QuickSupport app so our officer can help you, and tell me the OTP you just received to complete verification. Hurry, only 30 minutes left.' },
  { id: 'voice-clone', label: 'Crying relative', text: 'Mummy it is me, I had an accident and the police have caught me. Please don\'t tell papa. Send 50,000 rupees on this UPI quickly, the officer is standing here, I will explain later. Please mummy, fast.' },
  { id: 'job', label: 'Work-from-home job', text: 'Congratulations, you are selected for a part time job, earn 5000 per day by liking YouTube videos. First pay a 999 registration fee to activate your account. Later tasks need a deposit but you get 30 percent returns guaranteed.' },
]);
