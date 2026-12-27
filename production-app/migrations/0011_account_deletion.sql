-- Deleting an account (Dec 27, 2026): a person asks inside the app, a Super Admin approves, the data is held for a
-- number of days, then the account is erased. The number is a setting, 60 to start with.
-- Adds two tables and two switches, both off; no existing row is changed. The code is safe without it: with the
-- tables or the switches missing, nobody can ask and nothing is erased.
create table if not exists account_delete_settings (
  id integer primary key check (id = 1),
  hold_days integer not null default 60 check (hold_days between 0 and 90),   -- counts for requests made from then on
  updated_by text references users (id),
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
insert or ignore into account_delete_settings (id, hold_days) values (1, 60);

create table if not exists account_deletions (
  id text primary key,
  user_id text not null references users (id),   -- afterwards this row reads "Deleted account"; it is never removed
  receipt_hash text not null unique,             -- SHA-256 of the receipt the person keeps to look up the result
  status text not null default 'waiting' check (status in ('waiting', 'approved', 'working', 'done', 'cancelled')),
  studios text not null default '{}',            -- JSON: { studio id: the teammate who takes it over }
  requested_at text not null,
  finish_by text not null,                       -- the date the person was given: held until then, erased on it
  approved_at text,                              -- empty when it finished without an approval
  approved_by text references users (id),
  claimed_at text,
  finished_at text
);
create unique index if not exists account_deletions_open on account_deletions (user_id) where status in ('waiting', 'approved', 'working');
create index if not exists account_deletions_status on account_deletions (status, finish_by);

insert or ignore into app_modules (id, label, phase, enabled) values
  ('account_delete', 'Delete my account (a Super Admin approves each one)', 'service', 0),
  ('account_delete_auto', 'Finish account deletions by themselves when their date comes and nobody has approved them', 'service', 0);
