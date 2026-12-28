-- The two budgets (Dec 27, 2026). Adds one table and one switch, off. No existing row or column is touched. The code is safe without this
-- file: with the switch missing, nothing about it shows.

-- One row for a film: every line with its full price and its answer for the B budget, and a version so two people can't undo each other's work.
create table if not exists budgets (
  project_id text primary key references projects (id) on delete cascade,
  lines text not null default '[]',            -- JSON, both lists: see web/src/lib/twoBudgets.js
  cushion integer not null default 10,         -- percent on top, for surprises
  skipped text not null default '[]',          -- what was offered and taken off, so it isn't offered again
  version integer not null default 1,
  updated_by text references users (id),
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

insert or ignore into app_modules (id, label, phase, enabled) values ('two_budgets', 'Two budgets', 'phase2', 0);
