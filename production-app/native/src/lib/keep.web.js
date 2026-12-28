// The same as keep.js, in a browser's own storage.
const AT = 'ifc_kept:';
export async function readKept(k) { try { return JSON.parse(window.localStorage.getItem(AT + k)); } catch { return null; } }
export async function writeKept(k, v) { try { if (v === null) window.localStorage.removeItem(AT + k); else window.localStorage.setItem(AT + k, JSON.stringify(v)); return true; } catch { return false; } }
/** On signing out. Takes that never got sent stay, because nothing else has them. */
export async function clearKept() { try { for (const k of Object.keys(window.localStorage)) if (k.startsWith(AT) && !k.startsWith(`${AT}takes:`)) window.localStorage.removeItem(k); } catch { /* nothing kept */ } }
