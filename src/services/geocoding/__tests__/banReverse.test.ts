import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { __resetBanCache, formatBanAddress, isInFrance, reverseGeocode } from '../banReverse';

describe('formatBanAddress', () => {
  it('compose « voie, code postal ville »', () => {
    expect(
      formatBanAddress({ properties: { name: 'Quai de la Fraternité', postcode: '13001', city: 'Marseille', distance: 23 } })
    ).toBe('Quai de la Fraternité, 13001 Marseille');
  });

  it('retire le numéro de voie d’un résultat « housenumber »', () => {
    expect(
      formatBanAddress({
        properties: {
          type: 'housenumber',
          name: '57 Rue Tapis Vert',
          housenumber: '57',
          street: 'Rue Tapis Vert',
          postcode: '13001',
          city: 'Marseille',
          label: '57 Rue Tapis Vert 13001 Marseille',
          distance: 8,
        },
      })
    ).toBe('Rue Tapis Vert, 13001 Marseille');
  });

  it('retire le numéro même sans champ street (« 12 bis Rue X »)', () => {
    expect(
      formatBanAddress({
        properties: { type: 'housenumber', name: '12 bis Rue X', housenumber: '12 bis', postcode: '84000', city: 'Avignon' },
      })
    ).toBe('Rue X, 84000 Avignon');
  });

  it('n’affiche jamais le label complet (il contient le numéro)', () => {
    expect(
      formatBanAddress({ properties: { type: 'housenumber', housenumber: '3', label: '3 Rue Y 13001 Marseille' } })
    ).toBeNull();
  });

  it('écarte une adresse trop lointaine', () => {
    expect(formatBanAddress({ properties: { name: 'Route', postcode: '04000', city: 'Digne', distance: 850 } })).toBeNull();
  });
});

describe('reverseGeocode', () => {
  beforeEach(() => {
    __resetBanCache();
    vi.stubGlobal('fetch', vi.fn());
  });
  afterEach(() => vi.unstubAllGlobals());

  it('n’interroge pas la BAN hors de France (ex. Livourne)', async () => {
    expect(isInFrance(43.57, 10.31)).toBe(false);
    expect(await reverseGeocode(43.57, 10.31)).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  });

  it('interroge la Géoplateforme une seule fois par position', async () => {
    vi.mocked(fetch).mockResolvedValue(
      new Response(
        JSON.stringify({ features: [{ properties: { type: 'housenumber', name: '1 Rue A', housenumber: '1', street: 'Rue A', postcode: '84000', city: 'Avignon', distance: 12 } }] }),
        { status: 200 }
      )
    );
    expect(await reverseGeocode(43.9, 4.8)).toBe('Rue A, 84000 Avignon');
    expect(await reverseGeocode(43.9, 4.8)).toBe('Rue A, 84000 Avignon');
    expect(fetch).toHaveBeenCalledTimes(1);
    const url = new URL(vi.mocked(fetch).mock.calls[0]![0] as string);
    expect(url.origin + url.pathname).toBe('https://data.geopf.fr/geocodage/reverse');
    expect(url.searchParams.get('index')).toBe('address');
  });

  it('après un 429, attend la fin du blocage puis réessaie une fois', async () => {
    vi.useFakeTimers();
    try {
      vi.mocked(fetch)
        .mockResolvedValueOnce(new Response('', { status: 429 }))
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({ features: [{ properties: { name: '2 Rue B', postcode: '13001', city: 'Marseille', distance: 5 } }] }),
            { status: 200 }
          )
        );
      const pending = reverseGeocode(43.3, 5.4);
      await vi.advanceTimersByTimeAsync(4_000);
      expect(fetch).toHaveBeenCalledTimes(1);
      await vi.advanceTimersByTimeAsync(1_100);
      expect(await pending).toBe('2 Rue B, 13001 Marseille');
      expect(fetch).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it('abandonne après deux 429 sans mettre l’échec en cache', async () => {
    vi.useFakeTimers();
    try {
      vi.mocked(fetch).mockImplementation(async () => new Response('', { status: 429, headers: { 'Retry-After': '1' } }));
      const pending = reverseGeocode(43.31, 5.41);
      await vi.advanceTimersByTimeAsync(1_100);
      expect(await pending).toBeNull();
      expect(fetch).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it('ne met pas une erreur réseau en cache', async () => {
    vi.mocked(fetch).mockRejectedValueOnce(new TypeError('offline')).mockResolvedValueOnce(
      new Response(JSON.stringify({ features: [] }), { status: 200 })
    );
    expect(await reverseGeocode(43.5, 5.5)).toBeNull();
    await Promise.resolve();
    expect(await reverseGeocode(43.5, 5.5)).toBeNull();
    expect(fetch).toHaveBeenCalledTimes(2);
  });
});
