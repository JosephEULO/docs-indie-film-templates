-- Production business setup (Dec 27, 2026). Adds one table and one switch, off; no existing row is changed.
-- The code is safe without it: with the switch missing, nothing about the module shows and nothing reads the table.
-- It never holds a Social Security number, an EIN, a bank account number or a password: only steps, dates and ticks.
create table if not exists biz_setups (
  project_id text primary key references projects (id) on delete cascade,
  script_done_at text,                       -- set when someone says the script is done; empty again if they keep writing
  script_done_by text references users (id),
  answer text not null default '' check (answer in ('', 'yes', 'later')),   -- "prepare this for pre-production?"
  company_kind text not null default '' check (company_kind in ('', 'film', 'existing')),   -- the film's own LLC, or a company they already have
  company_name text not null default '',
  state text not null default '',            -- two letters
  steps text not null default '{}',          -- JSON: { llc: { status, date }, ein, bank, wrapbook }
  papers text not null default '{}',         -- JSON: { certificate: true, ... } what is on hand, never the numbers on it
  version integer not null default 1,        -- goes up on every save; a save names the version it started from
  updated_by text references users (id),
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

insert or ignore into app_modules (id, label, phase, enabled) values
  ('biz_setup', 'Production business setup (LLC, EIN, bank account, Wrapbook)', 'phase2', 0);
