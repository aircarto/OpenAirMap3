# OpenAirMap

> English version: [README.en.md](README.en.md)

Application web React/TypeScript de visualisation de la qualité de l'air sur carte interactive (Leaflet), avec filtrage par polluant, sources et pas de temps.

## Présentation rapide

OpenAirMap permet de :

- afficher des appareils de mesure sur une carte avec marqueurs thématiques ;
- croiser plusieurs sources de données (AtmoRef, AtmoMicro, NebuleAir, PurpleAir, Sensor.Community, MobileAir, SignalAir) ;
- consulter les détails dans des panneaux latéraux ;
- utiliser un mode historique pour rejouer des périodes passées ;
- basculer de langue (français, anglais, espagnol, italien, allemand, arabe) et adapter l'application selon le domaine (branding / config).

Internationalisation : voir [docs/INTERNATIONALISATION_I18N.md](docs/INTERNATIONALISATION_I18N.md).

## Stack technique

- React 19 + TypeScript
- Next.js 15 (App Router, `output: 'standalone'`)
- Leaflet / React-Leaflet, MapLibre GL (fond de carte vectoriel)
- amCharts 5 (graphiques)
- Tailwind CSS

## Prérequis

- **Node.js** : `>= 20.19.0` (contrainte déclarée dans `package.json` → `engines.node`, alignée sur Next.js 15) ; Node 22 LTS recommandé en production
- **npm** : version récente (npm 10+ recommandé)
- **Git**

## Installation locale

```bash
git clone <url-du-repo>
cd OpenAirMap3
npm ci
cp .env.inc .env   # démarre tel quel avec les valeurs par défaut
npm run dev
```

Application disponible sur `http://localhost:3000`.

## Configuration

### Variables d'environnement

Le projet fournit un gabarit [`.env.inc`](.env.inc). Les variables y sont commentées avec leur valeur par défaut, sauf l'URL de l'API microspot, nécessaire en dev : copiez-le vers `.env`, puis décommentez uniquement celles à changer.

```bash
cp .env.inc .env
```

Notes :

- les variables exposées au client doivent être préfixées par `NEXT_PUBLIC_` ; elles sont lisibles dans le navigateur, donc **jamais de secret** dedans ;
- elles sont injectées **au build** : en production, tout changement de `NEXT_PUBLIC_*` impose un `npm run build` puis un redémarrage du process Node ;
- `NEXT_PUBLIC_MAINTENANCE_MODE=true` affiche une page de maintenance et empêche le chargement de la carte ;
- `NEXT_PUBLIC_TOOLTIP_MIN_ZOOM` accepte un nombre (ex. `11`) ou `false` pour désactiver le seuil de zoom ;
- `NOINDEX=true` (variable serveur) empêche l'indexation, pour une préproduction ;
- AtmoMicro est servi par l'API microspot, dont `NEXT_PUBLIC_MICROSPOT_API_URL` donne l'adresse ;
- la connexion Keycloak est optionnelle et désactivée par défaut : [docs/KEYCLOAK_AUTH.md](docs/KEYCLOAK_AUTH.md) ;
- liste complète des feature flags et patterns d'ajout : [docs/FEATURE_FLAGS.md](docs/FEATURE_FLAGS.md).

### Mode maintenance

Le mode maintenance se pilote avec le feature flag `NEXT_PUBLIC_MAINTENANCE_MODE`.
Quand il est actif, OpenAirMap affiche uniquement une page de maintenance et ne monte pas la carte Leaflet ni les appels de données (gate dans `src/components/MapAppEntry.tsx`).

Valeurs acceptées :

- actif : `true`, `1`, `on`, `yes`, `enabled` ;
- inactif : `false`, `0`, `off`, `no`, `disabled`.

Exemple :

```bash
NEXT_PUBLIC_MAINTENANCE_MODE=true
```

En développement, redémarrez `npm run dev` après modification du `.env`.
En production, relancez un build puis redéployez le serveur standalone.

#### Personnaliser le message

Le texte affiché sur la page se configure dans `public/maintenance.json`.
Ce fichier permet au mainteneur de changer le contenu sans modifier le code React :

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

Champs disponibles :

- `title` : titre principal de la page ;
- `message` : message explicatif principal ;
- `details` : texte court complémentaire affiché sous le message ;
- `contactLabel` : libellé du bouton de contact ;
- `atmoMicroQualifiedSensors.enabled` : active / désactive le bandeau incident AtmoMicro ;
- `atmoMicroQualifiedSensors.message` : texte du bandeau incident AtmoMicro.

Ce fichier est servi comme un fichier statique. En production, le mainteneur peut donc modifier `maintenance.json` dans les fichiers déployés (`.next/standalone/public/`) sans modifier le code React. Un nouveau build l'écrase avec la version de `public/`. Les champs absents ou vides utilisent automatiquement le message par défaut.

#### Bandeau incident AtmoMicro

OpenAirMap gère un mode dégradé quand les dernières mesures AtmoMicro (`observations/latest` de l'API microspot) sont indisponibles : erreur réseau ou HTTP, ou réponse mal formée.

Une réponse vide est normale (aucune donnée ne correspond aux filtres) : les marqueurs sont gris, sans bandeau.

Comportement appliqué :

- les capteurs connus pour le polluant demandé restent affichés en **marqueurs inactifs** (gris, pas de valeur récente) ;
- un bandeau d'information s'affiche sur la carte en temps réel (pas en mode historique) si AtmoMicro est sélectionnée, avec le texte de `public/maintenance.json` (`atmoMicroQualifiedSensors.message`) ;
- l'utilisateur peut fermer le bandeau : il reste fermé tant que la même panne continue, et réapparaît si une nouvelle panne survient après un rétablissement (ou si la page est rechargée) ;
- si la liste des capteurs est elle aussi indisponible (et pas en cache), le bandeau s'affiche sans marqueurs gris.

Fichiers concernés :

- `src/services/AtmoMicroService.ts` : repli et signal `isMeasuresUnavailableIncident` ;
- `src/hooks/useAirQualityData.ts` : état `atmoMicroOutage` ;
- `src/App.tsx` : affichage du bandeau.

#### Activer puis désactiver la maintenance

1. Activer `NEXT_PUBLIC_MAINTENANCE_MODE=true` dans l'environnement de build ;
2. Builder et déployer l'application ;
3. Modifier si besoin le fichier déployé `maintenance.json` pour adapter le message ;
4. Désactiver la maintenance en repassant `NEXT_PUBLIC_MAINTENANCE_MODE=false`, puis rebuilder et redéployer.

Note cache : `maintenance.json` est chargé avec une stratégie `no-store` côté navigateur pour faciliter les changements de message. Si un proxy, CDN ou Nginx applique un cache supplémentaire, purgez ce cache ou configurez une durée courte pour ce fichier.

### Configuration domaine (`src/config/domainConfig.ts`)

Le branding, les liens institutionnels et les métadonnées SEO sont portés par `src/config/domainConfig.ts`.

Structure principale :

- `DOMAIN_CONFIG.default` contient la configuration par défaut (logo, favicon, centre / zoom / emprise de carte, titre, description, liens, organisation, mentions légales) ;
- `getConfigForDomain(domain)` applique la config associée au domaine courant, avec repli automatique vers `DOMAIN_CONFIG.default` si le domaine n'a pas d'entrée dédiée ;
- l'instance AtmoSud (`atmosud`) est un exemple d'entrée dédiée : elle est sélectionnée pour tout hostname en `*.atmosud.org` (voir `isAtmoSudHost`), pas seulement une correspondance exacte — utile pour couvrir prod + preprod sans dupliquer la config.

Champs disponibles sur une entrée (`DomainConfig`) :

| Champ | Usage |
|---|---|
| `logo`, `logo2`, `favicon` | Logos de la modale d'information et de la page de maintenance (`logo` seul), icône de l'onglet |
| `markSquare` (optionnel) | Logo carré du rail de contrôles ; à défaut, `favicon` |
| `mapCenter`, `mapZoom`, `mapBounds` | Vue initiale de la carte **et** emprise réelle de l'instance (voir section Référencement) |
| `title` | Nom de l'application (titre `h1`, pages de contenu, maintenance) — à garder court |
| `seoTitle` (optionnel) | Utilisé pour `<title>` / `document.title` à la place de `title` si un libellé plus descriptif est souhaité sans casser l'UI |
| `description` | `<meta name="description">`, aperçus de partage (Open Graph, Twitter) et JSON-LD |
| `earliestMeasurementDate` (optionnel, `YYYY-MM-DD`) | Date de première mesure exploitable du réseau de **cette** instance, pour `temporalCoverage` (JSON-LD) — ne renseigner que si connue et vérifiée, sinon laisser absent |
| `links.website/contact` | Liens institutionnels (mentions légales, modale d'information, maintenance, JSON-LD) |
| `links.logo` (optionnel) | Site ouvert au clic sur le logo du rail ; à défaut, le clic ouvre la modale d'information |
| `organization` | Nom de l'entité qui opère cette instance |
| `legal` (optionnel) | Mentions légales (SIRET, forme juridique, adresse, représentant légal, hébergeur, DPO…) affichées sur la page `/mentions-legales` et dans la modale d'information |

Pour ajouter un nouveau domaine :

1. Ajouter une entrée dans `DOMAIN_CONFIG` avec une clé explicite (pas forcément le hostname exact, voir `atmosud` + `isAtmoSudHost`) ;
2. Renseigner tous les champs du tableau ci-dessus avec les vraies valeurs de l'instance (voir checklist Référencement ci-dessous) ;
3. Ajuster `getConfigForDomain` si nécessaire pour que le(s) hostname(s) de cette instance y soient correctement résolus ;
4. Si l'instance n'est opérée ni par AtmoSud ni par AirCarto, adapter `src/content/about.ts`, `src/content/legal.ts` et `isAtmoSudOperator` (`src/lib/domain.ts`) : ces pages ne connaissent que ces deux opérateurs, et tout domaine hors `atmosud.org` reçoit les textes AirCarto ;
5. Vérifier le logo du rail, le favicon, le centrage de carte, et les pages `/a-propos` et `/mentions-legales`.

### Référencement (SEO) — checklist pour chaque instance

Plusieurs organisations déploient OpenAirMap sur des domaines différents à partir du **même code**. Sans différenciation, ces instances servent un contenu quasiment identique et Google les traite comme des doublons : il n'en montre qu'une dans les résultats de recherche génériques, au détriment des autres.

Ce que fait déjà l'app **automatiquement**, côté serveur (lisible sans JavaScript), une fois qu'une instance a sa propre entrée dans `DOMAIN_CONFIG` :

- `<title>`, `<meta name="description">`, Open Graph et Twitter (voir `generateMetadata` dans `app/[locale]/layout.tsx`) ;
- `<link rel="canonical">` auto-référent et `hreflang` pour les six langues (voir `src/lib/seo.ts`) ;
- JSON-LD `Dataset` (voir `src/components/seo/JsonLdDataset.tsx` et `src/config/structuredData.ts`), avec `spatialCoverage` dérivé de `mapBounds` ;
- `robots.txt` et `sitemap.xml` propres au domaine ;
- pages `/a-propos` et `/mentions-legales`, traduites et indexables.

Ce que **chaque instance doit renseigner elle-même** dans `domainConfig.ts` pour que cette différenciation soit réelle (pas juste copier la config d'une autre instance) :

- [ ] **Une entrée dédiée dans `DOMAIN_CONFIG`** (ne pas rester sur `default`, qui est le repli générique / France) ;
- [ ] **`title` / `seoTitle`** vraiment différents des autres instances — pas juste « OpenAirMap » partout ;
- [ ] **`description`** qui décrit réellement ce que couvre *cette* instance (zone, public, source des données) — court, factuel, pas de bourrage de mots-clés ;
- [ ] **`mapCenter` / `mapZoom` / `mapBounds`** correspondant à la vraie zone géographique couverte par cette instance (pas la région Sud, pas la France, si ce n'est pas son périmètre) — cela alimente aussi `spatialCoverage` du JSON-LD, c'est la différence la plus difficile à confondre avec une autre instance pour Google ;
- [ ] **`organization`** = le nom réel de l'entité qui opère cette instance ;
- [ ] **`links.website/contact`** = les vrais liens de cette organisation, pas ceux d'AtmoSud ;
- [ ] **`legal`** = les vraies mentions légales de l'organisation qui opère l'instance (SIRET, forme juridique, adresse, représentant légal, hébergeur, DPO…) — à renseigner par l'organisation elle-même ;
- [ ] **`earliestMeasurementDate`** (optionnel) uniquement si la date de première mesure exploitable du réseau de cette instance est connue et vérifiée ;
- [ ] **`logo` / `logo2` / `favicon` / `markSquare`** propres à l'instance, ajoutés dans `public/`.

### Fonds de carte

Trois fonds sont proposés dans le menu des couches, **sans compte ni clé API** (voir `src/constants/mapLayers.ts`) :

| Fond | Fournisseur |
|---|---|
| `Carte standard` (par défaut) | [OpenFreeMap](https://openfreemap.org/), style Positron, rendu par MapLibre GL |
| `Carte OSM` | OpenStreetMap |
| `Satellite IGN` | Géoplateforme IGN |

Si `Carte standard` ne s'affiche plus (service indisponible, WebGL désactivé), sélectionner `Carte OSM` dans le menu des couches : aucun redéploiement n'est nécessaire.

### Overlays feux / points chauds

Le menu des fonds de carte propose aussi les couches d'incendie **EFFIS** (indépendantes des sources de mesures, sans clé API) : points de chaleur sur 24 h ou 7 jours (WFS GWIS + repli WMS), zones brûlées du jour, de la semaine ou de la saison.

Documentation technique : [`docs/features/DOCUMENTATION_COUCHES_FEUX.md`](docs/features/DOCUMENTATION_COUCHES_FEUX.md).

### Couches optionnelles : bateaux, avions, zones

Désactivées par défaut, elles s'activent par flag :

| Couche | Variables |
|---|---|
| Bateaux (AIS) | `NEXT_PUBLIC_ENABLE_BOAT_LAYER` + `NEXT_PUBLIC_BOAT_API_URL` |
| Avions (ADS-B) | `NEXT_PUBLIC_ENABLE_PLANE_LAYER` + `NEXT_PUBLIC_PLANE_API_URL` |
| Aéroports, ports, sites Seveso | `NEXT_PUBLIC_ENABLE_ZONES_LAYER` |

Documentation : [bateaux](docs/features/boat-layer.md), [zones](docs/features/zones-layer.md).

## Commandes utiles

```bash
npm run dev         # serveur de dev (http://localhost:3000)
npm run build       # build production standalone (+ copie assets)
npm run start       # serveur Node standalone, toutes interfaces (HOSTNAME=0.0.0.0)
npm run lint        # vérification ESLint
npm run typecheck   # contrôle TypeScript (script dédié)
npm run test:run    # tests unitaires Vitest
npm run test:e2e    # tests Playwright
npm run knip        # détection de code mort
npm run release     # nouvelle version (voir docs/CHANGELOG_ET_RELEASES.md)
```

## Structure du projet

```text
app/                       # Next.js App Router (layouts, routes [locale], robots, sitemap)
middleware.ts              # langue et domaine de la requête
src/
  auth/                    # connexion Keycloak (optionnelle)
  components/
    MapAppEntry.tsx        # gate maintenance → carte
    campaigns/             # page d'extraction de campagnes
    controls/              # menus et contrôles UI
    map/                   # carte, rail de contrôles, marqueurs, couches
    modals/                # informations, « Quoi de neuf »
    panels/                # side panels par source
    charts/                # visualisations historiques
  App.tsx                  # shell carte / état UI (pas le root Next)
  services/                # accès et normalisation des données
  hooks/                   # logique métier partagée
  constants/               # polluants, sources, pas de temps
  config/                  # config domaine / feature flags / « Quoi de neuf »
  content/                 # textes « À propos » et mentions légales
  lib/                     # env, domaine, SEO helpers
  i18n/                    # next-intl + sync i18next
  locales/                 # fichiers de traduction
deploy/                    # unité systemd + exemple Nginx
scripts/                   # prepare-standalone, typecheck, release, etc.
e2e/                       # tests Playwright
```

Point d'entrée runtime :

1. `app/[locale]/…` (Next) monte l'UI localisée ;
2. `MapAppEntry` bascule maintenance / carte ;
3. `App.tsx` porte l'état des filtres et orchestre hooks + carte.

Onboarding oral (90 min) : [docs/ONBOARDING.md](docs/ONBOARDING.md).

## Compatibilité des pas de temps (règle générale)

### Source de vérité

- La disponibilité des pas de temps dans l'UI est pilotée par `src/constants/sources.ts` via `supportedTimeSteps`.
- Chaque service de données doit supporter effectivement les pas annoncés (mapping, requêtage API, transformation).
- La configuration UI et l'implémentation service doivent rester alignées pour éviter les états incohérents (bouton actif mais données vides, ou inversement).

### Comportement des écrans

- Les panneaux source-spécifiques activent / désactivent les boutons selon la compatibilité de la source.
- Le panneau de comparaison applique une règle d'intersection : un pas de temps n'est activable que s'il est supporté par toutes les sources comparées.
- Un fallback automatique vers un pas valide prioritaire (`heure`, puis `quartHeure`, puis `instantane`, et enfin `jour` dans le panneau de comparaison) est appliqué si un pas courant devient invalide.

### Évolution d'un pas de temps pour une source

Pour ajouter (ou retirer) un pas de temps sur une source donnée :

1. Mettre à jour `supportedTimeSteps` dans `src/constants/sources.ts`.
2. Mettre à jour le service associé pour qu'il supporte réellement ce pas (mapping / config / requêtes).
3. Vérifier les panneaux de source et de comparaison pour confirmer l'état des boutons et le chargement des graphes.

Exemple concret : AtmoMicro annonce `jour` dans `sources.ts` et le définit dans `TIME_STEP_CONFIGS` (`AtmoMicroService`). Sans cette seconde étape, le bouton serait actif mais ne renverrait aucune donnée : c'est l'état incohérent à éviter.

## Déploiement production (Next.js + Nginx)

Ce projet se déploie comme une app **Next.js standalone** (process Node) derrière Nginx.
Guide détaillé : [docs/DEPLOIEMENT_NEXT.md](docs/DEPLOIEMENT_NEXT.md).

La preprod et la prod sont **livrées automatiquement** : un push sur la branche `preprod` ou `prod` déclenche le workflow Gitea [`livraison.yaml`](.gitea/workflows/livraison.yaml). Il construit et teste l'application, puis l'envoie au script [`deploy/openairmap-install`](deploy/openairmap-install) de la VM, qui l'installe et remet la version précédente si la nouvelle ne répond pas. Procédure de livraison, réglages et retour arrière : voir le guide détaillé.

### Procédure

1. Préparer le fichier `.env` du build (gabarit [`.env.inc`](.env.inc)). Les `NEXT_PUBLIC_*` et `NOINDEX` doivent être corrects **avant** le build.
2. Builder, hors de la VM si elle est partagée :

```bash
npm ci
npm run build
```

`npm run build` exécute `next build` puis [`scripts/prepare-standalone.mjs`](scripts/prepare-standalone.mjs), qui copie `public/` et `.next/static` dans `.next/standalone`. **Aucun `cp` manuel n'est nécessaire.** Ce dossier est autonome : c'est lui qu'on installe sur la VM.

3. Démarrer le process Node depuis le dossier installé :

- via systemd : [`deploy/openairmap.service`](deploy/openairmap.service) (`WorkingDirectory` = dossier de l'application, `HOSTNAME=localhost`, `PORT=3000`, `EnvironmentFile` = `.env`) ;
- ou manuellement : `cd .next/standalone && HOSTNAME=localhost PORT=3000 node server.js`.

Ne pas utiliser `npm run start` derrière Nginx : il écoute sur `0.0.0.0`, donc sur toutes les interfaces. Ne pas mettre `HOSTNAME=127.0.0.1` non plus : les pages en français ne fonctionnent plus (voir le guide détaillé).

4. Reverse-proxy Nginx : exemple [`deploy/nginx-openairmap.conf.example`](deploy/nginx-openairmap.conf.example). L'`upstream` doit viser l'adresse réellement écoutée, souvent `[::1]:3000` avec `HOSTNAME=localhost` (à vérifier avec `ss -ltnp`).

Après tout changement de variable `NEXT_PUBLIC_*` : nouveau build et nouvelle livraison, la valeur étant figée au build.

## Documentation complémentaire

- [Documentation technique](docs/features/DOCUMENTATION_TECHNIQUE.md)
- [Feature flags](docs/FEATURE_FLAGS.md)
- [Internationalisation](docs/INTERNATIONALISATION_I18N.md)
- [Déploiement Next.js](docs/DEPLOIEMENT_NEXT.md)
- [Onboarding animateur](docs/ONBOARDING.md)
- [Mode historique](docs/features/DOCUMENTATION_MODE_HISTORIQUE.md)
- [Intercomparaison](docs/features/DOCUMENTATION_INTERCOMPARAISON.md)
- [Feature recherche](docs/features/DOCUMENTATION_SEARCH_FEATURE.md)
- [Hook useAirQualityData](docs/features/DOCUMENTATION_USE_AIR_QUALITY_DATA.md)
- [Couches feux](docs/features/DOCUMENTATION_COUCHES_FEUX.md)
- [Campagnes microspot](docs/features/DOCUMENTATION_CAMPAGNES_MICROSPOT.md)
- [SignalAir](docs/features/DOCUMENTATION_SIGNALAIR.md)
- [Capteurs mobiles MobileAir](docs/features/mobileair-onboarding.md)
- [Authentification Keycloak](docs/KEYCLOAK_AUTH.md)
- [Changelog et releases](docs/CHANGELOG_ET_RELEASES.md)
- [« Quoi de neuf »](docs/QUOI_DE_NEUF.md)
- [Stratégie de tests](docs/strategie-tests.md)
- [Accessibilité](docs/ACCESSIBILITE.md)
