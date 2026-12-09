/**
 * Géocodage inverse par l'API Adresse (BAN), opérée par l'IGN sur la
 * Géoplateforme depuis le transfert depuis api-adresse.data.gouv.fr.
 *
 * Sert à nommer les localisations déclarées des capteurs citoyens, que l'API
 * microspot appelle « auto created for device … » (page Campagnes, et panneau
 * capteur public : décision du 2026-12-04, les coordonnées y étaient déjà
 * affichées).
 *
 * Sans numéro de voie (décision du 2026-12-09, en attente de l'avis du
 * responsable RGPD) : ces capteurs sont souvent chez des particuliers, et
 * l'adresse s'affiche publiquement. Tous les affichages passent par
 * `formatBanAddress`.
 *
 * CORS ouvert, sans clé. Limite IGN (CGU Géoplateforme, annexe 3 §3.2) :
 * 50 requêtes/s par IP, au-delà 429 et blocage de 5 s. On reste bien en dessous :
 * concurrence 4, un départ toutes les 50 ms au plus (≈ 20 req/s), cache, et sur
 * 429 une seule nouvelle tentative après le blocage.
 */

export const BAN_REVERSE_URL = 'https://data.geopf.fr/geocodage/reverse';

/** Au-delà, l'adresse la plus proche ne décrit plus le lieu. */
export const MAX_ADDRESS_DISTANCE_M = 200;
const MAX_CONCURRENCY = 4;
/** Écart minimal entre deux départs de requête (≈ 20 req/s, 40 % du seuil IGN). */
const MIN_START_INTERVAL_MS = 50;
/** Durée de blocage annoncée par l'IGN après un 429, si Retry-After est absent. */
const RATE_LIMIT_BLOCK_MS = 5_000;

/** France métropolitaine et Corse : la BAN ne couvre pas l'étranger (ex. Livourne). */
const FRANCE_BBOX = { minLat: 41.2, maxLat: 51.2, minLon: -5.3, maxLon: 9.7 };

export const isInFrance = (lat: number, lon: number): boolean =>
  lat >= FRANCE_BBOX.minLat &&
  lat <= FRANCE_BBOX.maxLat &&
  lon >= FRANCE_BBOX.minLon &&
  lon <= FRANCE_BBOX.maxLon;

interface BanFeature {
  properties?: {
    /** `housenumber` (name = « 12 Rue X »), `street`, `locality` ou `municipality`. */
    type?: string;
    name?: string;
    housenumber?: string;
    /** Voie seule, renseignée pour les résultats de type `housenumber`. */
    street?: string;
    postcode?: string;
    city?: string;
    /** Adresse complète avec numéro : jamais affichée. */
    label?: string;
    distance?: number;
  };
}

const cache = new Map<string, Promise<string | null>>();
let active = 0;
const waiting: (() => void)[] = [];
/** Prochain départ autorisé (espacement + blocage après 429), en ms epoch. */
let nextStartAt = 0;

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Attend son tour : créneau de départ espacé, et fin d'un éventuel blocage 429. */
const waitForStartSlot = async () => {
  for (;;) {
    const delay = nextStartAt - Date.now();
    if (delay <= 0) break;
    await sleep(delay);
  }
  nextStartAt = Date.now() + MIN_START_INTERVAL_MS;
};

const acquire = async () => {
  if (active < MAX_CONCURRENCY) {
    active += 1;
    return;
  }
  await new Promise<void>((resolve) => waiting.push(resolve));
  active += 1;
};

/** Blocage annoncé par un 429 : Retry-After (secondes) ou 5 s. */
const blockDurationMs = (response: Response): number => {
  const seconds = Number(response.headers.get('Retry-After'));
  return Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : RATE_LIMIT_BLOCK_MS;
};

const release = () => {
  active -= 1;
  waiting.shift()?.();
};

/** Nom de la voie sans le numéro (« 12 bis Rue X » → « Rue X »). */
const wayWithoutNumber = (p: NonNullable<BanFeature['properties']>): string | undefined => {
  const hasNumber = p.type === 'housenumber' || Boolean(p.housenumber);
  if (!hasNumber) return p.name;
  if (p.street) return p.street;
  if (p.name && p.housenumber && p.name.startsWith(p.housenumber)) {
    return p.name.slice(p.housenumber.length).trim() || undefined;
  }
  return undefined;
};

/** « Rue X, 13001 Marseille » à partir d'un résultat BAN, sans numéro de voie. */
export const formatBanAddress = (feature: BanFeature | undefined): string | null => {
  const p = feature?.properties;
  if (!p) return null;
  if (typeof p.distance === 'number' && p.distance > MAX_ADDRESS_DISTANCE_M) return null;
  const place = [p.postcode, p.city].filter(Boolean).join(' ');
  const label = [wayWithoutNumber(p), place].filter(Boolean).join(', ');
  return label || null;
};

const cacheKey = (lat: number, lon: number) => `${lat.toFixed(5)},${lon.toFixed(5)}`;

/** Adresse la plus proche, ou null (hors France, trop loin, erreur). */
export function reverseGeocode(lat: number, lon: number): Promise<string | null> {
  if (!isInFrance(lat, lon)) return Promise.resolve(null);
  const key = cacheKey(lat, lon);
  const cached = cache.get(key);
  if (cached) return cached;

  let failed = false;
  const promise = (async () => {
    await acquire();
    try {
      const params = new URLSearchParams({
        lon: String(lon),
        lat: String(lat),
        index: 'address',
        limit: '1',
      });
      let response: Response | null = null;
      for (let attempt = 0; attempt < 2; attempt += 1) {
        await waitForStartSlot();
        response = await fetch(`${BAN_REVERSE_URL}?${params}`, {
          headers: { Accept: 'application/json' },
        });
        if (response.status !== 429) break;
        // Toutes les requêtes en attente patientent jusqu'à la fin du blocage.
        nextStartAt = Math.max(nextStartAt, Date.now() + blockDurationMs(response));
      }
      if (!response || !response.ok) {
        failed = true;
        return null;
      }
      const body = (await response.json()) as { features?: BanFeature[] };
      return formatBanAddress(body.features?.[0]);
    } catch {
      failed = true;
      return null;
    } finally {
      release();
    }
  })();
  // Une erreur (réseau, HTTP) n'est pas mise en cache ; « pas d'adresse » l'est.
  void promise.then(() => {
    if (failed) cache.delete(key);
  });
  cache.set(key, promise);
  return promise;
}

/** Réservé aux tests. */
export const __resetBanCache = () => {
  cache.clear();
  nextStartAt = 0;
};
