-- Cash in, cash out and who is owed (Dec 28, 2026). Adds one table and one switch, off. No existing row or column is touched.

-- What came in for a film, what went out that isn't in Expenses or Timecards, and what was paid to the people who are owed. What each person
-- was promised stays in their deal memo and is read from there. No bank details are kept, and the app never moves money.
-- See web/src/lib/obligations.js.
create table if not exists film_money (
  project_id text primary key references projects (id) on delete cascade,
  came text not null default '[]',             -- JSON: money in, and what goes back to whoever put it in
  went text not null default '[]',             -- JSON: money out that the rest of the app doesn't know about
  paid text not null default '[]',             -- JSON: payments made to people who are owed, and whether they said they got it
  held text not null default '[]',             -- JSON: people left out of the count for now, each with the reason
  reports text not null default '[]',          -- JSON: reports promised to somebody, how often, and when they went
  version integer not null default 1,
  updated_by text references users (id),
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

insert or ignore into app_modules (id, label, phase, enabled) values ('obligations', 'Cash in, cash out', 'phase2', 0);
