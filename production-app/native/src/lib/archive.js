// The archive copy without a screen: packing the papers of one copy into a ZIP. The film is opened on its own, because it's far too big.
import { aboutText } from '../../../web/src/lib/archive.js';
import { exportDoc } from '../../../web/src/lib/screenplay.js';
import { scriptPdf } from '../../../web/src/lib/scriptPdf.js';
import { strToU8 } from 'fflate';
import { fromBase64, pack, safeName } from './binder.js';

export const copyName = (c) => `${safeName(c.title, 'Film')} - archive copy`;
export function packCopy({ copy, script, poster }, now) {
  const at = safeName(copy.title, 'Film'); const folders = [];
  if (script) { const text = (id, ext) => ({ path: `${at}.${ext}`, data: strToU8(exportDoc(id, script, { title: copy.title }).data) }); folders.push({ name: 'Script', files: [{ path: `${at}.pdf`, data: scriptPdf(script, { title: copy.title }).bytes }, text('fdx', 'fdx'), text('fountain', 'fountain')] }); }
  if (poster) folders.push({ name: 'Poster', files: [{ path: `${at}, poster.jpg`, data: fromBase64(poster.split(',')[1]) }] });
  return pack({ name: copyName(copy), start: { path: 'About this film.txt', data: strToU8(aboutText(copy)) }, folders }, now);
}
