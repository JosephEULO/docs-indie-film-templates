// Distribution as it's worked on. The checklist and the offers save by themselves, only the parts that changed, like the vision book. The
// offers are kept apart, because only producers open them. The rules are in web/src/lib/distribution.js.
import * as D from '../../../web/src/lib/distribution.js';
import { pickScript } from './pickScript';
import { makeShared } from './plan.js';

const SHEET = { part: 'sheet', clean: D.cleanSheet, changes: D.changesIn, merge: D.mergeSheet }; const DEALS = { part: 'deals', clean: D.cleanOffers, changes: D.offerChanges, merge: D.mergeOffers };
export function makeDistribution(projectId, { get, put, ...timers }) { const at = `/api/projects/${projectId}/distribution`; return makeShared(SHEET, { load: () => get(at), send: (b) => put(at, b), ...timers }); }
export function makeOffers(projectId, { get, put, ...timers }) { const at = `/api/projects/${projectId}/distribution/offers`; return makeShared(DEALS, { load: () => get(at), send: (b) => put(at, b), ...timers }); }

/** Reads a captions file here on the device. Nothing in it is sent anywhere or kept. */
export async function readCaptions() {
  const file = await pickScript(); if (!file) return null; const got = D.readSrt(new TextDecoder().decode(new Uint8Array(await file.arrayBuffer())));
  if (!got) throw new Error('No captions were found in that file. Pick the .srt file DaVinci saved.'); return { name: file.name, ...got };
}
