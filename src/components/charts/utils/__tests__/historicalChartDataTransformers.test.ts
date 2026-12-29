import { describe, it, expect } from 'vitest';
import type { HistoricalDataPoint } from '../../../../types';
import {
  formatTimestamp,
  transformComparisonData,
  transformNormalData,
} from '../historicalChartDataTransformers';

const measured: HistoricalDataPoint = {
  timestamp: '2026-12-08T13:00:00+00:00',
  value: 22.3,
  unit: 'µg/m3',
  corrected_value: 22.3,
  raw_value: 32.7,
  n1_value: 24.2,
  has_correction: true,
  is_n1_applied: true,
  is_n2_applied: true,
};

// Créneau renvoyé par gapfill sans mesure (panne, heure pas encore écoulée).
const emptySlot: HistoricalDataPoint = {
  timestamp: '2026-12-08T14:00:00+00:00',
  value: null,
  unit: 'µg/m3',
  has_correction: false,
  is_n1_applied: false,
  is_n2_applied: false,
};

describe('transformNormalData — AtmoMicro', () => {
  it("laisse un trou (pas de 0) sur un créneau gapfill vide", () => {
    const [first, second] = transformNormalData(
      { pm25: [measured, emptySlot] },
      ['pm25'],
      'atmoMicro',
      false,
      'heure'
    );

    expect(first).toMatchObject({
      pm25_raw: 32.7,
      pm25_n1: 24.2,
      pm25_n2: 22.3,
      pm25_corrected: 22.3,
    });

    expect(second.pm25_raw).toBeUndefined();
    expect(second.pm25_corrected).toBeUndefined();
    expect(second.pm25_n1).toBeUndefined();
    expect(second.pm25_n2).toBeUndefined();
  });

  it('garde value en brute quand ni brute ni correction ne sont fournies', () => {
    const [point] = transformNormalData(
      {
        pm25: [
          {
            timestamp: '2026-12-08T13:00:00+00:00',
            value: 18.4,
            unit: 'µg/m3',
          },
        ],
      },
      ['pm25'],
      'atmoMicro',
      false,
      'heure'
    );

    expect(point.pm25_raw).toBe(18.4);
  });

  it('préfère la mesure réelle à un créneau vide en doublon (multi-sites)', () => {
    const duplicateEmpty = { ...emptySlot, timestamp: measured.timestamp };
    const rawOnly: HistoricalDataPoint = {
      timestamp: measured.timestamp,
      value: 18.4,
      unit: 'µg/m3',
    };

    const [point] = transformNormalData(
      { pm25: [duplicateEmpty, rawOnly] },
      ['pm25'],
      'atmoMicro',
      false,
      'heure'
    );

    expect(point.pm25_raw).toBe(18.4);
  });
});

describe('recherche des points par date', () => {
  const at = (timestamp: string, value: number | null, extra = {}) =>
    ({ timestamp, value, unit: 'µg/m3', ...extra }) as HistoricalDataPoint;

  it('préfère le point renseigné au doublon vide du même créneau, quel que soit l’ordre', () => {
    const empty = at('2026-12-08T13:00:00Z', null);
    const filled = at('2026-12-08T13:00:00Z', 7);
    for (const series of [[empty, filled], [filled, empty]]) {
      const [point] = transformNormalData(
        { pm25: series }, ['pm25'], 'atmoRef', false, 'heure'
      );
      expect(point.pm25).toBe(7);
    }
  });

  it('exclut un point situé exactement à la tolérance', () => {
    const points = transformNormalData(
      {
        pm25: [at('2026-12-08T13:00:00Z', 7)],
        pm25_modeling: [at('2026-12-08T13:30:00Z', 9)],
      },
      ['pm25'], 'atmoRef', false
    );
    expect(points[0]).toMatchObject({ pm25: 7, pm25_modeling: null });
  });

  it('retient la modélisation la plus proche, série non triée comprise', () => {
    const [point] = transformNormalData(
      {
        pm25: [at('2026-12-08T13:00:00Z', 7)],
        pm25_modeling: [
          at('2026-12-08T13:20:00Z', 20),
          at('2026-12-08T12:55:00Z', 5),
        ],
      },
      ['pm25'], 'atmoRef', false
    ).filter((p) => p.pm25 !== undefined);
    expect(point.pm25_modeling).toBe(5);
  });

  it('comparaison : garde le premier point d’une même date, fuseaux différents compris', () => {
    const [point] = transformComparisonData(
      {
        a: [at('2026-12-08T13:00:00Z', 1), at('2026-12-08T13:00:00Z', 2)],
        b: [at('2026-12-08T14:00:00+01:00', 3)],
      },
      [{ id: 'a', source: 'atmoRef' }, { id: 'b', source: 'atmoRef' }],
      ['pm25'], false
    );
    expect(point).toMatchObject({ a: 1, b: 3 });
  });

  it('une date invalide ne fait pas échouer l’affichage', () => {
    expect(formatTimestamp('pas une date', false)).toBe('Invalid Date');
  });
});
