-- Distribution and its checklist (Dec 28, 2026). Adds two tables and one switch, off. No existing row or column is touched.

-- Where a film is headed and what each place needs. See web/src/lib/distribution.js.
create table if not exists film_delivery (
  project_id text primary key references projects (id) on delete cascade,
  places text not null default '[]',           -- JSON: ids of the places it's headed to
  ticks text not null default '[]',            -- JSON: each thing on the checklist that somebody has said something about
  cues text not null default '[]',             -- JSON: the music cue sheet
  ai text not null default '[]',               -- JSON: pictures, sound and voices made with AI
  no_ai text not null default '',              -- the day somebody said there is none
  fps text not null default '',
  size text not null default '',
  shape text not null default '',
  audio text not null default '',
  version integer not null default 1,
  updated_by text references users (id),
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- What distributors offered, and what insurance would cost. Only producers can open these. The contract itself isn't kept here.
create table if not exists film_offers (
  project_id text primary key references projects (id) on delete cascade,
  offers text not null default '[]',
  quotes text not null default '[]',
  version integer not null default 1,
  updated_by text references users (id),
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

insert or ignore into app_modules (id, label, phase, enabled) values ('distribution', 'Distribution', 'phase2', 0);
