-- Money modules: Deal Memo Rates, Timecards, Expenses & Petty Cash, Live Budget Report.
-- Their switches ('rates', 'timecards', 'expenses', 'budget_report') come from 0002 and start off.
-- Money is whole cents. Times are minutes after midnight (a wrap past midnight is stored as its clock time and read
-- as the next day because it's earlier than the call). The app is not the employer of record: nothing here runs payroll.

-- Per-project pay rules (overtime and meal penalty). No row means the defaults: 8h, 12h, 6h, $0 per penalty.
create table if not exists pay_rules (
  project_id text primary key references projects (id) on delete cascade,
  ot1_after_min integer not null default 480,     -- time and a half after this many worked minutes in a day
  ot2_after_min integer not null default 720,     -- double time after this many
  meal_after_min integer not null default 360,    -- a meal penalty each time this long goes by without a meal
  meal_penalty_cents integer not null default 0,  -- amount per penalty
  updated_by text references users (id),
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- One rate per person on a project: an attachment shown with the deal memo. The agreement text is never touched.
-- Any change after the person accepted bumps the version and clears the acceptance, so they accept again.
create table if not exists deal_rates (
  person_id text primary key references people (id) on delete cascade,
  project_id text not null references projects (id) on delete cascade,
  deferred integer not null default 0,            -- 1 = no cash rate (deferred / sweat equity)
  rate_cents integer not null default 0,
  rate_unit text not null default 'day' check (rate_unit in ('hour', 'day', 'week', 'flat')),
  kit_cents integer not null default 0,
  kit_unit text not null default 'day' check (kit_unit in ('day', 'week', 'flat')),
  start_date text,                                 -- YYYY-MM-DD
  end_date text,
  note text not null default '',
  budget_line_id text,                             -- optional: which budget line their labor counts against
  version integer not null default 1,
  accepted_version integer,                        -- equal to version when the person has accepted this version
  accepted_at text,
  updated_by text references users (id),
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
create index if not exists deal_rates_project on deal_rates (project_id);

-- One timecard per person per work date.
create table if not exists timecards (
  id text primary key,
  project_id text not null references projects (id) on delete cascade,
  person_id text not null references people (id) on delete cascade,
  work_date text not null,                         -- YYYY-MM-DD
  call_min integer not null,
  meal1_out integer, meal1_in integer,
  meal2_out integer, meal2_in integer,
  wrap_min integer not null,
  kit_used integer not null default 0,
  note text not null default '',
  status text not null default 'draft' check (status in ('draft', 'submitted', 'dept_approved', 'approved', 'rejected')),
  submitted_at text,
  dept_approved_by text references users (id), dept_approved_at text,
  approved_by text references users (id), approved_at text,
  rejected_by text references users (id), rejected_at text,
  reject_reason text not null default '',
  approved_calc text,                              -- JSON snapshot of hours and pay at final approval (rate and rules then)
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  unique (person_id, work_date)
);
create index if not exists timecards_project on timecards (project_id, work_date);

-- Expenses. Submitted by a studio teammate (user_id) or a signed cast/crew member (person_id).
create table if not exists expenses (
  id text primary key,
  project_id text not null references projects (id) on delete cascade,
  user_id text references users (id),              -- who submitted (always the signed-in user)
  person_id text references people (id) on delete set null, -- set when submitted from their My work page
  submitter_name text not null default '',
  spent_on text not null,                          -- YYYY-MM-DD
  vendor text not null,
  amount_cents integer not null check (amount_cents > 0),
  category text not null,
  budget_line_id text,
  description text not null default '',
  paid_with text not null check (paid_with in ('petty_cash', 'company_card', 'own_money')),
  holder_key text,                                  -- petty cash: 'user:<id>' or 'person:<id>'
  receipt_url text not null default '',
  no_receipt_reason text not null default '',
  tags text not null default '[]',
  status text not null default 'submitted' check (status in ('submitted', 'approved', 'rejected', 'reimbursed')),
  decided_by text references users (id), decided_at text,
  reject_reason text not null default '',
  reimbursed_at text,
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
create index if not exists expenses_project on expenses (project_id, spent_on);

-- Petty cash floats issued to a holder and cash they hand back.
-- Balance = issued - returned - approved petty cash expenses by that holder.
create table if not exists petty_cash (
  id integer primary key autoincrement,
  project_id text not null references projects (id) on delete cascade,
  holder_key text not null,                         -- 'user:<id>' or 'person:<id>'
  holder_name text not null default '',
  kind text not null check (kind in ('issue', 'return')),
  amount_cents integer not null check (amount_cents > 0),
  on_date text not null,
  note text not null default '',
  created_by text references users (id),
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
create index if not exists petty_cash_project on petty_cash (project_id, holder_key);

-- Budget lines for the Live Budget Report.
create table if not exists budget_lines (
  id text primary key,
  project_id text not null references projects (id) on delete cascade,
  category text not null,
  name text not null,
  planned_cents integer not null default 0 check (planned_cents >= 0),
  position integer not null default 0,
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
create index if not exists budget_lines_project on budget_lines (project_id, category, position);
