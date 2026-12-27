// Picks pictures from the phone or tablet and makes them small before they're sent: one copy for the wall, one to look at up close, and
// the colors in it. A picture is drawn again from scratch here, so nothing hidden in the original, like where it was taken, goes with it.
import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { decode } from 'jpeg-js';
import { paletteOf } from '../../../web/src/lib/visionBook.js';
import { fit, SIZES } from './pictureSize';

/** Resolves to what was picked, or an empty list when the person changed their mind. */
export async function pickPictures(most) {
  const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: most > 1, selectionLimit: most, quality: 1 });
  return r.canceled ? [] : r.assets.slice(0, most).map((a) => ({ uri: a.uri, w: a.width, h: a.height }));
}
export async function shrink(file) {
  const at = async (side, compress) => { const { w, h } = fit(file.w, file.h, side); const img = await ImageManipulator.manipulate(file.uri).resize({ width: w, height: h }).renderAsync(); return img.saveAsync({ format: SaveFormat.JPEG, compress, base64: true }); };
  const [large, small, dot] = [await at(SIZES.large, 0.78), await at(SIZES.small, 0.7), await at(SIZES.dot, 0.9)];
  const raw = atob(dot.base64); const bytes = Uint8Array.from(raw, (x) => x.charCodeAt(0));
  return { large: large.base64, small: small.base64, w: large.width, h: large.height, colors: paletteOf(decode(bytes, { useTArray: true }).data) };
}
