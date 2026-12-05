import { SIGNALS, VERDICTS, assess, matchText, highest, complaintDraft } from './rules.js';

const $ = (id) => document.getElementById(id);
let run = 0;

for (const flag of SIGNALS) {
  const label = document.createElement('label');
  label.className = 'flag';
  const box = document.createElement('input');
  box.type = 'checkbox';
  box.value = flag.id;
  box.name = flag.id;
  label.append(box, document.createTextNode(flag.label));
  $('flags').append(label);
}

const reasonText = new Map(SIGNALS.map((signal) => [signal.id, signal.reason]));
function show(level, signalIds = [], status = '', aiStrongWithoutSignals = false) {
  const verdict = VERDICTS[level] || VERDICTS.unsure;
  const fill = (id, items) => $(id).replaceChildren(...items.map((text) => {
    const li = document.createElement('li');
    li.textContent = text;
    return li;
  }));
  $('result').dataset.level = level;
  $('verdict').textContent = verdict.title;
  fill('steps', verdict.steps);
  const explanations = [...new Set(signalIds.map((id) => reasonText.get(id)).filter(Boolean))];
  if (aiStrongWithoutSignals) explanations.push('The AI check found strong scam signs.');
  fill('reasons', explanations);
  $('status').textContent = status;
  $('result').hidden = false;
}

$('story').addEventListener('input', () => {
  $('char-count').textContent = `${$('story').value.length.toLocaleString()} / 2,000`;
});

$('check').addEventListener('click', async () => {
  const current = ++run;
  const text = $('story').value.trim();
  const ticked = [...document.querySelectorAll('#flags input:checked')].map((box) => box.value);
  const local = assess([...new Set([...ticked, ...matchText(text)])]);
  // Render the rule result before any network request.
  show(local.level, local.signals, text ? 'Checking your description…' : '');
  $('result').focus();
  if (!text) return;

  try {
    const response = await fetch('/api/check', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ text }),
      signal: AbortSignal.timeout(9000),
    });
    if (!response.ok) throw new Error(`Check failed (${response.status})`);
    const ai = await response.json();
    if (current !== run) return;
    const aiSignals = Array.isArray(ai.reasons) ? ai.reasons : [];
    const allSignals = [...new Set([...local.signals, ...aiSignals])];
    const resultLevel = highest(local.level, ai.level);
    const status = ai.source === 'rules'
      ? 'AI check unavailable. Showing the rule-based result.'
      : 'Checked with AI and safety rules.';
    show(resultLevel, allSignals, status, ai.aiStrongWithoutSignals === true);
  } catch {
    if (current === run) show(local.level, local.signals, 'AI check unavailable. Showing the rule-based result.');
  }
});

$('speak').addEventListener('click', () => {
  if (!('speechSynthesis' in window)) { $('status').textContent = 'Read aloud is not available in this browser.'; return; }
  speechSynthesis.cancel();
  const steps = [...$('steps').children].map((li) => li.textContent);
  const utterance = new SpeechSynthesisUtterance([$('verdict').textContent, ...steps].join(' '));
  utterance.lang = 'en-IN';
  utterance.rate = 0.9; // Slower speech for frightened or elderly listeners.
  speechSynthesis.speak(utterance);
});

$('tell').addEventListener('click', async () => {
  const message = 'I am getting a suspicious call and feel worried. Please call me now and help me get somewhere safe.';
  if (navigator.share) {
    try { await navigator.share({ text: message }); return; } catch (error) { if (error.name === 'AbortError') return; }
  }
  try {
    await navigator.clipboard.writeText(message);
    $('status').textContent = 'Message copied. Send it to someone you trust.';
  } catch {
    $('status').textContent = `Copy this message to someone you trust: ${message}`;
  }
});

$('complaint').addEventListener('submit', (event) => {
  event.preventDefault();
  $('draft').value = complaintDraft(Object.fromEntries(new FormData(event.target)));
});

$('copy').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText($('draft').value); $('copy').textContent = 'Copied'; }
  catch { $('draft').focus(); $('draft').select(); }
});
