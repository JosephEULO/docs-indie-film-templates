// Who is signed in, and what the server says about sign-in.
import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { askForTerms, get, post, useTokenFor as holdToken } from './api';
import { clearKept } from './keep';
import { readToken, writeToken } from './store';

const Session = createContext(null);
export const useSession = () => useContext(Session);
export function SessionProvider({ children }) {
  const [me, setMe] = useState(undefined); const [config, setConfig] = useState(null); const [offline, setOffline] = useState(null);
  const [terms, setTerms] = useState(null); const [later, setLater] = useState(false);
  // Nothing to accept, an older server or no answer all mean the same here: don't ask.
  const loadTerms = useCallback(async () => { try { setTerms((await get('/api/me/terms')).terms ?? null); } catch { setTerms(null); } }, []);
  const load = useCallback(async () => {
    setOffline(null);
    const t = await readToken(); holdToken(t, () => { clearKept(); setMe(null); });
    get('/api/config').then(setConfig, () => setConfig({}));
    if (!t) { setMe(null); return; }
    // Only the server saying "not signed in" signs someone out. No signal on set shouldn't.
    try { setMe((await get('/api/me')).user); } catch (e) { if (e.status === 401) setMe(null); else setOffline(e); }
  }, []);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { askForTerms(() => { setLater(false); loadTerms(); }); }, [loadTerms]);
  useEffect(() => { setLater(false); if (me?.id) loadTerms(); else setTerms(null); }, [me?.id, loadTerms]);
  const signIn = async (t) => { await writeToken(t); holdToken(t); setMe((await get('/api/me')).user); };
  const signOut = async () => { try { await post('/api/auth/sign-out'); } catch { /* already gone */ } await writeToken(null); await clearKept(); holdToken(null); setMe(null); };
  return <Session.Provider value={{ me, config, offline, reload: load, signIn, signOut, terms, loadTerms, later, putOff: () => setLater(true), askTerms: () => setLater(false) }}>{children}</Session.Provider>;
}
