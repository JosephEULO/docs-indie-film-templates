// Picks a screenplay file and reads its scenes on the device, with the same reader the web version uses.
import { Platform } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { parseScriptFile } from '../../../web/src/lib/scriptParse.js';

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
