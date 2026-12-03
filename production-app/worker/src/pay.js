// Pay math for Deal Memo Rates, Timecards and the Live Budget Report. Pure functions only (no database,
// no Worker APIs), so the Worker, the tests and the web app can all use the same numbers.
//
// Money is always whole cents. Times are minutes after midnight; a time earlier than the call time means the
// next day (a wrap at 1:30 AM after a 4 PM call is 25:30 on the clock).
//
// The app is not the employer of record and runs no payroll: these figures are estimates for the producer and
// a clean export for whoever does run payroll.

/** One list of budget categories, shared by expenses, budget lines and the labor mapping below. */
export const BUDGET_CATEGORIES = ['Above the line', 'Cast', 'Crew labor', 'Camera', 'Grip & Electric', 'Sound', 'Art & Props', 'Wardrobe',
  'Hair & Makeup', 'Locations', 'Transportation', 'Catering & Craft', 'Post-production', 'Music', 'Insurance', 'Marketing & Festivals', 'Other'];

export const RATE_UNITS = ['hour', 'day', 'week', 'flat'];
export const KIT_UNITS = ['day', 'week', 'flat'];

/** Project pay rules. Overtime after 8 hours at 1.5x, after 12 hours at 2x, a meal penalty after 6 hours without a meal. */
export const DEFAULT_RULES = { ot1AfterMin: 480, ot2AfterMin: 720, mealAfterMin: 360, mealPenaltyCents: 0 };

/** A weekly rate or weekly kit fee covers this many shoot days (one fifth of it per day worked). */
export const DAYS_PER_WEEK = 5;

const DAY = 1440;

/** Cleans pay rules from a form. Returns { rules } or { error }. */
export function cleanRules(input = {}) {
  const r = { ...DEFAULT_RULES };
  const mins = (k) => (input[k] === undefined || input[k] === null || input[k] === '' ? r[k] : Math.round(Number(input[k])));
  r.ot1AfterMin = mins('ot1AfterMin');
  r.ot2AfterMin = mins('ot2AfterMin');
  r.mealAfterMin = mins('mealAfterMin');
  r.mealPenaltyCents = input.mealPenaltyCents === undefined || input.mealPenaltyCents === '' ? r.mealPenaltyCents : Math.round(Number(input.mealPenaltyCents));
  if (![r.ot1AfterMin, r.ot2AfterMin, r.mealAfterMin, r.mealPenaltyCents].every(Number.isFinite)) return { error: 'Use numbers for the pay rules.' };
  if (r.ot1AfterMin < 60 || r.ot1AfterMin > DAY) return { error: 'Overtime should start somewhere between 1 and 24 hours.' };
  if (r.ot2AfterMin <= r.ot1AfterMin || r.ot2AfterMin > DAY) return { error: 'Double time has to start after time and a half (24 hours at most).' };
  if (r.mealAfterMin < 60 || r.mealAfterMin > DAY) return { error: 'The meal rule should be between 1 and 24 hours.' };
  if (r.mealPenaltyCents < 0 || r.mealPenaltyCents > 100000) return { error: 'The meal penalty amount looks off.' };
  return { rules: r };
}

/** "12.50" or "$1,200" to cents. Returns null for blank or not a number. */
export function parseMoney(v) {
  if (v === null || v === undefined) return null;
  if (typeof v === 'number') return Number.isFinite(v) ? Math.round(v * 100) : null;
  const s = String(v).replace(/[$,\s]/g, '');
  if (!s || !/^-?\d*(\.\d{0,2})?$/.test(s) || s === '.' || s === '-') return null;
  return Math.round(Number(s) * 100);
}

/** Cents to "$1,234.56" (negative as "-$12.00"). */
export function fmtMoney(cents) {
  const c = Math.round(Number(cents) || 0);
  const abs = Math.abs(c);
  const d = Math.floor(abs / 100).toLocaleString('en-US');
  return `${c < 0 ? '-' : ''}$${d}.${String(abs % 100).padStart(2, '0')}`;
}

/** Cents to "1234.56" for spreadsheets. */
export const plainMoney = (cents) => (Math.round(Number(cents) || 0) / 100).toFixed(2);

/** Minutes to hours as a number with two decimals (510 -> 8.5). */
export const hours = (min) => Math.round(((Number(min) || 0) / 60) * 100) / 100;

/** "HH:MM" (24 hour) to minutes after midnight, or null. */
export function parseClock(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? Math.round(v) : null;
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(v ?? '').trim());
  if (!m) return null;
  const h = Number(m[1]), mi = Number(m[2]);
  if (h > 23 || mi > 59) return null;
  return h * 60 + mi;
}

/** Minutes after midnight (may be past 24:00) to "7:30 AM". */
export function clockLabel(min) {
  if (min === null || min === undefined) return '';
  const m = ((Math.round(min) % DAY) + DAY) % DAY;
  let h = Math.floor(m / 60); const ap = h >= 12 ? 'PM' : 'AM'; h = h % 12 || 12;
  return `${h}:${String(m % 60).padStart(2, '0')} ${ap}`;
}

/**
 * Puts a day's times in order on one clock, starting at the call time. Times earlier than the call are the next day.
 * Input: { call, meal1Out, meal1In, meal2Out, meal2In, wrap } in minutes after midnight (0-1439); meals optional.
 * Returns { times } or { error } with a plain sentence.
 */
export function normalizeDay(card) {
  const call = card.call;
  if (!Number.isInteger(call) || call < 0 || call >= DAY) return { error: 'Add your call time.' };
  if (!Number.isInteger(card.wrap) || card.wrap < 0 || card.wrap >= DAY) return { error: 'Add your wrap time.' };
  const after = (t) => (t === null || t === undefined ? null : t < call ? t + DAY : t);
  for (const k of ['meal1Out', 'meal1In', 'meal2Out', 'meal2In']) {
    const v = card[k];
    if (v !== null && v !== undefined && (!Number.isInteger(v) || v < 0 || v >= DAY)) return { error: 'One of the meal times isn\'t a time.' };
  }
  const t = { call, meal1Out: after(card.meal1Out), meal1In: after(card.meal1In), meal2Out: after(card.meal2Out), meal2In: after(card.meal2In), wrap: after(card.wrap) };
  if (t.wrap === call) return { error: 'Wrap can\'t be the same as call.' };
  if ((t.meal1Out === null) !== (t.meal1In === null)) return { error: 'Add both times for your meal break (out and back in).' };
  if ((t.meal2Out === null) !== (t.meal2In === null)) return { error: 'Add both times for your second meal (out and back in).' };
  if (t.meal2Out !== null && t.meal1Out === null) return { error: 'Put your first meal in the first meal boxes.' };
  const seq = [t.call, t.meal1Out, t.meal1In, t.meal2Out, t.meal2In, t.wrap].filter((x) => x !== null);
  for (let i = 1; i < seq.length; i++) {
    if (seq[i] <= seq[i - 1]) return { error: 'The times are out of order. They should go call, meal out, meal in, then wrap.' };
  }
  return { times: t };
}

/**
 * Hours for one day under the project's rules.
 * Meal penalties: each time more than `mealAfterMin` goes by on the clock without a meal counts one penalty
 * (6 hours 1 minute = 1, 12 hours 1 minute = 2), counted separately for each stretch between meals.
 * Overtime is daily: worked minutes past `ot1AfterMin` are time and a half, past `ot2AfterMin` double time.
 */
export function computeDay(card, rules = DEFAULT_RULES) {
  const n = normalizeDay(card);
  if (n.error) return { error: n.error };
  const t = n.times;
  const span = t.wrap - t.call;
  const meals = [];
  if (t.meal1Out !== null) meals.push([t.meal1Out, t.meal1In]);
  if (t.meal2Out !== null) meals.push([t.meal2Out, t.meal2In]);
  const mealMin = meals.reduce((s, [o, i]) => s + (i - o), 0);
  const worked = span - mealMin;
  const stretches = [];
  let start = t.call;
  for (const [o, i] of meals) { stretches.push(o - start); start = i; }
  stretches.push(t.wrap - start);
  const after = rules.mealAfterMin || DEFAULT_RULES.mealAfterMin;
  const mealPenalties = stretches.reduce((s, len) => s + Math.max(0, Math.ceil(len / after) - 1), 0);
  const regular = Math.min(worked, rules.ot1AfterMin);
  const ot15 = Math.max(0, Math.min(worked, rules.ot2AfterMin) - rules.ot1AfterMin);
  const ot2 = Math.max(0, worked - rules.ot2AfterMin);
  const warnings = [];
  if (mealPenalties) warnings.push(`${mealPenalties} meal penalt${mealPenalties === 1 ? 'y' : 'ies'}`);
  if (ot15 || ot2) warnings.push('Overtime');
  if (t.wrap >= DAY) warnings.push('Wrapped after midnight');
  return { times: t, spanMin: span, mealMin, workedMin: worked, regularMin: regular, ot15Min: ot15, ot2Min: ot2, mealPenalties, warnings };
}

/**
 * What one day pays, from the person's rate. `rate` is { deferred, rateCents, rateUnit, kitCents, kitUnit } or null.
 * - hour: regular hours x rate, plus 1.5x and 2x hours at those multiples.
 * - day: the day rate (paid in full even on a short day), plus overtime on an hourly figure of day rate / regular hours.
 * - week: one fifth of the weekly rate for each day worked, plus overtime on weekly rate / (5 x regular hours).
 * - flat: a buyout paid once for the whole job, so a day adds no labor pay and no overtime (hours still show).
 * - deferred (no cash rate): hours only, no labor pay.
 * Kit fee (only when the kit was used that day): per day in full, per week one fifth per day, flat paid once (not per day).
 * Meal penalties are added at the project's amount per penalty.
 */
export function payForDay(calc, rate, rules = DEFAULT_RULES, kitUsed = false) {
  const out = { hourlyCents: null, laborCents: 0, otCents: 0, kitCents: 0, penaltyCents: 0, grossCents: 0, notes: [] };
  if (!calc || calc.error) return out;
  out.penaltyCents = calc.mealPenalties * (rules.mealPenaltyCents || 0);
  if (!rate) { out.notes.push('No rate set yet'); out.grossCents = out.penaltyCents; return out; }
  const regHours = rules.ot1AfterMin / 60;
  const ot = (hourly) => Math.round(hourly * (calc.ot15Min / 60) * 1.5 + hourly * (calc.ot2Min / 60) * 2);
  if (rate.deferred) {
    out.notes.push('Deferred: hours only');
  } else if (rate.rateUnit === 'hour') {
    out.hourlyCents = rate.rateCents;
    out.laborCents = Math.round(rate.rateCents * (calc.regularMin / 60));
    out.otCents = ot(rate.rateCents);
  } else if (rate.rateUnit === 'day') {
    const hourly = rate.rateCents / regHours;
    out.hourlyCents = Math.round(hourly);
    out.laborCents = rate.rateCents;
    out.otCents = ot(hourly);
  } else if (rate.rateUnit === 'week') {
    const hourly = rate.rateCents / (DAYS_PER_WEEK * regHours);
    out.hourlyCents = Math.round(hourly);
    out.laborCents = Math.round(rate.rateCents / DAYS_PER_WEEK);
    out.otCents = ot(hourly);
  } else if (rate.rateUnit === 'flat') {
    out.notes.push(`Flat fee of ${fmtMoney(rate.rateCents)} is paid once, not per day`);
  }
  if (kitUsed && rate.kitCents > 0) {
    if (rate.kitUnit === 'day') out.kitCents = rate.kitCents;
    else if (rate.kitUnit === 'week') out.kitCents = Math.round(rate.kitCents / DAYS_PER_WEEK);
    else if (rate.kitUnit === 'flat') out.notes.push(`Flat kit fee of ${fmtMoney(rate.kitCents)} is paid once, not per day`);
  }
  out.grossCents = out.laborCents + out.otCents + out.kitCents + out.penaltyCents;
  return out;
}

/** The one-time amounts (flat fee, flat kit fee) a rate adds once the person has worked at least one approved day. */
export function oneTimeCents(rate, anyKitUsed) {
  if (!rate) return { laborCents: 0, kitCents: 0 };
  return {
    laborCents: !rate.deferred && rate.rateUnit === 'flat' ? rate.rateCents : 0,
    kitCents: rate.kitUnit === 'flat' && anyKitUsed ? rate.kitCents : 0,
  };
}

// Department to budget category. Cast always go to Cast; anyone else falls back to Crew labor.
const DEPT_MAP = [
  [/assistant director|\b(1st|2nd|first|second) ad\b|\bad\b|production assistant|\bpa\b|script super/i, 'Crew labor'],
  [/camera|cinemat|\bdp\b|\bdop\b|\bac\b|1st ac|2nd ac|\bdit\b|photograph/i, 'Camera'],
  [/director|directing|producer|producing|writer|writing|screenwrit|showrun|executive/i, 'Above the line'],
  [/grip|electric|lighting|gaffer|\bg&e\b|\bg ?& ?e\b/i, 'Grip & Electric'],
  [/sound|audio|boom|mixer/i, 'Sound'],
  [/\bart\b|prop|set dec|production design|construction|scenic/i, 'Art & Props'],
  [/wardrobe|costume/i, 'Wardrobe'],
  [/hair|make ?up|\bhmu\b|mua/i, 'Hair & Makeup'],
  [/location/i, 'Locations'],
  [/transport|driver|teamster/i, 'Transportation'],
  [/cater|craft/i, 'Catering & Craft'],
  [/post|edit|color|vfx|visual effect|\bdi\b/i, 'Post-production'],
  [/music|compos/i, 'Music'],
];

/** The budget category a person's labor counts under: their rate's budget line category if set, else their department. */
export function laborCategory(person, lineCategory = null) {
  if (lineCategory && BUDGET_CATEGORIES.includes(lineCategory)) return lineCategory;
  if (person?.kind === 'actor') return 'Cast';
  const d = `${person?.department || ''} ${person?.role || ''}`;
  for (const [re, cat] of DEPT_MAP) if (re.test(d)) return cat;
  return 'Crew labor';
}

/** YYYY-MM-DD of the Sunday that starts the payroll week holding `ymd`. */
export function weekStart(ymd) {
  const d = new Date(ymd + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() - d.getUTCDay());
  return d.toISOString().slice(0, 10);
}

export function addDays(ymd, n) {
  const d = new Date(ymd + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/**
 * A CSV cell: quoted when needed, and never able to start a spreadsheet formula (= + - @ get a leading ').
 * A plain number like -12.50 is left alone, since a spreadsheet reads it as a number, not a formula.
 */
export function csvCell(v) {
  let s = v === null || v === undefined ? '' : String(v);
  if (/^[=+\-@\t\r]/.test(s) && !/^-\d+(\.\d+)?$/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Rows (arrays) to CSV text with Windows line endings, which every spreadsheet and payroll import reads. */
export const toCsv = (rows) => rows.map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
