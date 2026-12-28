// What the activity log says, in plain words. The server writes short names for what was done; every one of them has its sentence here,
// so a new one has to be added here too (test/activity.test.mjs reads the server's code and checks).
const MONTH = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const day = (d) => (/^\d{4}-\d{2}-\d{2}/.test(d ?? '') ? `${MONTH[Number(d.slice(5, 7)) - 1]} ${Number(d.slice(8, 10))}` : '');
const dayYear = (d) => `${day(d)}, ${d.slice(0, 4)}`;
const many = (n, one, more = `${one}s`) => `${n} ${n === 1 ? one : more}`; const own = (d, r) => d.person && d.person === r.actor_name;
const called = (s) => (s ? `, ${s}` : ''); const on = (d) => (day(d) ? ` for ${day(d)}` : ''); const why = (s) => (s ? `. Why: ${s}` : '');
const list = (names) => (names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0]);
const EVENT = { scene_cut: 'the scenes are cut', picture_lock: 'the picture is locked', festival: 'the first festival screening', release: 'the public release', not_releasing: 'the film isn\'t being released', wrap: 'the wrap' };
const FIELD = { title: 'the title', status: 'where the film stands', type: 'what kind of film it is', dates: 'the film\'s key dates', settings: 'the delivery settings' };
const THING = { person: 'person', place: 'place', gear: 'gear' }; const ROLE = { owner: 'an owner', producer: 'a producer', editor: 'an editor', viewer: 'a viewer' };
const self = (d, r, mine, theirs) => (own(d, r) ? mine : theirs(d.person || 'someone'));

// Each line follows the name of whoever did it: "Ava Chen" + "signed their agreement".
const SAY = {
  studio: {
    studio_created: (d) => `started a studio${called(d.name)}`, teammate_added: (d) => `added ${d.email || 'someone'} to the team as ${ROLE[d.role] ?? 'a teammate'}`, teammate_removed: (d, r) => `took ${r.about_name || 'someone'} off the team`,
    project_created: (d) => `started a project${called(d.title)}`, project_edited: (d) => { const f = (Array.isArray(d) ? d : []).map((k) => FIELD[k]).filter(Boolean); return `changed ${f.length ? list(f) : 'the project'}`; },
    module_switched: (d, r, names) => `switched ${names[d.module] ?? 'a module'} ${d.enabled ? 'on' : 'off'} for the project`,
    list_person_added: (d) => `added ${d.name || 'someone'} to What You Got`, list_place_added: (d) => `added a place to What You Got${called(d.name)}`, list_gear_added: (d) => `added gear to What You Got${called(d.name)}`,
    list_edited: (d) => `changed a card in What You Got${called(d.name)}`, list_put_away: (d) => `put away a card in What You Got${called(d.name)}`, list_brought_back: (d) => `brought back a card in What You Got${called(d.name)}`,
    list_deleted: (d) => `deleted a ${THING[d.kind] ?? ''} card from What You Got`.replace('  ', ' '), list_brought_in: (d) => `brought a list of people into What You Got${d.added ? `, ${many(d.added, 'new person', 'new people')}` : ''}`, list_brought_from_projects: (d) => `brought ${many(d.count ?? 0, 'person', 'people')} from their projects into What You Got`,
    business_setup_saved: () => 'changed the business setup', script_marked_done: () => 'said the script is done', script_reopened: () => 'opened the script again', pre_production_started: () => 'started pre-production', pre_production_later: () => 'left pre-production for later',
    schedule_changed: (d) => `worked on the shooting schedule${d.days ? `, ${many(d.days, 'shoot day')}` : ''}`, shoot_dates_set: (d) => `set the shoot dates${d.start ? ` to ${dayYear(d.start)}${d.end && d.end !== d.start ? ` to ${dayYear(d.end)}` : ''}` : ''}`,
    floor_plans_changed: () => 'worked on the floor plans', storyboard_changed: () => 'worked on the storyboard',
    date_added: (d) => `added a date${called(d.title)}`, date_changed: (d) => `changed a date${called(d.title)}`, date_moved: (d) => `${d.to ? `moved a date to ${dayYear(d.to)}` : 'took the day off a date'}${called(d.title)}`, date_done: (d) => `finished ${d.title || 'a date'}`, date_removed: (d) => `took a date off the board${called(d.title)}`, post_planned: () => 'changed the post-production plan',
    binder_taken: (d) => `took a production binder${d.folders?.length ? ` with ${many(d.folders.length, 'folder')}` : ''}`, footage_list_saved: () => 'changed where the footage is stored',
  },
  people: {
    casting_changed: () => 'worked on casting', ready_changed: () => 'worked on getting ready to shoot', footage_added: () => 'added footage', footage_changed: () => 'worked on the footage list', marketing_changed: () => 'worked on the marketing kit', film_page_changed: () => 'worked on the film\'s page', film_page_up: () => 'put the film\'s page up for everyone', film_page_updated: () => 'put up changes to the film\'s page', film_page_down: () => 'took the film\'s page down', listings_changed: () => 'worked on listings and press', festivals_changed: () => 'worked on the festival run', distribution_changed: () => 'worked on distribution', offers_changed: () => 'worked on distribution offers', money_changed: () => 'worked on cash in, cash out', payment_got: () => 'said they got a payment', send_changed: () => 'worked on sending the film out', archive_kept: (d) => `kept an archive copy${d.title ? ` of ${d.title}` : ''}`, archive_removed: (d) => `took the archive copy${d.title ? ` of ${d.title}` : ''} out of the history${why(d.reason)}`, film_file_added: (d) => `added the file ${d.name || 'of the film'}`, film_uploaded: (d) => `finished uploading ${d.name || 'the film'}`, film_file_removed: (d) => `took off the file ${d.name || 'of the film'}`, film_sent: (d) => `started sending the film to ${d.place || 'a site'}`, film_arrived: (d) => `finished sending the film to ${d.place || 'a site'}`, film_stopped: (d) => `stopped sending the film to ${d.place || 'a site'}`, festival_told: (d) => `told the cast and crew about ${d.festival || 'a festival'}`, photo_ok: () => 'said yes to using their photo', photo_taken_back: () => 'took back their yes to using their photo', guardian_photo_ok: (d) => `said yes to the photo of ${d.person || 'someone'}`, guardian_photo_no: (d) => `said no to the photo of ${d.person || 'someone'}`, post_changed: () => 'worked on the edit\'s cuts, color or sound', info_changed: () => 'worked on the information page', union_check_changed: () => 'worked on the union check', union_pages_checked: (d) => `checked the union's latest rules${d.changed ? `, and ${many(d.changed, 'page')} ${d.changed === 1 ? 'has' : 'have'} changed` : ''}`,
    person_invited: (d) => `invited ${d.name || 'someone'} to the ${d.kind === 'crew' ? 'crew' : 'cast'}`, person_edited: (d) => `changed ${d.person || 'someone'}'s details`, person_removed: (d) => `took ${d.person || 'someone'} off the project`, profile_completed: (d, r) => self(d, r, 'filled in their details', (p) => `filled in ${p}'s details`),
    memo_sent: (d) => `sent ${d.person || 'someone'} a deal memo`, memo_agreed: (d, r) => self(d, r, 'agreed to their deal memo', (p) => `agreed to ${p}'s deal memo`), person_signed: (d, r) => self(d, r, 'signed their agreement', (p) => `signed ${p}'s agreement`),
    guardian_signed: (d) => `signed for ${d.person || 'someone'}`, countersigned: (d) => `countersigned ${d.person || 'someone'}'s agreement`, wrapped: (d) => `wrapped ${d.person || 'someone'}`,
    delivered: (d) => `sent ${d.person || 'someone'} their ${d.kind === 'scenes' ? 'scenes' : 'copy'}`, delivery_received: (d, r) => self(d, r, 'said they have their copy', (p) => `said ${p} has their copy`), delivery_problem: (d, r) => self(d, r, 'said their copy has a problem', (p) => `said ${p}'s copy has a problem`),
    extension: (d) => `gave notice of ${many(d.days ?? 0, 'more day')} to deliver ${d.person || 'someone'}'s copy`, image_use_restored: (d, r) => self(d, r, 'gave back the right to use their performance', (p) => `gave back the right to use ${p}'s performance`),
    credit_submitted: (d) => `sent in ${d.person || 'someone'}'s credit`, credit_live: (d, r) => self(d, r, 'said their credit is live', (p) => `said ${p}'s credit is live`), event_logged: (d) => `logged ${EVENT[d.kind] ?? 'a day'}${on(d.date)}`,
    cot_defaults_saved: () => 'changed what every deal memo starts with', cot_fixed: (d) => `fixed ${many(d.changed?.length ?? 0, 'deal memo')} in Chain of Title`, cot_override: (d) => `let ${d.person || 'someone'}'s deal memo go out with a check open${why(d.reason)}`, cot_override_removed: (d) => `put a check back on ${d.person || 'someone'}'s deal memo`,
    cot_item_added: (d) => `added a right to Chain of Title${called(d.title)}`, cot_item_edited: (d) => `changed a right in Chain of Title${called(d.title)}`, cot_item_removed: (d) => `took a right out of Chain of Title${called(d.title)}`, cot_template_added: (d) => `added an agreement template${called(d.name)}`, cot_template_removed: (d) => `took out an agreement template${called(d.name)}`,
  },
  money: {
    // The figure stays on the person's own page.
    rate_set: (d) => `set ${d.person || 'someone'}'s rate`, rate_changed_reaccept: (d) => `changed ${d.person || 'someone'}'s rate, so they have to accept it again`, rate_accepted: (d, r) => self(d, r, 'accepted their rate', (p) => `accepted ${p}'s rate`), pay_rules_changed: () => 'changed the overtime and meal rules',
    timecard_submitted: (d) => `sent in a timecard${on(d.date)}`, timecard_resubmitted: (d) => `sent in a fixed timecard${on(d.date)}`, timecard_dept_approved: (d) => `approved ${d.person || 'someone'}'s timecard${on(d.date)}, as head of department`, timecard_approved: (d) => `approved ${d.person || 'someone'}'s timecard${on(d.date)}`, timecard_rejected: (d) => `sent back ${d.person || 'someone'}'s timecard${on(d.date)}${why(d.reason)}`, timecards_exported: (d) => `exported ${many(d.rows ?? 0, 'timecard')} for payroll`,
    expense_submitted: (d) => `sent in a receipt from ${d.vendor || 'a shop'}, ${d.amount}`, expense_resubmitted: (d) => `sent in a fixed receipt from ${d.vendor || 'a shop'}, ${d.amount}`, expense_edited: (d) => `changed a receipt from ${d.vendor || 'a shop'}, ${d.amount}`,
    expense_approved: (d, r) => `approved ${own(d, r) ? 'their own' : `${d.person || 'someone'}'s`} receipt from ${d.vendor || 'a shop'}, ${d.amount}`, expense_rejected: (d) => `sent back ${d.person || 'someone'}'s receipt from ${d.vendor || 'a shop'}, ${d.amount}${why(d.reason)}`, expense_reimbursed: (d) => `paid ${d.person || 'someone'} back ${d.amount}`,
    petty_cash_issued: (d, r) => (own(d, r) ? `took ${d.amount} in petty cash` : `gave ${d.person || 'someone'} ${d.amount} in petty cash`), petty_cash_returned: (d, r) => (own(d, r) ? `put back ${d.amount} in petty cash` : `took back ${d.amount} in petty cash from ${d.person || 'someone'}`),
    budget_line_added: (d) => `added a budget line${called(d.line)}, ${d.planned}`, budget_line_changed: (d) => `changed a budget line${called(d.line)}, ${d.planned}`, budget_line_removed: (d) => `took out a budget line${called(d.line)}`, budget_exported: () => 'exported the budget report', two_budgets_changed: () => 'worked on the two budgets', two_budgets_exported: () => 'exported the two budgets', two_budgets_planned: (d) => `made the B budget the plan in the Budget Report${d.lines ? `, ${many(d.lines, 'line')}` : ''}`,
  },
  story: {
    story_idea_added: (d) => `added an idea to the Story Department${called(d.title)}`, story_script_added: (d) => `added a script to the Story Department${called(d.title)}`, story_put_away: (d) => `put away ${d.title || 'an idea'}`, story_brought_back: (d) => `brought back ${d.title || 'an idea'}`, story_became_project: (d) => `turned ${d.title || 'an idea'} into a project`, story_edited: () => 'changed a story',
    script_imported: (d) => `imported a script with ${many(d.scenes ?? 0, 'scene')}${called(d.filename)}`, editor_script_created: (d) => `started a script${called(d.title)}`, editor_script_renamed: (d) => `renamed a script from ${d.from} to ${d.title}`, editor_script_archived: (d) => `put away a script${called(d.title)}`,
    editor_merged_saves: (d) => `joined two people's changes to ${d.title || 'a script'}`, editor_saved_over: (d) => `saved over someone else's changes to ${d.title || 'a script'}`, editor_version_saved: (d) => `saved a version of ${d.title || 'a script'}${called(d.label)}`, editor_version_restored: (d) => `went back to an earlier version of ${d.title || 'a script'}${called(d.restored)}`,
    editor_comment_added: (d) => `left a note on ${d.title || 'a script'}`, editor_comment_replied: (d) => `answered a note on ${d.title || 'a script'}`, editor_comment_resolved: (d) => `settled a note on ${d.title || 'a script'}`, editor_comment_reopened: (d) => `opened a note again on ${d.title || 'a script'}`,
    script_registered: (d) => `registered ${d.title || 'a script'} in the ifc script registry${called(d.number)}`, script_registry_asked: (d) => `asked to register ${d.title || 'a script'}, written outside the app`, table_read_added: (d) => `added a table read${on(d.date)}`, copyright_applied: () => 'sent the script to the US Copyright Office', copyright_registered: () => 'put in the US copyright registration',
    scenes_read: (d) => `had AI break down ${many(d.scenes ?? 0, 'scene')}`, breakdown_approved: (d) => `approved ${many(d.tags ?? 0, 'tag')} in the breakdown`,
    script_reviewed: (d) => `had ${d.title || 'a script'} reviewed${d.score || d.score === 0 ? `, ${d.score} out of 100` : ''}`, script_locked: (d) => `locked ${d.title || 'a script'}`, script_writer_named: (d) => `named ${d.name || 'someone'} as the writer of ${d.title || 'a script'}`,
    editor_revisions_started: (d) => `started ${d.color ? `${String(d.color).toLowerCase()} ` : ''}revisions on ${d.title || 'a script'}`, editor_revisions_stopped: (d) => `ended the revisions on ${d.title || 'a script'}`, editor_scenes_locked: (d) => `locked the scene numbers of ${d.title || 'a script'}`, editor_scenes_unlocked: (d) => `unlocked the scene numbers of ${d.title || 'a script'}`,
  },
  shoot: {
    call_sheet_published: (d) => `sent the call sheet for day ${d.day} to ${many(d.recipients ?? 0, 'person', 'people')}${d.version > 1 ? `, version ${d.version}` : ''}`, call_sheet_resent: (d) => `sent the call sheet for day ${d.day} again to ${many(d.recipients ?? 0, 'person', 'people')}`, call_sheet_texts: (d) => `texted call times for day ${d.day}`,
    call_sheet_weather_filled: (d) => `filled in the ${d.forecast ? 'weather and sun times' : 'sun times'} for day ${d.day}`, call_sheet_from_template: (d) => `started day ${d.day} from a template${called(d.name)}`, call_sheet_hospital_checked: (d) => `checked the nearest hospital for day ${d.day}`, call_sheet_fixed: (d) => `fixed the call sheet for day ${d.day} without a new version`, call_sheet_later: (d) => `set the call sheet for day ${d.day} to go out later${on({ date: d.at })}`, call_sheet_copied: (d) => (d.from === d.day ? `started a second unit's call sheet for day ${d.day}` : `started day ${d.day} from day ${d.from}`), takes_slated: () => 'slated takes', cs_template_saved: (d) => `saved a call sheet template${called(d.name)}`, cs_template_replaced: (d) => `replaced a call sheet template${called(d.name)}`, cs_template_applied: (d) => `used a template on day ${d.day}${called(d.name)}`, cs_template_renamed: (d) => `renamed a call sheet template from ${d.from} to ${d.to}`, cs_template_deleted: (d) => `deleted a call sheet template${called(d.name)}`,
    sms_consent_given: () => 'said yes to call times by text', sms_consent_withdrawn: () => 'said no more call times by text', production_report_started: (d) => `started the production report for day ${d.day}`, production_report_locked: (d) => `locked the production report for day ${d.day}`, production_report_unlocked: (d) => `unlocked the production report for day ${d.day}${why(d.reason)}`,
  },
  access: {
    access_requested: () => 'asked to start a studio', access_invited: (d) => `invited ${d.person} to start a studio`, access_invite_cancelled: (d) => `cancelled the invite for ${d.person}`, access_let_in: (d) => `let ${d.person} start a studio`, access_dismiss: (d) => `dismissed ${d.person}'s request to start a studio`, access_remove: (d) => `stopped ${d.person} from starting new studios`,
    app_module: (d, r, names) => `switched ${names[d.module] ?? 'a module'} ${d.enabled ? 'on' : 'off'} for the whole app`,
    user_changed: (d) => ('role' in d ? (d.role === 'super_admin' ? `made ${d.user} a Super Admin` : `took Super Admin away from ${d.user}`) : d.paidUntil ? `let ${d.user} start studios until ${dayYear(d.paidUntil)}` : `ended the date ${d.user} could start studios until`),
    channel_connected: (d) => `connected their ${d.service || 'video'} account for sending films`, channel_removed: (d) => `disconnected their ${d.service || 'video'} account`, ai_key_added: (d) => `added their own ${d.service || 'AI'} key for the story guide`, ai_key_removed: (d) => `took out their ${d.service || 'AI'} key`,
    // Written by account deletion, reporting and the terms, which are built beside this.
    account_deletion_requested: () => 'asked to delete their account', account_deletion_cancelled: () => 'took back their request to delete their account', account_deletion_approved: () => 'approved deleting an account',
    deletion_days: (d) => `set how long a deleted account is held to ${many(d.days ?? 0, 'day')}`, report_closed: () => 'closed a report', terms_published: (d) => `put out new terms${d.version ? `, version ${d.version}` : ''}`,
  },
};
// What happens on a day of its own, so it reads without a name in front.
const ALONE = { account_deleted: () => 'An account was deleted on its day', studio_deleted_with_account: () => 'A studio went with its owner\'s account', studio_handed_over: (d) => `A studio was handed to ${d.to || 'a teammate'} when its owner's account was deleted` };
// The first Super Admin entries were named the other way round.
const OLD = { admin_invited_person: 'person_invited', admin_edited_person: 'person_edited', admin_removed_person: 'person_removed', admin_logged_event: 'event_logged', admin_imported_script: 'script_imported', admin_published_call_sheet: 'call_sheet_published', admin_cot_defaults: 'cot_defaults_saved',
  admin_added_teammate: 'teammate_added', admin_removed_teammate: 'teammate_removed', admin_created_project: 'project_created', admin_edited_project: 'project_edited', admin_switched_module: 'module_switched' };

export const KINDS = [['studio', 'Studios and projects'], ['people', 'Cast, crew and rights'], ['money', 'Pay and money'], ['story', 'Story and script'], ['shoot', 'Shooting days'], ['access', 'Accounts and the app']];
const FIND = Object.fromEntries([...Object.entries(SAY), ['access', ALONE]].flatMap(([kind, all]) => Object.entries(all).map(([k, fn]) => [k, { kind, fn, alone: all === ALONE }])));
export const baseOf = (action) => OLD[action] ?? action.replace(/^admin_/, '');
export const kindOf = (action) => FIND[baseOf(action)]?.kind ?? 'studio';
/** Every name the server may have written for one kind, for picking them out of the log. */
export const actionsOf = (kind) => { const base = Object.keys(FIND).filter((k) => FIND[k].kind === kind); return [...base, ...base.map((k) => `admin_${k}`), ...Object.keys(OLD).filter((k) => base.includes(OLD[k]))]; };

/** One entry in words: who, and what they did. `names` turns a module's short name into the one people know. */
export function tell(row, names = {}) {
  const base = baseOf(row.action); const d = row.detail ?? {}; const at = FIND[base]; const said = at?.fn(d, row, names) ?? base.replace(/_/g, ' ');
  if (at?.alone) return { who: '', did: said };
  return { who: row.actor_name || (row.actor_id ? 'Someone' : base.startsWith('guardian_') ? 'A guardian' : 'The app'), did: said };
}
export const sentence = (row, names) => { const t = tell(row, names); return t.who ? `${t.who} ${t.did}` : t.did; };
/** Something a Super Admin did inside a studio that isn't theirs. */
export const asAdmin = (row) => Boolean(row.studio_id) && row.action.startsWith('admin_');

/** What a Super Admin hears about on their own dashboard. Everything else waits in the log until it's looked for. */
export const NEWS = ['account_deletion_requested', 'account_deletion_cancelled', 'account_deletion_approved', 'account_deleted', 'studio_deleted_with_account', 'studio_handed_over', 'studio_created', 'admin_user_changed'];

/** What stays with Super Admins even in a studio's own log: a report is private, and its owner may be who it's about. */
export const NOT_FOR_STUDIOS = ['report_closed', 'admin_report_closed'];

/** The first page and whatever was opened after it. `older` is null until someone asks, and counts only for the filters it was asked with. */
export function withOlder(first, older, want) {
  const extra = older && older.key === want ? older : null;
  return { rows: [...(first?.rows ?? []), ...(extra?.rows ?? [])], more: extra ? extra.more : Boolean(first?.more) };
}
