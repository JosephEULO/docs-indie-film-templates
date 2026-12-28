// What You Got without a screen: a card's starting words, what gets sent, and where phone, mail and map links go.
import { SOURCES } from '../../../web/src/lib/studioList.js';
import { studioPages } from '../../../web/src/lib/pages.js';

export const ADD = { person: 'Add a person', place: 'Add a place', gear: 'Add gear' };
const BLANK = {
  person: { name: '', email: '', phone: '', roles: [], imdb: '', available: '', notes: '' },
  place: { name: '', address: '', source: 'own', from: '', parking: '', contact: '', phone: '', notes: '' },
  gear: { name: '', type: 'Camera', count: '1', owner: '', source: 'own', from: '', notes: '' },
};
/** What a card's form opens with. What someone gave on their own profile isn't mistaken for something typed here. */
export const draftOf = (kind, card) => Object.fromEntries(Object.entries(BLANK[kind]).map(([k, none]) => {
  const v = (card ? (card.typed && k in card.typed ? card.typed[k] : card[k]) : none) ?? none;
  return [k, k === 'count' ? String(v) : v];
}));
/** The words in a box they gave somewhere else: shown faintly, never saved as if typed. */
export const fromThem = (card, k) => (card?.typed && k in card.typed && !card.typed[k] && card[k] ? `${card[k]} (from them)` : undefined);
/** "Rented from Lens House". Nothing when it's their own, because that's the usual case and it costs nothing. */
export const sourceLine = (x) => (!x.source || x.source === 'own' ? '' : `${SOURCES[x.source]}${x.from ? ` from ${x.from}` : ''}`);
export const callTo = (phone) => `tel:${phone.replace(/[^\d+]/g, '')}`;
export const mapOf = (address) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;
/** The page bar on a studio's own screens: Story and Prep open what the studio has there, the rest wait for a project. */
export const studioBar = (id, on) => { const to = studioPages(id, on); return (page) => to(page)?.slice(1) ?? null; };
export const foldersOf = ({ people, places, gear, away }) => [
  { id: 'person', label: 'People', items: people }, { id: 'place', label: 'Places', items: places }, { id: 'gear', label: 'Gear & things', items: gear }, ...(away.length ? [{ id: 'away', label: 'Put away', items: away }] : []),
];
