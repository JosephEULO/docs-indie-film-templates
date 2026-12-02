-- IFC Production Workflow: the app's own database (Cloudflare D1, SQLite).
-- Collective members are checked against the community site; nothing here copies the community's data
-- beyond the member's id, name and email at sign-in. No passwords are stored anywhere.

create table if not exists users (
  id text primary key,
  email text not null unique collate nocase,
  name text not null default '',
  source text not null check (source in ('community', 'guest')),
  community_id text unique,               -- the member's id on the community site
  role text not null default 'user' check (role in ('user', 'super_admin')),
  paid_until text,                         -- non-members: paid access until this time (checkout comes later)
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  last_seen_at text
);

create table if not exists sessions (
  token_hash text primary key,             -- SHA-256 of the session token; the token itself is never stored
  user_id text not null references users (id) on delete cascade,
  expires_at text not null,
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
create index if not exists sessions_user on sessions (user_id);

create table if not exists email_codes (
  id integer primary key autoincrement,
  email text not null collate nocase,
  code_hash text not null,                 -- keyed hash (AUTH_SECRET) of the six-digit code
  attempts integer not null default 0,
  expires_at text not null,
  used_at text,
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
create index if not exists email_codes_email on email_codes (email, created_at);

create table if not exists rate_hits (
  id integer primary key autoincrement,
  kind text not null,
  key_hash text not null,
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
create index if not exists rate_hits_key on rate_hits (kind, key_hash, created_at);

-- Module switches for the whole app (Super Admin). Each project can switch its own modules off again.
create table if not exists app_modules (
  id text primary key,
  label text not null,
  phase text not null check (phase in ('core', 'mvp', 'phase2', 'later', 'service')),
  enabled integer not null default 0,
  updated_at text
);

create table if not exists studios (
  id text primary key,
  name text not null,
  owner_id text not null references users (id),
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  archived_at text
);

create table if not exists studio_members (
  studio_id text not null references studios (id) on delete cascade,
  user_id text not null references users (id) on delete cascade,
  role text not null check (role in ('owner', 'producer', 'editor', 'viewer')),
  title text not null default '',          -- what they do on the team: Producer, 1st AD...
  added_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  primary key (studio_id, user_id)
);
create index if not exists studio_members_user on studio_members (user_id);

-- A teammate invited by email who has no account yet. Becomes a studio_members row when they first sign in.
create table if not exists studio_invites (
  studio_id text not null references studios (id) on delete cascade,
  email text not null collate nocase,
  role text not null check (role in ('producer', 'editor', 'viewer')),
  title text not null default '',
  invited_by text not null references users (id),
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  primary key (studio_id, email)
);

create table if not exists projects (
  id text primary key,
  studio_id text not null references studios (id) on delete cascade,
  title text not null,
  type text not null default 'Short',
  phases text not null default '[]',        -- JSON list of phase indexes 0-4
  status text not null default 'Development',
  settings text not null default '{}',      -- JSON: signing method, delivery defaults, agreements on/off
  dates text not null default '{}',         -- JSON: prep, shootStart, shootEnd, lock, release
  created_by text not null references users (id),
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  archived_at text
);
create index if not exists projects_studio on projects (studio_id);

create table if not exists project_modules (
  project_id text not null references projects (id) on delete cascade,
  module_id text not null references app_modules (id),
  enabled integer not null,
  primary key (project_id, module_id)
);

-- Cast and crew: one row per person per project, carrying their onboarding state.
create table if not exists people (
  id text primary key,
  project_id text not null references projects (id) on delete cascade,
  kind text not null check (kind in ('actor', 'crew')),
  name text not null,
  email text not null collate nocase,
  phone text not null default '',
  user_id text references users (id),       -- linked when the person accepts the invite
  role text not null default '',            -- character (actor) or position (crew)
  role_type text not null default '',       -- Lead, Supporting, Background, Under-five (actors)
  department text not null default '',      -- crew department for call sheets
  union_status text not null default 'Non-Union',
  is_member integer not null default 0,     -- an IFC member (checked at sign-in)
  is_minor integer not null default 0,
  guardian_name text not null default '',
  guardian_email text not null default '' collate nocase,
  status text not null default 'Invited',
  side_status text,                          -- Extension granted, Deadline missed, Image use restored...
  invite_token_hash text unique,
  guardian_token_hash text unique,
  profile text not null default '{}',        -- JSON: legal name, IMDb URL, no IMDb yet
  deal text not null default '{}',           -- JSON: the deal memo's filled-in fields
  delivery text not null default '{}',       -- JSON: the per-person delivery setting
  credit text not null default '{}',         -- JSON: credit line, IMDb submitted/live
  call_offset integer not null default 0,    -- minutes from the general call
  memo_comment text not null default '',
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
create index if not exists people_project on people (project_id);
create index if not exists people_user on people (user_id);

-- Signatures on the lawyer-approved documents. The document text is the original PDF, unchanged;
-- doc_sha256 records exactly which file was signed.
create table if not exists signatures (
  id integer primary key autoincrement,
  person_id text not null references people (id) on delete cascade,
  document text not null,                    -- actors_bill_of_rights or sweat_equity
  doc_sha256 text not null,
  signer text not null check (signer in ('person', 'guardian', 'producer')),
  signer_name text not null,
  signer_user_id text references users (id),
  method text not null default 'in_app' check (method in ('in_app', 'docusign')),
  fields text not null default '{}',         -- JSON snapshot of the filled-in fields at signing
  ip_hash text,
  signed_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
create index if not exists signatures_person on signatures (person_id);

-- Events the producer logs that start delivery clocks.
create table if not exists project_events (
  id integer primary key autoincrement,
  project_id text not null references projects (id) on delete cascade,
  kind text not null check (kind in ('scene_cut', 'picture_lock', 'festival', 'release', 'not_releasing', 'wrap')),
  scene_number text,
  happened_on text not null,                 -- YYYY-MM-DD
  note text not null default '',
  created_by text not null references users (id),
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
create index if not exists project_events_project on project_events (project_id);

create table if not exists deliveries (
  id integer primary key autoincrement,
  person_id text not null references people (id) on delete cascade,
  kind text not null check (kind in ('scenes', 'full', 'unfinished')),
  link text not null default '',
  note text not null default '',
  delivered_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  received_at text,
  problem text
);
create index if not exists deliveries_person on deliveries (person_id);

create table if not exists scripts (
  id text primary key,
  project_id text not null references projects (id) on delete cascade,
  filename text not null,
  format text not null,
  scene_count integer not null default 0,
  page_count real,
  warnings text not null default '[]',
  uploaded_by text not null references users (id),
  uploaded_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

create table if not exists scenes (
  id text primary key,
  project_id text not null references projects (id) on delete cascade,
  script_id text references scripts (id) on delete set null,
  number text not null,
  heading text not null,
  int_ext text not null default '',
  location text not null default '',
  time_of_day text not null default '',
  eighths integer not null default 0,        -- page length in eighths
  summary text not null default '',
  characters text not null default '[]',
  body text not null default '',
  position integer not null default 0
);
create index if not exists scenes_project on scenes (project_id, position);

create table if not exists breakdown_items (
  id integer primary key autoincrement,
  scene_id text not null references scenes (id) on delete cascade,
  category text not null check (category in ('cast', 'extras', 'props', 'wardrobe', 'vehicle', 'sfx', 'sound', 'makeup', 'stunts', 'set')),
  label text not null
);
create index if not exists breakdown_scene on breakdown_items (scene_id);

-- Shot list: grouped by Camera Setup A-K; within a setup, shots are grouped as cameras rolling together,
-- OTS, ICU or single camera.
create table if not exists setups (
  id text primary key,
  project_id text not null references projects (id) on delete cascade,
  day_id text,
  letter text not null check (letter in ('A','B','C','D','E','F','G','H','I','J','K')),
  scene_number text not null default '',
  description text not null default '',
  rig text not null default '',
  est_minutes integer not null default 0,
  position integer not null default 0
);
create index if not exists setups_project on setups (project_id, day_id);

create table if not exists shots (
  id text primary key,
  setup_id text not null references setups (id) on delete cascade,
  group_kind text not null check (group_kind in ('abc', 'ots', 'icu', 'single')),
  code text not null,
  description text not null default '',
  size text not null default '',
  lens text not null default '',
  cameras text not null default '["A"]',
  movement text not null default '',
  done integer not null default 0,
  position integer not null default 0
);
create index if not exists shots_setup on shots (setup_id, position);

create table if not exists call_sheets (
  id text primary key,
  project_id text not null references projects (id) on delete cascade,
  day_number integer not null,
  total_days integer not null default 1,
  shoot_date text not null default '',
  data text not null default '{}',           -- JSON: times, location, notes, layout, precalls, schedule
  status text not null default 'draft' check (status in ('draft', 'published')),
  version integer not null default 0,
  published_at text,
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
create index if not exists call_sheets_project on call_sheets (project_id, day_number);

create table if not exists call_sheet_recipients (
  call_sheet_id text not null references call_sheets (id) on delete cascade,
  person_id text not null,                   -- a people row, or 'team:<user id>' for the studio team
  name text not null,
  email text not null,
  token_hash text not null unique,
  version integer not null,
  sent_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  first_viewed_at text,
  view_count integer not null default 0,
  confirmed_at text,
  primary key (call_sheet_id, person_id)
);

-- Messages waiting to go out (sign-in codes, invites, reminders, call sheets). Sent only while the Email module is on.
create table if not exists outbox (
  id integer primary key autoincrement,
  to_email text not null,
  subject text not null,
  body text not null,
  kind text not null,
  dedupe_key text unique,
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  sent_at text,
  error text
);

-- Who did what. Super Admin actions on studios that aren't theirs are always logged here.
create table if not exists activity_log (
  id integer primary key autoincrement,
  actor_id text,
  studio_id text,
  project_id text,
  action text not null,
  detail text not null default '{}',
  at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
create index if not exists activity_project on activity_log (project_id, at);

-- Modules. The first version's modules start on; Phase 2 and later start off (Joey's rule: new modules start off).
insert or ignore into app_modules (id, label, phase, enabled) values
  ('core', 'Studios & Studio Dashboard', 'core', 1),
  ('cast', 'Cast & Crew + onboarding', 'mvp', 1),
  ('script', 'Script & Breakdown', 'mvp', 1),
  ('shots', 'Shot List', 'mvp', 1),
  ('calls', 'Call Sheets', 'mvp', 1),
  ('email', 'Email (sign-in codes, invites, reminders)', 'service', 0),
  ('paid_access', 'Paid access for non-members (checkout)', 'service', 0),
  ('docusign', 'DocuSign signing', 'service', 0),
  ('crew_addendum', 'Work Copy & Credit addendum (waiting on lawyer review)', 'service', 0),
  ('agreements', 'Agreements & Releases', 'phase2', 0),
  ('editor', 'Script Editor', 'phase2', 0),
  ('cot', 'Chain of Title', 'phase2', 0),
  ('post', 'Post & Deliverables', 'phase2', 0),
  ('cs_confirm', 'Call sheet confirmations and resend', 'phase2', 0),
  ('cs_sms', 'Call times by text message', 'phase2', 0),
  ('cs_report', 'Production report from the call sheet', 'phase2', 0),
  ('cs_weather', 'Weather, sunrise, sunset and map from the location', 'phase2', 0),
  ('cs_templates', 'Studio call sheet templates', 'phase2', 0),
  ('story', 'Storyboards', 'later', 0),
  ('locations', 'Locations', 'later', 0),
  ('schedule', 'Schedule / Stripboard', 'later', 0),
  ('dpr', 'Daily Production Report', 'later', 0),
  ('budget', 'Budget', 'later', 0),
  ('gear', 'Gear', 'later', 0),
  ('ai', 'AI Assist', 'later', 0);
