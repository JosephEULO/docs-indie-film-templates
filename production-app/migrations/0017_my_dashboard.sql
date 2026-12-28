-- A dashboard for each person (Dec 27, 2026). Adds one switch, off; no table is added and no existing row is changed.
-- The code is safe without it: with the switch missing, signing in opens the first studio, as before.
insert or ignore into app_modules (id, label, phase, enabled) values ('my_dashboard', 'A dashboard for each person', 'phase2', 0);
