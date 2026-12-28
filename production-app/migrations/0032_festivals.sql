-- Festivals (Dec 28, 2026). Adds three tables and one switch, off. No existing row or column is touched.

-- One sheet for a film's festival run. See web/src/lib/festivals.js.
create table if not exists film_festivals (
  project_id text primary key references projects (id) on delete cascade,
  list text not null default '[]',             -- JSON: each festival, its deadlines and fees, the answer, the screenings and what it asked for
  cuts text not null default '[]',             -- JSON: links to the short cuts people can post
  online text not null default '',             -- whether the whole film can already be watched online
  screener text not null default '',           -- a link to watch it; its password is never kept here
  finished text not null default '',
  shot_in text not null default '',
  format text not null default '',
  aspect text not null default '',
  cost text not null default '',
  student text not null default '',
  first_film text not null default '',
  rights text not null default '',
  cover text not null default '',
  budget integer not null default 0,           -- for entry fees, in cents
  run text not null default '',                -- '' while it's going, then done or deal
  version integer not null default 1,
  updated_by text references users (id),
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- When a producer told the cast and crew that a festival said yes, and the words that went with it.
create table if not exists festival_news (
  project_id text not null references projects (id) on delete cascade,
  festival_id text not null,
  words text not null default '',
  told_at text not null,
  told_by text references users (id),
  primary key (project_id, festival_id)
);

-- Who has opened that news.
create table if not exists festival_seen (
  person_id text not null references people (id) on delete cascade,
  festival_id text not null,
  seen_at text not null,
  primary key (person_id, festival_id)
);

insert or ignore into app_modules (id, label, phase, enabled) values ('festivals', 'Festivals', 'phase2', 0);
