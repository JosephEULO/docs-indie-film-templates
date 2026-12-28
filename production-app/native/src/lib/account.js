// Someone's own account without a screen: what they can report, what happens to each studio when they leave, and what Super Admins decide.
import { many } from './calls.js';
import { day } from './schedule.js';

/** The same list the server takes, the one that can't wait first. */
export const REASONS = [['child_safety', 'A child may be at risk'], ['harassment', 'Harassment or bullying'], ['hate', 'Hate'], ['violence', 'Threats or violence'], ['sexual', 'Sexual content'],
  ['private_info', 'Someone\'s private details'], ['stolen_work', 'Work used without permission'], ['spam', 'Spam'], ['other', 'Something else']];
export const reasonOf = (r) => REASONS.find(([k]) => k === r)?.[1] ?? 'Something else';
const KIND = { comment: 'A comment', person: 'A person', studio: 'A studio', project: 'A project', story: 'An idea or script' };
export const kindOf = (k) => KIND[k] ?? 'Something';
/** What a Super Admin can say they did. Only a comment is taken away by the app itself; anything else is removed where it lives. */
export const outcomes = (kind) => [['removed', kind === 'comment' ? 'Take the comment away' : kind === 'person' ? 'I took them off' : 'I removed it'], ['warned', 'I warned them'], ['nothing_wrong', 'Nothing is wrong']];
/** Who and what, in one line: the words a report opens with. */
export const aboutWhat = (x) => { const who = x.about?.name; return x.kind === 'person' ? who ?? 'A person' : `${kindOf(x.kind)}${who ? `${x.kind === 'comment' ? ' by' : ' started by'} ${who}` : ''}`; };
export const DID = { removed: 'Taken away', warned: 'They were warned', nothing_wrong: 'Nothing was wrong' };

/** An instant from the server as the day it is here. */
export function dayOf(iso) { const d = new Date(iso); return Number.isNaN(d.getTime()) ? '' : day(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`); }
export const left = (n) => (n > 1 ? `${n} days left` : n === 1 ? '1 day left' : 'due now');
export const heldFor = (days) => (days ? `for ${many(days, 'day')}` : 'until the next daily clean-up');

/** What happens to one studio they own. `they` is how the person is spoken of: to themselves, or by name to a Super Admin. */
export function studioFate(s) {
  if (s.outcome === 'deleted') return 'Nobody else uses it, so it\'s erased with everything in it.';
  if (s.outcome === 'kept') return 'Other people signed or joined there, so it stays without an owner. Super Admins look after it.';
  return `It goes to ${s.to?.name ?? 'a teammate'}.`;
}
const ROLE = { owner: 'owner', producer: 'producer', editor: 'editor', viewer: 'viewer' };
export const takers = (s) => s.team.map((m) => [m.id, `${m.name}, ${ROLE[m.role] ?? 'teammate'}`]);
/** Only what they picked themselves is sent; the server has its own choice for the rest. */
export const picksOf = (studios, picks) => Object.fromEntries(studios.filter((s) => s.outcome === 'handover' && picks[s.id]).map((s) => [s.id, picks[s.id]]));

/** Terms are published under their date, with two web addresses. Says what's missing, or nothing. */
export function termsTrouble({ version, termsUrl, privacyUrl }) {
  if (!version) return 'Pick the date on the terms.';
  const bad = (u) => !/^https:\/\/[^\s"'<>]{4,300}$/.test(u ?? '');
  return bad(termsUrl) ? 'Add the full address of the terms, starting with https://' : bad(privacyUrl) ? 'Add the full address of the privacy policy, starting with https://' : '';
}
/** Someone has to answer the terms: there are some, and they haven't said yes to this version. */
export const mustAccept = (t) => Boolean(t && !t.acceptedAt);
