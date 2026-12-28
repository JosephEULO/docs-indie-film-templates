// The picture somebody posts, as a file: in a browser it's drawn again on a canvas, so it has the app's own lettering at full size.
import { saveFile } from './saveFile';
import { f } from '../theme';

const load = (uri) => new Promise((done, bad) => { const i = new window.Image(); i.onload = () => done(i); i.onerror = () => bad(new Error('That picture didn\'t load. Pick another one.')); i.src = uri; });
export async function savePicture(card, uri, _drawing, name) {
  const pic = uri ? await load(uri) : null; const el = document.createElement('canvas'); el.width = card.w; el.height = card.h; const g = el.getContext('2d'); await document.fonts?.ready;
  for (const o of card.ops) {
    if (o.box) { g.fillStyle = o.fill; g.fillRect(...o.box); } else if (o.image) { if (pic) g.drawImage(pic, ...o.image); } else if (o.fade) { const v = g.createLinearGradient(0, o.fade[1], 0, o.fade[1] + o.fade[3]); v.addColorStop(0, `${o.color}00`); v.addColorStop(1, o.color); g.fillStyle = v; g.fillRect(...o.fade); } else if (o.path) { g.fillStyle = o.fill; g.fill(new window.Path2D(o.path)); } else { g.fillStyle = o.fill; g.textAlign = o.anchor === 'middle' ? 'center' : 'left'; g.font = `${o.size}px ${o.bold ? f.display : f.mid}`; g.fillText(o.text, o.x, o.y); }
  }
  const blob = await new Promise((done) => el.toBlob(done, 'image/jpeg', 0.93)); return saveFile(`${name}.jpg`, new Uint8Array(await blob.arrayBuffer()), 'image/jpeg');
}
