# AtmoMicro : données et métadonnées utilisées par OpenAirMap

Contrat de données entre l'API microspot et l'application.

- **API** : `https://api-export-prod.uspot.probesys.net/microspot` (ou `NEXT_PUBLIC_MICROSPOT_API_URL`)
- **Service** : `src/services/AtmoMicroService.ts`
- **Types** : `src/types/index.ts` (`MicrospotDevice`, `MicrospotLocation`, `MicrospotObservation`)

Le modèle est le **capteur**, pas le site : un marqueur = un capteur (`id`). Le site est une
information du capteur (`location_id`). Il change quand le capteur est déplacé et peut être absent.

La page Campagnes utilise d'autres routes de la même API : voir
[DOCUMENTATION_CAMPAGNES_MICROSPOT.md](features/DOCUMENTATION_CAMPAGNES_MICROSPOT.md).

## Routes

| Route | Méthode du service | Usage |
|---|---|---|
| `GET /lists/devices?last_measure=true` | `getCachedDevices()` | Parc de capteurs, variables, modèle, position (cache 30 min) |
| `GET /lists/locations` | `getCachedLocations()` | Sites : `influence`, filtre QAQC, historique des déplacements (cache 30 min) |
| `GET /observations/latest?aggregation=…&variable=…&delay=…` | `fetchData()` | Carte en temps réel : dernière valeur de chaque capteur |
| `GET /observations/latest?device_id=…&include=metadata` | `fetchSensorTimeStep()` | Cadence de mesure du capteur |
| `GET /observations/latest?device_id=…` | `fetchSiteCoordinates()` | Position à jour, avec repli sur `/lists/devices` |
| `GET /observations?device_id=…&gapfill=true` | `fetchHistoricalData()` | Courbes : panneau, comparaison, export |
| `GET /observations?device_id=…&aggregation=daily` | `fetchDeviceLocationHistory()` | Sites successifs d'un capteur |
| `GET /observations?variable=…` | `fetchTemporalData()` | Mode historique : tous les capteurs, par tranches |

`fetchSiteVariables()` n'appelle pas l'API : elle lit le cache de `/lists/devices`.

## Paramètres

| Pas de temps de l'application | `aggregation` | `delay` (minutes) |
|---|---|---|
| `instantane` | `scan` | 181 |
| `deuxMin` | `scan` | 3 |
| `quartHeure` | `quarter-hourly` | 19 |
| `heure` | `hourly` | 64 |
| `jour` | `daily` | calculé pour couvrir la veille (`getDailyLatestDelayMinutes`) |

| Polluant | Code `variable` |
|---|---|
| `pm25` | `39` |
| `pm10` | `24` |
| `pm1` | `68` |
| `no2` | `03` |
| `o3` | `08` |
| `so2` | `01` |

- `limit` est toujours envoyé : sans lui, l'API s'arrête à 500 lignes.
- `include` ajoute des champs : `raw_value`, `device_model`, `metadata`, `corrections_detail`.
- `gapfill=true` renvoie aussi les pas de temps vides, une grille par site. Un capteur déplacé donne
  donc des doublons, éliminés par `deduplicateObservationsByTime()`.
- Une réponse `/observations` trop lourde est tronquée : elle perd des capteurs, pas du temps. D'où
  les tranches du mode historique (`CHUNK_DAYS_BY_AGGREGATION`).

## Champs de `/lists/devices`

| Champ | Utilisation |
|---|---|
| `id` | Identifiant du capteur (`MeasurementDevice.id`) |
| `name`, `actual_location` | Nom affiché (voir plus bas) |
| `model` | Modèle affiché (tooltip, panneau, export) |
| `variables[].variable_iso_code` | Polluants mesurés par le capteur |
| `location_id` | Site courant ; `null` si la campagne courante n'est pas diffusable : pas de marqueur gris |
| `lat`, `lon` | Position des capteurs sans mesure récente |
| `last_measure` | Dernière émission du capteur, **tous polluants confondus** (avec `last_measure=true`) |

## Champs de `/observations` et `/observations/latest`

| Champ | Utilisation |
|---|---|
| `id` | Identifiant du capteur |
| `name`, `location_name` | Nom affiché |
| `location_id` | Jointure avec `/lists/locations` |
| `time` | Horodatage ISO 8601 UTC (`+00:00`) |
| `lat`, `lon` | Position au moment de la mesure, prioritaire sur `/lists/devices` |
| `value_ref` | **Valeur affichée** : la meilleure disponible, corrigée sinon brute. `null` = pas de mesure |
| `value` | Valeur corrigée ; `null` si aucune correction ne s'applique |
| `value_raw` | Valeur brute (avec `include=raw_value`) |
| `value_n1`, `is_n1_applied`, `is_n2_applied` | Niveaux de correction (avec `include=corrections_detail`) |
| `unit` | Unité |
| `scan_interval` | Cadence du capteur, en secondes (avec `include=metadata`) |

## Champs calculés par l'application

| Champ | Calcul |
|---|---|
| `name` | `location_name`, sauf s'il commence par `auto created for device` : alors `name`, puis `id` |
| `address` | Nom affiché, suivi de `influence` si elle est connue |
| `status` | `active` si une mesure existe dans le créneau affiché, sinon `inactive` (marqueur gris) |
| `lastEmission` | `last_measure`, ou `time` de la mesure affichée si elle est plus récente. En live uniquement. Pour un capteur gris : moins d'1 h = « émet, sans valeur », sinon « hors ligne » ; plus de 30 jours = masqué sur la carte, sauf réglage du menu Sources (`src/utils/deviceEmission.ts`) |
| `qualityLevel` | `value_ref` comparée aux seuils du polluant |
| `has_correction` | `value` n'est pas `null` |
| `corrected_value` / `raw_value` | `value` si elle existe / `value_raw` |
| `departmentId` | Toujours vide : l'API ne fournit pas de département |

## Réponse vide ou panne

- `204` ou corps vide : réponse normale, aucune donnée ne correspond aux filtres. Les capteurs sont gris.
- Erreur réseau, HTTP ≥ 400 ou réponse mal formée : incident. Les capteurs sont gris et un bandeau
  s'affiche (`isMeasuresUnavailableIncident()`).

## Connexion Keycloak

Avec un jeton, le service ajoute `invalid=true` et `include_non_exposed=true` : voir
[KEYCLOAK_AUTH.md](KEYCLOAK_AUTH.md).
