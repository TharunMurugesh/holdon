import { FLAGS, VERDICTS, assess, matchText, highest, complaintDraft } from './rules.js';

const $ = (id) => document.getElementById(id);
let run = 0;

for (const flag of FLAGS) {
  const label = document.createElement('label');
  label.className = 'flag';
  const box = document.createElement('input');
  box.type = 'checkbox';
  box.value = flag.id;
  label.append(box, document.createTextNode(flag.label));
  $('flags').append(label);
}

function show(level, reasons, status) {
  const verdict = VERDICTS[level];
  const fill = (id, items) => $(id).replaceChildren(...items.map((text) => {
    const li = document.createElement('li');
    li.textContent = text;
    return li;
  }));
  $('result').dataset.level = level;
  $('verdict').textContent = verdict.title;
  fill('steps', verdict.steps);
  fill('reasons', reasons);
  $('status').textContent = status;
  $('result').hidden = false;
}

$('check').addEventListener('click', async () => {
  const current = ++run;
  const text = $('story').value.trim();
  const ticked = [...document.querySelectorAll('#flags input:checked')].map((box) => box.value);
  const local = assess([...new Set([...ticked, ...matchText(text)])]);
  // Show the rule result instantly; the AI only adds to it.
  show(local.level, local.reasons, text ? 'Checking your description…' : '');
  $('result').focus();
  if (!text) return;
  try {
    const res = await fetch('/api/check', { method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ text }), signal: AbortSignal.timeout(9000) });
    if (!res.ok) throw new Error(res.status);
    const ai = await res.json();
    if (current !== run) return;
    show(highest(local.level, ai.level), [...new Set([...local.reasons, ...ai.reasons])],
      ai.source === 'rules' ? 'AI check unavailable. Showing the basic check.' : 'Checked with AI and safety rules.');
  } catch {
    if (current === run) show(local.level, local.reasons, 'AI check unavailable. Showing the basic check.');
  }
});

$('speak').addEventListener('click', () => {
  if (!('speechSynthesis' in window)) return;
  speechSynthesis.cancel();
  speechSynthesis.speak(new SpeechSynthesisUtterance(`${$('verdict').textContent} ${$('steps').textContent}`));
});

$('tell').addEventListener('click', () => {
  const message = 'I am getting a suspicious call and I am worried. Please call me or come to me now.';
  if (navigator.share) navigator.share({ text: message }).catch(() => {});
  else window.open(`https://wa.me/?text=${encodeURIComponent(message)}`, '_blank', 'noopener');
});

$('complaint').addEventListener('submit', (event) => {
  event.preventDefault();
  $('draft').value = complaintDraft(Object.fromEntries(new FormData(event.target)));
});

$('copy').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText($('draft').value); $('copy').textContent = 'Copied'; }
  catch { $('draft').select(); }
});
