import { describe, expect, it } from 'vitest';
import {
  buildSlotFetchWindow,
  buildSnapshotBufferWindow,
  getSlotDataRangeMs,
  getSlotDataTimestampMs,
  isInLiveSlot,
  slotDataIsoFromLocalIso,
} from '../mapInstant';
import {
  devicesForSlotWindow,
  withMissingDevicesAsInactive,
} from '../instantSnapshot';
import {
  extendNebuleAirDailyEnd,
  normalizeNebuleAirDailyTimestamp,
} from '../nebuleAirDailyTimestamps';
import type { MeasurementDevice, TemporalDataPoint } from '../../types';

/*
 * AtmoRef, microspot et AirCarto datent leurs moyennes 15 min et horaires en
 * fin de créneau (valeur datée 11:00 = moyenne 10:00–11:00) ; au pas
 * journalier, la valeur datée J est la moyenne du jour J. Vérifié le
 * 2026-12-11 en recalculant les agrégats depuis les données fines.
 */

const local = (y: number, mo: number, d: number, h = 0, mi = 0) =>
  new Date(y, mo - 1, d, h, mi, 0, 0).getTime();

const device = (
  id: string,
  value: number,
  timestamp: string,
  source = 'atmoRef'
): MeasurementDevice => ({
  id,
  name: id,
  source,
  latitude: 43.3,
  longitude: 5.4,
  value,
  pollutant: 'no2',
  unit: 'µg/m³',
  timestamp,
  status: 'active',
});

const pointAt = (ms: number, value: number): TemporalDataPoint => {
  const iso = new Date(ms).toISOString();
  return {
    timestamp: iso,
    devices: [device('FR03043', value, iso)],
    deviceCount: 1,
    averageValue: value,
    qualityLevels: {},
  };
};

describe('valeur d’un créneau de la TimeBar', () => {
  it('heure : le créneau 10h–11h prend la valeur datée 11:00', () => {
    const slot = { date: '2026-12-11', hour: 10, minute: 0 };
    expect(getSlotDataRangeMs(slot, 'heure')).toEqual({
      fromMs: local(2026, 12, 11, 10) + 1,
      toMs: local(2026, 12, 11, 11),
    });
    expect(getSlotDataTimestampMs(slot, 'heure')).toBe(local(2026, 12, 11, 11));
  });

  it('quart d’heure : le créneau 10h15–10h30 prend la valeur datée 10:30', () => {
    const slot = { date: '2026-12-11', hour: 10, minute: 15 };
    expect(getSlotDataTimestampMs(slot, 'quartHeure')).toBe(
      local(2026, 12, 11, 10, 30)
    );
  });

  it('jour : le jour J prend la valeur datée du jour J', () => {
    const slot = { date: '2026-12-11', hour: 0, minute: 0 };
    expect(getSlotDataRangeMs(slot, 'jour')).toEqual({
      fromMs: local(2026, 12, 11),
      toMs: local(2026, 12, 12) - 1,
    });
    expect(getSlotDataTimestampMs(slot, 'jour')).toBe(local(2026, 12, 11));
  });

  it('jour de changement d’heure : le créneau couvre tout le jour civil', () => {
    // 25 octobre 2026 : 25 h à Paris.
    const slot = { date: '2026-10-25', hour: 0, minute: 0 };
    expect(getSlotDataRangeMs(slot, 'jour')).toEqual({
      fromMs: local(2026, 10, 25),
      toMs: local(2026, 10, 26) - 1,
    });
  });

  it('affiche sur la carte la moyenne du créneau, pas celle du précédent', () => {
    // Longchamp NO₂ le 11/12 (heure locale) : 10,4 sur 5h–6h, 19,2 sur 6h–7h.
    const series = [
      pointAt(local(2026, 12, 11, 6), 10.4),
      pointAt(local(2026, 12, 11, 7), 19.2),
    ];
    const { startDate, endDate, targetMs } = buildSlotFetchWindow(
      { date: '2026-12-11', hour: 6, minute: 0 },
      'heure'
    );
    const devices = devicesForSlotWindow(
      series,
      new Date(startDate).getTime(),
      new Date(endDate).getTime(),
      targetMs
    );
    expect(devices.map((d) => d.value)).toEqual([19.2]);
  });

  it('charge jusqu’à la valeur du dernier créneau du buffer', () => {
    const now = new Date(2026, 11, 11, 17, 20);
    const hour = buildSnapshotBufferWindow(
      { date: '2026-12-11', hour: 16, minute: 0 },
      'heure',
      now
    );
    expect(new Date(hour.endDate).getTime()).toBe(local(2026, 12, 11, 17));
    // La valeur datée du début du premier créneau appartient au précédent.
    expect(new Date(hour.startDate).getTime()).toBe(
      getSlotDataRangeMs(hour.startInstant, 'heure').fromMs
    );

    const day = buildSnapshotBufferWindow(
      { date: '2026-12-10', hour: 0, minute: 0 },
      'jour',
      now
    );
    expect(new Date(day.endDate).getTime()).toBe(local(2026, 12, 11) - 1);
    expect(new Date(day.startDate).getTime()).toBe(
      getSlotDataRangeMs(day.startInstant, 'jour').fromMs
    );
  });

  it('place la ligne de lecture des graphiques sur la valeur du créneau', () => {
    expect(slotDataIsoFromLocalIso('2026-12-11T13:00:00', 'heure')).toBe(
      new Date(local(2026, 12, 11, 14)).toISOString()
    );
    expect(slotDataIsoFromLocalIso('2026-12-11T00:00:00', 'jour')).toBe(
      new Date(local(2026, 12, 11)).toISOString()
    );
    expect(slotDataIsoFromLocalIso('pas une date', 'heure')).toBeUndefined();
  });
});

describe('isInLiveSlot', () => {
  const iso = (ms: number) => new Date(ms).toISOString();

  it('heure : à 11:02, seule la valeur datée 11:00 est celle du créneau live', () => {
    const now = new Date(local(2026, 12, 14, 11, 2)); // TimeBar : 10h–11h
    expect(isInLiveSlot(iso(local(2026, 12, 14, 11)), 'heure', now)).toBe(true);
    expect(isInLiveSlot(iso(local(2026, 12, 14, 10)), 'heure', now)).toBe(false);
  });

  it('quart d’heure : à 11:47, seule la valeur datée 11:45 compte', () => {
    const now = new Date(local(2026, 12, 14, 11, 47)); // TimeBar : 11:30–11:45
    expect(isInLiveSlot(iso(local(2026, 12, 14, 11, 45)), 'quartHeure', now)).toBe(true);
    expect(isInLiveSlot(iso(local(2026, 12, 14, 11, 30)), 'quartHeure', now)).toBe(false);
  });

  it('jour : à 0:30, la veille est le 11/12, pas le 10/12 de l’API UTC', () => {
    const now = new Date(local(2026, 12, 12, 0, 30));
    expect(isInLiveSlot('2026-12-11T00:00:00Z', 'jour', now)).toBe(true);
    expect(isInLiveSlot('2026-12-10T00:00:00Z', 'jour', now)).toBe(false);
  });

  it('scan et 2 min : pas de TimeBar, rien n’est grisé', () => {
    const now = new Date(local(2026, 12, 14, 11, 2));
    expect(isInLiveSlot(iso(local(2026, 12, 14, 9)), 'instantane', now)).toBe(true);
    expect(isInLiveSlot(iso(local(2026, 12, 14, 9)), 'deuxMin', now)).toBe(true);
  });

  it('horodatage illisible : grisé', () => {
    expect(isInLiveSlot('pas une date', 'heure')).toBe(false);
  });
});

describe('withMissingDevicesAsInactive', () => {
  const live = [
    device('FR03043', 13.7, '2026-12-11T16:00:00Z'),
    device('0324140195', 6.5, '2026-12-11T16:00:00Z', 'atmoMicro'),
    device('sc-1', 4, '2026-12-11T16:00:00Z', 'sensorCommunity'),
  ];

  it('garde en gris un appareil connu sans valeur pour le créneau', () => {
    const slot = [device('0324140195', 9.3, '2026-12-11T12:00:00Z', 'atmoMicro')];
    const result = withMissingDevicesAsInactive(slot, live);
    expect(result).toHaveLength(2);
    expect(result[0]).toBe(slot[0]);
    expect(result[1]).toMatchObject({
      id: 'FR03043',
      source: 'atmoRef',
      status: 'inactive',
      qualityLevel: 'default',
      value: 0,
    });
  });

  it('n’ajoute pas les sources absentes de l’historique', () => {
    const result = withMissingDevicesAsInactive([], live);
    expect(result.map((d) => d.source)).toEqual(['atmoRef', 'atmoMicro']);
  });

  it('ne double pas un appareil qui a une valeur', () => {
    const slot = live.slice(0, 2);
    expect(withMissingDevicesAsInactive(slot, live)).toBe(slot);
  });
});

describe('journalier NebuleAir', () => {
  const day = (iso: string) => new Date(iso).getTime();

  it('ramène « J 00:00Z » (moyenne de la veille) au jour moyenné', () => {
    expect(
      normalizeNebuleAirDailyTimestamp(
        '2026-12-10T00:00:00Z',
        day('2026-12-07T23:00:00Z')
      )
    ).toBe('2026-12-09T00:00:00.000Z');
  });

  it('écarte le jour partiel en fin de requête', () => {
    expect(
      normalizeNebuleAirDailyTimestamp(
        '2026-12-11T16:30:00Z',
        day('2026-12-07T23:00:00Z')
      )
    ).toBeNull();
  });

  it('écarte le jour partiel en début de requête (minuit de Paris)', () => {
    // Requête depuis le 08/12 00:00 Paris = 07/12 23:00Z : le point daté
    // 08/12 00:00Z ne moyenne que la dernière heure du 07/12.
    expect(
      normalizeNebuleAirDailyTimestamp(
        '2026-12-08T00:00:00Z',
        day('2026-12-07T23:00:00Z')
      )
    ).toBeNull();
    expect(
      normalizeNebuleAirDailyTimestamp(
        '2026-12-09T00:00:00Z',
        day('2026-12-07T23:00:00Z')
      )
    ).toBe('2026-12-08T00:00:00.000Z');
  });

  it('étend la requête au minuit UTC suivant, sans dépasser maintenant', () => {
    const now = new Date('2026-12-11T16:30:00Z');
    expect(
      extendNebuleAirDailyEnd(new Date('2026-12-09T22:59:59.999Z'), now)
    ).toEqual(new Date('2026-12-10T00:00:00Z'));
    expect(
      extendNebuleAirDailyEnd(new Date('2026-12-10T00:00:00Z'), now)
    ).toEqual(new Date('2026-12-10T00:00:00Z'));
    expect(
      extendNebuleAirDailyEnd(new Date('2026-12-11T12:00:00Z'), now)
    ).toEqual(now);
  });
});
