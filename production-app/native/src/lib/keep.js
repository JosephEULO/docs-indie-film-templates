// Things kept on the device so they're there with no signal: the last copy of a few answers, and takes that haven't been sent yet. On a
// phone or an iPad each one is a small file in the app's own folder.
import { Directory, File, Paths } from 'expo-file-system';

const room = () => { const d = new Directory(Paths.document, 'kept'); d.create({ intermediates: true, idempotent: true }); return d; };
const fileFor = (k) => new File(room(), `${k.replace(/[^a-z0-9]+/gi, '_').slice(0, 180)}.json`);
export async function readKept(k) { try { const f = fileFor(k); return f.exists ? JSON.parse(await f.text()) : null; } catch { return null; } }
export async function writeKept(k, v) { try { const f = fileFor(k); if (v === null) { if (f.exists) f.delete(); } else { f.create({ overwrite: true }); await f.write(JSON.stringify(v)); } return true; } catch { return false; } }
/** On signing out. Takes that never got sent stay, because nothing else has them. */
export async function clearKept() { try { for (const f of room().list()) if (!f.name.startsWith('takes_')) f.delete(); } catch { /* nothing kept */ } }
