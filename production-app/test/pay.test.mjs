// Unit tests for the pay math (worker/src/pay.js). Pure functions, no Worker needed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeDay, payForDay, normalizeDay, cleanRules, parseMoney, fmtMoney, parseClock, laborCategory, weekStart, csvCell, toCsv, oneTimeCents,
  DEFAULT_RULES, BUDGET_CATEGORIES,
} from '../worker/src/pay.js';

const T = (h, m = 0) => h * 60 + m;
const rules = { ...DEFAULT_RULES, mealPenaltyCents: 2500 };

test('budget categories: one list of 17, in the agreed order', () => {
  assert.equal(BUDGET_CATEGORIES.length, 17);
  assert.equal(BUDGET_CATEGORIES[0], 'Above the line');
  assert.equal(BUDGET_CATEGORIES.at(-1), 'Other');
});

test('a plain 10 hour day with a half hour lunch: 9.5 worked, 1.5 at time and a half, no penalties', () => {
  const c = computeDay({ call: T(7), meal1Out: T(12), meal1In: T(12, 30), wrap: T(17) }, rules);
  assert.equal(c.workedMin, 570);
  assert.equal(c.regularMin, 480);
  assert.equal(c.ot15Min, 90);
  assert.equal(c.ot2Min, 0);
  assert.equal(c.mealPenalties, 0);
});

test('a long day: double time after 12 hours and a meal penalty for each stretch over 6 hours', () => {
  const c = computeDay({ call: T(7), meal1Out: T(13, 30), meal1In: T(14), wrap: T(22) }, rules);
  assert.equal(c.workedMin, 870); // 14.5 hours
  assert.equal(c.regularMin, 480);
  assert.equal(c.ot15Min, 240);
  assert.equal(c.ot2Min, 150);
  assert.equal(c.mealPenalties, 2); // 6.5h before lunch, 8h after
  const p = payForDay(c, { deferred: false, rateCents: 40000, rateUnit: 'day', kitCents: 5000, kitUnit: 'day' }, rules, true);
  assert.equal(p.hourlyCents, 5000); // $400 / 8 regular hours
  assert.equal(p.laborCents, 40000);
  assert.equal(p.otCents, 30000 + 25000); // 4h x $75 + 2.5h x $100
  assert.equal(p.kitCents, 5000);
  assert.equal(p.penaltyCents, 5000);
  assert.equal(p.grossCents, 105000);
});

test('meal penalties: exactly 6 hours is fine, 6:01 is one, 12:01 with no meal is two', () => {
  assert.equal(computeDay({ call: T(8), wrap: T(14) }, rules).mealPenalties, 0);
  assert.equal(computeDay({ call: T(8), wrap: T(14, 1) }, rules).mealPenalties, 1);
  assert.equal(computeDay({ call: T(8), wrap: T(20, 1) }, rules).mealPenalties, 2);
  // Second meal resets the clock again.
  const c = computeDay({ call: T(6), meal1Out: T(12), meal1In: T(12, 30), meal2Out: T(18, 30), meal2In: T(19), wrap: T(23) }, rules);
  assert.equal(c.mealPenalties, 0);
  assert.equal(c.mealMin, 60);
  assert.equal(c.workedMin, 960);
});

test('wraps past midnight count on the same clock', () => {
  const c = computeDay({ call: T(16), meal1Out: T(22), meal1In: T(22, 30), wrap: T(2) }, rules);
  assert.equal(c.spanMin, 600);
  assert.equal(c.workedMin, 570);
  assert.equal(c.mealPenalties, 0); // 6h exactly before the meal, 3.5h after
  assert.ok(c.warnings.includes('Wrapped after midnight'));
  // A meal after midnight too.
  const d = computeDay({ call: T(18), meal1Out: T(0, 30), meal1In: T(1), wrap: T(4) }, rules);
  assert.equal(d.workedMin, 570);
  assert.equal(d.mealPenalties, 1); // 6.5h before the meal
});

test('times out of order or half a meal are refused with a plain sentence', () => {
  assert.match(normalizeDay({ call: T(8), meal1Out: T(13), meal1In: T(12), wrap: T(18) }).error, /out of order/);
  assert.match(normalizeDay({ call: T(8), meal1Out: T(13), wrap: T(18) }).error, /both times/);
  assert.match(normalizeDay({ call: T(8), wrap: T(8) }).error, /same as call/);
  assert.match(normalizeDay({ wrap: T(8) }).error, /call time/);
  assert.match(normalizeDay({ call: T(8), meal2Out: T(13), meal2In: T(14), wrap: T(18) }).error, /first meal/);
  assert.match(computeDay({ call: T(8), meal1Out: T(3), meal1In: T(4), wrap: T(2) }, rules).error, /out of order/);
});

test('hourly pay: regular, 1.5x and 2x hours at the hourly rate', () => {
  const c = computeDay({ call: T(6), wrap: T(19) }, { ...rules, mealAfterMin: 1440 }); // 13h, no meal rule
  const p = payForDay(c, { rateCents: 3000, rateUnit: 'hour', kitCents: 0, kitUnit: 'day' }, rules, false);
  assert.equal(p.laborCents, 24000); // 8 x $30
  assert.equal(p.otCents, 4 * 4500 + 1 * 6000); // 4h x $45 + 1h x $60
  assert.equal(p.grossCents, 24000 + 24000);
});

test('day rate is paid in full on a short day', () => {
  const c = computeDay({ call: T(9), wrap: T(13) }, rules);
  const p = payForDay(c, { rateCents: 25000, rateUnit: 'day', kitCents: 0, kitUnit: 'day' }, rules, false);
  assert.equal(p.laborCents, 25000);
  assert.equal(p.otCents, 0);
});

test('weekly rate: a fifth of the week per day, overtime from weekly / 40 hours', () => {
  const c = computeDay({ call: T(8), meal1Out: T(13), meal1In: T(13, 30), wrap: T(18, 30) }, rules); // 10h worked
  const p = payForDay(c, { rateCents: 200000, rateUnit: 'week', kitCents: 50000, kitUnit: 'week' }, rules, true);
  assert.equal(p.laborCents, 40000);
  assert.equal(p.hourlyCents, 5000);
  assert.equal(p.otCents, 2 * 7500);
  assert.equal(p.kitCents, 10000);
});

test('flat fee and deferred: hours only per day, flat amounts counted once', () => {
  const c = computeDay({ call: T(8), wrap: T(20) }, { ...rules, mealPenaltyCents: 0 });
  const flat = payForDay(c, { rateCents: 150000, rateUnit: 'flat', kitCents: 30000, kitUnit: 'flat' }, { ...rules, mealPenaltyCents: 0 }, true);
  assert.equal(flat.laborCents + flat.otCents + flat.kitCents, 0);
  assert.equal(flat.notes.length, 2);
  assert.deepEqual(oneTimeCents({ rateCents: 150000, rateUnit: 'flat', kitCents: 30000, kitUnit: 'flat' }, true), { laborCents: 150000, kitCents: 30000 });
  assert.deepEqual(oneTimeCents({ rateCents: 150000, rateUnit: 'flat', kitCents: 30000, kitUnit: 'flat' }, false), { laborCents: 150000, kitCents: 0 });
  const def = payForDay(c, { deferred: true, rateCents: 0, rateUnit: 'day', kitCents: 0, kitUnit: 'day' }, rules, false);
  assert.equal(def.laborCents, 0);
  assert.equal(def.grossCents, def.penaltyCents);
  assert.match(def.notes[0], /Deferred/);
  assert.deepEqual(oneTimeCents({ deferred: true, rateCents: 0, rateUnit: 'flat', kitCents: 0, kitUnit: 'day' }, false), { laborCents: 0, kitCents: 0 });
});

test('kit fee only on days the kit was used; no rate means penalties only', () => {
  const c = computeDay({ call: T(8), wrap: T(15) }, rules);
  assert.equal(payForDay(c, { rateCents: 30000, rateUnit: 'day', kitCents: 5000, kitUnit: 'day' }, rules, false).kitCents, 0);
  const none = payForDay(c, null, rules, true);
  assert.equal(none.grossCents, 2500);
  assert.equal(none.notes[0], 'No rate set yet');
});

test('custom rules: OT after 10, 2x after 14', () => {
  const r = cleanRules({ ot1AfterMin: 600, ot2AfterMin: 840, mealAfterMin: 360, mealPenaltyCents: 1000 }).rules;
  const c = computeDay({ call: T(6), meal1Out: T(12), meal1In: T(12, 30), wrap: T(21, 30) }, r); // 15h worked
  assert.equal(c.regularMin, 600);
  assert.equal(c.ot15Min, 240);
  assert.equal(c.ot2Min, 60);
  assert.match(cleanRules({ ot1AfterMin: 600, ot2AfterMin: 600 }).error, /Double time/);
  assert.match(cleanRules({ ot1AfterMin: 10 }).error, /Overtime/);
  assert.deepEqual(cleanRules({}).rules, DEFAULT_RULES);
});

test('money and clock parsing', () => {
  assert.equal(parseMoney('12.50'), 1250);
  assert.equal(parseMoney('$1,200'), 120000);
  assert.equal(parseMoney(''), null);
  assert.equal(parseMoney('abc'), null);
  assert.equal(parseMoney('1.234'), null);
  assert.equal(parseMoney(3.5), 350);
  assert.equal(fmtMoney(123456), '$1,234.56');
  assert.equal(fmtMoney(-500), '-$5.00');
  assert.equal(parseClock('07:30'), 450);
  assert.equal(parseClock('24:00'), null);
  assert.equal(parseClock('7pm'), null);
});

test('department to budget category', () => {
  assert.equal(laborCategory({ kind: 'actor', department: 'Cast' }), 'Cast');
  assert.equal(laborCategory({ kind: 'crew', department: 'Camera' }), 'Camera');
  assert.equal(laborCategory({ kind: 'crew', department: '', role: 'Gaffer' }), 'Grip & Electric');
  assert.equal(laborCategory({ kind: 'crew', department: 'Hair & makeup' }), 'Hair & Makeup');
  assert.equal(laborCategory({ kind: 'crew', department: 'Sound' }), 'Sound');
  assert.equal(laborCategory({ kind: 'crew', department: 'Production', role: 'Producer' }), 'Above the line');
  assert.equal(laborCategory({ kind: 'crew', department: 'Production', role: 'PA' }), 'Crew labor');
  assert.equal(laborCategory({ kind: 'crew', department: 'Camera' }, 'Above the line'), 'Above the line');
});

test('payroll weeks start on Sunday', () => {
  assert.equal(weekStart('2026-12-03'), '2026-11-29'); // a Thursday
  assert.equal(weekStart('2026-11-29'), '2026-11-29');
  assert.equal(weekStart('2026-12-05'), '2026-11-29');
});

test('CSV cells never start a formula, and quote commas and quotes', () => {
  assert.equal(csvCell('=SUM(A1)'), "'=SUM(A1)");
  assert.equal(csvCell('+1'), "'+1");
  assert.equal(csvCell('-cmd'), "'-cmd");
  assert.equal(csvCell('@here'), "'@here");
  assert.equal(csvCell('-12.50'), '-12.50'); // a number stays a number
  assert.equal(csvCell('Lin, Ava'), '"Lin, Ava"');
  assert.equal(csvCell('say "hi"'), '"say ""hi"""');
  assert.equal(csvCell('=1,2'), `"'=1,2"`);
  assert.equal(toCsv([['a', 'b'], [1, null]]), 'a,b\r\n1,\r\n');
});
