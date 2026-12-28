// One shoot day being worked on: its call sheet and its production report. Both save by themselves (see draft.js), and are kept for the
// project, so the panel, the paper beside it and an unfolded phone all show the same day.
import { get, patch, put } from './api.js';
import { makeDraft } from './draft.js';

export function dayOf(kept, id) {
  const at = `calls:${id}`;
  kept[at] ??= {
    sheet: makeDraft({ load: () => get(`/api/callsheets/${id}`), pick: (r) => ({ data: r.data, date: r.sheet.date || '', totalDays: String(r.sheet.totalDays) }), save: async (n) => { await patch(`/api/callsheets/${id}`, n); } }),
    report: makeDraft({ load: () => get(`/api/callsheets/${id}/report`), pick: (r) => r.report.actuals, save: (actuals) => put(`/api/callsheets/${id}/report`, { actuals }) }),
  };
  return kept[at];
}
/** The sheet as it reads now, with what's typed and not saved yet. */
export const asTyped = ({ all, now }) => ({ ...all, data: now.data, sheet: { ...all.sheet, date: now.date, totalDays: Math.max(all.sheet.dayNumber, Number(now.totalDays) || 1) } });
