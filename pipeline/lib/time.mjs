// Local time in any city, from its IANA time zone ("America/New_York", "America/Chicago"...).
// Daylight saving is handled by the time zone database, never by a fixed offset from UTC.

const parts = (d, timeZone) => Object.fromEntries(new Intl.DateTimeFormat('en-US', {
  timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit'
}).formatToParts(d).map(x => [x.type, x.value]));

// The local date, "YYYY-MM-DD".
export const localDay = (d, timeZone) => { const p = parts(d, timeZone); return `${p.year}-${p.month}-${p.day}`; };

// The local date and time, "YYYY-MM-DDTHH:mm" (the shape every event's start and end use).
export const localStamp = (d, timeZone) => { const p = parts(d, timeZone); return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`; };

// A date plus n days, both "YYYY-MM-DD".
export const addDays = (day, n) => new Date(Date.parse(day + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);

// The UTC moment a local day starts ("2027-01-01" in America/Chicago is 06:00Z).
export function dayStartUTC(day, timeZone) {
  const asUTC = Date.parse(day + 'T00:00:00Z');
  const offset = t => { const p = parts(new Date(t), timeZone); return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - t; };
  let t = asUTC - offset(asUTC);
  t = asUTC - offset(t); // second pass for days when the clocks change
  return new Date(t);
}
