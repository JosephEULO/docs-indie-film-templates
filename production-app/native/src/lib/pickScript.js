// Picks a screenplay file and reads its scenes on the device, with the same reader the web version uses.
import { Platform } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { strFromU8, unzipSync } from 'fflate';
import * as SP from '../../../web/src/lib/screenplay.js';
import { parseScriptFile } from '../../../web/src/lib/scriptParse.js';
import { PREVIEW } from './api';

/** What it can read here. A PDF is read in a browser only. */
export const FORMATS = `Final Draft, Fountain, Highland, Fade In, Celtx, Word, RTF${Platform.OS === 'web' && !PREVIEW ? ', PDF' : ''} or plain text.`;

/** Resolves to a file, or null when the person changed their mind. */
export async function pickScript() {
  const r = await DocumentPicker.getDocumentAsync({ type: '*/*', multiple: false, copyToCacheDirectory: true, base64: false }); if (r.canceled || !r.assets?.length) return null;
  const a = r.assets[0]; return Platform.OS === 'web' ? a.file : { name: a.name, arrayBuffer: () => new File(a.uri).arrayBuffer() };
}
export async function readScript(file) {
  const r = await parseScriptFile(file);
  if (!r.scenes.length) throw new Error('No scenes were found in that file. Check that it has scene headings like INT. KITCHEN - NIGHT.');
  return { kind: 'script', filename: file.name, format: r.format, pageCount: r.pageCount, warnings: r.warnings, scenes: r.scenes };
}

/** A whole script for the Script Editor. Final Draft, Fountain, text and backups keep every line as it was; the others only say which scene a line is in. */
export async function readDoc(file) {
  const ext = file.name.toLowerCase().split('.').pop(); const bytes = async () => new Uint8Array(await file.arrayBuffer()); const text = (b) => strFromU8(b).replace(/^\uFEFF/, '');
  if (['fdx', 'fountain', 'spmd', 'txt', 'md', 'json'].includes(ext)) return { doc: SP.importScreenplay(file.name, text(await bytes())), note: '' };
  if (ext === 'highland') { const all = unzipSync(await bytes()); const k = Object.keys(all).find((n) => /\.(fountain|md|txt)$/i.test(n)); if (!k) throw new Error('That Highland file has no screenplay text inside.'); return { doc: SP.fromFountain(text(all[k])), note: '' }; }
  const r = await readScript(file); return { doc: SP.fromBreakdownScenes(r.scenes), note: SORTED };
}
export const SORTED = 'This draft came from somewhere that doesn\'t say which lines are dialogue, so they were sorted by their shape. Give it a read, and fix any line that landed in the wrong place.';
