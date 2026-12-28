-- Uploading the finished film and sending it out (Dec 28, 2026). Adds five tables and one switch, off. No existing row or column is touched.

-- Where the film has gone, what was said there, and the day it's meant to go. See web/src/lib/sendOut.js.
create table if not exists film_sends (
  project_id text primary key references projects (id) on delete cascade,
  sends text not null default '[]',            -- JSON: one for each place somebody has said something about
  version integer not null default 1,
  updated_by text references users (id),
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- A finished file: kept here, on its way here, or only described because it stays on the filmmaker's own drive.
create table if not exists film_files (
  id text primary key,
  project_id text not null references projects (id) on delete cascade,
  kind text not null default 'film',           -- film, trailer or other
  name text not null,
  size integer not null default 0,
  facts text not null default '{}',            -- JSON: length, picture, frame rate and sound, read on the person's own computer
  print text not null default '',              -- a short fingerprint, so the same file can be picked again to carry on
  state text not null default 'drive',         -- drive, loading or here
  place text not null default '',              -- where it's kept when it isn't here, in the person's own words
  link text not null default '',
  store_key text not null default '',
  upload_id text not null default '',
  added_by text references users (id) on delete set null,
  added_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  ready_at text
);
create index if not exists film_files_project on film_files (project_id);
create table if not exists film_parts (
  file_id text not null references film_files (id) on delete cascade,
  n integer not null,
  etag text not null,
  primary key (file_id, n)
);

-- A person's own YouTube or Vimeo, connected so the app can put a film there for them. What opens it is locked and never leaves the server.
create table if not exists film_channels (
  user_id text not null references users (id) on delete cascade,
  service text not null,                       -- youtube or vimeo
  sealed text not null,
  name text not null default '',
  state text not null default 'waiting',       -- waiting for the number from the last page, or on
  code_hash text not null default '',
  expires_at text not null default '',
  trouble text not null default '',
  added_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  primary key (user_id, service)
);

-- A film on its way to one of those.
create table if not exists film_jobs (
  id text primary key,
  project_id text not null references projects (id) on delete cascade,
  file_id text not null references film_files (id) on delete cascade,
  user_id text not null references users (id) on delete cascade,
  service text not null,
  ask text not null default '{}',              -- JSON: the title, the words, who can see it
  state text not null default 'going',         -- going, done, stopped or stuck
  sent integer not null default 0,             -- bytes that have arrived
  size integer not null default 0,
  sealed text not null default '',             -- the address it's going to, locked
  link text not null default '',
  trouble text not null default '',
  busy_until text not null default '',
  tries integer not null default 0,
  started_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  moved_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
create index if not exists film_jobs_project on film_jobs (project_id);

insert or ignore into app_modules (id, label, phase, enabled) values ('send_out', 'Send it out', 'phase2', 0);
