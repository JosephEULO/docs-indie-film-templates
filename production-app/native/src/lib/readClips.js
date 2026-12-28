// Reading a card needs a computer with the drive plugged in, so on a phone or tablet the footage screen shows what's been read and says
// where to add more. The browser's part is in readClips.web.js.
export const CAN_READ = false;
export async function pickFiles() { return []; }
export async function readClip() { return null; }
export async function lookAt() { return []; }
