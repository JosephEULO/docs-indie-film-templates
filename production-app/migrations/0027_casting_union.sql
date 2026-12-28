-- Casting and the union check (Dec 27, 2026). Adds three tables and two switches, both off. No existing row or column is touched. The code
-- is safe without this file: with the switches missing, nothing about either one shows.

-- One row for a film: the roles, who's auditioning, what people thought, the notice, and a version so two people can't undo each other's work.
create table if not exists castings (
  project_id text primary key references projects (id) on delete cascade,
  roles text not null default '[]',            -- JSON, all four lists: see web/src/lib/casting.js
  tries text not null default '[]',
  marks text not null default '[]',
  posted text not null default '[]',
  notice text not null default '',             -- empty until someone changes the first draft, which is written from the film
  place text not null default '',
  pay text not null default '',
  reply text not null default '',
  until text not null default '',
  version integer not null default 1,
  updated_by text references users (id),
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- One row for a film: the answers that decide which union agreement fits, and what's ticked off for it.
create table if not exists union_checks (
  project_id text primary key references projects (id) on delete cascade,
  budget integer,                              -- in cents, as the filmmaker typed it
  minutes integer,
  usa text not null default '',
  school text not null default '',
  paid text not null default '',
  asked text not null default '',
  shows text not null default '[]',            -- JSON, all three lists: see web/src/lib/unionCheck.js
  has text not null default '[]',
  none text not null default '',
  firstDay text not null default '',
  picked text not null default '',
  done text not null default '[]',
  version integer not null default 1,
  updated_by text references users (id),
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- What the union's own pages said the last time anyone checked. It's the same for every film, and holds nothing about any of them.
create table if not exists union_pages (
  id text primary key,
  state text not null check (state in ('same', 'changed', 'unread')),
  tried_at text not null,
  read_at text                                 -- the last time the page could be read
);

insert or ignore into app_modules (id, label, phase, enabled) values ('casting', 'Casting', 'phase2', 0), ('union_check', 'Union check', 'phase2', 0);
