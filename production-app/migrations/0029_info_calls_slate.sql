-- One information page, the rest of the call sheet, and the slate (Dec 28, 2026). Adds seven tables and three switches, all off. No
-- existing row or column is touched. The code is safe without this file: with a switch missing, nothing about it shows, and a call sheet
-- goes out the way it did before.

-- One row for a film: its places and who it rents or buys from. People come from Cast & Crew and gear from What You Got, read each time.
create table if not exists film_infos (
  project_id text primary key references projects (id) on delete cascade,
  places text not null default '[]',           -- JSON lists: see web/src/lib/infoPage.js
  vendors text not null default '[]',
  version integer not null default 1,
  updated_by text references users (id),
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- Each call sheet exactly as it went out, so nobody's phone shows changes that haven't been sent. No switch.
create table if not exists cs_sent (
  call_sheet_id text not null references call_sheets (id) on delete cascade,
  version integer not null,
  payload text not null,                       -- JSON: what everyone on it was sent
  changes text not null default '[]',          -- JSON: what's different from the one before, in plain words
  at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  primary key (call_sheet_id, version)
);

-- "I can't make it", with the reason. Confirming takes it away.
create table if not exists cs_answers (
  call_sheet_id text not null references call_sheets (id) on delete cascade,
  person_id text not null,
  version integer not null,
  reason text not null default '',
  at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  primary key (call_sheet_id, person_id)
);

-- A person's own yes to showing their phone and email to the others on the sheet. Never for someone under 18.
create table if not exists cs_contacts (
  person_id text primary key,                  -- a people row, or 'team:<user id>'
  shares integer not null default 0,
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- A sheet waiting for its time to go out.
create table if not exists cs_later (
  call_sheet_id text primary key references call_sheets (id) on delete cascade,
  send_at text not null,
  only_ids text,                               -- JSON list of who gets it, or null for everyone on it
  by_user text not null references users (id),
  problem text not null default '',
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- A link that shows the sheet as it stands, to try it on a phone before anyone gets it. It stops after a day and never counts as opened.
create table if not exists cs_tests (
  token_hash text primary key,
  call_sheet_id text not null references call_sheets (id) on delete cascade,
  person_id text not null,
  expires_at text not null
);

-- Every take slated. The app makes the id, so a take recorded with no signal can be sent twice and still be one take.
create table if not exists slate_takes (
  id text primary key,
  project_id text not null references projects (id) on delete cascade,
  shot_id text not null default '',
  scene text not null default '',              -- "1A": the scene and its setup
  shot text not null default '',               -- "1"
  take integer not null default 1,
  rolls text not null default '{}',            -- JSON: { "A": "A001" }
  sound text not null default '',
  who text not null default '[]',
  mark text not null default '',               -- '', 'good', 'no'
  note text not null default '',
  day text not null default '',
  slated_at text not null,                     -- the clock on the device that slated it
  gone integer not null default 0,             -- taken back, never deleted
  changed_at text not null,
  by_user text references users (id)
);
create index if not exists slate_takes_project on slate_takes (project_id, scene, shot, take);

insert or ignore into app_modules (id, label, phase, enabled) values
  ('info_page', 'Information page', 'phase2', 0),
  ('cs_plus', 'Fuller call sheets', 'phase2', 0),
  ('slate', 'Digital slate', 'phase2', 0);
