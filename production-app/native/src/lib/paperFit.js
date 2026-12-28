// Whether a table on paper still fits side by side, or reads better with each row stacked.
const GAP = 10; const LEAST = 88;

/** True when the columns that share what's left would be too thin to hold a word. `room` is the page's width inside its margins. */
export function stacks(b, room) {
  const set = b.head.map((_, i) => b.widths?.[i] || 0); const open = set.filter((n) => !n).length;
  const left = room - set.reduce((t, n) => t + n, 0) - GAP * (set.length - 1);
  return open ? left / open < LEAST : left < 0;
}
