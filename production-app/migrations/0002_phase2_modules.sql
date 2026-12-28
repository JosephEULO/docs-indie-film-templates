-- Phase 2 module switches that weren't in the first list. Joey's rule: every new module starts off.
-- (Chain of Title, Script Editor and the five call sheet add-ons already have rows from 0001.)
insert or ignore into app_modules (id, label, phase, enabled) values
  ('rates', 'Deal Memo Rates', 'phase2', 0),
  ('timecards', 'Timecards (export to payroll)', 'phase2', 0),
  ('expenses', 'Expenses & Petty Cash', 'phase2', 0),
  ('budget_report', 'Live Budget Report (budget vs actual)', 'later', 0);
update app_modules set label = 'Call time confirmations and resend' where id = 'cs_confirm';
