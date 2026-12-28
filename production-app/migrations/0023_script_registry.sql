-- Protect and register a script (Dec 27, 2026). Adds three tables and one switch, off; no existing row is changed. It needs 0006 (the
-- Script Editor), and it writes into the Chain of Title's own list (0003). The code is safe without it: with the switch missing, nothing
-- about the module shows.

-- The ifc script registry. `number` is the registration number and is never used twice, even after a row is gone.
create table if not exists script_registrations (
  number integer primary key autoincrement,
  id text not null unique,
  project_id text not null references projects (id) on delete cascade,
  doc_id text references editor_docs (id) on delete set null,   -- empty for a script written outside the app
  title text not null,
  writers text not null,                     -- as it stands on the certificate
  draft text not null default '',            -- White, Blue..., or empty
  source text not null,                      -- app or outside
  status text not null,                      -- registered, or waiting (written outside the app and not paid for yet)
  fingerprint text not null,                 -- SHA-256 of the exact file
  file_name text not null,
  size integer not null default 0,
  copy text,                                 -- the exact file, for a script written here. One written elsewhere never leaves their device
  by_user text references users (id),
  asked_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  registered_at text,
  stamp_state text not null default 'none',  -- none, sent or done
  stamp text,                                -- the OpenTimestamps proof, base64
  stamp_block integer,                       -- the Bitcoin block that shows the day
  stamp_checked_at text
);
create unique index if not exists script_registrations_file on script_registrations (project_id, fingerprint);
create index if not exists script_registrations_stamp on script_registrations (stamp_state, stamp_checked_at);

create table if not exists table_reads (
  id text primary key,
  project_id text not null references projects (id) on delete cascade,
  held_on text not null,
  place text not null default '',
  readers text not null default '',
  notes text not null default '',
  created_by text references users (id),
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
create index if not exists table_reads_project on table_reads (project_id, held_on);

-- Where the US Copyright Office's own registration stands, one for each project. The app never files it.
create table if not exists script_copyrights (
  project_id text primary key references projects (id) on delete cascade,
  data text not null,                        -- JSON, see web/src/lib/registry.js
  item_id text,                              -- its line in the Chain of Title
  updated_by text references users (id),
  updated_at text
);

insert or ignore into app_modules (id, label, phase, enabled) values
  ('script_registry', 'Protect and register a script', 'phase2', 0);
