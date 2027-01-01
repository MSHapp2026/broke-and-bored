// Street address -> exact location, from the US Census Bureau's free geocoder (no key needed).
// Used so a venue shows where it really is, not at the center of its zip code. When an address can't be
// matched, callers fall back to the zip code's center and mark the location approximate.
// https://geocoding.geo.census.gov/geocoder/ (benchmark "Public_AR_Current")
import { milesBetween } from './geo.mjs';

const API = 'https://geocoding.geo.census.gov/geocoder/locations/onelineaddress';
const cache = new Map();

// Returns { lat, lng, zip } or null. Results are kept for the rest of the run, so each venue is looked up once.
export async function geocode(address, { fetchImpl = fetch } = {}) {
  const key = String(address || '').replace(/\s+/g, ' ').trim();
  if (!key) return null;
  if (cache.has(key)) return cache.get(key);
  let hit = null;
  try {
    const q = new URLSearchParams({ address: key, benchmark: 'Public_AR_Current', format: 'json' });
    const res = await fetchImpl(`${API}?${q}`);
    if (res.ok) {
      const m = (await res.json())?.result?.addressMatches?.[0];
      if (m) hit = { lat: +m.coordinates.y.toFixed(5), lng: +m.coordinates.x.toFixed(5), zip: m.addressComponents?.zip || '' };
    }
  } catch { /* the caller falls back to the zip code's center */ }
  cache.set(key, hit);
  return hit;
}

// A locator for one city's build: address -> { lat, lng, zip, approx } within the city's area, or null.
// Tries the exact address first; if that fails, the center of the given zip code (approx: true).
// Places farther than `radius` miles from the city's center are left out (null).
export function makeLocator({ zips, center, radius, fetchImpl }) {
  return async (address, zip) => {
    const hit = await geocode(address, { fetchImpl });
    const where = hit ? { ...hit, approx: false } : zips[zip] ? { lat: zips[zip][0], lng: zips[zip][1], zip, approx: true } : null;
    return where && milesBetween(center, [where.lat, where.lng]) <= radius ? where : null;
  };
}
