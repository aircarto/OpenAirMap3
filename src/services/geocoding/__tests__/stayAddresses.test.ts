import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { DeviceLocationStay } from '../../../types';
import { reverseGeocode } from '../banReverse';
import { MAX_GEOCODED_PLACES, labelStaysWithAddresses } from '../stayAddresses';

vi.mock('../banReverse', () => ({ reverseGeocode: vi.fn() }));

const stay = (overrides: Partial<DeviceLocationStay>): DeviceLocationStay => ({
  locationId: 'loc',
  label: 'Site A',
  lat: 43.3,
  lon: 5.4,
  intervals: [{ start: '2026-01-01T00:00:00Z', end: '2026-02-01T00:00:00Z' }],
  isCurrent: false,
  labelIsFallback: true,
  ...overrides,
});

/** ~0,001° de latitude ≈ 111 m. */
const LAT_STEP_100M = 0.0009;

describe('labelStaysWithAddresses', () => {
  beforeEach(() => {
    vi.mocked(reverseGeocode).mockReset();
  });

  it('remplace « Site X » par l’adresse BAN', async () => {
    vi.mocked(reverseGeocode).mockResolvedValue('1 Rue A, 13001 Marseille');
    const [result] = await labelStaysWithAddresses([stay({ locationId: 'a' })]);
    expect(result.label).toBe('1 Rue A, 13001 Marseille');
    expect(result.labelIsFallback).toBe(false);
    expect(result.labelIsAddress).toBe(true);
  });

  it('garde « Site X » quand la BAN ne trouve rien', async () => {
    vi.mocked(reverseGeocode).mockResolvedValue(null);
    const input = [stay({ locationId: 'a' })];
    expect(await labelStaysWithAddresses(input)).toBe(input);
  });

  it('ne géocode jamais un site nommé', async () => {
    const input = [stay({ locationId: 'named', label: 'Meyreuil Fauvettes', labelIsFallback: false })];
    expect(await labelStaysWithAddresses(input)).toBe(input);
    expect(reverseGeocode).not.toHaveBeenCalled();
  });

  it('une seule requête pour deux sites à quelques mètres', async () => {
    vi.mocked(reverseGeocode).mockResolvedValue('1 Rue A, 13001 Marseille');
    const result = await labelStaysWithAddresses([
      stay({ locationId: 'a', label: 'Site A' }),
      stay({ locationId: 'b', label: 'Site B', lat: 43.30004 }), // ~4 m
    ]);
    expect(reverseGeocode).toHaveBeenCalledTimes(1);
    // Même adresse : « Site X » reste en suffixe pour les distinguer.
    expect(result.map((s) => s.label)).toEqual([
      '1 Rue A, 13001 Marseille (Site A)',
      '1 Rue A, 13001 Marseille (Site B)',
    ]);
  });

  it('adresses différentes : pas de suffixe', async () => {
    vi.mocked(reverseGeocode)
      .mockResolvedValueOnce('1 Rue A, 13001 Marseille')
      .mockResolvedValueOnce('9 Rue Z, 13002 Marseille');
    const result = await labelStaysWithAddresses([
      stay({ locationId: 'a' }),
      stay({ locationId: 'b', label: 'Site B', lat: 43.3 + LAT_STEP_100M }),
    ]);
    expect(result.map((s) => s.label)).toEqual(['1 Rue A, 13001 Marseille', '9 Rue Z, 13002 Marseille']);
  });

  it(`plafonne à ${MAX_GEOCODED_PLACES} positions par capteur`, async () => {
    vi.mocked(reverseGeocode).mockImplementation(async (lat) => `Rue ${lat.toFixed(4)}`);
    const input = Array.from({ length: MAX_GEOCODED_PLACES + 5 }, (_, i) =>
      stay({ locationId: `loc-${i}`, label: `Site ${i}`, lat: 43.3 + i * LAT_STEP_100M })
    );
    const result = await labelStaysWithAddresses(input);
    expect(reverseGeocode).toHaveBeenCalledTimes(MAX_GEOCODED_PLACES);
    expect(result.filter((s) => s.labelIsAddress)).toHaveLength(MAX_GEOCODED_PLACES);
    expect(result.at(-1)!.label).toBe(`Site ${MAX_GEOCODED_PLACES + 4}`);
  });

  it('ne rejette pas si le géocodage échoue', async () => {
    vi.mocked(reverseGeocode).mockRejectedValue(new Error('boom'));
    const input = [stay({ locationId: 'a' })];
    expect(await labelStaysWithAddresses(input)).toBe(input);
  });
});
