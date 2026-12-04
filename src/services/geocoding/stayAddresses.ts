import type { DeviceLocationStay } from '../../types';
import { distanceMeters } from '../microspot/campaignLocalisations';
import { reverseGeocode } from './banReverse';

/**
 * Remplace les libellés de repli (« Site A », « Site B »…) des sites d'un
 * capteur par l'adresse BAN la plus proche.
 *
 * Un capteur citoyen peut cumuler des dizaines de sites déclarés au même
 * endroit : les sites à moins de SAME_PLACE_M d'un site déjà interrogé
 * réutilisent sa requête, et au plus MAX_GEOCODED_PLACES positions sont
 * envoyées à la Géoplateforme par capteur.
 */

/** En dessous, deux sites sont au même endroit (même adresse). */
const SAME_PLACE_M = 15;
/** Positions distinctes géocodées par capteur ; au-delà, « Site X » reste. */
export const MAX_GEOCODED_PLACES = 20;

/** Ne rejette jamais : en cas d'échec, les sites sont renvoyés tels quels. */
export async function labelStaysWithAddresses(
  stays: DeviceLocationStay[]
): Promise<DeviceLocationStay[]> {
  const targets = stays.filter((stay) => stay.labelIsFallback);
  if (targets.length === 0) return stays;

  try {
    const places: { lat: number; lon: number; address: Promise<string | null> }[] = [];
    const addressOf = new Map<string, Promise<string | null>>();

    for (const stay of targets) {
      const point = { lat: stay.lat, lon: stay.lon };
      const near = places.find((place) => distanceMeters(place, point) < SAME_PLACE_M);
      if (near) {
        addressOf.set(stay.locationId, near.address);
        continue;
      }
      if (places.length >= MAX_GEOCODED_PLACES) continue;
      const address = reverseGeocode(stay.lat, stay.lon).catch(() => null);
      places.push({ ...point, address });
      addressOf.set(stay.locationId, address);
    }

    const resolved = new Map<string, string>();
    await Promise.all(
      [...addressOf].map(async ([locationId, address]) => {
        const value = await address;
        if (value) resolved.set(locationId, value);
      })
    );
    if (resolved.size === 0) return stays;

    const occurrences = new Map<string, number>();
    for (const address of resolved.values()) {
      occurrences.set(address, (occurrences.get(address) ?? 0) + 1);
    }

    return stays.map((stay) => {
      const address = resolved.get(stay.locationId);
      if (!address) return stay;
      // Même adresse pour plusieurs sites : garder « Site X » pour les distinguer.
      const label = (occurrences.get(address) ?? 0) > 1 ? `${address} (${stay.label})` : address;
      return { ...stay, label, labelIsFallback: false, labelIsAddress: true };
    });
  } catch {
    return stays;
  }
}
