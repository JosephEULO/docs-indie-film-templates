// Shared bits: avatars (squares with rounded corners), pills, switches, toasts, time helpers.
import { createContext, useContext, useState, useCallback, useEffect } from 'react';

const AVC = ['#FCC11A', '#e9a93c', '#d8c38a', '#c9b37a', '#f2d675', '#e0b45a', '#bfa66a', '#efc24e'];
const color = (name) => { let h = 0; for (const c of String(name)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return AVC[h % AVC.length]; };
const initials = (n) => String(n || '?').split(/\s+/).filter(Boolean).map((w) => w[0]).slice(0, 2).join('').toUpperCase();

export function Avatar({ name, size = '' }) {
  return <span className={`av ${size}`} style={{ background: color(name) }} aria-hidden="true">{initials(name)}</span>;
}

export function Pill({ tone = '', children }) { return <span className={`pill ${tone}`}>{children}</span>; }

export function Toggle({ on, onChange, label, disabled }) {
  return <button type="button" className="toggle" role="switch" aria-checked={Boolean(on)} aria-label={label} disabled={disabled} onClick={() => onChange(!on)} />;
}

const ToastCtx = createContext(() => {});
export function ToastProvider({ children }) {
  const [msg, setMsg] = useState(null);
  const show = useCallback((m) => { setMsg(m); }, []);
  useEffect(() => { if (!msg) return; const t = setTimeout(() => setMsg(null), 3200); return () => clearTimeout(t); }, [msg]);
  return <ToastCtx.Provider value={show}>{children}{msg && <div className="toast" role="status">{msg}</div>}</ToastCtx.Provider>;
}
export const useToast = () => useContext(ToastCtx);

export function ErrorNote({ error }) {
  if (!error) return null;
  return <p className="note" role="alert" style={{ borderColor: 'var(--bad)', color: 'var(--fg)' }}>{error.message || String(error)}</p>;
}

export function Loading() { return <p className="muted" style={{ padding: '24px 0' }}>Loading…</p>; }

/** Minutes after midnight (can pass 24:00 for after-midnight wraps) to "4:30 PM". */
export function fmtTime(m) {
  m = ((Math.round(m) % 1440) + 1440) % 1440;
  let h = Math.floor(m / 60); const mi = m % 60; const ap = h >= 12 ? 'PM' : 'AM'; h = h % 12 || 12;
  return `${h}:${String(mi).padStart(2, '0')} ${ap}`;
}
export const toInput = (m) => { m = ((m % 1440) + 1440) % 1440; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
export function fromInput(v, ref) { const [h, mi] = v.split(':').map(Number); let m = h * 60 + mi; if (ref != null && m < 12 * 60 && ref >= 12 * 60) m += 1440; return m; }
export const eighthsLabel = (e) => { const p = Math.floor(e / 8), r = e % 8; return p && r ? `${p} ${r}/8` : p ? `${p}` : `${r}/8`; };
/** One line for a delivery item: delivered, due, expected (until the shoot wraps), or what its clock waits for. */
export function deliveryText(i) {
  if (i.deliveredAt) return `Delivered ${fmtDate(i.deliveredAt.slice(0, 10))}${i.receivedAt ? ', received' : ''}`;
  if (!i.due) return `Clock starts at ${i.triggerLabel}`;
  if (i.late) return `Due ${fmtDate(i.firmDue)} (late)`;
  if (i.expected) return `Expected by ${fmtDate(i.due)}`;
  return `Due by ${fmtDate(i.due)}${i.daysLeft === 0 ? ' (today)' : ` (${i.daysLeft} ${i.daysLeft === 1 ? 'day' : 'days'})`}`;
}
export const fmtDate = (ymd) => (ymd ? new Date(ymd + (ymd.length === 10 ? 'T12:00:00Z' : '')).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '');

/** Runs an async action, shows its error, and tells the caller it's busy. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const run = useCallback(async (fn) => {
    setBusy(true); setError(null);
    try { return await fn(); } catch (e) { setError(e); return undefined; } finally { setBusy(false); }
  }, []);
  return { busy, error, run, setError };
}

/** Loads data from the API and reloads on demand. */
export function useLoad(fn, deps) {
  const [state, setState] = useState({ data: null, error: null, loading: true });
  const load = useCallback(async () => {
    try { const data = await fn(); setState({ data, error: null, loading: false }); } catch (error) { setState((s) => ({ ...s, error, loading: false })); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  useEffect(() => { load(); }, [load]);
  return { ...state, reload: load };
}
