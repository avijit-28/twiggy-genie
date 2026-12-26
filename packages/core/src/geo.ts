import { AppError, CITIES, type City } from '@twiggy/shared';

const CITY_ALIASES: Record<City, readonly string[]> = {
  Bengaluru: ['bengaluru', 'bangalore', 'blr'],
  Chennai: ['chennai', 'madras'],
  Delhi: ['delhi', 'new delhi'],
  Hyderabad: ['hyderabad', 'secunderabad'],
  Mumbai: ['mumbai', 'bombay', 'navi mumbai', 'thane'],
  Pune: ['pune', 'poona', 'pimpri', 'chinchwad'],
};

const CITY_PIN_PREFIXES: Record<City, readonly string[]> = {
  Delhi: ['110'],
  Mumbai: ['400'],
  Pune: ['411', '412'],
  Hyderabad: ['500', '501'],
  Bengaluru: ['560'],
  Chennai: ['600'],
};

export type FetchLike = (
  input: string | URL,
  init?: RequestInit,
) => Promise<{ ok: boolean; status: number; json: () => Promise<unknown> }>;

export interface GeoVerifyResult {
  verifiedBy: 'nominatim' | 'offline_fallback';
  lat: number | null;
  lng: number | null;
}

export interface ReverseGeoResult {
  city: City;
  address: string;
  lat: number;
  lng: number;
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function textMatchesCity(text: string, city: City): boolean {
  const lower = text.toLowerCase();
  return CITY_ALIASES[city].some((alias) => {
    const re = new RegExp(`\\b${escapeRegex(alias)}\\b`, 'i');
    return re.test(lower);
  });
}

function detectCityFromPin(text: string): City | null {
  const pinMatch = text.match(/\b([1-9]\d{5})\b/);
  if (!pinMatch?.[1]) return null;
  const prefix = pinMatch[1].slice(0, 3);
  for (const city of CITIES) {
    if (CITY_PIN_PREFIXES[city].includes(prefix)) {
      return city;
    }
  }
  return null;
}

function detectSupportedCityFromText(text: string): City | null {
  for (const city of CITIES) {
    if (textMatchesCity(text, city)) {
      return city;
    }
  }
  return null;
}

export function validateAddressOffline(address: string, selectedCity: City): void {
  const pinMatch = address.match(/\b([1-9]\d{5})\b/);
  if (pinMatch?.[1]) {
    const prefix = pinMatch[1].slice(0, 3);
    if (!CITY_PIN_PREFIXES[selectedCity].includes(prefix)) {
      const matchedPinCity = detectCityFromPin(address);
      const detail = matchedPinCity ? ` (belongs to ${matchedPinCity})` : '';
      throw new AppError(
        'VALIDATION_ERROR',
        `PIN code ${pinMatch[1]}${detail} does not match your selected city (${selectedCity}).`,
        `Enter a valid ${selectedCity} address and PIN code.`,
        400,
      );
    }
  }

  // Reject if address explicitly names a different supported city.
  if (!textMatchesCity(address, selectedCity)) {
    const conflictingCity = detectSupportedCityFromText(address);
    if (conflictingCity && conflictingCity !== selectedCity) {
      throw new AppError(
        'VALIDATION_ERROR',
        `Your delivery address appears to be in ${conflictingCity}, which does not match your selected city (${selectedCity}).`,
        `Update the city dropdown to ${conflictingCity} or enter an address in ${selectedCity}.`,
        400,
      );
    }
  }
}

interface NominatimAddress {
  city?: string;
  town?: string;
  village?: string;
  suburb?: string;
  county?: string;
  state_district?: string;
  state?: string;
  postcode?: string;
  road?: string;
  neighbourhood?: string;
  house_number?: string;
}

interface NominatimSearchItem {
  lat: string;
  lon: string;
  display_name?: string;
  address?: NominatimAddress;
}

function extractCandidatePlaceText(addr: NominatimAddress, displayName = ''): string {
  return [
    addr.city,
    addr.town,
    addr.village,
    addr.county,
    addr.state_district,
    addr.state,
    displayName,
  ]
    .filter(Boolean)
    .join(', ');
}

function matchNominatimToSupportedCity(
  addr: NominatimAddress,
  displayName = '',
): City | null {
  const fields = [
    addr.city,
    addr.town,
    addr.county,
    addr.state_district,
    addr.state,
  ]
    .filter(Boolean)
    .join(', ');

  const byField = detectSupportedCityFromText(fields);
  if (byField) return byField;

  if (addr.postcode) {
    const byPin = detectCityFromPin(addr.postcode);
    if (byPin) return byPin;
  }

  return detectSupportedCityFromText(displayName);
}

function pickDetectedCityLabel(addr: NominatimAddress, displayName = ''): string {
  return (
    addr.city ||
    addr.town ||
    addr.village ||
    addr.state_district ||
    addr.county ||
    addr.state ||
    displayName.split(',')[0]?.trim() ||
    'your location'
  );
}

export async function verifyAddressInCity(
  address: string,
  selectedCity: City,
  options?: { fetchFn?: FetchLike; timeoutMs?: number },
): Promise<GeoVerifyResult> {
  // Always run fast offline PIN/city conflict check first.
  validateAddressOffline(address, selectedCity);

  const fetchFn: FetchLike = options?.fetchFn ?? fetch;
  const timeoutMs = options?.timeoutMs ?? 3500;

  try {
    const url = new URL('https://nominatim.openstreetmap.org/search');
    url.searchParams.set('q', address);
    url.searchParams.set('countrycodes', 'in');
    url.searchParams.set('format', 'jsonv2');
    url.searchParams.set('addressdetails', '1');
    url.searchParams.set('limit', '3');

    const res = await fetchFn(url.toString(), {
      headers: {
        'User-Agent': 'TwiggyGenie/1.0 (food-ordering-verification)',
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(timeoutMs),
    });

    if (!res.ok) {
      return { verifiedBy: 'offline_fallback', lat: null, lng: null };
    }

    const results = (await res.json()) as NominatimSearchItem[];
    if (!Array.isArray(results) || results.length === 0) {
      throw new AppError(
        'VALIDATION_ERROR',
        `Could not verify this address in ${selectedCity}. Include a locality, landmark, or 6-digit PIN.`,
        `Example: "12 Indiranagar, ${selectedCity}"`,
        400,
      );
    }

    for (const item of results) {
      const addr = item.address ?? {};
      const matchedCity = matchNominatimToSupportedCity(addr, item.display_name);
      if (matchedCity === selectedCity) {
        const lat = Number(item.lat);
        const lng = Number(item.lon);
        return {
          verifiedBy: 'nominatim',
          lat: Number.isFinite(lat) ? Number(lat.toFixed(5)) : null,
          lng: Number.isFinite(lng) ? Number(lng.toFixed(5)) : null,
        };
      }
    }

    const first = results[0]!;
    const firstAddr = first.address ?? {};
    const detectedCity =
      matchNominatimToSupportedCity(firstAddr, first.display_name) ??
      pickDetectedCityLabel(firstAddr, first.display_name);

    // Also allow if the full candidate place text mentions selectedCity alias
    if (textMatchesCity(extractCandidatePlaceText(firstAddr, first.display_name), selectedCity)) {
      const lat = Number(first.lat);
      const lng = Number(first.lon);
      return {
        verifiedBy: 'nominatim',
        lat: Number.isFinite(lat) ? Number(lat.toFixed(5)) : null,
        lng: Number.isFinite(lng) ? Number(lng.toFixed(5)) : null,
      };
    }

    throw new AppError(
      'VALIDATION_ERROR',
      `Your delivery address appears to be in ${detectedCity}, which does not match your selected city (${selectedCity}).`,
      `Select ${CITIES.includes(detectedCity as City) ? detectedCity : 'the matching city'} or enter an address inside ${selectedCity}.`,
      400,
    );
  } catch (err) {
    if (err instanceof AppError) {
      throw err;
    }
    // Network timeout / offline / DNS error -> fall back cleanly to offline check
    return { verifiedBy: 'offline_fallback', lat: null, lng: null };
  }
}

export async function reverseGeocodeLocation(
  lat: number,
  lng: number,
  options?: { fetchFn?: FetchLike; timeoutMs?: number },
): Promise<ReverseGeoResult> {
  const fetchFn: FetchLike = options?.fetchFn ?? fetch;
  const timeoutMs = options?.timeoutMs ?? 4500;

  const url = new URL('https://nominatim.openstreetmap.org/reverse');
  url.searchParams.set('lat', String(lat));
  url.searchParams.set('lon', String(lng));
  url.searchParams.set('format', 'jsonv2');
  url.searchParams.set('addressdetails', '1');

  let data: { display_name?: string; address?: NominatimAddress };
  try {
    const res = await fetchFn(url.toString(), {
      headers: {
        'User-Agent': 'TwiggyGenie/1.0 (location-lookup)',
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(timeoutMs),
    });

    if (!res.ok) {
      throw new AppError(
        'VALIDATION_ERROR',
        'Location lookup service is temporarily unavailable. Please enter your address manually.',
        'Type your street, locality, and city.',
        503,
      );
    }
    data = (await res.json()) as { display_name?: string; address?: NominatimAddress };
  } catch (err) {
    if (err instanceof AppError) throw err;
    throw new AppError(
      'VALIDATION_ERROR',
      'Could not reach location lookup service. Please enter your address manually.',
      'Type your street, locality, and city.',
      503,
    );
  }

  const addr = data.address ?? {};
  const matchedCity = matchNominatimToSupportedCity(addr, data.display_name ?? '');

  if (!matchedCity) {
    const detected = pickDetectedCityLabel(addr, data.display_name ?? '');
    throw new AppError(
      'VALIDATION_ERROR',
      `Detected ${detected}, which is outside our supported cities.`,
      `Supported cities: ${CITIES.join(', ')}.`,
      400,
    );
  }

  const shortParts = [
    addr.house_number,
    addr.road,
    addr.neighbourhood || addr.suburb,
    matchedCity,
    addr.postcode,
  ].filter(Boolean);

  const formatted =
    shortParts.length >= 2
      ? shortParts.join(', ').slice(0, 280)
      : (data.display_name ?? `${matchedCity}, India`).slice(0, 280);

  return {
    city: matchedCity,
    address: formatted,
    lat: Number(lat.toFixed(5)),
    lng: Number(lng.toFixed(5)),
  };
}
