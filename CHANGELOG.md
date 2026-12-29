# Changelog

Toutes les évolutions notables d'OpenAirMap, générées depuis les messages de commit.
Les nouveautés destinées aux utilisateurs sont présentées dans l'application.

## [4.5.0](https://github.com/aircarto/OpenAirMap3/releases/tag/v4.5.0) — 2026-12-29

### ✨ Nouveautés

- **whatsnew** : Nouveautés de la 4.5.0 annoncées aux usagers ([#100](https://github.com/aircarto/OpenAirMap3/pull/100))
- **carte** : Affichage des capteurs muets transmis dans l'URL ([#85](https://github.com/aircarto/OpenAirMap3/pull/85))
- **rail** : Mesures fixes et mesures en mobilité séparées dans le menu Sources ([#84](https://github.com/aircarto/OpenAirMap3/pull/84))

### ⚡ Performance

- **export** : Html2canvas chargé au premier export ([#99](https://github.com/aircarto/OpenAirMap3/pull/99))
- **i18n** : Messages inutilisés retirés de chaque page ([#98](https://github.com/aircarto/OpenAirMap3/pull/98))
- **panels** : AmCharts chargé à l'ouverture du premier panneau ([#94](https://github.com/aircarto/OpenAirMap3/pull/94))
- **carte** : Marqueurs conservés à la sélection d'une station ([#93](https://github.com/aircarto/OpenAirMap3/pull/93))
- **carte** : Photo NebuleAir réduite de 3,4 Mo à 28 Ko ([#92](https://github.com/aircarto/OpenAirMap3/pull/92))
- **nebuleair** : Historique réutilisé au changement de polluant ([#91](https://github.com/aircarto/OpenAirMap3/pull/91))
- **carte** : Icônes des marqueurs partagées au lieu d'être reconstruites ([#90](https://github.com/aircarto/OpenAirMap3/pull/90))
- **carte** : Actualisation suspendue sur onglet masqué, double chargement supprimé ([#89](https://github.com/aircarto/OpenAirMap3/pull/89))
- **charts** : Supprime le parcours quadratique des séries longue période ([#87](https://github.com/aircarto/OpenAirMap3/pull/87))

### 🔧 Outillage

- **perf** : Cache ESLint et vérification de types réparée ([#96](https://github.com/aircarto/OpenAirMap3/pull/96))
- **ci** : Lint et tests non rejoués à la livraison en prod ([#95](https://github.com/aircarto/OpenAirMap3/pull/95))
- **perf** : Sharp et TypeScript exclus de l'archive de production ([#88](https://github.com/aircarto/OpenAirMap3/pull/88))

## [4.4.0](https://github.com/aircarto/OpenAirMap3/releases/tag/v4.4.0) — 2026-12-28

### ✨ Nouveautés

- **whatsnew** : Nouveautés de la prochaine version annoncées aux usagers ([#83](https://github.com/aircarto/OpenAirMap3/pull/83))
- **carte** : Microcapteurs muets depuis plus de 30 jours masqués par défaut ([#82](https://github.com/aircarto/OpenAirMap3/pull/82))
- **charts** : « Voir les dernières mesures » quand un microcapteur est muet ([#81](https://github.com/aircarto/OpenAirMap3/pull/81))
- **atmomicro** : Dernière émission des microcapteurs et raison des marqueurs gris ([#80](https://github.com/aircarto/OpenAirMap3/pull/80))
- **charts** : « Élargir aux 30 derniers jours » quand un graphique est vide ([#78](https://github.com/aircarto/OpenAirMap3/pull/78))
- **charts** : MobileAir aligné sur les autres graphiques ([#71](https://github.com/aircarto/OpenAirMap3/pull/71))
- **charts** : Réglages au-dessus du graphique et barre d'outils de zoom ([#70](https://github.com/aircarto/OpenAirMap3/pull/70))
- **charts** : Polluants en puces et options des graphiques clarifiées ([#69](https://github.com/aircarto/OpenAirMap3/pull/69))
- **charts** : Période et valeurs, le dernier choix gagne ([#68](https://github.com/aircarto/OpenAirMap3/pull/68))
- **atmomicro** : Explication des niveaux de correction 1 et 2 ([#65](https://github.com/aircarto/OpenAirMap3/pull/65))

### 🐛 Corrections

- **a11y** : « Gardez au moins un polluant affiché » annoncé à chaque tentative ([#79](https://github.com/aircarto/OpenAirMap3/pull/79))
- **comparaison** : Le choix « Correction » reste proposé à tous les pas de temps ([#77](https://github.com/aircarto/OpenAirMap3/pull/77))
- **charts** : Un menu rouvert pendant sa fermeture ne se referme plus aussitôt ([#76](https://github.com/aircarto/OpenAirMap3/pull/76))
- **charts** : Focus visible et conservé dans les contrôles des graphiques ([#75](https://github.com/aircarto/OpenAirMap3/pull/75))
- **charts** : MobileAir reste visible quand la carte affiche NO₂ ([#72](https://github.com/aircarto/OpenAirMap3/pull/72))
- **charts** : Molette, export et accessibilité des contrôles des graphiques ([#67](https://github.com/aircarto/OpenAirMap3/pull/67))

### ⚡ Performance

- **mobileair** : Pas d’appel au live MobileAir pour un polluant non mesuré ([#74](https://github.com/aircarto/OpenAirMap3/pull/74))

### ♻️ Refactoring

- **mobileair** : Une seule table polluant → champ de l’API ([#73](https://github.com/aircarto/OpenAirMap3/pull/73))
- **charts** : Logique commune des pas de temps des graphiques ([#66](https://github.com/aircarto/OpenAirMap3/pull/66))

### 📝 Documentation

- **ci** : Guide de la livraison automatique de la preprod et de la … ([#64](https://github.com/aircarto/OpenAirMap3/pull/64))

## [4.3.3](https://github.com/aircarto/OpenAirMap3/releases/tag/v4.3.3) — 2026-12-17

### 🐛 Corrections

- **carte** : Panneau ouvert sur un portable, la TimeBar garde son curseur ([#61](https://github.com/aircarto/OpenAirMap3/pull/61))
- **atmomicro** : Bandeau d'incident stable et limité au temps réel ([#54](https://github.com/aircarto/OpenAirMap3/pull/54))

### ♻️ Refactoring

- **atmomicro** : Retrait de l'ancienne API capteurs ([#55](https://github.com/aircarto/OpenAirMap3/pull/55))

### 📝 Documentation

- **carte** : Feuxdeforet.fr retiré des README ([#56](https://github.com/aircarto/OpenAirMap3/pull/56))

### 🔧 Outillage

- **ci** : Livraison de la preprod et de la prod par Gitea ([#62](https://github.com/aircarto/OpenAirMap3/pull/62))
- **ci** : Test de démarrage de l'application construite ([#60](https://github.com/aircarto/OpenAirMap3/pull/60))
- **ci** : Script d'installation de la prod avec retour arrière ([#59](https://github.com/aircarto/OpenAirMap3/pull/59))
- **ci** : Build de production vérifié sur chaque PR ([#58](https://github.com/aircarto/OpenAirMap3/pull/58))
- **ci** : Lint, types et tests vérifiés sur chaque PR ([#57](https://github.com/aircarto/OpenAirMap3/pull/57))

## [4.3.2](https://github.com/aircarto/OpenAirMap3/releases/tag/v4.3.2) — 2026-12-14

### 🐛 Corrections

- **carte** : La TimeBar affiche le créneau des données chargées, pas celui de l'ouverture ([#52](https://github.com/aircarto/OpenAirMap3/pull/52))
- **carte** : L'actualisation auto suit la publication des créneaux, plus l'heure d'activation ([#51](https://github.com/aircarto/OpenAirMap3/pull/51))
- **carte** : En live, une mesure d'un autre créneau que la TimeBar s'affiche en gris ([#50](https://github.com/aircarto/OpenAirMap3/pull/50))
- **i18n** : Mentions légales AtmoSud entièrement en anglais, fonctions traduites ([#47](https://github.com/aircarto/OpenAirMap3/pull/47))

## [4.3.1](https://github.com/aircarto/OpenAirMap3/releases/tag/v4.3.1) — 2026-12-11

### 🐛 Corrections

- **historique** : Chaque créneau affiche sa propre moyenne ([#46](https://github.com/aircarto/OpenAirMap3/pull/46))

## [4.3.0](https://github.com/aircarto/OpenAirMap3/releases/tag/v4.3.0) — 2026-12-11

### ✨ Nouveautés

- **comparaison** : Comparaison disponible en mode historique ([#44](https://github.com/aircarto/OpenAirMap3/pull/44))

### 🐛 Corrections

- **comparaison** : Une station en échec n'empêche plus d'afficher les autres ([#45](https://github.com/aircarto/OpenAirMap3/pull/45))
- **charts** : Mesures isolées dessinées par un point, date seule au pas journalier ([#43](https://github.com/aircarto/OpenAirMap3/pull/43))
- **carte** : Valeurs des mesures justes (capteur sans valeur, mesures à 0, NebuleAir) ([#37](https://github.com/aircarto/OpenAirMap3/pull/37))
- **a11y** : Focus, visite guidée, signalements MobileAir et légende des campagnes ([#42](https://github.com/aircarto/OpenAirMap3/pull/42))
- **carte** : Les réponses périmées n'écrasent plus les plus récentes ([#41](https://github.com/aircarto/OpenAirMap3/pull/41))
- **carte** : Marqueurs et couches à jour après rafraîchissement ou annulation ([#40](https://github.com/aircarto/OpenAirMap3/pull/40))
- **panels** : Chargements des panneaux capteur fiabilisés ([#39](https://github.com/aircarto/OpenAirMap3/pull/39))
- **historique** : Périodes complètes et dates en heure locale ([#38](https://github.com/aircarto/OpenAirMap3/pull/38))

### ♻️ Refactoring

- **carte** : Code mort supprimé

### 📝 Documentation

- **ci** : Statut des corrections dans l'audit, E4, E13 et C4 écartés
- **ci** : Audit du code

### 🔧 Outillage

- **ci** : Erreurs TypeScript corrigées (tsc à 0)
- **deps** : Knip ajouté pour détecter le code mort

## [4.2.0](https://github.com/aircarto/OpenAirMap3/releases/tag/v4.2.0) — 2026-12-09

### ✨ Nouveautés

- **whatsnew** : Annonce de la nouvelle interface et tutoriel relancé pour les visiteurs v3 ([#35](https://github.com/aircarto/OpenAirMap3/pull/35))
- **carte** : Bateaux, avions et zones en couches optionnelles ([#27](https://github.com/aircarto/OpenAirMap3/pull/27))
- **carte** : Instance AirCarto sur openairmap.fr avec ses mentions légales ([#26](https://github.com/aircarto/OpenAirMap3/pull/26))
- **mobileair** : Sessions affichées sur la carte et dans le graphiq… ([#23](https://github.com/aircarto/OpenAirMap3/pull/23))

### 🐛 Corrections

- **i18n** : Mentions légales complétées (Matomo, cookies) et version anglaise ([#36](https://github.com/aircarto/OpenAirMap3/pull/36))
- **atmomicro** : Logs de diagnostic masqués, cache protégé, texte N1/N2 retiré ([#34](https://github.com/aircarto/OpenAirMap3/pull/34))
- **geocoding** : Adresse des emplacements sans numéro de voie ([#33](https://github.com/aircarto/OpenAirMap3/pull/33))
- **nebuleair** : Plus de faux capteurs quand l'API échoue ([#32](https://github.com/aircarto/OpenAirMap3/pull/32))
- **atmomicro** : Créneaux sans mesure affichés en trou dans le graphique, pas à 0 ([#25](https://github.com/aircarto/OpenAirMap3/pull/25))

### 🔧 Outillage

- **ci** : Proxys de dev absents du build de prod ([#31](https://github.com/aircarto/OpenAirMap3/pull/31))
- **deps** : Next 15.5.29 et maplibre-gl 5.24.1 (failles critiques) ([#30](https://github.com/aircarto/OpenAirMap3/pull/30))

## [4.1.0](https://github.com/aircarto/OpenAirMap3/releases/tag/v4.1.0) — 2026-12-02

### ✨ Nouveautés

- **atmomicro** : Ancien emplacement d'un capteur repéré sur la carte ([#21](https://github.com/aircarto/OpenAirMap3/pull/21))

### 🐛 Corrections

- **carte** : Capteur cliqué gardé visible à l'ouverture du panneau ([#22](https://github.com/aircarto/OpenAirMap3/pull/22))

## [4.0.0](https://github.com/aircarto/OpenAirMap3/releases/tag/v4.0.0) — 2026-11-30

### ✨ Nouveautés

- **whatsnew** : Modale « Quoi de neuf ? » pour présenter les nouveautés aux usagers ([#20](https://github.com/aircarto/OpenAirMap3/pull/20))
- **atmomicro** : Libellés explicites et aide sur les niveaux de correction
- **atmomicro** : Détail des niveaux de correction sans connexion
- **comparaison** : Localisations des capteurs dans la liste des stations
- **atmomicro** : Pas de temps journalier pour les microcapteurs AtmoSud
- **campagnes** : Page d'extraction réservée aux utilisateurs connectés
- **microspot** : Extraction horaire des campagnes par localisation
- **geocoding** : Géocodage inverse BAN (Géoplateforme IGN)
- **atmomicro** : Détail des niveaux de correction N1/N2 via le menu options avancées (auth)
- **auth** : Intégration Keycloak (OIDC) + Bearer microspot
- **atmomicro** : Localisations multi-sites dans les side panels
- **mobileair** : Queue colorée live sur les trajets et fenêtre 15 min
- **map** : Afficher l’encart période/stats en responsive et ancrer le rail iOS
- **pollutants** : Regrouper le menu par catégories polluant / bruit / chaleur
- **rail** : Le logo ouvre le site du domaine quand links.logo est défini
- **mobileair** : Sur mobileAir quand on recharge la donnée pour un capteur les sessions des autres capteurs étaient perdues
- **mobileair,atmomicro** : Mesure fixe, signalements, live Scan et filtre QAQC
- **mobileair** : Mode mesure en mobilité et session récente au chargement
- **mobileair** : Jusqu’à 5 capteurs et panneau de gestion des parcours
- **carte** : Période custom TimeBar et prefetch adjacent
- **signalair** : Découpe les requêtes en chunks et simplifie le dépliant
- **next** : Proxies /aircarto et /feuxdeforet hors i18n
- **charts** : Légende des seuils sous le graphe, et lecture env centralisée
- **pages** : Ajoute À propos et mentions légales localisées
- **i18n** : Next-intl en as-needed avec sync i18next
- **seo** : Metadata, robots, sitemap et Open Graph selon le Host
- **next** : Remplace Vite par Next.js App Router en standalone
- **carte** : Barre de temps et instantané carte
- **mobileair** : Date de dernière activité et recherche dans la liste de capteurs
- **atmomicro** : Service microspot derrière VITE_USE_MICROSPOT_API
- **mobileair** : EnsureSensorsLoaded, indépendant du polluant
- **rail** : Fusionne la modélisation dans le panneau de fond de carte
- **rail** : Icônes plus lisibles et fond de carte isolé
- Supprime le header, le rail devient la seule surface de contrôle
- **overlays** : Pile de notices unique et zones de carte harmonisées
- **rail** : Sections couches, temps, raccourcis et pied
- **rail** : Coquille, marque et section des filtres
- **state** : Contexte de transport pour les contrôles de carte
- **tokens** : Couche de tokens, surfaces en verre et échelle de z-index

### 🐛 Corrections

- **export** : Légende complète sur deux colonnes dans l'export PNG
- **lint** : Débloquer le job CI (configs CommonJS, role=list, règle Next absente)
- **signalair** : N'afficher que les nuisances qui concernent la période
- **charts** : Légende plafonnée pour ne plus écraser la zone de tracé
- **atmomicro** : Courbe historique coupée sur les longues périodes (capteurs multi-sites)
- **mobileair** : En-tête panneau multi-capteurs sans session/capteur focus
- **rail** : Retirer le tutoriel du pied (déjà dans la modale infos)
- **ui** : Position: fixed sur l'encart d'attribution leaflet cassait sur iOS
- **ui** : Séparer légende et attribution sur mobile, masquer l’agrandissement du panneau
- **panels** : Supprimer le scroll horizontal des panneaux en responsive
- **atmomicro** : Le parc de capteurs était tronqué aux capteurs actifs
- **e2e** : Quatre tests SignalAir/MobileAir verts en étant ignorés
- **atmomicro** : Tranches temporelles sous le cap de 12 MiB
- **rail** : Un clic sur un autre déclencheur bascule le menu au lieu de le fermer
- **rail** : ArrowRight n'ouvrait plus les flyouts portés par un Popover
- **overlays** : Bande instrument dans l'angle bas-gauche
- **overlays** : Le panneau statistique était rogné et sous la carte
- **rail** : Le panneau du fond de carte était rogné et inutilisable
- **test** : Cantonne Vitest à src/
- **e2e** : Neutralise le tour guidé qui bloquait les tests

### 💄 Interface

- **sources** : SignalAir aligné sur le groupe « Autres capteurs »
- **mobileair** : Mise en évidence de la session du graphique par ternissement
- **baseLayer** : Ordre Modélisation → Incendie → Fond de carte
- **charts** : Remplacer la scrollbar Y amCharts par un rail fin dédié
- **charts** : Récupérer le rail Y fin depuis main

### ♻️ Refactoring

- **ui** : Tutoriel dans la modale infos et calage responsive rail / légende / attribution
- **panels** : Contrôles graphe plats et sections repliables
- **sources** : Les anciens panneaux de sélection disparaissent
- **sources** : SignalAir et MobileAir se déplient dans le menu Sources
- **sources** : Le menu Sources passe en Popover et corrige trois défauts
- **contexte** : SpecialSources devient communitySources, et s'étend
- **controls** : Préparer l'accueil des sélecteurs dans un menu étroit
- **panels** : Coquille commune aux dix panneaux latéraux
- **z-index** : Migre les 45 sites vers l'échelle nommée
- **controls** : Réhabilite DropdownButton et supprime le code mort

### 📝 Documentation

- **campagnes** : Documentation technique de la page Campagnes
- **deploy** : Nginx, systemd et workflow Gitea pour Next
- **about** : Rectifie l'intention du bloc « À propos »

### 🔧 Outillage

- **ci** : Conventions de commit, changelog git-cliff et npm run release ([#19](https://github.com/aircarto/OpenAirMap3/pull/19))
- **preprod** : Redémarrage via le service systemd user openairmap
- **gitignore** : Ignorer les fichiers tsbuildinfo
- **i18n** : Aligne les locales et les e2e restants
- **env** : Migre les flags VITE_ vers NEXT_PUBLIC_

---

`v3.0.0` (version en prod en novembre 2026) est le point de départ du changelog. Historique antérieur : `git log v3.0.0`.
