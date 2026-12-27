// What You Got (module 'studio_list'): the choices and the small rules the screens and the Worker share.
export const ROLES = ['Writer', 'Director', 'Producer', '1st AD', 'Cinematographer', '1st AC', 'Gaffer', 'Grip/Electric', 'Sound Mixer', 'Boom Op', 'Art Department',
  'Wardrobe', 'HMU', 'Script Supervisor', 'PA', 'Driver', 'Craft Services', 'Editor/Colorist', 'Sound Designer', 'Actor'];
/** The department a role usually sits in, so nobody types it twice. */
const DEPARTMENTS = { Cinematographer: 'Camera', '1st AC': 'Camera', Gaffer: 'Grip & Electric', 'Grip/Electric': 'Grip & Electric', 'Sound Mixer': 'Sound', 'Boom Op': 'Sound', 'Art Department': 'Art',
  Wardrobe: 'Wardrobe', HMU: 'Hair & Makeup', '1st AD': 'Production', PA: 'Production', Producer: 'Production', Director: 'Production', Writer: 'Production', 'Script Supervisor': 'Production', Driver: 'Transport',
  'Craft Services': 'Craft Services', 'Editor/Colorist': 'Post', 'Sound Designer': 'Post' };
export const departmentFor = (roles) => roles.map((r) => DEPARTMENTS[r]).find(Boolean) || '';
export const GEAR_TYPES = ['Camera', 'Lenses', 'Lighting', 'Sound', 'Grip', 'Drone', 'Props', 'Wardrobe', 'Vehicle', 'Other'];
/** What it takes to use a place or a thing. Only "rented" costs money. */
export const SOURCES = { own: 'Ours', borrow: 'Borrowed', rent: 'Rented' };
export const KINDS = { person: 'People', place: 'Places', gear: 'Gear and things' };

/** Several roles written as one line, and back. */
export const joinRoles = (roles) => roles.join(', ');
export const splitRoles = (text) => mergeRoles(String(text ?? '').split(','));
/** One list of roles, each once, whatever the capitals. */
export function mergeRoles(...lists) {
  const seen = new Set(); const out = [];
  for (const r of lists.flat()) { const v = String(r ?? '').replace(/\s+/g, ' ').trim(); if (v && !seen.has(v.toLowerCase())) { seen.add(v.toLowerCase()); out.push(v); } }
  return out;
}
export const IMDB_RE = /^https:\/\/(www\.|m\.)?imdb\.com\/\S+$/;

/** Every word typed has to be somewhere on the card. */
export function matches(item, query) {
  const hay = [item.name, item.email, ...(item.roles || []), item.type, item.address, item.from, item.ownerName, item.notes, item.available].filter(Boolean).join(' ').toLowerCase();
  return String(query ?? '').toLowerCase().split(/\s+/).filter(Boolean).every((w) => hay.includes(w));
}

/** Gear under whoever it belongs to: the studio's own first, then each person's kit. */
export function byOwner(gear, studioName) {
  const groups = new Map();
  for (const g of gear) { const k = g.owner || ''; if (!groups.has(k)) groups.set(k, { owner: k, name: k ? g.ownerName : studioName, items: [] }); groups.get(k).items.push(g); }
  return [...groups.values()].sort((a, b) => (a.owner === '') - (b.owner === '') ? (a.owner === '' ? -1 : 1) : a.name.localeCompare(b.name));
}

/** "FX6, 3 primes and 2 more" */
export function kitLine(gear, max = 3) {
  const names = gear.map((g) => (g.count > 1 ? `${g.name} (${g.count})` : g.name));
  return names.length <= max ? names.join(', ') : `${names.slice(0, max).join(', ')} and ${names.length - max} more`;
}

/** How a place goes on a call sheet: its name, then where it is. */
export const placeLine = (p) => [p.name, p.address].filter(Boolean).join(', ');
