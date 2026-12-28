// Chain of Title without a screen: what each state is called, what stands between the film and its delivery, and the packet to print.
import { day } from './schedule.js';

export const VIEWS = [['agreements', 'Agreements'], ['rights', 'Rights'], ['details', 'Details'], ['templates', 'Templates'], ['packet', 'Packet']];
export const LEVELS = { blocker: ['Must fix', 'bad'], warning: ['Check', 'warn'], info: ['Note', 'info'] };
const many = (n, one, more) => `${n} ${n === 1 ? one : more}`;
const list = (parts) => (parts.length < 2 ? parts.join('') : `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`);

/** Where one person's agreement stands. A memo that has gone out says so, rather than that it's ready to go. */
export function agreementState(p) {
  if (p.state === 'ready_to_send' && ['Memo sent', 'Memo agreed'].includes(p.status)) return [p.status === 'Memo sent' ? 'Memo sent' : 'Memo agreed', 'info'];
  return { clear: ['Clear', 'ok'], gaps: ['Gaps to fix', 'bad'], signing: ['Being signed', 'info'], ready_to_send: ['Memo ready to send', 'info'], not_ready: ['Memo has gaps', 'warn'] }[p.state] ?? [p.state, ''];
}
export function rightState(i, statuses) { return { clear: [statuses[i.status], 'ok'], open: [statuses[i.status], 'warn'], expired: ['Expired', 'bad'], no_copy: ['No copy linked', 'warn'] }[i.state]; }
export const nameOf = (p) => p.legalName || p.name;
export const jobOf = (p) => [p.role || (p.kind === 'actor' ? 'Cast' : 'Crew'), p.isMinor && 'under 18'].filter(Boolean).join(', ');
export const waitingFor = (p) => (p.status === 'Memo sent' ? 'Waiting for them to agree to the memo.' : p.status === 'Memo agreed' ? 'Waiting for their signature.' : p.stage === 'signing' && p.waitingOn.length ? `Waiting for ${list(p.waitingOn.map((w) => (w === 'person' ? 'their signature' : w === 'guardian' ? `their guardian${p.guardianName ? `, ${p.guardianName},` : ''} to sign` : 'a producer to countersign')))}.` : '');
/** What still needs a person's eye. Notes aren't gaps, and what's been marked as checked is settled. */
const RANK = { blocker: 0, warning: 1, info: 2 };
/** The worst first, and what's settled last. */
export const ranked = (p) => [...p.issues].sort((a, b) => (a.overridden ? 3 : RANK[a.level]) - (b.overridden ? 3 : RANK[b.level]));
export const openIssues = (p) => ranked(p).filter((i) => !i.overridden && i.level !== 'info');
export function leadLine(p) { const o = openIssues(p); return o.length ? `${o[0].text}${o.length > 1 ? ` And ${o.length - 1} more.` : ''}` : waitingFor(p) || (p.state === 'clear' ? 'Every signature is on file.' : 'Nothing to fix.'); }
/** One suggestion can be filled in while the memo isn't signed yet. */
export const canFill = (p, i) => Boolean(i.fix && !i.overridden && p.stage === 'not_signed');

export function readiness(s) {
  if (s.readyForDelivery) return `Every agreement is signed and checks out, and every outside right is in hand.${s.expiringSoon ? ` ${many(s.expiringSoon, 'right expires', 'rights expire')} within 60 days.` : ''}`;
  const parts = [!s.people && 'nobody is on the project yet', s.notSigned && many(s.notSigned, 'person hasn\'t signed', 'people haven\'t signed'), s.gaps && many(s.gaps, 'signed agreement has a gap', 'signed agreements have gaps'),
    s.openItems && many(s.openItems, 'outside right is still open', 'outside rights are still open'), s.expiringSoon && many(s.expiringSoon, 'right expires within 60 days', 'rights expire within 60 days')].filter(Boolean);
  return `${list(parts)}.`.replace(/^./, (x) => x.toUpperCase());
}
export const signedBy = (x) => `${{ person: 'Signed', guardian: 'Guardian', producer: 'Producer' }[x.signer] ?? x.signer}: ${x.signer_name}, ${day(x.signed_at)}${x.method === 'docusign' ? ', in DocuSign' : ''}`;

/** The boxes for a right or release, from what's saved, from one of the studio's templates, or empty. */
export const itemDraft = (i) => ({ category: i?.category ?? 'location', title: i?.title ?? '', party: i?.party ?? '', status: i?.status ?? 'needed', signedOn: i?.signed_on ?? '', expiresOn: i?.expires_on ?? '', terms: i?.terms ?? '', link: i?.link ?? '', note: i?.note ?? '', templateId: '' });
export const fromTemplate = (now, t) => (t ? { ...now, templateId: t.id, category: t.category, title: now.title || t.name } : { ...now, templateId: '' });

/** The packet for a distributor, a festival or an insurer. The screen draws it and the printer gets it from the same blocks. */
export function packetBlocks(d) {
  const { summary: s, documents } = d; const cut = (h) => String(h ?? '').slice(0, 12);
  return [
    { id: 'head', kind: 'head', left: { label: 'Production', lines: [[d.defaults.productionCompany || 'Not filled in yet', '']] }, mid: { title: d.project.title, foot: 'Chain of Title' },
      right: { label: `Prepared ${day(d.generatedAt)}`, facts: [['Agreements', `${s.clear} of ${s.people} clear`], ['Rights', `${s.items - s.openItems} of ${s.items} in hand`]] } },
    { id: 'state', kind: 'banner', text: s.readyForDelivery ? readiness(s) : `Not ready for delivery yet. ${readiness(s)}` },
    { id: 'people', kind: 'list', title: 'Cast and crew agreements', none: 'Nobody is on the project yet.', rows: d.people.map((p) => ({ name: nameOf(p), note: jobOf(p), state: agreementState(p)[0],
      lines: [p.document.title, ...(p.signatures.length ? p.signatures.map((x) => `${signedBy(x)}. File ${cut(x.doc_sha256)}`) : ['No signatures yet']), ...openIssues(p).map((i) => i.text), ...p.issues.filter((i) => i.overridden).map((i) => `${i.text} Checked by ${i.overridden.by || 'a producer'}: "${i.overridden.reason}"`)] })) },
    { id: 'rights', kind: 'list', title: 'Rights and releases', none: 'None listed yet.', rows: d.items.map((i) => ({ name: i.title, note: d.categories[i.category], state: rightState(i, d.statuses)[0],
      lines: [i.party && `From ${i.party}`, i.terms, [i.signed_on && `${{ received: 'Received', requested: 'Sent' }[i.status] ?? 'Signed'} ${day(i.signed_on)}`, i.expires_on && `${i.expired ? 'expired' : 'expires'} ${day(i.expires_on)}`].filter(Boolean).join(', ').replace(/^./, (x) => x.toUpperCase()), i.link || (i.status === 'not_needed' ? '' : 'No copy linked')].filter(Boolean) })) },
    { id: 'files', kind: 'list', title: 'The approved agreement files', rows: Object.values(documents).map((x) => ({ name: x.title, note: '', state: '', lines: [`SHA-256 ${x.sha256}`] })),
      foot: 'A signature\'s file number is the start of the fingerprint (SHA-256) of the exact file that was signed. This list is a record kept by the production. It isn\'t legal advice.' },
  ];
}
