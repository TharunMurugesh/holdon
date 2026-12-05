// Deterministic scam rules. Shared by the browser (offline) and the server.
export const FLAGS = [
  { id: 'arrest', weight: 3, label: 'They say I am under arrest or will be arrested',
    why: 'Police and agencies do not arrest anyone over a phone or video call.',
    pattern: /\b(digital(ly)? arrest(ed)?|arrest(ed)? warrant|under arrest|you (will|would) be arrested|non[- ]?bailable)\b/i },
  { id: 'money', weight: 3, label: 'They want money, even "for verification"',
    why: 'Moving money to "verify" or "protect" it is a theft method.',
    pattern: /\b(transfer|send|deposit|pay)\b[^.!?]{0,60}(money|amount|funds|rupees|rs\.?|₹|account|fee|fine|bail)|\b(safe|secret|verification) account\b/i },
  { id: 'secret', weight: 3, label: 'They told me not to tell anyone',
    why: 'Secrecy keeps you away from people who would stop the scam.',
    pattern: /\b(do not|don't|dont|never) (tell|inform|share this with|discuss)|keep (this|it) (a )?(secret|confidential)\b/i },
  { id: 'otp', weight: 3, label: 'They asked for an OTP, PIN, password or card number',
    why: 'These unlock your account. A genuine caller does not need them.',
    pattern: /\b(otp|one[- ]time password|upi pin|atm pin|cvv|net ?banking password|card number)\b/i },
  { id: 'screen', weight: 3, label: 'They asked me to install an app or share my screen',
    why: 'Remote access lets them see and control your phone.',
    pattern: /\b(anydesk|teamviewer|quick ?support|screen[- ]?shar\w*|share your screen|\.apk)\b/i },
  { id: 'stay', weight: 2, label: 'They will not let me hang up or switch off the camera',
    why: 'Keeping you on the line stops you from thinking or asking for help.',
    pattern: /\b(do not|don't|dont) (hang up|disconnect|cut the call|switch off)|stay on (the )?(call|line|video)|keep (your )?camera on\b/i },
  { id: 'authority', weight: 1, label: 'They say they are police, CBI, ED, RBI, customs or TRAI',
    why: 'Official titles are easy to fake. So are uniforms, ID cards and caller ID.',
    pattern: /\b(police|cbi|enforcement directorate|rbi|customs|trai|narcotics|cyber ?crime (branch|department|officer))\b/i },
  { id: 'case', weight: 1, label: 'They say my parcel, Aadhaar, SIM or bank account is linked to a crime',
    why: 'This is a common opening story used to cause panic.',
    pattern: /\b(parcel|courier|aadhaar|sim card|money laundering|drugs?)\b/i },
];

export const LEVELS = ['unsure', 'caution', 'danger'];

export function matchText(text) {
  const value = String(text ?? '');
  return FLAGS.filter((flag) => flag.pattern.test(value)).map((flag) => flag.id);
}

export function assess(ids) {
  const found = FLAGS.filter((flag) => ids.includes(flag.id));
  const score = found.reduce((sum, flag) => sum + flag.weight, 0);
  const level = score >= 3 || found.length >= 2 ? 'danger' : score > 0 ? 'caution' : 'unsure';
  return { level, reasons: found.map((flag) => flag.why) };
}

export function highest(a, b) {
  return LEVELS.indexOf(a) >= LEVELS.indexOf(b) ? a : b;
}

// Advice is fixed here on purpose: an AI model never decides what the user should do.
export const VERDICTS = {
  danger: { title: 'STOP. This looks like a scam.',
    steps: ['Hang up now. You do not need to explain.', 'Do not pay. Do not share any code, PIN or screen.', 'Tell one person you trust.', 'Call 1930 to report it.'] },
  caution: { title: 'Be careful. There are warning signs.',
    steps: ['End the call.', 'Do not pay or share anything.', 'Call the organisation on a number you find yourself.', 'Ask someone you trust.'] },
  unsure: { title: 'Not confirmed. This does not mean it is safe.',
    steps: ['Do not act while they are waiting.', 'End the call and check using a number you find yourself.', 'Ask someone you trust before paying or sharing anything.'] },
};

export function complaintDraft({ amount, when, reference, contact, story }) {
  const field = (value) => String(value ?? '').trim() || '[not known]';
  return [
    'Subject: Complaint of suspected cyber fraud (impersonation of authorities)',
    '',
    `Date and time of incident: ${field(when)}`,
    `Amount lost: ${field(amount)}`,
    `Transaction reference (UTR): ${field(reference)}`,
    `Caller number or account used: ${field(contact)}`,
    `What happened: ${field(story)}`,
    '',
    'I request that the receiving account be frozen and this complaint be investigated.',
  ].join('\n');
}
