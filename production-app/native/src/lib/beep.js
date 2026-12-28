// The sound of the slate: one short tone an editor can line up with the flash. It plays even when an iPhone or iPad is on silent.
import { createAudioPlayer, setAudioModeAsync } from 'expo-audio';

let player = null;
export function readyBeep() { if (player) return; setAudioModeAsync({ playsInSilentMode: true }).catch(() => {}); player = createAudioPlayer(require('../../assets/beep.wav')); player.volume = 1; }
export function beep() { try { readyBeep(); player.seekTo(0); player.play(); } catch { /* the flash is still there */ } }
export function endBeep() { try { player?.remove(); } catch { /* already gone */ } player = null; }
