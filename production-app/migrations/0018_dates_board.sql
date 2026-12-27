-- The dates board (Dec 27, 2026). Adds one table and one switch, off; no existing row is changed.
-- The table holds only the dates people add themselves. Shoot days, picture lock, copies owed and rights that run out are read from
-- where they already are, so nothing is kept twice. The code is safe without this file: with the switch missing, nothing reads the table.
create table if not exists date_cards (
  id text primary key,
  project_id text not null references projects (id) on delete cascade,
  title text not null,
  due text,                                  -- YYYY-MM-DD, or null while there's no day yet
  page text not null default 'prep',         -- story, prep, shoot, post or delivery
  note text not null default '',
  who_id text references users (id) on delete set null,   -- a teammate, or null when it's nobody's in particular
  remind integer not null default 7,         -- how many days ahead it starts to show on someone's dashboard
  step text,                                 -- one of the post-production steps, or null for a date of their own
  state text not null default 'todo' check (state in ('todo', 'doing', 'done')),
  done_on text,
  created_by text references users (id),
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
create index if not exists date_cards_project on date_cards (project_id, due);
create unique index if not exists date_cards_step on date_cards (project_id, step) where step is not null;

insert or ignore into app_modules (id, label, phase, enabled) values ('dates_board', 'Dates board', 'phase2', 0);
