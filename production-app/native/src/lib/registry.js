// What the "Protect & register" screen says: which step is next, each step's few words, and the certificate as printed paper.
import { formFor, inGroups, PLACES, REGISTRY, SAYS, DOESNT, STAMPS } from '../../../web/src/lib/registry.js';
import { many } from './calls.js';
import { day } from './schedule.js';

export const STEPS = [['read', 'Hold a table read'], ['register', 'Register the script'], ['stamp', 'Get the time stamp'], ['copyright', 'Register the US copyright']];
export const doneOnes = (d) => d.registrations.filter((r) => r.status === 'registered');
/** Whether this exact draft has its certificate. Without the lock there are no named drafts, so a newer version can always be registered. */
export const hasDraft = (d, y) => Boolean(y.draft) && doneOnes(d).some((r) => r.docId === y.id && r.draft === y.draft);
/** A finished draft that's still waiting for its certificate. */
const ready = (d) => (d.scripts ?? []).some((y) => y.draft && !y.why && !hasDraft(d, y));
/** Each step's state in a few words, and whether it's behind them. */
export function standsAt(id, d) {
  if (id === 'read') return d.reads.length ? [`${many(d.reads.length, 'read')} kept`, true] : ['When you like', false];
  if (id === 'register') { const n = doneOnes(d).length; if (n && ready(d)) return ['New draft to register', false]; return n ? [`${many(n, 'certificate')}`, true] : d.registrations.length ? ['Waiting', false] : ['Not yet', false]; }
  if (id === 'stamp') { const list = doneOnes(d); const left = list.filter((r) => r.stamp !== 'done').length; return !list.length ? ['After you register', false] : left ? [list.some((r) => r.stamp === 'sent') ? 'On its way' : 'Trying again', false] : ['Stamped', true]; }
  return [PLACES[d.copyright.status], d.copyright.status === 'registered'];
}
/** The table read can come before or after, so it never holds anything up. */
export function nextOf(d) { if (!doneOnes(d).length || ready(d)) return 'register'; return d.copyright.status === 'none' ? 'copyright' : ''; }

/** The day and the minute, in the time every clock agrees on. */
export const moment = (at) => (at ? `${day(at.slice(0, 10))}, ${at.slice(11, 16)} UTC` : '');
export const stampLine = (r) => (r.stamp === 'done' ? `In Bitcoin's public record, block ${Number(r.block).toLocaleString('en-US')}.` : STAMPS[r.stamp][0] + '.');

export function certificateBlocks(r) {
  const own = r.source === 'app';
  return [
    { id: 'head', kind: 'head', left: { label: 'Registered with', lines: [[REGISTRY, '']] }, mid: { title: r.title, label: 'Registration number', big: r.number, times: [], foot: 'Certificate of registration' }, right: { label: 'Registered', facts: [['Day', day(r.registeredAt.slice(0, 10))], ['Time', `${r.registeredAt.slice(11, 16)} UTC`]] } },
    { id: 'facts', kind: 'table', title: 'What was registered', head: ['', ''], widths: [130, 0], bold: 0, rows: [['Title', r.title], ['Written by', r.writers], r.draft && ['Draft', r.draft], ['Registered by', r.by], ['File', `${r.fileName}, ${Number(r.size).toLocaleString('en-US')} bytes`], ['Written', own ? 'In this app' : 'Outside this app']].filter(Boolean).map((cells) => ({ cells })) },
    { id: 'print', kind: 'text', title: 'The file\'s fingerprint (SHA-256)', text: inGroups(r.fingerprint) },
    { id: 'stamp', kind: 'text', title: 'The time stamp (OpenTimestamps)', text: r.stamp === 'done' ? `${stampLine(r)} The proof file and the registered file together can be checked by anyone at opentimestamps.org.` : 'On its way when this was printed. Print the certificate again once it\'s in Bitcoin\'s public record.' },
    { id: 'says', kind: 'text', title: 'What this certificate says', text: `${SAYS} Changing one letter in the file gives a different fingerprint, so keep the exact file.\n${DOESNT}` },
  ];
}
export const certificateTitle = (r) => `${r.title}, ${r.number}`;

/** Which registration a file belongs to. `print` is worked out on the person's own device. */
export function matchFor(print, d) { const r = d.registrations.find((x) => x.fingerprint === print); return r ? { found: true, text: r.status === 'registered' ? `This is the exact file registered as ${r.number} on ${day(r.registeredAt.slice(0, 10))}.` : 'This is the exact file that\'s waiting to be registered.' } : { found: false, text: 'This file isn\'t in this project\'s registry. Even one changed letter makes it a different file.' }; }
export const formOf = (c) => formFor(c.answers);
