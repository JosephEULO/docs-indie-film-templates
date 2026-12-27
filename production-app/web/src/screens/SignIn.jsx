// Sign in. Collective members sign in with their community account (emailed code, Google or Facebook) and the app
// checks that account with the community site. Everyone else, including invited cast and crew, gets a
// six-digit code by email from this app.
import { useEffect, useState } from 'react';
import { post, community, communityToken } from '../api.js';
import { ErrorNote, useAction } from '../ui.jsx';
import { signinError, readReturn, providerStart } from '../signinErrors.js';

export default function SignIn({ config, onSignedIn, invite }) {
  const [path, setPath] = useState(invite ? 'guest' : 'member');
  const handoff = useAction();

  const [returnError, setReturnError] = useState(null);

  // Back from Google or Facebook on the Collective: it returns #ifc_handoff=<one-time code> or #ifc_error=<reason>.
  useEffect(() => {
    const back = readReturn(window.location.hash);
    if (!back || !config.communityApi) return;
    history.replaceState(null, '', window.location.pathname);
    if (back.error) { setPath('member'); setReturnError(signinError(back.error)); return; }
    handoff.run(async () => {
      const data = await community(config.communityApi, '/auth/exchange', { code: back.handoff });
      const token = communityToken(data);
      if (!token) throw new Error(signinError());
      const r = await post('/api/auth/community', { token });
      await onSignedIn(r.token);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <main className="wrap">
      <div className="auth">
        <div className="auth-hero">
          <p className="eyebrow">Indie Film Collective</p>
          <h1>From script to <em>delivery</em>, in one place.</h1>
          <p>Set up your project, onboard cast and crew with the Collective's agreements, break down the script, plan your shots and send call sheets.</p>
          <div className="slate">
            <div><div className="k">Studios</div><div className="v">Private</div></div>
            <div><div className="k">Agreements</div><div className="v">Word for word</div></div>
            {config.inviteOnly ? <div><div className="k">Access</div><div className="v">By invitation</div></div> : <div><div className="k">Members</div><div className="v">Included</div></div>}
          </div>
        </div>
        <div>
          <div className="seg" role="tablist" style={{ marginBottom: 12 }}>
            <button type="button" role="tab" aria-selected={path === 'member'} onClick={() => setPath('member')}>Collective member</button>
            <button type="button" role="tab" aria-selected={path === 'guest'} onClick={() => setPath('guest')}>{invite ? 'I was invited' : 'Not a member'}</button>
          </div>
          {handoff.busy && <p className="muted">Finishing your Collective sign-in…</p>}
          <ErrorNote error={handoff.error} />
          <ErrorNote error={returnError} />
          {path === 'member' ? <MemberPath config={config} onSignedIn={onSignedIn} /> : <GuestPath config={config} onSignedIn={onSignedIn} invite={invite} />}
        </div>
      </div>
    </main>
  );
}

function CodeForm({ title, intro, sendCode, verify, devHint }) {
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(null);
  const a = useAction();
  return (
    <section className="panel path">
      <h2>{title}</h2>
      <p>{intro}</p>
      {!sent ? (
        <form onSubmit={(e) => { e.preventDefault(); a.run(async () => setSent((await sendCode(email.trim())) || {})); }}>
          <div className="field"><label htmlFor="em">Email</label><input id="em" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></div>
          <div className="row"><button className="btn gold" disabled={a.busy}>{a.busy ? 'Sending…' : 'Email me a code'}</button></div>
        </form>
      ) : (
        <form onSubmit={(e) => { e.preventDefault(); a.run(() => verify(email.trim(), code.trim())); }}>
          <p className="note">We sent a six-digit code to {email}. It works for 10 minutes.</p>
          {sent.devCode && <p className="note">Local test code: <b className="mono">{sent.devCode}</b>{devHint}</p>}
          {sent.warning === 'email_off' && <p className="note">Email isn't switched on yet, so no code was sent. A Super Admin can turn email on.</p>}
          <div className="field"><label htmlFor="cd">Code</label><input id="cd" type="text" inputMode="numeric" autoComplete="one-time-code" maxLength={7} required value={code} onChange={(e) => setCode(e.target.value)} /></div>
          <div className="row">
            <button className="btn gold" disabled={a.busy}>{a.busy ? 'Checking…' : 'Sign in'}</button>
            <button className="btn ghost" type="button" onClick={() => { setSent(null); setCode(''); }}>Use another email</button>
          </div>
        </form>
      )}
      <ErrorNote error={a.error} />
    </section>
  );
}

function MemberPath({ config, onSignedIn }) {
  if (!config.communityApi) return <section className="panel path"><h2>Collective sign-in</h2><p>Collective sign-in isn't connected yet. Use "Not a member" for now.</p></section>;
  const base = config.communityApi;
  const google = providerStart(base, 'google', window.location.origin);
  const facebook = providerStart(base, 'facebook', window.location.origin);
  return (
    <>
      <CodeForm title="Sign in with your Collective account" intro={config.inviteOnly ? 'Same email and sign-in as the Collective site. Starting a studio is by invitation right now; you can request access once you sign in.' : 'Same email and sign-in as the Collective site. Members get studios free.'}
        sendCode={(email) => community(base, '/auth/email/start', { email }).then(() => ({}))}
        verify={async (email, code) => {
          const data = await community(base, '/auth/email/verify', { email, code });
          const token = communityToken(data);
          if (!token) throw new Error('The Collective sign-in didn\'t finish. Try again.');
          const r = await post('/api/auth/community', { token });
          await onSignedIn(r.token);
        }} />
      <div className="or">or</div>
      <div className="row">
        <a className="btn" href={google}>Continue with Google</a>
        <a className="btn" href={facebook}>Continue with Facebook</a>
      </div>
      <p className="note">Google and Facebook use the same Collective account as the community site.</p>
    </>
  );
}

function GuestPath({ config, onSignedIn, invite }) {
  return (
    <>
      <CodeForm title={invite ? 'Sign in to see your invite' : 'Sign in with your email'}
        intro={invite ? 'Use the email address your invite was sent to.' : config.inviteOnly ? 'Invited cast, crew and teammates sign in here. Starting a studio is by invitation right now.' : 'Invited cast and crew sign in here. Non-members can start their own studio with paid access.'}
        sendCode={(email) => post('/api/auth/email/start', { email })}
        verify={async (email, code) => { const r = await post('/api/auth/email/verify', { email, code }); await onSignedIn(r.token); }}
        devHint=" (shown only on a test copy of the app)" />
      {!invite && !config.inviteOnly && <p className="note">{config.paidAccess ? 'Studios for non-members are a paid plan.' : 'Studios for non-members are a paid plan. Checkout is switched off for now; a Super Admin can give access.'}</p>}
    </>
  );
}
