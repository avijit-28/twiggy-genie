export interface LatLng {
  lat: number;
  lng: number;
}

const EARTH_RADIUS_KM = 6371;
const AVERAGE_SPEED_KMH = 20;

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function haversineKm(a: LatLng, b: LatLng): number {
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLng * sinLng;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function etaMinutes(prepMin: number, km: number): number {
  const travelMin = (Math.max(0, km) / AVERAGE_SPEED_KMH) * 60;
  return Math.max(1, prepMin + Math.ceil(travelMin));
}

function parseMinutes(hhmm: string): number {
  const [hhStr, mmStr] = hhmm.split(':');
  const hh = Number(hhStr);
  const mm = Number(mmStr);
  if (!Number.isInteger(hh) || !Number.isInteger(mm)) {
    throw new Error(`Invalid HH:MM time: ${hhmm}`);
  }
  return hh * 60 + mm;
}

export function getIstMinutesOfDay(now: Date): number {
  const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  const parts = formatter.formatToParts(now);
  const hour = Number(parts.find((p) => p.type === 'hour')?.value ?? '0') % 24;
  const minute = Number(parts.find((p) => p.type === 'minute')?.value ?? '0');
  return hour * 60 + minute;
}

export function isWithinOpenHours(opensAt: string, closesAt: string, now: Date): boolean {
  const openMin = parseMinutes(opensAt);
  const closeMin = parseMinutes(closesAt);
  const currentMin = getIstMinutesOfDay(now);

  if (closeMin >= openMin) {
    return currentMin >= openMin && currentMin < closeMin;
  }
  // Overnight hours such as 18:00-02:00
  return currentMin >= openMin || currentMin < closeMin;
}
