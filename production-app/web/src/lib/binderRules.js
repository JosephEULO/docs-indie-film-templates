// What the production binder keeps on the server, shared by both sides: where the footage is stored, line by line.
import { idOf, line, listOf, text } from './storyPlan.js';

export const LIMITS = { lines: 100, what: 120, where: 200, note: 500 };
/** A line with nothing in it isn't kept. */
export const cleanFootage = (raw) => listOf(raw, LIMITS.lines, (x, id) => { const o = { id, what: line(x.what, LIMITS.what), where: line(x.where, LIMITS.where), note: text(x.note, LIMITS.note).trim() }; return o.what || o.where || o.note ? o : null; });
export const FOLDER_IDS = ['story', 'legal', 'logistics', 'money', 'camera', 'assets', 'post', 'marketing', 'delivery'];
export const cleanFolders = (raw) => FOLDER_IDS.filter((id) => Array.isArray(raw) && raw.map(idOf).includes(id));
