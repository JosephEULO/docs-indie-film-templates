// Calendar days as plain "2027-01-15" text, so no time zone can move them.
const two = (n) => String(n).padStart(2, '0');
export const ymd = (y, m, d) => `${y}-${two(m + 1)}-${two(d)}`;
export const todayIs = (now = new Date()) => ymd(now.getFullYear(), now.getMonth(), now.getDate());
export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** A month as rows of seven, Sunday first, with null where the week belongs to another month. */
export function weeksOf(y, m) {
  const lead = new Date(Date.UTC(y, m, 1)).getUTCDay(); const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  const cells = [...Array(lead).fill(null), ...Array.from({ length: last }, (_, i) => ymd(y, m, i + 1))];
  while (cells.length % 7) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));
}
/** The month before or after. */
export const stepMonth = ([y, m], by) => { const n = y * 12 + m + by; return [Math.floor(n / 12), ((n % 12) + 12) % 12]; };
