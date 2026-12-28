// Where things are, from public services that need no key: the US Census Bureau for a street address, Open-Meteo for a town and its time
// zone, and the government's list of hospitals. Only an address leaves the app, never who it belongs to.
import { milesBetween } from '../../web/src/lib/callPlus.js';

/** The full location, then each part of it that looks like a place name (street numbers and state codes skipped). */
export function geocodeQueries(location) {
  const full = String(location).replace(/\s+/g, ' ').trim();
  const parts = full.split(/[,;\n]/).map((p) => p.trim()).filter((p) => p.length > 2 && !/^\d/.test(p) && !/^[A-Z]{2}(\s+\d{5}(-\d{4})?)?$/.test(p));
  return [...new Set([full, ...parts])].slice(0, 4);
}
const STATES = 'Alabama AL,Alaska AK,Arizona AZ,Arkansas AR,California CA,Colorado CO,Connecticut CT,Delaware DE,District of Columbia DC,Washington, D.C. DC,Florida FL,Georgia GA,Hawaii HI,Idaho ID,Illinois IL,Indiana IN,Iowa IA,Kansas KS,Kentucky KY,Louisiana LA,Maine ME,Maryland MD,Massachusetts MA,Michigan MI,Minnesota MN,Mississippi MS,Missouri MO,Montana MT,Nebraska NE,Nevada NV,New Hampshire NH,New Jersey NJ,New Mexico NM,New York NY,North Carolina NC,North Dakota ND,Ohio OH,Oklahoma OK,Oregon OR,Pennsylvania PA,Rhode Island RI,South Carolina SC,South Dakota SD,Tennessee TN,Texas TX,Utah UT,Vermont VT,Virginia VA,Washington WA,West Virginia WV,Wisconsin WI,Wyoming WY';
const stateName = new Map([...STATES.matchAll(/([A-Z][A-Za-z ,.]*?) ([A-Z]{2})(?=,|$)/g)].map((m) => [m[1], m[2]]));
const codes = new Set(stateName.values()); const nameOf = (code) => [...stateName].find(([, c]) => c === code)?.[0] ?? '';

async function towns(q, count = 1) {
  const res = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=${count}&language=en&format=json`);
  if (!res.ok) throw new Error(`geocoding ${res.status}`);
  return ((await res.json().catch(() => ({}))).results ?? []).filter((h) => Number.isFinite(h.latitude) && Number.isFinite(h.longitude));
}
const asPlace = (hit) => ({ lat: hit.latitude, lon: hit.longitude, timezone: hit.timezone || 'UTC', label: [hit.name, hit.admin1, hit.country].filter(Boolean).filter((v, i, a) => a.indexOf(v) === i).join(', '), state: hit.country_code === 'US' || hit.country === 'United States' ? stateName.get(hit.admin1) ?? '' : '', exact: false });
/** The hours a place keeps when no town nearby says: good enough for a sunrise in the mainland US, and only used there. */
const zoneAt = (lon) => (lon > -87 ? 'America/New_York' : lon > -101 ? 'America/Chicago' : lon > -114 ? 'America/Denver' : lon > -130 ? 'America/Los_Angeles' : lon > -153 ? 'America/Anchorage' : 'Pacific/Honolulu');

export const isStreet = (t) => /(^|[,;\n]\s*)\d+[\w-]*\s+[a-z]/i.test(String(t));
/** A US street address, or null when it isn't one, isn't found, or the service doesn't answer. */
export async function street(address) {
  if (!isStreet(address)) return null; const from = String(address).replace(/\s+/g, ' ').trim(); const at = from.search(/(^|[,;]\s*)\d+[\w-]*\s+[a-z]/i); const q = from.slice(at).replace(/^[,;]\s*/, '');   // "Red's Diner, 12 Main St, ..." is looked up from the number on
  try {
    const res = await fetch(`https://geocoding.geo.census.gov/geocoder/locations/onelineaddress?address=${encodeURIComponent(q)}&benchmark=Public_AR_Current&format=json`); if (!res.ok) return null;
    const m = (await res.json()).result?.addressMatches?.[0]; const lat = Number(m?.coordinates?.y); const lon = Number(m?.coordinates?.x); if (!m || !Number.isFinite(lat) || !Number.isFinite(lon)) return null;
    return { lat, lon, label: String(m.matchedAddress ?? q).slice(0, 200), state: String(m.addressComponents?.state ?? '').toUpperCase(), city: String(m.addressComponents?.city ?? ''), zip: String(m.addressComponents?.zip ?? '') };
  } catch { return null; }
}
/** Where a set is: the spot somebody pinned, then its street address, then the town it names. Throws when the town service is down. */
export async function findPlace(location, pin = null) {
  const at = await street(location);
  const near = async () => {
    if (at?.city) { const hit = (await towns(at.city, 10).catch(() => [])).find((h) => stateName.get(h.admin1) === at.state); if (hit) return asPlace(hit); }
    for (const q of geocodeQueries(location)) { const hit = (await towns(q))[0]; if (hit) return asPlace(hit); }
    return null;
  };
  if (pin || at) { const spot = pin ?? at; const town = await near().catch(() => null); return { lat: spot.lat, lon: spot.lon, timezone: town?.timezone ?? zoneAt(spot.lon), label: pin ? `The spot you pinned${town ? `, near ${town.label}` : ''}` : at.label, state: at?.state || town?.state || '', zip: at?.zip ?? '', exact: true }; }
  return near();
}

const caps = (t) => (/[a-z]/.test(t) ? t : t.toLowerCase().replace(/(^|[\s(/-])([a-z])/g, (_, a, b) => a + b.toUpperCase()).replace(/\b(Of|And|The|At)\b/g, (w, _a, i) => (i ? w.toLowerCase() : w)));
const csvCell = (t) => `"${String(t ?? '').replace(/"/g, '""')}"`;
/** Addresses to spots, up to 60 at once. The answer has the id first and the spot as one cell, "lon,lat"; the rest isn't used. */
async function spotsOf(list) {
  const form = new FormData(); form.set('benchmark', 'Public_AR_Current');
  form.set('addressFile', new Blob([list.map((h) => [h.id, h.address, h.city, h.state, h.zip].map(csvCell).join(',')).join('\n')], { type: 'text/csv' }), 'places.csv');
  const res = await fetch('https://geocoding.geo.census.gov/geocoder/locations/addressbatch', { method: 'POST', body: form }); if (!res.ok) throw new Error(`census ${res.status}`);
  const out = new Map(); for (const l of (await res.text()).split(/\r?\n/)) { const id = /^"?([^",]+)/.exec(l)?.[1]; const m = /"?(-?\d{1,3}\.\d+)\s*,\s*(-?\d{1,2}\.\d+)"?/.exec(l); if (id && m) out.set(id, { lat: Number(m[2]), lon: Number(m[1]) }); }
  return out;
}
/**
 * The three closest hospitals with an emergency department, in the same state. Straight-line miles, from a government list that can be
 * out of date, so a person always looks before a sheet goes out. Null when the place isn't in the US.
 */
export async function hospitalsNear(place) {
  if (!codes.has(place.state)) return null;
  const q = new URLSearchParams({ limit: '500' }); [['state', place.state], ['emergency_services', 'Yes']].forEach(([k, v], i) => { q.set(`conditions[${i}][property]`, k); q.set(`conditions[${i}][value]`, v); q.set(`conditions[${i}][operator]`, '='); });
  const res = await fetch(`https://data.cms.gov/provider-data/api/1/datastore/query/xubh-q36u/0?${q}`); if (!res.ok) throw new Error(`hospitals ${res.status}`);
  const zip = Number(String(place.zip ?? '').slice(0, 5)) || 0; const all = ((await res.json()).results ?? []).filter((h) => h.facility_id && h.address && !/psychiatric|veterans|defense/i.test(h.hospital_type ?? ''))
    .map((h) => ({ id: String(h.facility_id), name: caps(String(h.facility_name)), address: String(h.address), city: String(h.citytown ?? ''), state: String(h.state ?? place.state), zip: String(h.zip_code ?? '').padStart(5, '0').slice(0, 5), phone: String(h.telephone_number ?? '') }));
  // Zip codes run in order across a state, so the nearest numbers are looked up first. With no zip to go by, all of them are.
  const some = zip ? [...all].sort((a, b) => Math.abs(Number(a.zip) - zip) - Math.abs(Number(b.zip) - zip)).slice(0, 80) : all;
  const spots = await spotsOf(some);
  return some.filter((h) => spots.has(h.id)).map((h) => { const p = spots.get(h.id); return { name: h.name, address: `${caps(h.address)}, ${caps(h.city)}, ${h.state} ${h.zip}`, phone: h.phone, ...p, miles: Math.round(milesBetween(place, p) * 10) / 10 }; }).sort((a, b) => a.miles - b.miles).slice(0, 3);
}
export { nameOf as stateNameOf };
