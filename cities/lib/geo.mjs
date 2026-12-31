// Distances and nearest zip code.

// Miles between two [lat, lng] points (haversine).
export function milesBetween([lat1, lng1], [lat2, lng2]) {
  const r = Math.PI / 180, a = Math.sin((lat2 - lat1) * r / 2) ** 2 + Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin((lng2 - lng1) * r / 2) ** 2;
  return 3958.8 * 2 * Math.asin(Math.sqrt(a));
}

// Nearest zip code to a point, from a zips.json object ({ zip: [lat, lng] }).
export function nearestZip(zips, lat, lng) {
  let best = null, bestD = Infinity;
  for (const [z, [a, b]] of Object.entries(zips)) {
    const d = (a - lat) ** 2 + ((b - lng) * Math.cos(lat * Math.PI / 180)) ** 2;
    if (d < bestD) { bestD = d; best = z; }
  }
  return best;
}
