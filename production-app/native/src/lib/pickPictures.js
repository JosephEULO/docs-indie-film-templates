// Picks pictures from the phone or tablet and makes them small before they're sent: one copy for the wall, one to look at up close, and
// the colors in it. A picture is drawn again from scratch here, so nothing hidden in the original, like where it was taken, goes with it.
import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { decode } from 'jpeg-js';
import { paletteOf } from '../../../web/src/lib/visionBook.js';
import { fit, MOST, SIZES, within } from './pictureSize';

/** Resolves to what was picked, or an empty list when the person changed their mind. */
export async function pickPictures(most) {
  const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: most > 1, selectionLimit: most, quality: 1 });
  return r.canceled ? [] : r.assets.slice(0, most).map((a) => ({ uri: a.uri, w: a.width, h: a.height }));
}
export async function shrink(file) {
  const draw = async (side) => { const { w, h } = fit(file.w, file.h, side); return ImageManipulator.manipulate(file.uri).resize({ width: w, height: h }).renderAsync(); };
  const jpeg = async (img, compress) => (await img.saveAsync({ format: SaveFormat.JPEG, compress, base64: true })).base64;
  const [big, wee, dot] = [await draw(SIZES.large), await draw(SIZES.small), await draw(SIZES.dot)];
  const raw = atob(await jpeg(dot, 0.9)); const bytes = Uint8Array.from(raw, (x) => x.charCodeAt(0));
  return { large: await within(MOST.large, (q) => jpeg(big, q)), small: await within(MOST.small, (q) => jpeg(wee, q)), w: big.width, h: big.height, colors: paletteOf(decode(bytes, { useTArray: true }).data) };
}
