-- Story board, timeline and character bible (Dec 27, 2026). Adds five columns to story_plans and one switch, off; no existing row
-- is changed. It needs 0013. The beats themselves stay in story_plans.beats, so the list and the board are always the same beats.
-- The code is safe without it: with the switch missing, nothing about the module shows and nothing writes the columns.
alter table story_plans add column stories text not null default '[]';   -- JSON, in order, the A story first: { id, name, tint }
alter table story_plans add column groups text not null default '[]';    -- JSON: beats that move as one piece: { id, name }
alter table story_plans add column people text not null default '[]';    -- JSON: the character bible, a page for each character
alter table story_plans add column links text not null default '[]';     -- JSON: { id, from, to, kind }, a setup and its payoff or a cause and its effect
alter table story_plans add column happens text not null default '[]';   -- JSON: beat ids in the order things happened, when that isn't the order we see them

insert or ignore into app_modules (id, label, phase, enabled) values
  ('story_board', 'Story board, timeline and characters', 'phase2', 0);
