// Who is signed in, and what the server says about sign-in.
import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { get, post, useTokenFor as holdToken } from './api';
import { readToken, writeToken } from './store';

const Session = createContext(null);
export const useSession = () => useContext(Session);
export function SessionProvider({ children }) {
  const [me, setMe] = useState(undefined); const [config, setConfig] = useState(null); const [offline, setOffline] = useState(null);
  const load = useCallback(async () => {
    setOffline(null);
    const t = await readToken(); holdToken(t, () => setMe(null));
    get('/api/config').then(setConfig, () => setConfig({}));
    if (!t) { setMe(null); return; }
    // Only the server saying "not signed in" signs someone out. No signal on set shouldn't.
    try { setMe((await get('/api/me')).user); } catch (e) { if (e.status === 401) setMe(null); else setOffline(e); }
  }, []);
  useEffect(() => { load(); }, [load]);
  const signIn = async (t) => { await writeToken(t); holdToken(t); setMe((await get('/api/me')).user); };
  const signOut = async () => { try { await post('/api/auth/sign-out'); } catch { /* already gone */ } await writeToken(null); holdToken(null); setMe(null); };
  return <Session.Provider value={{ me, config, offline, reload: load, signIn, signOut }}>{children}</Session.Provider>;
}
