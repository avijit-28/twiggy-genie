import { describe, expect, it } from 'vitest';
import {
  reverseGeocodeLocation,
  validateAddressOffline,
  verifyAddressInCity,
  type FetchLike,
} from './geo.js';

function mockFetch(status: number, body: unknown): FetchLike {
  return async () => ({
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  });
}

describe('geo address verification and reverse geocoding', () => {
  it('rejects mismatched Indian PIN codes and conflicting city names offline', () => {
    expect(() => validateAddressOffline('Andheri West, 400053', 'Bengaluru')).toThrow(
      /does not match your selected city \(Bengaluru\)/i,
    );
    expect(() => validateAddressOffline('Connaught Place, New Delhi', 'Mumbai')).toThrow(
      /appears to be in Delhi/i,
    );
    expect(() => validateAddressOffline('Indiranagar, 560038', 'Bengaluru')).not.toThrow();
    expect(() => validateAddressOffline('12 MG Road, Bangalore', 'Bengaluru')).not.toThrow();
  });

  it('verifies matching address via Nominatim and returns exact lat/lng', async () => {
    const res = await verifyAddressInCity('100 Feet Road, Indiranagar', 'Bengaluru', {
      fetchFn: mockFetch(200, [
        {
          lat: '12.97837',
          lon: '77.64083',
          display_name: '100 Feet Road, Indiranagar, Bengaluru, Karnataka, 560038, India',
          address: {
            city: 'Bengaluru',
            state: 'Karnataka',
            postcode: '560038',
          },
        },
      ]),
    });

    expect(res).toEqual({
      verifiedBy: 'nominatim',
      lat: 12.97837,
      lng: 77.64083,
    });
  });

  it('rejects when Nominatim resolves the address to a different city', async () => {
    await expect(
      verifyAddressInCity('Bandra West, Hill Road', 'Bengaluru', {
        fetchFn: mockFetch(200, [
          {
            lat: '19.0596',
            lon: '72.8295',
            display_name: 'Hill Road, Bandra West, Mumbai, Maharashtra, 400050, India',
            address: {
              city: 'Mumbai',
              state: 'Maharashtra',
              postcode: '400050',
            },
          },
        ]),
      }),
    ).rejects.toThrow(/appears to be in Mumbai, which does not match your selected city \(Bengaluru\)/i);
  });

  it('rejects when Nominatim returns zero results', async () => {
    await expect(
      verifyAddressInCity('Zzzxxyy Unknown Place 999', 'Bengaluru', {
        fetchFn: mockFetch(200, []),
      }),
    ).rejects.toThrow(/Could not verify this address in Bengaluru/i);
  });

  it('falls back to offline validation when Nominatim fails or times out', async () => {
    const failingFetch: FetchLike = async () => {
      throw new Error('network timeout');
    };
    const res = await verifyAddressInCity('Indiranagar, 560038', 'Bengaluru', {
      fetchFn: failingFetch,
    });
    expect(res).toEqual({ verifiedBy: 'offline_fallback', lat: null, lng: null });

    await expect(
      verifyAddressInCity('Bandra, 400050', 'Bengaluru', { fetchFn: failingFetch }),
    ).rejects.toThrow(/does not match your selected city/i);
  });

  it('reverse geocodes GPS coordinates inside supported cities and rejects unsupported cities', async () => {
    const ok = await reverseGeocodeLocation(19.076, 72.8777, {
      fetchFn: mockFetch(200, {
        display_name: 'Kurla West, Mumbai, Maharashtra, 400070, India',
        address: {
          road: 'LBS Marg',
          suburb: 'Kurla West',
          city: 'Mumbai',
          postcode: '400070',
        },
      }),
    });
    expect(ok).toEqual({
      city: 'Mumbai',
      address: 'LBS Marg, Kurla West, Mumbai, 400070',
      lat: 19.076,
      lng: 72.8777,
    });

    await expect(
      reverseGeocodeLocation(26.9124, 75.7873, {
        fetchFn: mockFetch(200, {
          display_name: 'Jaipur, Rajasthan, 302001, India',
          address: {
            city: 'Jaipur',
            state: 'Rajasthan',
            postcode: '302001',
          },
        }),
      }),
    ).rejects.toThrow(/Detected Jaipur, which is outside our supported cities/i);
  });
});
