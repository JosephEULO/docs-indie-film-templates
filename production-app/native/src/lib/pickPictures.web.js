// In a browser: a file window, or files dropped on the wall. See pickPictures.js for what happens to them.
import { paletteOf } from '../../../web/src/lib/visionBook.js';
import { fit, MOST, SIZES, within } from './pictureSize';

export function pickPictures(most) {
  return new Promise((done) => {
    const box = document.createElement('input'); box.type = 'file'; box.accept = 'image/*'; box.multiple = most > 1; box.style.display = 'none';
    const end = (list) => { box.remove(); done(list); }; box.onchange = () => end([...box.files].slice(0, most)); box.oncancel = () => end([]); document.body.appendChild(box); box.click();
  });
}
export async function shrink(file) {
  let img; try { img = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { throw new Error(`${file.name || 'That file'} couldn't be opened here. Save it as a JPEG or PNG and try again.`); }
  const draw = (side) => { const { w, h } = fit(img.width, img.height, side); const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d', { willReadFrequently: true }); x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.imageSmoothingQuality = 'high'; x.drawImage(img, 0, 0, w, h); return { c, x, w, h }; };
  const jpeg = (d, q) => d.c.toDataURL('image/jpeg', q).split(',')[1]; const large = draw(SIZES.large); const small = draw(SIZES.small); const dot = draw(SIZES.dot);
  const out = { large: await within(MOST.large, (q) => jpeg(large, q)), small: await within(MOST.small, (q) => jpeg(small, q)), w: large.w, h: large.h, colors: paletteOf(dot.x.getImageData(0, 0, dot.w, dot.h).data) }; img.close(); return out;
}
