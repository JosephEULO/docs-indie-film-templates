-- The five call sheet add-ons. Each has its own module switch (cs_confirm, cs_sms, cs_report, cs_weather,
-- cs_templates), all off until a Super Admin turns them on. Module rows already exist from 0001.

-- Extra links to a recipient's call sheet (a resend, or the link inside a text). Only the hash is kept, like the
-- first link. A link works only for the version it was made for; a revised call sheet makes new links.
create table if not exists cs_link_tokens (
  token_hash text primary key,
  call_sheet_id text not null references call_sheets (id) on delete cascade,
  person_id text not null,
  version integer not null,
  channel text not null check (channel in ('resend', 'text')),
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
create index if not exists cs_link_tokens_sheet on cs_link_tokens (call_sheet_id, person_id);

-- Every send and resend of a call sheet, per recipient.
create table if not exists cs_send_log (
  id integer primary key autoincrement,
  call_sheet_id text not null references call_sheets (id) on delete cascade,
  person_id text not null,
  name text not null default '',
  version integer not null,
  kind text not null check (kind in ('publish', 'resend_unopened', 'resend_unconfirmed', 'text')),
  channel text not null check (channel in ('email', 'link', 'text')),
  sent_by text,
  at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
create index if not exists cs_send_log_sheet on cs_send_log (call_sheet_id, person_id, at);

-- A person's own yes to call times by text, with the number they gave and when. Turning it off keeps the row.
create table if not exists sms_consent (
  person_id text primary key references people (id) on delete cascade,
  user_id text,
  phone text not null default '',
  opted_in integer not null default 0,
  consented_at text,
  withdrawn_at text,
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- Texts waiting to go out. Sent only while the texting switch is on and a text provider's secrets are set.
create table if not exists sms_outbox (
  id integer primary key autoincrement,
  call_sheet_id text not null references call_sheets (id) on delete cascade,
  person_id text not null,
  name text not null default '',
  to_phone text not null,
  body text not null,
  version integer not null,
  status text not null default 'queued' check (status in ('queued', 'sent', 'failed', 'skipped')),
  dedupe_key text unique,
  provider_id text,
  error text,
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  sent_at text
);
create index if not exists sms_outbox_sheet on sms_outbox (call_sheet_id, status);

-- One production report per call sheet. planned is a snapshot of the sheet; actuals is what the producer fills in.
create table if not exists production_reports (
  id text primary key,
  call_sheet_id text not null unique references call_sheets (id) on delete cascade,
  project_id text not null references projects (id) on delete cascade,
  planned text not null default '{}',
  actuals text not null default '{}',
  status text not null default 'draft' check (status in ('draft', 'locked')),
  locked_at text,
  locked_by text,
  updated_by text,
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- Locks and unlocks of a report, with the reason given for an unlock.
create table if not exists production_report_events (
  id integer primary key autoincrement,
  report_id text not null references production_reports (id) on delete cascade,
  action text not null check (action in ('locked', 'unlocked')),
  reason text not null default '',
  by_user text,
  by_name text not null default '',
  at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
create index if not exists production_report_events_report on production_report_events (report_id, id);

-- A studio's reusable call sheet parts: layout, hidden sections, department notes, precalls, banner, walkie
-- channels, call times and the shape of the schedule. Never dates or people.
create table if not exists cs_templates (
  id text primary key,
  studio_id text not null references studios (id) on delete cascade,
  name text not null,
  data text not null default '{}',
  created_by text,
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
create unique index if not exists cs_templates_name on cs_templates (studio_id, name collate nocase)
