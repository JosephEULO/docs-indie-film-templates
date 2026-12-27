import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Keyboard, Platform, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { pickLayout } from './layout';

/** Loads something and keeps the last answer on screen while it loads again. */
export function useLoad(fn, deps) {
  const [s, set] = useState({ loading: true, data: null, error: null }); const run = useRef(0);
  const load = useCallback(async () => {
    const mine = ++run.current; set((x) => ({ ...x, loading: true, error: null }));
    try { const data = await fn(); if (mine === run.current) set({ loading: false, data, error: null }); }
    catch (error) { if (mine === run.current) set((x) => ({ ...x, loading: false, error })); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  useEffect(() => { load(); return () => { run.current += 1; }; }, [load]);
  return { ...s, reload: load };
}
export function useAction() {
  const [busy, setBusy] = useState(false); const [error, setError] = useState(null);
  const run = async (fn) => { setBusy(true); setError(null); try { return await fn(); } catch (e) { setError(e); } finally { setBusy(false); } };
  return { busy, error, run };
}
/** The layout for the window as it is now. It changes when a phone is unfolded, turned, or put beside another app. */
export function useLayout() {
  const w = useWindowDimensions(); const insets = useSafeAreaInsets();
  const width = w.width - insets.left - insets.right; const height = w.height - insets.top - insets.bottom;
  return { layout: pickLayout({ width, height }), width, height, insets };
}
/** What a draft (lib/draft.js) holds right now. */
export const useDraft = (d) => useSyncExternalStore(d.on, d.get, d.get);
/** A phone's own keyboard is up, so anything that isn't being typed in can step aside. */
export function useKeyboardUp() {
  const [up, setUp] = useState(false);
  useEffect(() => { if (Platform.OS === 'web') return undefined; const a = Keyboard.addListener('keyboardDidShow', () => setUp(true)); const b = Keyboard.addListener('keyboardDidHide', () => setUp(false)); return () => { a.remove(); b.remove(); }; }, []);
  return up;
}
