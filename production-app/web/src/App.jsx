// The shell: hash routes, who is signed in, and the top bar.
import { useEffect, useState, useCallback } from 'react';
import { get, post, getToken, setToken } from './api.js';
import { Avatar, Loading } from './ui.jsx';
import SignIn from './screens/SignIn.jsx';
import Studios from './screens/Studios.jsx';
import Wizard from './screens/Wizard.jsx';
import Project from './screens/Project.jsx';
import { WorkList, WorkPage, InvitePage } from './screens/Work.jsx';
import Guardian from './screens/Guardian.jsx';
import PublicSheet from './screens/PublicSheet.jsx';
import StoryDepartment from './screens/Story.jsx';
import WhatYouGot, { ProfilePage } from './screens/WhatYouGot.jsx';
import Admin from './screens/Admin.jsx';

export const go = (path) => { window.location.hash = path; };

// A Collective sign-in hand-off code is read by the sign-in screen. If it lands here while someone is already signed in,
// take it out of the address so it isn't left in the history.
if (/ifc_(handoff|error)=/.test(window.location.hash) && getToken()) history.replaceState(null, '', window.location.pathname);

function useHashPath() {
  const read = () => (window.location.hash.replace(/^#/, '') || '/');
  const [path, setPath] = useState(read);
  useEffect(() => {
    const on = () => { setPath(read()); window.scrollTo(0, 0); };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return path;
}

/** Pages that work without signing in: a guardian's signing link and a call sheet link went only to that person. */
const PUBLIC = [/^\/guardian\//, /^\/c\//];

export default function App() {
  const path = useHashPath();
  const [me, setMe] = useState(undefined);
  const [config, setConfig] = useState(null);

  const loadMe = useCallback(async () => {
    try { setMe(getToken() ? (await get('/api/me')).user : null); } catch { setMe(null); }
  }, []);
  useEffect(() => { loadMe(); get('/api/config').then(setConfig).catch(() => setConfig({})); }, [loadMe]);

  const signedIn = async (token) => { setToken(token); await loadMe(); let back = null; try { back = sessionStorage.getItem('ifc_after_signin'); sessionStorage.removeItem('ifc_after_signin'); } catch { /* private window */ } go(back || '/'); };
  const signOut = async () => { try { await post('/api/auth/sign-out'); } catch { /* already gone */ } setToken(null); setMe(null); go('/signin'); };

  const seg = path.split('/').filter(Boolean);
  const isPublic = PUBLIC.some((r) => r.test(path));
  if (me === undefined || !config) return <main className="wrap"><Loading /></main>;

  if (!me && !isPublic) {
    if (path !== '/signin' && path !== '/' && path.startsWith('/')) { try { sessionStorage.setItem('ifc_after_signin', path); } catch { /* private window */ } }
    return <><TopBar /><SignIn config={config} onSignedIn={signedIn} invite={seg[0] === 'invite' ? seg[1] : null} /></>;
  }

  let page;
  if (seg[0] === 'guardian') page = <Guardian token={seg[1]} />;
  else if (seg[0] === 'c') page = <PublicSheet token={seg[1]} />;
  else if (seg[0] === 'invite') page = <InvitePage token={seg[1]} me={me} onSignOut={signOut} />;
  else if (seg[0] === 'work' && seg[1]) page = <WorkPage id={seg[1]} />;
  else if (seg[0] === 'work') page = <WorkList />;
  else if (seg[0] === 'admin') page = <Admin me={me} onAccessChange={loadMe} />;
  else if (seg[0] === 'studio' && seg[2] === 'new') page = <Wizard studioId={seg[1]} />;
  else if (seg[0] === 'studio' && seg[2] === 'story') page = <StoryDepartment key={seg[1]} studioId={seg[1]} itemId={seg[3]} />;
  else if (seg[0] === 'studio' && seg[2] === 'list') page = <WhatYouGot key={seg[1]} studioId={seg[1]} />;
  else if (seg[0] === 'profile') page = <ProfilePage onSaved={loadMe} />;
  else if (seg[0] === 'project') page = <Project id={seg[1]} tab={seg[2] || ''} sub={seg[3]} me={me} />;
  else page = <Studios me={me} studioId={seg[0] === 'studio' ? seg[1] : null} onProfile={loadMe} />;

  return <><TopBar me={me} onSignOut={signOut} plain={isPublic && !me} />{page}</>;
}

const Who = ({ me }) => <><Avatar name={me.name} size="sm" /> <span>{me.name}</span>{me.source === 'community' && <span className="tag member">Member</span>}</>;

function TopBar({ me, onSignOut, plain }) {
  return (
    <header className="top">
      <div className="wrap">
        <a href="#/" className="brand" style={{ color: 'var(--fg)', textDecoration: 'none' }}>IFC Production<small>Indie Film Collective</small></a>
        <span className="spacer" />
        {me && !plain && <>
          <a className="btn ghost sm" href="#/work">My work</a>
          {me.role === 'super_admin' && <a className="btn ghost sm" href="#/admin">Super Admin{me.accessWaiting > 0 ? ` (${me.accessWaiting})` : ''}</a>}
          {me.hasProfile === null || me.hasProfile === undefined ? <span className="select" title={me.email}><Who me={me} /></span> : <a className="select me" href="#/profile" title="Your profile" aria-label={`Your profile, ${me.name}`}><Who me={me} /></a>}
          <button className="btn ghost sm" type="button" onClick={onSignOut}>Sign out</button>
        </>}
      </div>
    </header>
  );
}
