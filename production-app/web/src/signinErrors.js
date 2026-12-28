// Plain messages for the codes the Collective's sign-in service sends back after Google or Facebook
// (#ifc_error=<code>). Same wording as the community site, so members see one voice in both places.
const PLAIN = {
  google_not_set_up: 'Google sign-in isn’t set up yet. Use an emailed code.',
  google_cancelled: 'Google sign-in was cancelled. Try again, or use an emailed code.',
  google_failed: 'Google didn’t finish the sign-in. Try again, or use an emailed code.',
  google_unverified: 'Google didn’t confirm an email address for this account, so we couldn’t sign you in.',
  facebook_not_set_up: 'Facebook sign-in isn’t set up yet. Use an emailed code.',
  facebook_email_not_shared: 'Facebook didn’t share your email with us, so Facebook sign-in can’t finish. Sign in with an emailed code instead.',
  facebook_email_declined: 'Facebook sign-in needs your email. Try again and allow email, or use an emailed code.',
  facebook_cancelled: 'Facebook sign-in was cancelled. Try again, or use an emailed code.',
  facebook_failed: 'Facebook didn’t finish the sign-in. Try again, or use an emailed code.',
  join_closed: 'New Collective accounts are closed right now. Sign in with the account you already have.',
  account_paused: 'This Collective account is paused. Contact the Collective for help.',
};

export const GENERIC = 'The Collective sign-in didn’t finish. Try again.';

export function signinError(code) {
  return Object.prototype.hasOwnProperty.call(PLAIN, code) ? PLAIN[code] : GENERIC;
}

/** Reads #ifc_handoff=… or #ifc_error=… left by the Collective's sign-in service. */
export function readReturn(hash) {
  const h = String(hash || '');
  const ok = h.match(/ifc_handoff=([A-Za-z0-9_-]{20,128})/);
  if (ok) return { handoff: ok[1] };
  const bad = h.match(/ifc_error=([a-z_]{1,40})/);
  if (bad) return { error: bad[1] };
  return null;
}

/** The address that starts Google or Facebook sign-in on the Collective, sending the person back here afterwards. */
export function providerStart(base, provider, origin) {
  return `${String(base).replace(/\/$/, '')}/auth/${provider}/start?redirect_to=${encodeURIComponent(origin + '/')}`;
}
