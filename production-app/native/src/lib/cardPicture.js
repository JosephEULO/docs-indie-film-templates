// The picture somebody posts, as a file: on a phone or an iPad, the drawing on the screen makes it itself.
import { saveFile } from './saveFile';
import { fromBase64 } from './binder.js';

export async function savePicture(card, uri, drawing, name) {
  const data = await new Promise((done, bad) => { const t = setTimeout(() => bad(new Error('The picture couldn\'t be made. Try once more.')), 8000); drawing.toDataURL((b) => { clearTimeout(t); done(b); }, { width: card.w, height: card.h }); });
  return saveFile(`${name}.png`, fromBase64(data.replace(/\s/g, '')), 'image/png');
}
