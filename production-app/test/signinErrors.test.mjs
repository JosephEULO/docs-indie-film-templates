// Google and Facebook sign-in go through the Collective's own sign-in service (Joey, Dec 2, 2026: "Use the same
// Google and Facebook login as the community site does"). These check the return reading and the plain messages.
import test from 'node:test';
import assert from 'node:assert/strict';
import { signinError, readReturn, providerStart, GENERIC } from '../web/src/signinErrors.js';

test('start addresses go to the Collective with this app as the way back', () => {
  const base = 'https://api-staging.theindiefilmcollective.org/';
  const origin = 'https://ifc-production.josepheulo72.workers.dev';
  assert.equal(providerStart(base, 'google', origin), 'https://api-staging.theindiefilmcollective.org/auth/google/start?redirect_to=https%3A%2F%2Fifc-production.josepheulo72.workers.dev%2F');
  assert.equal(providerStart(base, 'facebook', origin), 'https://api-staging.theindiefilmcollective.org/auth/facebook/start?redirect_to=https%3A%2F%2Fifc-production.josepheulo72.workers.dev%2F');
});

test('reads a hand-off code or an error code from the address', () => {
  const code = 'a'.repeat(43);
  assert.deepEqual(readReturn(`#ifc_handoff=${code}`), { handoff: code });
  assert.deepEqual(readReturn('#ifc_error=facebook_email_not_shared'), { error: 'facebook_email_not_shared' });
  assert.equal(readReturn('#/studio/1'), null);
  assert.equal(readReturn('#ifc_handoff=short'), null);
});

test('every Google and Facebook code has its own plain message', () => {
  for (const code of ['facebook_email_not_shared', 'facebook_email_declined', 'facebook_cancelled', 'facebook_failed', 'facebook_not_set_up']) {
    assert.notEqual(signinError(code), GENERIC); assert.match(signinError(code), /Facebook/);
  }
  for (const code of ['google_cancelled', 'google_failed', 'google_unverified', 'google_not_set_up']) {
    assert.notEqual(signinError(code), GENERIC); assert.match(signinError(code), /Google/);
  }
  assert.equal(signinError('not_a_real_code'), GENERIC);
  assert.equal(signinError('toString'), GENERIC);
});
