import {
  SIGNALS, VERDICTS, TACTICS, IMPERSONATION, HINDI, SAMPLES, scriptFor,
  assess, matchText, highest, scoreFloor, complaintDraft,
} from './rules.js';

const $ = (id) => document.getElementById(id);
function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}
let run = 0;
let image = null; // data URL of the downscaled screenshot

// ---------- Build the form ----------
for (const signal of SIGNALS) {
  const box = el('input', { type: 'checkbox', value: signal.id, name: signal.id });
  $('flags').append(el('label', { className: 'flag' }, box, signal.label));
}
for (const sample of SAMPLES) {
  const button = el('button', { type: 'button', className: 'chip' }, sample.label);
  button.addEventListener('click', () => {
    $('story').value = sample.text;
    updateCount();
    runCheck();
  });
  $('samples').append(button);
}

const reasonText = new Map(SIGNALS.map((signal) => [signal.id, signal.reason]));

// ---------- Render ----------
function render({ level, signals = [], score, status = '', ai = null, aiStrongWithoutSignals = false }) {
  const verdict = VERDICTS[level] || VERDICTS.unsure;
  const result = $('result');
  result.dataset.level = level;
  const shown = Math.max(score ?? 0, scoreFloor(level));
  $('score').textContent = shown;
  $('meter-fill').style.width = `${shown}%`;
  $('verdict').textContent = verdict.title;
  $('summary').textContent = ai?.summary || '';
  $('status').textContent = status;

  $('steps').replaceChildren(...verdict.steps.map((step) => el('li', {}, step)));
  const explanations = [...new Set(signals.map((id) => reasonText.get(id)).filter(Boolean))];
  if (aiStrongWithoutSignals) explanations.push('The AI check found strong scam signs.');
  $('reasons').replaceChildren(...explanations.map((text) => el('li', {}, text)));

  const who = ai && IMPERSONATION[ai.impersonating];
  $('who').hidden = !who;
  if (who) {
    $('who-label').textContent = who.label;
    $('who-verify').textContent = who.verify;
  }

  const tricks = ai?.highlights || [];
  $('hangup').textContent = `“${scriptFor(ai?.impersonating, signals)}”`;
  $('tricks').replaceChildren(...tricks.map((trick) => el('li', {},
    el('q', {}, trick.quote),
    el('span', { className: 'tactic' }, TACTICS[trick.tactic] || 'Warning sign'),
    el('p', {}, trick.explanation),
  )));
  result.hidden = false;
  $('next').hidden = false;
  $('next').dataset.level = level;
  $('placeholder').hidden = true;
}

// ---------- Check ----------
async function runCheck() {
  const current = ++run;
  const text = $('story').value.trim();
  const ticked = [...document.querySelectorAll('#flags input:checked')].map((box) => box.value);
  const local = assess([...new Set([...ticked, ...matchText(text)])]);
  const willAsk = Boolean(text || image);
  // Show the rule result instantly, before any network request.
  render({ level: local.level, signals: local.signals, status: willAsk ? 'AI is reading what they said…' : '' });
  $('result').focus();
  $('result').scrollIntoView({ behavior: 'smooth', block: 'start' });
  if (!willAsk) return;

  $('check').disabled = true;
  try {
    const response = await fetch('/api/check', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(image ? { text, image } : { text }),
      signal: AbortSignal.timeout(40_000),
    });
    if (!response.ok) throw new Error(`Check failed (${response.status})`);
    const ai = await response.json();
    if (current !== run) return;
    const level = highest(local.level, ai.level);
    const signals = [...new Set([...local.signals, ...(Array.isArray(ai.reasons) ? ai.reasons : [])])];
    render({
      level,
      signals,
      score: ai.score,
      ai: ai.source === 'rules' ? null : ai,
      aiStrongWithoutSignals: ai.aiStrongWithoutSignals === true,
      status: ai.source === 'rules' ? 'AI check unavailable. Showing the rule-based result.' : 'Checked by AI and safety rules.',
    });
  } catch {
    if (current === run) render({ level: local.level, signals: local.signals, status: 'AI check unavailable. Showing the rule-based result.' });
  } finally {
    if (current === run) $('check').disabled = false;
  }
}
$('check').addEventListener('click', runCheck);

function updateCount() {
  $('char-count').textContent = `${$('story').value.length.toLocaleString()} / 2,000`;
}
$('story').addEventListener('input', updateCount);

// ---------- Voice input ----------
const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
if (Recognition) {
  const mic = $('mic');
  const recognizer = new Recognition();
  recognizer.lang = 'en-IN';
  recognizer.continuous = true;
  recognizer.interimResults = false;
  let listening = false;
  const setListening = (on) => {
    listening = on;
    mic.setAttribute('aria-pressed', String(on));
    mic.textContent = on ? 'Listening… tap to stop' : 'Speak';
  };
  recognizer.addEventListener('result', (event) => {
    for (let i = event.resultIndex; i < event.results.length; i += 1) {
      if (event.results[i].isFinal) {
        const story = $('story');
        story.value = `${story.value} ${event.results[i][0].transcript}`.trim().slice(0, 2000);
        updateCount();
      }
    }
  });
  recognizer.addEventListener('end', () => setListening(false));
  recognizer.addEventListener('error', () => {
    setListening(false);
    $('privacy-note').textContent = 'Could not use the microphone. Please type instead.';
  });
  mic.addEventListener('click', () => {
    if (listening) { recognizer.stop(); return; }
    try { recognizer.start(); setListening(true); } catch { setListening(false); }
  });
  mic.hidden = false;
}

// ---------- Screenshot ----------
async function downscale(file, maxSide = 1400) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.8);
}
$('shot').addEventListener('change', async () => {
  const file = $('shot').files[0];
  if (!file) return;
  try {
    image = await downscale(file);
    $('shot-img').src = image;
    $('shot-preview').hidden = false;
  } catch {
    image = null;
    $('privacy-note').textContent = 'That image could not be read. Try a PNG or JPEG screenshot.';
  }
});
$('shot-clear').addEventListener('click', () => {
  image = null;
  $('shot').value = '';
  $('shot-img').removeAttribute('src');
  $('shot-preview').hidden = true;
});

// ---------- Read aloud ----------
function speak(text, lang) {
  if (!('speechSynthesis' in window)) { $('status').textContent = 'Read aloud is not available in this browser.'; return; }
  speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = lang;
  utterance.rate = 0.9; // Slower speech for frightened or elderly listeners.
  speechSynthesis.speak(utterance);
}
$('speak').addEventListener('click', () => {
  const parts = [$('verdict').textContent, $('summary').textContent, ...[...$('steps').children].map((li) => li.textContent)];
  speak(parts.filter(Boolean).join(' '), 'en-IN');
});
$('speak-hi').addEventListener('click', () => speak(HINDI[$('result').dataset.level] || HINDI.unsure, 'hi-IN'));

// ---------- Get help from people ----------
async function shareOrCopy(message) {
  if (navigator.share) {
    try { await navigator.share({ text: message }); return; } catch (error) { if (error.name === 'AbortError') return; }
  }
  try {
    await navigator.clipboard.writeText(message);
    $('status').textContent = 'Message copied. Paste it to someone you trust.';
  } catch {
    $('status').textContent = `Send this to someone you trust: ${message}`;
  }
}

function currentPosition() {
  return new Promise((resolve) => {
    if (!navigator.geolocation) { resolve(null); return; }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => resolve(`https://maps.google.com/?q=${coords.latitude.toFixed(5)},${coords.longitude.toFixed(5)}`),
      () => resolve(null),
      { timeout: 8000, maximumAge: 60_000 },
    );
  });
}

$('sos').addEventListener('click', async () => {
  $('status').textContent = 'Getting your location…';
  const where = await currentPosition();
  const message = `URGENT: I think I am being targeted by a scam caller pretending to be an official. Please call me right now. Do not send anyone money for me.${where ? ` My location: ${where}` : ''}`;
  $('status').textContent = '';
  await shareOrCopy(message);
});

$('tell').addEventListener('click', () => shareOrCopy('I am getting a suspicious call and feel worried. Please call me now and help me check it.'));

// ---------- Complaint draft ----------
$('complaint').addEventListener('submit', (event) => {
  event.preventDefault();
  $('draft').value = complaintDraft(Object.fromEntries(new FormData(event.target)));
});
$('copy').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText($('draft').value); $('copy').textContent = 'Copied'; }
  catch { $('draft').focus(); $('draft').select(); }
});
