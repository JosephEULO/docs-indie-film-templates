// The five pages along the bottom (module 'pages'), in the order a film is made, and the screens that open from each.
// Page names and what sits on each one are a proposal, kept here in one place so they're easy to change.
export const PAGES = [
  { id: 'story', label: 'Story', rooms: ['idea', 'plan', 'board', 'vision', 'editor', 'cot'], next: 'The review comes to this page when it\'s built.' },
  { id: 'prep', label: 'Prep', rooms: ['business', 'script', 'vision', 'shots', 'cast', 'pay'], next: 'The schedule, floor plans and the two budgets come to this page as each one is built.' },
  { id: 'shoot', label: 'Shoot', rooms: ['calls', 'pay', 'expenses', 'budget'], next: 'The slate and the shoot day view come to this page as each one is built.' },
  { id: 'post', label: 'Post', rooms: ['vision'], next: 'Footage, cuts, color and sound come to this page as each one is built.' },
  { id: 'delivery', label: 'Delivery', rooms: ['cast', 'cot', 'binder'], next: 'Actor packages, the film page and festivals come to this page as each one is built.' },
];

/** Screens that belong to the whole project, not to one page. */
export const OFF_PAGE = ['dates', 'modules', 'settings'];
const BY_STATUS = { Development: 'story', 'Pre-production': 'prep', Production: 'shoot', Post: 'post', Delivery: 'delivery' };
const page = (id) => PAGES.find((p) => p.id === id);

/** A page's screens that are switched on, in order. `open` holds the ids of every screen that is on. */
export const roomsOf = (pageId, open) => (page(pageId)?.rooms ?? []).filter((r) => open.includes(r));

/**
 * Which page and screen an address opens. `tab` is a page ("prep"), a screen ("shots"), or empty. Some screens open from two
 * pages, so the page someone was last on (`last`) wins when it has that screen. With no address, the project's phase picks.
 */
export function placeFor({ tab, last, open, status }) {
  if (OFF_PAGE.includes(tab) && open.includes(tab)) return { page: null, tab };
  if (page(tab)) return { page: tab, tab: roomsOf(tab, open)[0] ?? null };
  if (tab && open.includes(tab)) {
    const home = page(last)?.rooms.includes(tab) ? last : PAGES.find((p) => p.rooms.includes(tab))?.id;
    if (home) return { page: home, tab };
  }
  const start = page(last) ? last : BY_STATUS[status] ?? 'story';
  return { page: start, tab: roomsOf(start, open)[0] ?? null };
}

/** The bar on a studio's own screens, before there is a project: only the pages that have something at studio level open. */
export const studioPages = (studioId, { story, list }) => (id) => (id === 'story' && story ? `#/studio/${studioId}/story` : id === 'prep' && list ? `#/studio/${studioId}/list` : null);
