-- The script beside its beats (Dec 27, 2026). Adds one column to editor_docs and one switch, off; no existing row is changed. It needs
-- 0006 and 0013. Which line a beat starts on is saved in the script itself, on the line. This column is only a list of what's in each
-- script, so the story board can say which pages a beat has without opening them.
-- The code is safe without it: with the switch missing, nothing about the module shows and nothing writes the column.
alter table editor_docs add column beats text not null default '[]';   -- JSON, in script order: { id, eighths }

insert or ignore into app_modules (id, label, phase, enabled) values
  ('beat_script', 'Script beside its beats', 'phase2', 0);
