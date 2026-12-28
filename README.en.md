# OpenAirMap

> Version française : [README.md](README.md)

React/TypeScript web app for visualizing air quality on an interactive map (Leaflet), with filtering by pollutant, data sources, and time step.

## Quick overview

OpenAirMap lets you:

- display measurement devices on a map with thematic markers;
- combine several data sources (AtmoRef, AtmoMicro, NebuleAir, PurpleAir, Sensor.Community, MobileAir, SignalAir);
- inspect details in side panels;
- use historical mode to replay past periods;
- switch language (French, English, Spanish, Italian, German, Arabic) and adapt branding/config per domain.

Internationalization: see [docs/INTERNATIONALISATION_I18N.md](docs/INTERNATIONALISATION_I18N.md).

## Tech stack

- React 19 + TypeScript
- Next.js 15 (App Router, `output: 'standalone'`)
- Leaflet / React-Leaflet, MapLibre GL (vector basemap)
- amCharts 5 (charts)
- Tailwind CSS

## Prerequisites

- **Node.js**: `>= 20.19.0` (declared in `package.json` → `engines.node`, aligned with Next.js 15); Node 22 LTS recommended in production
- **npm**: recent version (npm 10+ recommended)
- **Git**

## Local setup

```bash
git clone <repo-url>
cd OpenAirMap3
npm ci
cp .env.inc .env   # works as is, with default values
npm run dev
```

App available at `http://localhost:3000`.

## Configuration

### Environment variables

The project ships a template [`.env.inc`](.env.inc). Variables are commented out with their default value, except the microspot API URL, which dev needs: copy it to `.env`, then uncomment only the ones you want to change.

```bash
cp .env.inc .env
```

Notes:

- client-exposed variables must be prefixed with `NEXT_PUBLIC_`; they are readable in the browser, so **never put a secret** in them;
- they are injected **at build time**: in production, any `NEXT_PUBLIC_*` change requires `npm run build` then a Node process restart;
- `NEXT_PUBLIC_MAINTENANCE_MODE=true` shows a maintenance page and prevents the map from loading;
- `NEXT_PUBLIC_TOOLTIP_MIN_ZOOM` accepts a number (e.g. `11`) or `false` to disable the zoom threshold;
- `NOINDEX=true` (server variable) prevents indexing, for a staging instance;
- AtmoMicro is served by the microspot API, whose address is set by `NEXT_PUBLIC_MICROSPOT_API_URL`;
- Keycloak sign-in is optional and off by default: [docs/KEYCLOAK_AUTH.md](docs/KEYCLOAK_AUTH.md);
- full feature-flag list and add patterns: [docs/FEATURE_FLAGS.md](docs/FEATURE_FLAGS.md).

### Maintenance mode

Maintenance mode is controlled by `NEXT_PUBLIC_MAINTENANCE_MODE`.
When active, OpenAirMap only shows a maintenance page and does not mount the Leaflet map or data calls (gate in `src/components/MapAppEntry.tsx`).

Accepted values:

- on: `true`, `1`, `on`, `yes`, `enabled`;
- off: `false`, `0`, `off`, `no`, `disabled`.

Example:

```bash
NEXT_PUBLIC_MAINTENANCE_MODE=true
```

In development, restart `npm run dev` after changing `.env`.
In production, rebuild and redeploy the standalone server.

#### Customize the message

Page copy is configured in `public/maintenance.json`.
Maintainers can change content without touching React code:

```json
{
  "title": "Maintenance en cours",
  "message": "La plateforme est temporairement indisponible pendant une opération de maintenance.",
  "details": "Merci de réessayer un peu plus tard.",
  "contactLabel": "Contacter l'équipe",
  "atmoMicroQualifiedSensors": {
    "enabled": true,
    "message": "Suite à un problème technique, les données des capteurs qualifiés ne sont plus accessibles. AtmoSud met tout en œuvre pour le résoudre."
  }
}
```

Available fields:

- `title`: main page title;
- `message`: primary explanation;
- `details`: short complementary text under the message;
- `contactLabel`: contact button label;
- `atmoMicroQualifiedSensors.enabled`: enable/disable the AtmoMicro incident banner;
- `atmoMicroQualifiedSensors.message`: AtmoMicro incident banner text.

This file is served as a static asset. In production, maintainers can edit the deployed `maintenance.json` (`.next/standalone/public/`) without changing React code. A new build overwrites it with the version in `public/`. Missing or empty fields fall back to the default message.

#### AtmoMicro incident banner

OpenAirMap has a degraded mode for when the latest AtmoMicro measurements (`observations/latest` on the microspot API) are unavailable: network or HTTP error, or malformed response.

An empty response is normal (no data matches the filters): grey markers, no banner.

Applied behaviour:

- sensors known for the requested pollutant remain as **inactive markers** (grey, no recent value);
- an information banner is shown on the map in live mode (not in historical mode) when AtmoMicro is selected, with the text from `public/maintenance.json` (`atmoMicroQualifiedSensors.message`);
- the user can dismiss the banner: it stays closed as long as the same outage continues, and reappears if a new outage occurs after a recovery (or if the page is reloaded);
- if the sensor list is unavailable too (and not cached), the banner is shown without grey markers.

Related files:

- `src/services/AtmoMicroService.ts`: fallback and `isMeasuresUnavailableIncident` signal;
- `src/hooks/useAirQualityData.ts`: `atmoMicroOutage` state;
- `src/App.tsx`: banner display.

#### Turning maintenance on and off

1. Set `NEXT_PUBLIC_MAINTENANCE_MODE=true` in the build environment;
2. Build and deploy the application;
3. Optionally edit deployed `maintenance.json` to adjust the message;
4. Turn maintenance off with `NEXT_PUBLIC_MAINTENANCE_MODE=false`, then rebuild and redeploy.

Cache note: `maintenance.json` is fetched with a browser `no-store` strategy. If a proxy, CDN, or Nginx caches it further, purge that cache or configure a short TTL for this file.

### Domain configuration (`src/config/domainConfig.ts`)

Branding, institutional links, and SEO metadata live in `src/config/domainConfig.ts`.

Main structure:

- `DOMAIN_CONFIG.default` holds the default configuration (logo, favicon, map centre/zoom/bounds, title, description, links, organisation, legal notices);
- `getConfigForDomain(domain)` applies the config for the current domain, falling back to `DOMAIN_CONFIG.default` when there is no dedicated entry;
- the AtmoSud instance (`atmosud`) is an example dedicated entry: it is selected for any hostname ending in `*.atmosud.org` (see `isAtmoSudHost`), not only an exact match — useful to cover prod + preprod without duplicating config.

Fields on a `DomainConfig` entry:

| Field | Usage |
|---|---|
| `logo`, `logo2`, `favicon` | Logos in the information modal and on the maintenance page (`logo` only), browser tab icon |
| `markSquare` (optional) | Square logo in the control rail; falls back to `favicon` |
| `mapCenter`, `mapZoom`, `mapBounds` | Initial map view **and** real instance footprint (see SEO section) |
| `title` | Application name (`h1` heading, content pages, maintenance) — keep it short |
| `seoTitle` (optional) | Used for `<title>` / `document.title` instead of `title` when a more descriptive label is needed without breaking the UI |
| `description` | `<meta name="description">`, share previews (Open Graph, Twitter) and JSON-LD |
| `earliestMeasurementDate` (optional, `YYYY-MM-DD`) | First usable measurement date for **this** instance network, for JSON-LD `temporalCoverage` — only if known and verified |
| `links.website/contact` | Institutional links (legal notice, information modal, maintenance, JSON-LD) |
| `links.logo` (optional) | Site opened when clicking the rail logo; otherwise the click opens the information modal |
| `organization` | Name of the entity operating this instance |
| `legal` (optional) | Legal notices (SIRET, legal form, address, legal representative, host, DPO…) shown on the `/mentions-legales` page (`/en/legal-notice`) and in the information modal |

To add a new domain:

1. Add an entry in `DOMAIN_CONFIG` with an explicit key (not necessarily the exact hostname; see `atmosud` + `isAtmoSudHost`);
2. Fill all fields above with real instance values (see SEO checklist below);
3. Adjust `getConfigForDomain` if needed so that hostname(s) resolve correctly;
4. If the instance is operated by neither AtmoSud nor AirCarto, adapt `src/content/about.ts`, `src/content/legal.ts` and `isAtmoSudOperator` (`src/lib/domain.ts`): these pages only know those two operators, and any domain outside `atmosud.org` gets the AirCarto texts;
5. Check the rail logo, favicon, map centring, and the About and legal notice pages.

### SEO — checklist per instance

Several organisations deploy OpenAirMap on different domains from the **same codebase**. Without differentiation, instances serve nearly identical content and Google treats them as duplicates: only one appears in generic search results.

What the app already does **automatically**, server-side (readable without JavaScript), once an instance has its own `DOMAIN_CONFIG` entry:

- `<title>`, `<meta name="description">`, Open Graph and Twitter tags (see `generateMetadata` in `app/[locale]/layout.tsx`);
- self-referencing `<link rel="canonical">` and `hreflang` for the six languages (see `src/lib/seo.ts`);
- JSON-LD `Dataset` (see `src/components/seo/JsonLdDataset.tsx` and `src/config/structuredData.ts`), with `spatialCoverage` derived from `mapBounds`;
- per-domain `robots.txt` and `sitemap.xml`;
- localised, indexable About and legal notice pages.

What **each instance must fill itself** in `domainConfig.ts` for real differentiation (do not just copy another instance):

- [ ] **A dedicated `DOMAIN_CONFIG` entry** (do not stay on `default`, the generic/France fallback);
- [ ] **`title` / `seoTitle`** truly different from other instances — not just “OpenAirMap” everywhere;
- [ ] **`description`** that really describes *this* instance (area, audience, data source) — short, factual, no keyword stuffing;
- [ ] **`mapCenter` / `mapZoom` / `mapBounds`** matching the geographic area covered (not South region / France if that is not the scope) — this also feeds JSON-LD `spatialCoverage`, the hardest signal for Google to confuse with another instance;
- [ ] **`organization`** = real operating entity name;
- [ ] **`links.website/contact`** = that organisation’s real links, not AtmoSud’s;
- [ ] **`legal`** = that organisation’s real legal notices — must be filled by the organisation itself;
- [ ] **`earliestMeasurementDate`** (optional) only if the first usable measurement date is known and verified;
- [ ] **`logo` / `logo2` / `favicon` / `markSquare`** specific to the instance, under `public/`.

### Basemaps

Three basemaps are available in the layer menu, **with no account or API key** (see `src/constants/mapLayers.ts`):

| Basemap | Provider |
|---|---|
| `Carte standard` (default) | [OpenFreeMap](https://openfreemap.org/), Positron style, rendered by MapLibre GL |
| `Carte OSM` | OpenStreetMap |
| `Satellite IGN` | IGN Géoplateforme |

If `Carte standard` stops rendering (service down, WebGL disabled), select `Carte OSM` in the layer menu: no redeploy needed.

### Wildfire / hot-spot overlays

The basemap menu also offers **EFFIS** fire layers (independent from measurement sources, no API key): hot spots over 24 h or 7 days (GWIS WFS + WMS fallback), burned areas for the day, week or season.

Technical docs: [`docs/features/DOCUMENTATION_COUCHES_FEUX.md`](docs/features/DOCUMENTATION_COUCHES_FEUX.md).

### Optional layers: boats, planes, zones

Off by default, enabled by flag:

| Layer | Variables |
|---|---|
| Boats (AIS) | `NEXT_PUBLIC_ENABLE_BOAT_LAYER` + `NEXT_PUBLIC_BOAT_API_URL` |
| Planes (ADS-B) | `NEXT_PUBLIC_ENABLE_PLANE_LAYER` + `NEXT_PUBLIC_PLANE_API_URL` |
| Airports, ports, Seveso sites | `NEXT_PUBLIC_ENABLE_ZONES_LAYER` |

Docs: [boats](docs/features/boat-layer.md), [zones](docs/features/zones-layer.md).

## Useful commands

```bash
npm run dev         # dev server (http://localhost:3000)
npm run build       # production standalone build (+ asset copy)
npm run start       # Node standalone server, all interfaces (HOSTNAME=0.0.0.0)
npm run lint        # ESLint
npm run typecheck   # TypeScript check (dedicated script)
npm run test:run    # Vitest unit tests
npm run test:e2e    # Playwright tests
npm run knip        # dead code detection
npm run release     # new version (see docs/CHANGELOG_ET_RELEASES.md)
```

## Project structure

```text
app/                       # Next.js App Router (layouts, [locale] routes, robots, sitemap)
middleware.ts              # request language and domain
src/
  auth/                    # Keycloak sign-in (optional)
  components/
    MapAppEntry.tsx        # maintenance gate → map
    campaigns/             # campaign extraction page
    controls/              # UI menus and controls
    map/                   # map, control rail, markers, layers
    modals/                # information, "What's new"
    panels/                # per-source side panels
    charts/                # historical charts
  App.tsx                  # map shell / UI state (not the Next root)
  services/                # data access and normalisation
  hooks/                   # shared business logic
  constants/               # pollutants, sources, time steps
  config/                  # domain config / feature flags / "What's new"
  content/                 # About and legal notice texts
  lib/                     # env, domain, SEO helpers
  i18n/                    # next-intl + i18next sync
  locales/                 # translation files
deploy/                    # systemd unit + Nginx example
scripts/                   # prepare-standalone, typecheck, release, etc.
e2e/                       # Playwright tests
```

Runtime entry flow:

1. `app/[locale]/…` (Next) mounts the localised UI;
2. `MapAppEntry` switches maintenance / map;
3. `App.tsx` owns filter state and orchestrates hooks + map.

Oral onboarding (90 min): [docs/ONBOARDING.md](docs/ONBOARDING.md).

## Time-step compatibility (general rule)

### Source of truth

- UI time-step availability is driven by `src/constants/sources.ts` via `supportedTimeSteps`.
- Each data service must actually support the announced steps (mapping, API queries, transform).
- UI config and service implementation must stay aligned to avoid inconsistent states (active button but empty data, or the reverse).

### Screen behaviour

- Source-specific panels enable/disable buttons according to source compatibility.
- The comparison panel applies an intersection rule: a time step is only enabled if every compared source supports it.
- Automatic fallback to a priority valid step (`heure`, then `quartHeure`, then `instantane`, and finally `jour` in the comparison panel) when the current step becomes invalid.

### Evolving a time step for a source

To add (or remove) a time step on a given source:

1. Update `supportedTimeSteps` in `src/constants/sources.ts`.
2. Update the related service so it really supports that step (mapping / config / queries).
3. Check source and comparison panels for button state and chart loading.

Concrete example: AtmoMicro announces `jour` in `sources.ts` and defines it in `TIME_STEP_CONFIGS` (`AtmoMicroService`). Without that second step, the button would be active but return no data: this is the inconsistent state to avoid.

## Production deployment (Next.js + Nginx)

This project deploys as a **Next.js standalone** app (Node process) behind Nginx.
Detailed guide: [docs/DEPLOIEMENT_NEXT.md](docs/DEPLOIEMENT_NEXT.md).

Preprod and prod are **delivered automatically**: a push to the `preprod` or `prod` branch triggers the Gitea workflow [`livraison.yaml`](.gitea/workflows/livraison.yaml). It builds and tests the app, then sends it to the VM's [`deploy/openairmap-install`](deploy/openairmap-install) script, which installs it and restores the previous version if the new one does not respond. Delivery procedure, settings and rollback: see the detailed guide.

### Procedure

1. Prepare the build `.env` (template [`.env.inc`](.env.inc)). `NEXT_PUBLIC_*` and `NOINDEX` must be correct **before** the build.
2. Build, off the VM if it is shared:

```bash
npm ci
npm run build
```

`npm run build` runs `next build` then [`scripts/prepare-standalone.mjs`](scripts/prepare-standalone.mjs), which copies `public/` and `.next/static` into `.next/standalone`. **No manual `cp` is required.** This folder is self-contained: it is what gets installed on the VM.

3. Start the Node process from the installed folder:

- via systemd: [`deploy/openairmap.service`](deploy/openairmap.service) (`WorkingDirectory` = app folder, `HOSTNAME=localhost`, `PORT=3000`, `EnvironmentFile` = `.env`);
- or manually: `cd .next/standalone && HOSTNAME=localhost PORT=3000 node server.js`.

Do not use `npm run start` behind Nginx: it listens on `0.0.0.0`, i.e. on every interface. Do not set `HOSTNAME=127.0.0.1` either: French pages stop working (see the detailed guide).

4. Nginx reverse proxy: example [`deploy/nginx-openairmap.conf.example`](deploy/nginx-openairmap.conf.example). The `upstream` must target the address actually listened on, often `[::1]:3000` with `HOSTNAME=localhost` (check with `ss -ltnp`).

After any `NEXT_PUBLIC_*` change: new build and new delivery, since the value is baked in at build time.

## Further documentation

- [Technical documentation](docs/features/DOCUMENTATION_TECHNIQUE.md)
- [Feature flags](docs/FEATURE_FLAGS.md)
- [Internationalization](docs/INTERNATIONALISATION_I18N.md)
- [Next.js deployment](docs/DEPLOIEMENT_NEXT.md)
- [Onboarding script](docs/ONBOARDING.md)
- [Historical mode](docs/features/DOCUMENTATION_MODE_HISTORIQUE.md)
- [Intercomparison](docs/features/DOCUMENTATION_INTERCOMPARAISON.md)
- [Search feature](docs/features/DOCUMENTATION_SEARCH_FEATURE.md)
- [useAirQualityData hook](docs/features/DOCUMENTATION_USE_AIR_QUALITY_DATA.md)
- [Wildfire layers](docs/features/DOCUMENTATION_COUCHES_FEUX.md)
- [Microspot campaigns](docs/features/DOCUMENTATION_CAMPAGNES_MICROSPOT.md)
- [SignalAir](docs/features/DOCUMENTATION_SIGNALAIR.md)
- [MobileAir mobile sensors](docs/features/mobileair-onboarding.md)
- [Keycloak authentication](docs/KEYCLOAK_AUTH.md)
- [Changelog and releases](docs/CHANGELOG_ET_RELEASES.md)
- [“What's new”](docs/QUOI_DE_NEUF.md)
- [Testing strategy](docs/strategie-tests.md)
- [Accessibility](docs/ACCESSIBILITE.md)
