// Chain of Title checks: pure functions, no database. They read a person's filled-in deal memo fields and the
// signatures on file and say what's missing or doesn't line up, with a suggested fix where one can be filled in
// from the project's shared details. They only ever touch the filled-in fields: the agreements themselves are the
// Collective's PDFs, word for word, and nothing here changes their wording.
import { parseJson } from './lib.js';
import { actorStandard, deliverySetting, SIGNED_STATUSES } from './delivery.js';

/** Details entered once per project and reused on every deal memo. */
export const DEFAULT_FIELDS = [
  ['productionCompany', 'Production company'], ['producerName', 'Producer name'], ['ipOwner', 'Who owns the work (work-for-hire)'],
  ['jurisdictionState', 'Governing law: state'], ['jurisdictionCounty', 'Governing law: county'], ['locations', 'Location(s)'],
  ['arbitrationRules', 'Arbitration rules (crew)'], ['terminationDays', 'Notice days to end the agreement (crew)'],
];

export const ITEM_CATEGORIES = {
  script: 'Script and story rights', underlying: 'Underlying rights (book, article, life story)', music: 'Music (sync and master)',
  composer: 'Composer agreement', location: 'Location release', appearance: 'Appearance release', artwork: 'Artwork, logos and props clearance',
  archival: 'Archival footage and stills', insurance: 'Insurance (E&O, general liability)', other: 'Other',
};
export const ITEM_STATUSES = { needed: 'Needed', requested: 'Requested', received: 'Received', signed: 'Signed', not_needed: 'Not needed' };

const COMP_AMOUNTS = { ownership_equity: ['equityPct', 'the equity percentage'], deferred: ['deferredAmount', 'the deferred amount'],
  profit: ['profitPct', 'the profit share percentage'], work_exchange: ['workExchange', 'what the work exchange is'] };
const PRE_SIGN = ['Invited', 'Profile complete', 'Memo sent', 'Memo agreed'];
const blank = (v) => v === undefined || v === null || String(v).trim() === '';
const TRIGGER_WORDS = { picture_lock: 'picture lock', festival: 'the first festival screening', release: 'the public release',
  festival_or_release: 'the first festival screening or public release, whichever comes first', scene_cut: 'their scenes are cut' };

/** What the actor's work copy line would say, from their delivery setting. */
export function workCopyLine(person, project) {
  const s = deliverySetting(person, project);
  if (s.fullTrigger === 'fixed_date') return s.fixedDate ? `by ${s.fixedDate}` : '';
  return `${s.fullDays} days after ${TRIGGER_WORDS[s.fullTrigger] || 'release'}`;
}

/**
 * Every issue for one person. Each issue: { key, level: 'blocker' | 'warning' | 'info', text, overridable, fix? }.
 * A blocker stops the deal memo going out (unless the producer overrides it with a reason, where that's allowed).
 */
export function checkPerson({ person, project, defaults = {}, signatures = [], document: doc, overrides = [] }) {
  const deal = parseJson(person.deal, {});
  const profile = parseJson(person.profile, {});
  const kind = person.kind;
  const issues = [];
  const add = (key, level, text, extra = {}) => issues.push({ key, level, text, overridable: level !== 'blocker' || extra.overridable !== false, ...extra });
  const need = (field, label, level = 'blocker', fallback, source = 'their delivery setting') => {
    if (!blank(deal[field])) return;
    const value = fallback ?? defaults[field];
    add(`missing:${field}`, level, `${label} is empty on the deal memo.`, blank(value) ? {} : { fix: { field, value, source: fallback ? source : 'the project\'s shared details' } });
  };

  // Filled-in fields (pre-send check).
  const comp = Array.isArray(deal.compensation) ? deal.compensation : [];
  if (!comp.length) add('missing:compensation', 'blocker', 'No compensation is ticked on the deal memo.', { overridable: false });
  for (const c of comp) {
    const a = COMP_AMOUNTS[c];
    if (a && blank(deal[a[0]])) add(`missing:${a[0]}`, 'blocker', `${c.replace(/_/g, ' ')} is ticked but ${a[1]} is empty.`);
  }
  need('productionCompany', 'Production company');
  need('producerName', 'Producer name');
  need('ipOwner', 'Who owns the work');
  need('jurisdictionState', 'Governing law (state)');
  need('jurisdictionCounty', 'Governing law (county)', 'warning');
  if (kind === 'actor') {
    if (doc.version >= '2026-12-23') {
      const std = actorStandard(project); const from = 'the project\'s standard';
      need('workCopyDays', 'Days after the shoot ends to send their footage and scenes', 'blocker', std.workCopyDays, from);
      need('deliverBy', 'How the work copy is delivered', 'warning');
      need('fileQuality', 'The video quality of the work copy', 'warning');
      need('linkOpenDays', 'How long the download link stays open', 'warning', std.linkOpenDays, from);
      need('finalFilmDays', 'Days after release to send the final film', 'warning', std.finalFilmDays, from);
    } else if (blank(deal.workCopyTimeframe) && blank(deal.workCopyDate)) {
      const line = workCopyLine(person, project);
      add('missing:workCopyTimeframe', 'blocker', 'The work copy timeframe is empty, so the actor has no delivery promise on paper.',
        line ? { fix: { field: 'workCopyTimeframe', value: line, source: 'their delivery setting' } } : {});
    }
    if (person.union_status !== 'SAG-AFTRA' && comp.includes('day_rate')) {
      add('nonunion-day-rate', 'warning', 'Day rate is ticked for a non-union actor. The memo prints the SAG-AFTRA minimum day rate, so confirm with them what the day rate actually is.');
    }
  } else {
    if (!(Array.isArray(deal.roles) && deal.roles.length)) add('missing:roles', 'blocker', 'No role is ticked on the crew deal memo.');
    if (blank(deal.scopeOfWork)) add('missing:scopeOfWork', 'blocker', 'The scope of work is empty.');
    if (blank(deal.laborValue)) add('missing:laborValue', 'warning', 'The labor value is empty, so their total contribution and investment payout show as $0.');
    need('terminationDays', 'Notice days to end the agreement', 'warning');
    need('arbitrationRules', 'Arbitration rules', 'warning');
    if (blank(deal.creditAs)) add('missing:creditAs', 'info', 'No credit line is filled in ("Credit as"). Their role will be used.');
  }
  if (person.is_minor === 1 && (blank(person.guardian_name) || blank(person.guardian_email))) {
    add('minor-guardian', 'blocker', 'They\'re under 18 but no parent or guardian is on file. A guardian has to sign with them.', { overridable: false });
  }
  if (person.is_minor === 1 && kind === 'crew') {
    add('crew-minor-line', 'info', `The ${doc.name} has no guardian signature line. The app records the guardian's signature next to it; the crew addendum is waiting on lawyer review.`);
  }
  if (blank(profile.legalName) && !PRE_SIGN.slice(0, 1).includes(person.status)) add('missing:legalName', 'warning', 'Their legal name isn\'t on their profile, so the agreement will show the name they were invited with.');

  // Signatures (once they've signed).
  const bySigner = (s) => signatures.filter((x) => x.signer === s);
  const needSigners = ['person', ...(person.is_minor === 1 ? ['guardian'] : []), 'producer'];
  const stage = SIGNED_STATUSES.includes(person.status) ? 'signed' : PRE_SIGN.includes(person.status) ? 'not_signed' : 'signing';
  if (stage !== 'not_signed') {
    for (const s of needSigners) {
      const got = bySigner(s);
      if (!got.length && stage === 'signed') add(`signature:${s}`, 'blocker', `The ${s === 'person' ? (kind === 'actor' ? 'actor' : 'crew member') : s}'s signature is missing, but they show as signed.`, { overridable: false });
      for (const g of got) {
        if (g.document !== doc.key) add(`wrong-doc:${s}`, 'blocker', `The ${s} signed the ${g.document.replace(/_/g, ' ')} instead of the ${doc.title}.`, { overridable: false });
        else if (g.doc_sha256 !== doc.sha256) add(`doc-changed:${s}`, 'blocker', `The ${s} signed a different version of the agreement file than the one on file now.`, { overridable: false });
      }
    }
    const ps = bySigner('person')[0];
    const legal = profile.legalName || person.name;
    if (ps && ps.signer_name.toLowerCase() !== legal.toLowerCase()) add('name-mismatch', 'warning', `They signed as "${ps.signer_name}" but their legal name is "${legal}".`);
    const prod = bySigner('producer')[0];
    if (prod && !blank(deal.producerName) && prod.signer_name.toLowerCase() !== String(deal.producerName).toLowerCase()) {
      add('producer-mismatch', 'warning', `The memo names ${deal.producerName} as producer, but ${prod.signer_name} countersigned.`);
    }
  }
  const dates = parseJson(project.dates, {});
  if (kind === 'actor' && deal.workCopyDate && dates.shootEnd && deal.workCopyDate < dates.shootEnd) {
    add('workcopy-before-wrap', 'warning', `The work copy date (${deal.workCopyDate}) is before the last shoot day (${dates.shootEnd}).`);
  }

  const over = new Map(overrides.map((o) => [o.check_key, o]));
  for (const i of issues) { const o = over.get(i.key); if (o && i.overridable) i.overridden = { by: o.by_name || '', reason: o.reason, at: o.at }; }
  const open = issues.filter((i) => !i.overridden);
  const blockers = open.filter((i) => i.level === 'blocker').length;
  const warnings = open.filter((i) => i.level === 'warning').length;
  let state;
  if (stage === 'signed') state = blockers ? 'gaps' : 'clear';
  else if (stage === 'signing') state = blockers ? 'gaps' : 'signing';
  else state = blockers ? 'not_ready' : 'ready_to_send';
  const waitingOn = stage === 'signed' ? [] : needSigners.filter((s) => !bySigner(s).length);
  return { issues, blockers, warnings, state, stage, waitingOn, document: { key: doc.key, title: doc.title, sha256: doc.sha256, version: doc.version } };
}

/** An outside rights item (music, location...). Expired or expiring within 60 days is flagged. */
export function checkItem(item, today) {
  const done = ['signed', 'received', 'not_needed'].includes(item.status);
  const expired = Boolean(item.expires_on && item.expires_on < today && item.status !== 'not_needed');
  const soon = !expired && item.expires_on && item.status !== 'not_needed' && (Date.parse(item.expires_on) - Date.parse(today)) / 86400e3 <= 60;
  const missingDoc = ['signed', 'received'].includes(item.status) && !item.link;
  const state = expired ? 'expired' : !done ? 'open' : missingDoc ? 'no_copy' : 'clear';
  return { state, expired, expiringSoon: Boolean(soon), missingDoc };
}
