import { apiFetch, CITIES } from './api';

const CITY_ALIASES: Record<string, readonly string[]> = {
  Bengaluru: ['bengaluru', 'bangalore', 'blr'],
  Chennai: ['chennai', 'madras'],
  Delhi: ['delhi', 'new delhi'],
  Hyderabad: ['hyderabad', 'secunderabad'],
  Mumbai: ['mumbai', 'bombay', 'navi mumbai', 'thane'],
  Pune: ['pune', 'poona', 'pimpri', 'chinchwad'],
};

const CITY_PIN_PREFIXES: Record<string, readonly string[]> = {
  Delhi: ['110'],
  Mumbai: ['400'],
  Pune: ['411', '412'],
  Hyderabad: ['500', '501'],
  Bengaluru: ['560'],
  Chennai: ['600'],
};

function hasAlias(text: string, city: string): boolean {
  const lower = text.toLowerCase();
  const aliases = CITY_ALIASES[city] ?? [city.toLowerCase()];
  return aliases.some((a) => new RegExp(`\\b${a}\\b`, 'i').test(lower));
}

export function detectAddressMismatch(address: string, selectedCity: string): string | null {
  const trimmed = address.trim();
  if (!trimmed) return null;

  const pinMatch = trimmed.match(/\b([1-9]\d{5})\b/);
  if (pinMatch?.[1]) {
    const prefix = pinMatch[1].slice(0, 3);
    const allowed = CITY_PIN_PREFIXES[selectedCity] ?? [];
    if (!allowed.includes(prefix)) {
      const pinCity = CITIES.find((c) => (CITY_PIN_PREFIXES[c] ?? []).includes(prefix));
      return pinCity
        ? `PIN ${pinMatch[1]} belongs to ${pinCity}, not ${selectedCity}.`
        : `PIN ${pinMatch[1]} does not match ${selectedCity}.`;
    }
  }

  if (!hasAlias(trimmed, selectedCity)) {
    const otherCity = CITIES.find((c) => c !== selectedCity && hasAlias(trimmed, c));
    if (otherCity) {
      return `Your address mentions ${otherCity}, which does not match ${selectedCity}.`;
    }
  }

  return null;
}

export interface DetectedLocation {
  city: string;
  address: string;
  lat: number;
  lng: number;
}

export async function detectCurrentLocation(): Promise<DetectedLocation> {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    throw new Error('Geolocation is not supported in this browser.');
  }

  const position = await new Promise<GeolocationPosition>((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(resolve, reject, {
      enableHighAccuracy: true,
      timeout: 10000,
      maximumAge: 60000,
    });
  }).catch((err: unknown) => {
    const geoErr = err as { code?: number; message?: string };
    if (geoErr?.code === 1) {
      throw new Error('Location permission denied. Allow location access or enter your address manually.');
    }
    if (geoErr?.code === 3) {
      throw new Error('Location request timed out. Please enter your address manually.');
    }
    throw new Error('Could not determine your GPS location. Please enter your address manually.');
  });

  return apiFetch<DetectedLocation>('/api/location/reverse', {
    method: 'POST',
    body: JSON.stringify({
      lat: position.coords.latitude,
      lng: position.coords.longitude,
    }),
  });
}
