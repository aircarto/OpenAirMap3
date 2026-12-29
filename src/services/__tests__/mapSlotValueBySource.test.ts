// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AtmoRefService } from '../AtmoRefService';
import { NebuleAirService } from '../NebuleAirService';
import { AtmoMicroService } from '../AtmoMicroService';
import { setAccessToken } from '../../auth/tokenStore';
import {
  addMinutesToInstant,
  buildSlotFetchWindow,
  buildSnapshotBufferWindow,
  getSlotDataRangeMs,
  lastCompletedSlotInstant,
  type MapInstant,
} from '../../utils/mapInstant';
import {
  devicesForSlotWindow,
  mergeTemporalDataPoints,
} from '../../utils/instantSnapshot';
import type { MeasurementDevice, TemporalDataPoint } from '../../types';

/*
 * La valeur affichée sur la carte est-elle celle de la période affichée ?
 *
 * Chaque cas part d'une réponse d'API réaliste, la fait passer par le vrai
 * service, puis par la chaîne du mode historique (useInstantSnapshot) ou par
 * le chargement live. Seul `makeRequest` est simulé.
 *
 * Datations vérifiées sur les API le 2026-12-14, en recalculant les agrégats
 * depuis les données plus fines :
 * - AtmoRef (FR03043, PM2.5) : 15 min et heure datés en FIN de créneau
 *   (`date_debut` malgré son nom, 96/96) ; journalier `J 00:00Z` = jour UTC J.
 * - NebuleAir (nebuleair-pro194) : 15 min et heure en fin de créneau
 *   (183/202, 50/51) ; journalier daté `J+1 00:00Z` pour le jour UTC J.
 * - microspot : fin de créneau ; journalier `J 00:00Z` (vérifié le 2026-12-11).
 * Les valeurs AtmoRef et NebuleAir ci-dessous sont celles de ces réponses.
 *
 * Fuseau : Europe/Paris, fixé dans vitest.config.ts.
 */

type Step = 'quartHeure' | 'heure' | 'jour';

const slotMinutes: Record<Step, number> = {
  quartHeure: 15,
  heure: 60,
  jour: 24 * 60,
};

/** Heure locale (Paris) → Date. */
const local = (y: number, mo: number, d: number, h = 0, mi = 0) =>
  new Date(y, mo - 1, d, h, mi, 0, 0);

const msOf = (iso: string) => Date.parse(iso);

/**
 * Valeurs affichées sur la carte en mode historique pour `slot`.
 *
 * Le tampon est chargé autour d'un focus situé deux crans après le créneau,
 * comme quand on recule dans la TimeBar sans quitter le tampon : les valeurs
 * des créneaux voisins sont alors chargées elles aussi, et un décalage d'un
 * cran dans un sens comme dans l'autre se voit.
 */
const shownInHistory = async (
  fetchTemporal: (window: {
    startDate: string;
    endDate: string;
  }) => Promise<TemporalDataPoint[]>,
  slot: MapInstant,
  step: Step,
  now: Date
) => {
  const focus = addMinutesToInstant(slot, 2 * slotMinutes[step], step);
  const buffer = buildSnapshotBufferWindow(focus, step, now);
  const series = await fetchTemporal({
    startDate: buffer.startDate,
    endDate: buffer.endDate,
  });
  const points = mergeTemporalDataPoints([series]);
  const { startDate, endDate, targetMs } = buildSlotFetchWindow(slot, step);
  const devices = devicesForSlotWindow(
    points,
    msOf(startDate),
    msOf(endDate),
    targetMs
  );
  return { values: devices.map((d) => d.value), series, buffer };
};

/**
 * Appareils actifs dont la valeur n'appartient pas au créneau live de la
 * TimeBar (dernier créneau clos à `now`).
 */
const activeOutsideLiveSlot = (
  devices: MeasurementDevice[],
  step: Step,
  now: Date
) => {
  const { fromMs, toMs } = getSlotDataRangeMs(
    lastCompletedSlotInstant(step, now),
    step
  );
  return devices
    .filter((d) => d.status === 'active')
    .filter((d) => {
      const t = msOf(d.timestamp);
      return !(t >= fromMs && t <= toMs);
    })
    .map((d) => `${d.id} daté ${d.timestamp}`);
};

/** Paramètre de requête lu dans une URL relative ou absolue. */
const queryParam = (url: string, name: string): string => {
  const value = new URL(url, 'http://localhost').searchParams.get(name);
  if (value === null) throw new Error(`${name} absent de ${url}`);
  return value;
};

const HOUR_MS = 60 * 60 * 1000;

type Spyable = { makeRequest: (url: string) => Promise<unknown> };

const mockRequests = (
  service: unknown,
  route: (url: string) => unknown
) =>
  vi
    .spyOn(service as Spyable, 'makeRequest')
    .mockImplementation((url: string) => Promise.resolve(route(url)));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

// ---------------------------------------------------------------------------
// AtmoRef
// ---------------------------------------------------------------------------

describe('AtmoRef : valeur affichée = période affichée', () => {
  const station = {
    id_station: 'FR03043',
    nom_station: 'Marseille_Longchamp',
    departement_id: '13',
    adresse: 'Marseille',
    latitude: 43.3065,
    longitude: 5.3953,
    en_service: true,
    date_debut_mesure: '2020-01-01T00:00:00Z',
    date_fin_mesure: null,
    variables: {
      '39': {
        label: 'Particules en suspension <2.5 µm (masses) (PM2.5)',
        code_iso: 'PM2.5',
        en_service: true,
      },
    },
  };

  const mesure = (date_debut: string, valeur: number) => ({
    id_station: 'FR03043',
    nom_station: 'Marseille_Longchamp',
    valeur,
    unite: 'µg-m3',
    date_debut,
    label_polluant: 'Particules en suspension <2.5 µm (masses) (PM2.5)',
    validation: 'validée',
  });

  let service: AtmoRefService;

  beforeEach(() => {
    (AtmoRefService as any).stationsCache = null;
    (AtmoRefService as any).lastStationsFetch = 0;
    (AtmoRefService as any).stationsFetchPromise = null;
    service = new AtmoRefService();
    vi.spyOn(service as any, 'fetchStations').mockResolvedValue({
      stations: [station],
    });
  });

  /**
   * /stations/mesures comme l'API : `date_debut` est ramené à l'heure pleine
   * (vérifié : 10:00:00.001Z renvoie le point 10:00), `date_fin` incluse.
   */
  const fakeHistory = (mesures: ReturnType<typeof mesure>[]) =>
    mockRequests(service, (url) => {
      if (!url.includes('/stations/mesures?')) {
        throw new Error(`URL non simulée : ${url}`);
      }
      const from = Math.floor(msOf(queryParam(url, 'date_debut')) / HOUR_MS) * HOUR_MS;
      const to = msOf(queryParam(url, 'date_fin'));
      return {
        mesures: mesures.filter(
          (m) => msOf(m.date_debut) >= from && msOf(m.date_debut) <= to
        ),
      };
    });

  const fetchTemporal =
    (step: Step) => (window: { startDate: string; endDate: string }) =>
      service.fetchTemporalData({
        pollutant: 'pm25',
        timeStep: step,
        sources: ['atmoRef'],
        ...window,
      } as any);

  describe('historique', () => {
    const now = local(2026, 12, 14, 11, 25);

    it('heure : le créneau 10h–11h (Paris) affiche la moyenne datée 10:00Z', async () => {
      // Longchamp le 10/12 : 2,3 sur 9h–10h, 2,8 sur 10h–11h, 2,5 sur 11h–12h.
      fakeHistory([
        mesure('2026-12-09T11:00:00+00:00', 99), // précède le tampon
        mesure('2026-12-10T08:00:00+00:00', 1.7),
        mesure('2026-12-10T09:00:00+00:00', 2.3),
        mesure('2026-12-10T10:00:00+00:00', 2.8),
        mesure('2026-12-10T11:00:00+00:00', 2.5),
      ]);
      const slot = { date: '2026-12-10', hour: 10, minute: 0 };

      const { values, series, buffer } = await shownInHistory(
        fetchTemporal('heure'),
        slot,
        'heure',
        now
      );

      expect(values).toEqual([2.8]);
      // La mesure ramenée à l'heure pleine avant le tampon appartient au
      // créneau précédent : le service l'écarte.
      expect(
        series.every((p) => msOf(p.timestamp) >= msOf(buffer.startDate))
      ).toBe(true);
    });

    it('quart d’heure : le créneau 10:15–10:30 (Paris) affiche la valeur datée 09:30Z', async () => {
      fakeHistory([
        mesure('2026-12-10T09:15:00+00:00', 2.6),
        mesure('2026-12-10T09:30:00+00:00', 2.8),
        mesure('2026-12-10T09:45:00+00:00', 3.0),
      ]);
      const slot = { date: '2026-12-10', hour: 10, minute: 15 };

      const { values } = await shownInHistory(
        fetchTemporal('quartHeure'),
        slot,
        'quartHeure',
        now
      );

      expect(values).toEqual([2.8]);
    });

    it('jour : le 10/12 affiche la moyenne datée 2026-12-10T00:00Z', async () => {
      fakeHistory([
        mesure('2026-12-09T00:00:00+00:00', 13.5),
        mesure('2026-12-10T00:00:00+00:00', 2.4),
        mesure('2026-12-11T00:00:00+00:00', 2.3),
      ]);
      const slot = { date: '2026-12-10', hour: 0, minute: 0 };

      const { values } = await shownInHistory(
        fetchTemporal('jour'),
        slot,
        'jour',
        now
      );

      expect(values).toEqual([2.4]);
    });
  });

  describe('live', () => {
    /** /stations/mesures/derniere renvoie ce que l'API publie à `now`. */
    const fakeLatest = (mesures: ReturnType<typeof mesure>[]) =>
      mockRequests(service, (url) => {
        if (!url.includes('/stations/mesures/derniere')) {
          throw new Error(`URL non simulée : ${url}`);
        }
        return { mesures };
      });

    const fetchLive = (step: Step) =>
      service.fetchData({
        pollutant: 'pm25',
        timeStep: step,
        sources: ['atmoRef'],
      });

    // Réponses constatées le 2026-12-14 à 10:25Z (11:25 à Paris).
    it.each([
      ['quartHeure', '2026-12-14T10:15:00+00:00'],
      ['heure', '2026-12-14T10:00:00+00:00'],
      ['jour', '2026-12-13T00:00:00+00:00'],
    ] as const)(
      '%s : la dernière valeur publiée appartient au créneau live',
      async (step, date_debut) => {
        const now = local(2026, 12, 14, 11, 25);
        vi.setSystemTime(now);
        fakeLatest([mesure(date_debut, 9.4)]);

        const devices = await fetchLive(step);

        expect(devices.filter((d) => d.status === 'active')).toHaveLength(1);
        expect(activeOutsideLiveSlot(devices, step, now)).toEqual([]);
      }
    );

    // `delais` (64 min, 19 min) laisse passer la valeur du créneau précédent
    // tant que celle du créneau live n'est pas publiée : 4 à 5 min après
    // chaque créneau, et pour les stations à BAM qui publient ~1 h plus tard.
    // Relevé du 2026-12-14 : à 12:00–12:04Z, les 32 stations PM2.5 étaient
    // dans ce cas. La station est alors grisée.
    it.each([
      // À 11:02, la TimeBar affiche 10h–11h ; seule 09:00Z (9h–10h) est publiée.
      ['heure', local(2026, 12, 14, 11, 2), '2026-12-14T09:00:00+00:00'],
      // À 11:47, la TimeBar affiche 11:30–11:45 ; seule 10:30Z (11:15–11:30) est publiée.
      ['quartHeure', local(2026, 12, 14, 11, 47), '2026-12-14T10:30:00+00:00'],
    ] as const)(
      '%s : une valeur d’un créneau précédent s’affiche en gris',
      async (step, now, date_debut) => {
        vi.setSystemTime(now);
        fakeLatest([mesure(date_debut, 9.4)]);

        const devices = await fetchLive(step);

        expect(activeOutsideLiveSlot(devices, step, now)).toEqual([]);
        expect(devices).toEqual([
          expect.objectContaining({ id: 'FR03043', status: 'inactive' }),
        ]);
      }
    );

    it.each(['quartHeure', 'heure'] as const)(
      '%s : demande 180 min de delais, assez pour les stations à BAM',
      async (step) => {
        vi.setSystemTime(local(2026, 12, 14, 11, 25));
        const spy = fakeLatest([]);

        await fetchLive(step);

        const url = String(spy.mock.calls[0][0]);
        expect(queryParam(url, 'delais')).toBe('180');
      }
    );

    // Sans mesure dans la fenêtre `delais`, l'API répond `{"mesures": null}`.
    // Avant, la carte n'affichait alors plus aucune station (constaté vers
    // H+5 avec un delais de 64 min).
    it('réponse {"mesures": null} : les stations restent visibles, en gris', async () => {
      vi.setSystemTime(local(2026, 12, 14, 14, 5));
      mockRequests(service, () => ({ mesures: null }));

      const devices = await fetchLive('heure');

      expect(devices).toEqual([
        expect.objectContaining({ id: 'FR03043', status: 'inactive' }),
      ]);
    });

    // `delais` n'a aucun effet en journalier : entre minuit à Paris et minuit
    // UTC, l'API renvoie encore l'avant-veille.
    it('jour : entre minuit et 1 h, l’avant-veille s’affiche en gris', async () => {
      const now = local(2026, 12, 12, 0, 30); // TimeBar : 11/12
      vi.setSystemTime(now);
      fakeLatest([mesure('2026-12-10T00:00:00+00:00', 9.4)]);

      const devices = await fetchLive('jour');

      expect(devices).toEqual([
        expect.objectContaining({ id: 'FR03043', status: 'inactive' }),
      ]);
    });
  });
});

// ---------------------------------------------------------------------------
// NebuleAir
// ---------------------------------------------------------------------------

describe('NebuleAir : valeur affichée = période affichée', () => {
  const SENSOR_ID = 'nebuleair-pro194';

  const sensorMetadata = (overrides: Record<string, unknown> = {}) => ({
    sensorId: SENSOR_ID,
    // Format réel : heure de Paris sans fuseau, timeUTC à côté.
    time: '2026-12-14 11:25:39',
    timeUTC: '2026-12-14 10:25:39',
    latitude: '43.2965',
    longitude: '5.3698',
    displayMap: true,
    PM25: '9.4',
    PM25_qh: '8',
    PM25_h: '7.75',
    PM25_d: '13.65',
    ...overrides,
  });

  let service: NebuleAirService;

  beforeEach(() => {
    (NebuleAirService as any).sensorsMetadataCache = null;
    (NebuleAirService as any).lastMetadataFetch = 0;
    (NebuleAirService as any).metadataFetchPromise = null;
    service = new NebuleAirService();
  });

  /** dataNebuleAirAll comme l'API : bornes `start` et `end` incluses. */
  const fakeApi = (points: Array<{ time: string; PM25: number }>) =>
    mockRequests(service, (url) => {
      if (url.includes('/capteurs/metadata')) return [sensorMetadata()];
      if (!url.includes('/capteurs/dataNebuleAirAll')) {
        throw new Error(`URL non simulée : ${url}`);
      }
      const from = msOf(queryParam(url, 'start'));
      const to = msOf(queryParam(url, 'end'));
      return {
        [SENSOR_ID]: points
          .filter((p) => msOf(p.time) >= from && msOf(p.time) <= to)
          .map((p) => ({ sensorId: SENSOR_ID, ...p })),
      };
    });

  const fetchTemporal =
    (step: Step) => (window: { startDate: string; endDate: string }) =>
      service.fetchTemporalData({ pollutant: 'pm25', timeStep: step, ...window });

  describe('historique', () => {
    const now = local(2026, 12, 14, 11, 25);

    it('heure : le créneau 10h–11h (Paris) affiche la moyenne datée 10:00Z', async () => {
      // pro194 le 11/12 : 3,43 sur 9h–10h, 4,06 sur 10h–11h, 3,21 sur 11h–12h.
      fakeApi([
        { time: '2026-12-11T09:00:00Z', PM25: 3.43 },
        { time: '2026-12-11T10:00:00Z', PM25: 4.06 },
        { time: '2026-12-11T11:00:00Z', PM25: 3.21 },
      ]);
      const slot = { date: '2026-12-11', hour: 10, minute: 0 };

      const { values } = await shownInHistory(
        fetchTemporal('heure'),
        slot,
        'heure',
        now
      );

      expect(values).toEqual([4.06]);
    });

    it('quart d’heure : le créneau 10:15–10:30 (Paris) affiche la valeur datée 09:30Z', async () => {
      fakeApi([
        { time: '2026-12-11T09:15:00Z', PM25: 3.83 },
        { time: '2026-12-11T09:30:00Z', PM25: 4.05 },
        { time: '2026-12-11T09:45:00Z', PM25: 4.15 },
      ]);
      const slot = { date: '2026-12-11', hour: 10, minute: 15 };

      const { values } = await shownInHistory(
        fetchTemporal('quartHeure'),
        slot,
        'quartHeure',
        now
      );

      expect(values).toEqual([4.05]);
    });

    it('jour : le 11/12 affiche la moyenne que l’API date 2026-12-12T00:00Z', async () => {
      fakeApi([
        // Requête depuis minuit de Paris (05/12 23:00Z) : ce point ne moyenne
        // que la dernière heure du 05/12, il est écarté.
        { time: '2026-12-06T00:00:00Z', PM25: 99 },
        { time: '2026-12-11T00:00:00Z', PM25: 3.94 }, // moyenne du 10/12
        { time: '2026-12-12T00:00:00Z', PM25: 4.3 }, // moyenne du 11/12
        { time: '2026-12-13T00:00:00Z', PM25: 13.65 }, // moyenne du 12/12
        // Jour partiel, daté de la borne de fin d'une requête : écarté.
        { time: '2026-12-13T16:30:00Z', PM25: 77 },
      ]);
      const slot = { date: '2026-12-11', hour: 0, minute: 0 };

      const { values, series } = await shownInHistory(
        fetchTemporal('jour'),
        slot,
        'jour',
        now
      );

      expect(values).toEqual([4.3]);
      expect(series.map((p) => p.timestamp)).toEqual([
        '2026-12-10T00:00:00.000Z',
        '2026-12-11T00:00:00.000Z',
        '2026-12-12T00:00:00.000Z',
      ]);
    });
  });

  describe('live', () => {
    // Le `timestamp` live NebuleAir est l'heure du dernier envoi du capteur,
    // pas le créneau moyenné : seul le choix du champ se vérifie ici. Que ce
    // champ porte bien le créneau live dépend d'AirCarto. Au 2026-12-14,
    // PM25_qh et PM25_h sont justes, mais PM25_d donne encore J-2
    // (183 capteurs sur 194). Un test unitaire ne peut pas le voir.
    it.each([
      ['quartHeure', 8],
      ['heure', 7.75],
      ['jour', 13.65],
    ] as const)('%s : la valeur vient du champ de ce pas de temps', async (step, expected) => {
      vi.setSystemTime(local(2026, 12, 14, 11, 26));
      fakeApi([]);

      const devices = await service.fetchData({
        pollutant: 'pm25',
        timeStep: step,
        sources: ['nebuleair'],
      });

      expect(devices).toHaveLength(1);
      expect(devices[0]).toMatchObject({ status: 'active', value: expected });
    });
  });
});

// ---------------------------------------------------------------------------
// microspot (AtmoMicroService)
// ---------------------------------------------------------------------------

describe('microspot : valeur affichée = période affichée', () => {
  const observation = (time: string, value_ref: number) => ({
    id: '0324140195',
    name: 'Neb-pro104',
    location_id: '103',
    location_name: 'Meyreuil Fauvettes',
    variable_iso_code: '39',
    variable_name: 'PM 2.5',
    time,
    lat: 43.475,
    lon: 5.497,
    value: value_ref,
    value_ref,
    value_raw: value_ref + 1,
    unit: 'µg/m3',
  });

  /** Capteur de /lists/devices : sans observation valable, il reste en gris. */
  const device = {
    id: '0324140195',
    internal_id: 3001,
    name: 'Neb-pro104',
    brand: 'AirCarto',
    model: 'NebuleAir Pro',
    variables: [
      { variable_iso_code: '39', variable_name: 'PM 2.5', scan_interval: null },
    ],
    actual_location: 'Meyreuil Fauvettes',
    location_id: '103',
    lat: 43.475,
    lon: 5.497,
    alt: null,
  };

  let service: AtmoMicroService;

  beforeEach(() => {
    vi.stubEnv('NEXT_PUBLIC_HIDE_ATMOMICRO_STATION_QAQC', 'false');
    setAccessToken(null);
    AtmoMicroService.resetCaches();
    service = new AtmoMicroService();
    vi.spyOn(console, 'groupCollapsed').mockImplementation(() => {});
    vi.spyOn(console, 'groupEnd').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    setAccessToken(null);
  });

  /**
   * /observations (bornes `from_date_time` et `date_time` incluses) et
   * /observations/latest (ce que l'API publie à `now`).
   */
  const fakeApi = (routes: {
    history?: ReturnType<typeof observation>[];
    latest?: ReturnType<typeof observation>[];
  }) =>
    mockRequests(service, (url) => {
      if (url.includes('/lists/devices')) return [device];
      if (url.includes('/lists/locations')) return [];
      if (url.includes('/observations/latest')) return routes.latest ?? [];
      if (url.includes('/observations?')) {
        const from = msOf(queryParam(url, 'from_date_time'));
        const to = msOf(queryParam(url, 'date_time'));
        return (routes.history ?? []).filter(
          (o) => msOf(o.time) >= from && msOf(o.time) <= to
        );
      }
      throw new Error(`URL non simulée : ${url}`);
    });

  const fetchTemporal =
    (step: Step) => (window: { startDate: string; endDate: string }) =>
      service.fetchTemporalData({ pollutant: 'pm25', timeStep: step, ...window });

  describe('historique', () => {
    const now = local(2026, 12, 14, 11, 25);

    it('heure : le créneau 10h–11h (Paris) affiche la moyenne datée 10:00Z', async () => {
      fakeApi({
        history: [
          observation('2026-12-11T09:00:00+00:00', 6.1),
          observation('2026-12-11T10:00:00+00:00', 7.2),
          observation('2026-12-11T11:00:00+00:00', 8.3),
        ],
      });
      const slot = { date: '2026-12-11', hour: 10, minute: 0 };

      const { values } = await shownInHistory(
        fetchTemporal('heure'),
        slot,
        'heure',
        now
      );

      expect(values).toEqual([7.2]);
    });

    it('quart d’heure : le créneau 10:15–10:30 (Paris) affiche la valeur datée 09:30Z', async () => {
      fakeApi({
        history: [
          observation('2026-12-11T09:15:00+00:00', 6.1),
          observation('2026-12-11T09:30:00+00:00', 7.2),
          observation('2026-12-11T09:45:00+00:00', 8.3),
        ],
      });
      const slot = { date: '2026-12-11', hour: 10, minute: 15 };

      const { values } = await shownInHistory(
        fetchTemporal('quartHeure'),
        slot,
        'quartHeure',
        now
      );

      expect(values).toEqual([7.2]);
    });

    it('jour : le 11/12 affiche la moyenne datée 2026-12-11T00:00Z', async () => {
      fakeApi({
        history: [
          observation('2026-12-10T00:00:00+00:00', 6.1),
          observation('2026-12-11T00:00:00+00:00', 7.2),
          observation('2026-12-12T00:00:00+00:00', 8.3),
        ],
      });
      const slot = { date: '2026-12-11', hour: 0, minute: 0 };

      const { values } = await shownInHistory(
        fetchTemporal('jour'),
        slot,
        'jour',
        now
      );

      expect(values).toEqual([7.2]);
    });
  });

  describe('live', () => {
    const fetchLive = (step: Step) =>
      service.fetchData({
        pollutant: 'pm25',
        timeStep: step,
        sources: ['atmoMicro'],
      });

    it.each([
      ['quartHeure', '2026-12-14T10:15:00+00:00'],
      ['heure', '2026-12-14T10:00:00+00:00'],
      ['jour', '2026-12-13T00:00:00+00:00'],
    ] as const)(
      '%s : la dernière valeur publiée appartient au créneau live',
      async (step, time) => {
        const now = local(2026, 12, 14, 11, 25);
        vi.setSystemTime(now);
        fakeApi({ latest: [observation(time, 7.2)] });

        const devices = await fetchLive(step);

        expect(devices.filter((d) => d.status === 'active')).toHaveLength(1);
        expect(activeOutsideLiveSlot(devices, step, now)).toEqual([]);
      }
    );

    // La dernière observation publiée n'est pas celle du créneau live : le
    // capteur est grisé plutôt que d'afficher une autre période.
    it.each([
      // `delay` de 64 min : à 11:02, la TimeBar affiche 10h–11h, seule 09:00Z est publiée.
      ['heure', local(2026, 12, 14, 11, 2), '2026-12-14T09:00:00+00:00'],
      // `delay` de 19 min : à 11:47, la TimeBar affiche 11:30–11:45, seule 10:30Z est publiée.
      ['quartHeure', local(2026, 12, 14, 11, 47), '2026-12-14T10:30:00+00:00'],
      // Entre minuit et 1 h à Paris, la TimeBar affiche déjà le 11/12, mais
      // la fenêtre s'arrête à J-1 00:00Z UTC, c'est-à-dire au 10/12.
      ['jour', local(2026, 12, 12, 0, 30), '2026-12-10T00:00:00+00:00'],
    ] as const)(
      '%s : une valeur d’un créneau précédent s’affiche en gris',
      async (step, now, time) => {
        vi.setSystemTime(now);
        fakeApi({ latest: [observation(time, 7.2)] });

        const devices = await fetchLive(step);

        expect(activeOutsideLiveSlot(devices, step, now)).toEqual([]);
        expect(devices).toEqual([
          expect.objectContaining({ id: '0324140195', status: 'inactive' }),
        ]);
      }
    );
  });
});
