import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyzeText, assess, levelForSignals, matchText, mergeAssessment } from '../public/rules.js';

test('CBI arrest, money demand and secrecy are Danger', () => {
  assert.equal(analyzeText('CBI says I am under arrest, send money, tell no one').level, 'danger');
});

test('harmless text is Not confirmed', () => {
  assert.equal(analyzeText('My friend called about lunch').level, 'unsure');
});

test('protective OTP warning alone is not a request', () => {
  assert.equal(analyzeText('Never share your OTP').level, 'unsure');
  assert.deepEqual(matchText('Never share your OTP'), []);
});

test('a request in a later clause overrides protective OTP wording', () => {
  assert.equal(analyzeText('Never share your OTP, but read it to me').level, 'danger');
  assert.ok(matchText('Never share your OTP, but read it to me').includes('otpPinRequest'));
});

test('money demand alone and arrest threat alone are Danger', () => {
  assert.equal(analyzeText('Please send money now').level, 'danger');
  assert.equal(analyzeText('I will have you arrested').level, 'danger');
});

test('any number of weaker signs alone remains Caution', () => {
  assert.equal(assess(['claimedAuthority']).level, 'caution');
  assert.equal(assess(['claimedAuthority', 'crimeLinkedStory']).level, 'caution');
  assert.equal(assess(['forcedToStayOnCall', 'claimedAuthority', 'crimeLinkedStory']).level, 'caution');
});

test('digital arrest is Danger except in clearly protective wording', () => {
  assert.equal(analyzeText('This is a digital arrest').level, 'danger');
  assert.equal(analyzeText('Digital arrest has no basis in Indian law').level, 'unsure');
});

test('AI implied signal strength can raise a mismatched AI level', () => {
  assert.equal(levelForSignals(['moneyDemand']), 'danger');
  const merged = mergeAssessment({ level: 'unsure', reasons: [], signals: [] }, { level: 'unsure', signals: ['moneyDemand'] });
  assert.equal(merged.level, 'danger');
});

test('AI Danger without recognized signals is explicitly marked', () => {
  const merged = mergeAssessment({ level: 'unsure', reasons: [], signals: [] }, { level: 'danger', signals: [] });
  assert.equal(merged.level, 'danger');
  assert.equal(merged.aiStrongWithoutSignals, true);
});

test('unknown AI signal keys are ignored', () => {
  const merged = mergeAssessment({ level: 'unsure', reasons: [], signals: [] }, { level: 'unsure', signals: ['notARealSignal'] });
  assert.equal(merged.level, 'unsure');
  assert.deepEqual(merged.signals, []);
});

test('every sample scenario is flagged by the rules alone', async () => {
  const { SAMPLES } = await import('../public/rules.js');
  for (const sample of SAMPLES) assert.notEqual(analyzeText(sample.text).level, 'unsure', sample.id);
});

test('every impersonation type has a fixed reply script', async () => {
  const { IMPERSONATION, SCRIPTS, scriptFor, HANGUP_SCRIPT } = await import('../public/rules.js');
  for (const key of Object.keys(IMPERSONATION)) assert.ok(SCRIPTS[key], key);
  assert.match(scriptFor('family'), /calling you back/);
  assert.match(scriptFor(undefined, ['otpPinRequest']), /number printed on my card/);
  assert.match(scriptFor(undefined, ['arrestThreat']), /police station/);
  assert.equal(scriptFor('none', []), HANGUP_SCRIPT);
});
