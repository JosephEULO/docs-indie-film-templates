// The React Native app's own rules: which layout a window gets, the schedule strip, and which screens a project opens.
import test from 'node:test';
import assert from 'node:assert/strict';
import { pickLayout, startOpen, docks } from '../native/src/lib/layout.js';
import { scheduleOf, day, span } from '../native/src/lib/schedule.js';
import { openScreens, SCREENS, ABOUT } from '../native/src/lib/screens.js';
import { PAGES } from '../web/src/lib/pages.js';

test('every size in the device standard gets the layout it asks for, and a Mac window gets the desk', () => {
  const sizes = [[382, 580, 'compact'], [594, 368, 'short'], [669, 867, 'wide'], [951, 585, 'two-pane'], [867, 669, 'two-pane'], [385, 571, 'compact'], [416, 657, 'compact'], [816, 616, 'two-pane'], [616, 816, 'wide'], [802, 802, 'two-pane'],
    [360, 780, 'compact'], [780, 360, 'short'], [440, 956, 'compact'], [956, 440, 'short'], [756, 1158, 'wide'], [1158, 756, 'two-pane'], [820, 1180, 'two-pane'], [834, 1210, 'two-pane'], [1376, 1032, 'desk'], [1440, 800, 'desk'], [1728, 1000, 'desk']];
  for (const [width, height, want] of sizes) assert.equal(pickLayout({ width, height }), want, `${width} x ${height}`);
});
test('panels start open only where they fit beside the work', () => {
  assert.deepEqual(startOpen('desk', 800), { left: true, right: true, schedule: true });
  assert.deepEqual(startOpen('compact', 900), { left: false, right: false, schedule: false });
  assert.equal(docks('two-pane', 'left'), true); assert.equal(docks('two-pane', 'right'), false); assert.equal(docks('compact', 'left'), false);
  assert.equal(docks('desk', 'right'), true); assert.equal(docks('desk', 'account'), false);
});
const film = { created_at: '2026-12-27T17:04:34Z', dates: { shootStart: '2027-01-15', shootEnd: '2027-01-17', lock: '2027-03-15' }, settings: { delivery: { actor: { fullTrigger: 'picture_lock', fullDays: 30 } } } };
test('the schedule is made only from the project\'s own dates', () => {
  const s = scheduleOf(film, Date.parse('2027-01-02T12:00:00Z'));
  assert.deepEqual(s.clips.map((c) => [c.track, c.days]), [['prep', 19], ['shoot', 3], ['post', 56], ['delivery', 30]]);
  assert.ok(s.clips.every((c) => c.x >= 0 && c.x + c.w <= 1)); assert.ok(s.today > s.clips[0].x && s.today < s.clips[1].x);
  assert.deepEqual(s.ticks.map((t) => t.label), ['Jan 2027', 'Feb', 'Mar', 'Apr']);
  assert.equal(scheduleOf({ dates: {} }), null); assert.equal(scheduleOf(null), null);
  assert.deepEqual(scheduleOf({ dates: { shootStart: '2027-01-15' } }).clips.map((c) => [c.track, c.days]), [['shoot', 1]]);
  assert.equal(scheduleOf(film, Date.parse('2029-01-02')).today, null); assert.equal(day('2027-01-15'), 'Jan 15, 2027'); assert.equal(day(''), '');
  assert.equal(span('2027-01-15', '2027-01-17'), 'Jan 15 to 17, 2027'); assert.equal(span('2027-01-30', '2027-02-02'), 'Jan 30 to Feb 2, 2027'); assert.equal(span('2026-12-30', '2027-01-02'), 'Dec 30, 2026 to Jan 2, 2027'); assert.equal(span('2027-01-15', null), 'Jan 15, 2027');
});
test('a project opens the screens whose module is on, and Settings only for producers', () => {
  const mods = [{ id: 'cast', on: true }, { id: 'timecards', on: true }, { id: 'script', on: false }];
  assert.deepEqual(openScreens(mods, true), ['cast', 'pay', 'modules', 'settings']); assert.deepEqual(openScreens(mods, false), ['cast', 'pay', 'modules']);
  for (const r of PAGES.flatMap((p) => p.rooms)) { assert.ok(SCREENS.some((s) => s.id === r), r); assert.ok(ABOUT[r], r); }
});
