/**
 * Pure-TypeScript NOAA solar calculator + IANA timezone DST helpers.
 * Accurate to ~1–2 minutes for sunrise, sunset, civil twilight (-6°), and solar noon
 * anywhere on Earth, using the browser's built-in `Intl.DateTimeFormat` for real DST rules.
 */

export interface CitySpec {
  id: string;
  name: string;
  country: string;
  tz: string;
  lat: number;
  lon: number;
  featured?: boolean;
}

export interface SolarDay {
  dayOfYear: number;
  date: Date;
  /** Decimal local hours (0–24) including that day's real DST offset (or base standard time if `applyDst=false`). */
  sunrise: number;
  sunset: number;
  twiStart: number;
  twiEnd: number;
  noon: number;
  offsetHours: number;
  stdOffsetHours: number;
  isDst: boolean;
}

export const SYDNEY_CITY: CitySpec = {
  id: "sydney",
  name: "Sydney",
  country: "Australia",
  tz: "Australia/Sydney",
  lat: -33.8688,
  lon: 151.2093,
};

export const WORLD_CITIES: CitySpec[] = [
  { id: "karachi", name: "Karachi", country: "Pakistan", tz: "Asia/Karachi", lat: 24.8607, lon: 67.0011, featured: true },
  { id: "london", name: "London", country: "UK", tz: "Europe/London", lat: 51.5074, lon: -0.1278, featured: true },
  { id: "new-york", name: "New York", country: "USA", tz: "America/New_York", lat: 40.7128, lon: -74.006, featured: true },
  { id: "san-francisco", name: "San Francisco", country: "USA", tz: "America/Los_Angeles", lat: 37.7749, lon: -122.4194, featured: true },
  { id: "tokyo", name: "Tokyo", country: "Japan", tz: "Asia/Tokyo", lat: 35.6762, lon: 139.6503, featured: true },
  { id: "lahore", name: "Lahore", country: "Pakistan", tz: "Asia/Karachi", lat: 31.5204, lon: 74.3587 },
  { id: "islamabad", name: "Islamabad", country: "Pakistan", tz: "Asia/Karachi", lat: 33.6844, lon: 73.0479 },
  { id: "dubai", name: "Dubai", country: "UAE", tz: "Asia/Dubai", lat: 25.2048, lon: 55.2708 },
  { id: "mumbai", name: "Mumbai", country: "India", tz: "Asia/Kolkata", lat: 19.076, lon: 72.8777 },
  { id: "singapore", name: "Singapore", country: "Singapore", tz: "Asia/Singapore", lat: 1.3521, lon: 103.8198 },
  { id: "auckland", name: "Auckland", country: "New Zealand", tz: "Pacific/Auckland", lat: -36.8509, lon: 174.7645 },
  { id: "melbourne", name: "Melbourne", country: "Australia", tz: "Australia/Melbourne", lat: -37.8136, lon: 144.9631 },
  { id: "brisbane", name: "Brisbane", country: "Australia", tz: "Australia/Brisbane", lat: -27.4705, lon: 153.026 },
  { id: "perth", name: "Perth", country: "Australia", tz: "Australia/Perth", lat: -31.9505, lon: 115.8605 },
  { id: "berlin", name: "Berlin", country: "Germany", tz: "Europe/Berlin", lat: 52.52, lon: 13.405 },
  { id: "paris", name: "Paris", country: "France", tz: "Europe/Paris", lat: 48.8566, lon: 2.3522 },
  { id: "toronto", name: "Toronto", country: "Canada", tz: "America/Toronto", lat: 43.6532, lon: -79.3832 },
  { id: "chicago", name: "Chicago", country: "USA", tz: "America/Chicago", lat: 41.8781, lon: -87.6298 },
  { id: "seattle", name: "Seattle", country: "USA", tz: "America/Los_Angeles", lat: 47.6062, lon: -122.3321 },
  { id: "sao-paulo", name: "São Paulo", country: "Brazil", tz: "America/Sao_Paulo", lat: -23.5505, lon: -46.6333 },
  { id: "cape-town", name: "Cape Town", country: "South Africa", tz: "Africa/Johannesburg", lat: -33.9249, lon: 18.4241 },
  { id: "reykjavik", name: "Reykjavik", country: "Iceland", tz: "Atlantic/Reykjavik", lat: 64.1466, lon: -21.9426 },
  { id: "stockholm", name: "Stockholm", country: "Sweden", tz: "Europe/Stockholm", lat: 59.3293, lon: 18.0686 },
  { id: "seoul", name: "Seoul", country: "South Korea", tz: "Asia/Seoul", lat: 37.5665, lon: 126.978 },
  { id: "hong-kong", name: "Hong Kong", country: "China", tz: "Asia/Hong_Kong", lat: 22.3193, lon: 114.1694 },
];

const DEG = Math.PI / 180;
const RAD = 180 / Math.PI;

/** Parse UTC offset in decimal hours for an IANA timezone at a given UTC Date. */
export function getTzOffsetHours(tz: string, date: Date): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    timeZoneName: "shortOffset",
  }).formatToParts(date);
  const raw = parts.find((p) => p.type === "timeZoneName")?.value ?? "GMT";
  const m = raw.match(/GMT([+-]\d+)(?::(\d+))?/);
  if (!m) return 0;
  const h = Number(m[1]);
  const mins = Number(m[2] ?? 0);
  return h < 0 ? h - mins / 60 : h + mins / 60;
}

/** Standard (non-DST) UTC offset for a timezone in a given year (minimum of Jan 1 and Jul 1). */
export function getStandardOffsetHours(tz: string, year: number): number {
  const jan = getTzOffsetHours(tz, new Date(Date.UTC(year, 0, 1, 12)));
  const jul = getTzOffsetHours(tz, new Date(Date.UTC(year, 6, 1, 12)));
  return Math.min(jan, jul);
}

/** Check whether an IANA timezone observes DST in a given year. */
export function observesDst(tz: string, year: number): boolean {
  const jan = getTzOffsetHours(tz, new Date(Date.UTC(year, 0, 1, 12)));
  const jul = getTzOffsetHours(tz, new Date(Date.UTC(year, 6, 1, 12)));
  return Math.abs(jan - jul) > 0.01;
}

/** Find DST transition days (spring forward / fall back) for any IANA timezone in a given year. */
export function findDstTransitions(
  tz: string,
  year: number,
): { date: Date; dayOfYear: number; type: "forward" | "back" }[] {
  const transitions: { date: Date; dayOfYear: number; type: "forward" | "back" }[] = [];
  let prev = getTzOffsetHours(tz, new Date(Date.UTC(year, 0, 1, 12)));
  for (let doy = 1; doy < 366; doy++) {
    const d = new Date(year, 0, doy + 1);
    if (d.getFullYear() !== year) break;
    const cur = getTzOffsetHours(tz, new Date(Date.UTC(year, 0, doy + 1, 12)));
    if (Math.abs(cur - prev) > 0.01) {
      transitions.push({
        date: d,
        dayOfYear: doy,
        type: cur > prev ? "forward" : "back",
      });
      prev = cur;
    }
  }
  return transitions;
}

/**
 * NOAA simplified solar equations for a given day of year (0-indexed) and lat/lon.
 * Returns decimal UTC hours for solar noon, sunrise/sunset (-0.833°), and civil twilight (-6°).
 */
function calcSolarUtc(year: number, doy: number, lat: number, lon: number) {
  const isLeap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  const daysInYear = isLeap ? 366 : 365;
  // Fractional year in radians at local solar noon estimate
  const gamma = ((2 * Math.PI) / daysInYear) * (doy + (12 - lon / 15) / 24);

  // Equation of time (minutes)
  const eqTime =
    229.18 *
    (0.000075 +
      0.001868 * Math.cos(gamma) -
      0.032077 * Math.sin(gamma) -
      0.014615 * Math.cos(2 * gamma) -
      0.040849 * Math.sin(2 * gamma));

  // Solar declination (radians)
  const decl =
    0.006918 -
    0.399912 * Math.cos(gamma) +
    0.070257 * Math.sin(gamma) -
    0.006758 * Math.cos(2 * gamma) +
    0.000907 * Math.sin(2 * gamma) -
    0.002697 * Math.cos(3 * gamma) +
    0.00148 * Math.sin(3 * gamma);

  const latRad = lat * DEG;

  const hourAngleDeg = (zenithDeg: number): number => {
    const cosHa =
      Math.cos(zenithDeg * DEG) / (Math.cos(latRad) * Math.cos(decl)) -
      Math.tan(latRad) * Math.tan(decl);
    if (cosHa >= 1) return 0;      // polar night
    if (cosHa <= -1) return 180;   // midnight sun
    return Math.acos(cosHa) * RAD;
  };

  // Solar noon in UTC minutes
  const noonUtcMin = 720 - 4 * lon - eqTime;
  const haSun = hourAngleDeg(90.833);
  const haCivil = hourAngleDeg(96.0);

  return {
    noonUtc: noonUtcMin / 60,
    sunriseUtc: (noonUtcMin - 4 * haSun) / 60,
    sunsetUtc: (noonUtcMin + 4 * haSun) / 60,
    twiStartUtc: (noonUtcMin - 4 * haCivil) / 60,
    twiEndUtc: (noonUtcMin + 4 * haCivil) / 60,
  };
}

/** Generate full-year solar data for any city. Stores standard-time base + real DST metadata. */
export function generateCitySolarYear(city: CitySpec, year: number): SolarDay[] {
  const stdOffset = getStandardOffsetHours(city.tz, year);
  const days: SolarDay[] = [];

  for (let doy = 0; doy < 366; doy++) {
    const date = new Date(year, 0, doy + 1);
    if (date.getFullYear() !== year) break;
    const utcMidday = new Date(Date.UTC(year, 0, doy + 1, 12));
    const offset = getTzOffsetHours(city.tz, utcMidday);
    const isDst = offset - stdOffset > 0.01;
    const solar = calcSolarUtc(year, doy, city.lat, city.lon);

    // Store in standard (non-DST) local hours so callers can smoothly animate DST blend!
    const norm = (h: number) => h + stdOffset;
    days.push({
      dayOfYear: doy,
      date,
      sunrise: norm(solar.sunriseUtc),
      sunset: norm(solar.sunsetUtc),
      twiStart: norm(solar.twiStartUtc),
      twiEnd: norm(solar.twiEndUtc),
      noon: norm(solar.noonUtc),
      offsetHours: offset,
      stdOffsetHours: stdOffset,
      isDst,
    });
  }
  return days;
}
