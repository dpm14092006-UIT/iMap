// @vitest-environment jsdom
import { renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useCurrentLocation } from './useCurrentLocation';

const failure = (code: number) => ({ code, PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3 });
const position = { coords: { latitude: 10.7, longitude: 106.7, accuracy: 80 } };

function stubGeolocation(getCurrentPosition: ReturnType<typeof vi.fn>) {
  vi.stubGlobal('navigator', { geolocation: { getCurrentPosition } });
  return renderHook(() => useCurrentLocation()).result.current.locate;
}

afterEach(() => vi.unstubAllGlobals());

describe('useCurrentLocation', () => {
  it('falls back to network positioning when the high accuracy fix times out', async () => {
    const get = vi.fn((ok, fail, options) => (options.enableHighAccuracy ? fail(failure(3)) : ok(position)));
    await expect(stubGeolocation(get)()).resolves.toEqual({
      point: { lat: 10.7, lng: 106.7 },
      accuracyMeters: 80,
    });
    expect(get).toHaveBeenCalledTimes(2);
  });

  it('does not retry when permission is denied', async () => {
    const get = vi.fn((_ok, fail) => fail(failure(1)));
    await expect(stubGeolocation(get)()).rejects.toThrow('cấp quyền');
    expect(get).toHaveBeenCalledTimes(1);
  });
});
