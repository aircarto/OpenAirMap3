# Audit du code : décembre 2026

Audit réalisé le 2026-12-10 sur la branche `build/nettoyage-code`, après la suppression du code mort et le passage de `tsc` à 0 erreur.

**Périmètre** : bugs et logique incohérente, sécurité et données, duplication et architecture, performance. Les remarques de style sont exclues.

**Méthode** :
- relecture des 5 lots du code (carte/app/auth, panneaux, contrôles/graphiques, services, hooks/utils) ;
- pour chaque constat, relecture du code cité et recherche des appelants ;
- les constats qui ne tiennent pas sont retirés ;
- ceux qui sont probables mais non prouvés sont marqués **plausible**.

Ce rapport **ne corrige rien**. Chaque correction retenue fera l'objet d'une PR séparée.

**Effort estimé** :
- **S** : moins d'une heure ;
- **M** : une demi-journée ;
- **L** : plus d'une journée, ou une décision à prendre avant.

## Synthèse

| Gravité | Nombre | Dont plausibles | Priorité suggérée |
|---|---|---|---|
| 1. Bug avéré : données fausses affichées | 12 | 0 | Haute |
| 2. Bug avéré : comportement cassé | 14 | 0 | Haute à moyenne |
| 3. Sécurité et données | 9 | 3 | Moyenne |
| 4. Incohérence | 11 | 3 | Basse à moyenne |
| 5. Dette et performance | 9 | 3 | Basse, sauf C1, A1 et A2 |
| **Total retenu** | **55** | **9** | |

Les 63 constats bruts se répartissent ainsi :
- **55 retenus** ;
- **6 écartés** :
  - A5 : le clic sur un marqueur ne lance aucune requête, donc aucune course n'est possible ;
  - A6 : la copie divergente de `fetchStationInfo` est introuvable, et a sans doute disparu avec le code mort ;
  - B7 : les coordonnées précises des capteurs (environ 1 m) ne posent pas de problème, car leur diffusion est couverte par le consentement des propriétaires de capteurs ;
  - E13 (écarté à la correction) : les dates de période MobileAir reçues de l'API sont des dates ISO complètes, avec l'heure, et la fonction citée ne sert qu'à l'affichage. Aucune mesure n'est exclue ;
  - C4 (écarté à la correction) : la série du marqueur de lecture n'apparaît pas dans la légende. Le correctif proposé, qui vide les séries (`chart.series.clear()`), supprimerait au contraire le marqueur ;
  - E4 (écarté à la correction) : dans `src/constants/sources.ts`, `activated` désigne les sources cochées au premier chargement, pas les sources désactivées. PurpleAir, Sensor.Community et SignalAir se cochent dans le menu. Les filtrer dans l'URL ferait perdre ces sources aux destinataires d'un lien partagé ;
- **2 fusions** :
  - C2 est fusionné dans B5 ;
  - B13 est fusionné dans A12.

**Les cinq corrections les plus rentables** :
1. **D1** : un capteur sans mesure apparaît à 0 µg/m³ actif (dès que le flag microspot est activé).
2. **D4** : un trou de 24 h tous les 30 jours sur les longues périodes AtmoRef et AtmoMicro.
3. **A3** : des marqueurs aux valeurs périmées après un rafraîchissement.
4. **E2, B3 et A4** : une réponse lente écrase une réponse récente (le même correctif `requestId` s'applique aux trois).
5. **C7** : le sélecteur de dates en UTC interdit « aujourd'hui » entre 0 h et 1 h ou 2 h, heure de Paris.

## Suivi des corrections (2026-12-11)

Les sections 1 et 2 (bugs avérés) sont corrigées, une PR par thème, chacune avec ses tests de non-régression :

| Branche | Points corrigés |
|---|---|
| `fix/valeurs-mesures` | D1, E7, E11, D9 |
| `fix/periodes-dates` | D4, D2, C7 |
| `fix/panneaux` | B1, B2, B3, B4, B5, B6, B8 |
| `fix/couches-carte` | A3, A7, A8 |
| `fix/courses-requetes` | E1, E2, E3, A4, C8 |
| `fix/graphiques-divers` | B10, E5, E6, E12 |

Écarts par rapport aux corrections proposées :
- **E11** : filtrer sur `value != null` aurait compté le faux capteur MobileAir à 0. Une mesure à 0 est comptée quand elle a un niveau de qualité réel (autre que `default`).
- **B2** : fait pour les trois panneaux capteur. Passer `historicalMode` à `ComparisonSidePanel` reste à faire.
- **A4** : le dernier polluant demandé l'emporte et les stations se chargent en parallèle. L'échec d'une station fait toujours échouer toute la comparaison : le signaler station par station changerait l'affichage, c'est à décider à part.
- **A7** : l'`alert()` est conservée, mais n'apparaît plus après une annulation.
- **E5** : la visite est aussi mémorisée quand on la ferme avec Échap sur la dernière étape.

Les sections 3 à 5 ne sont pas encore traitées.

---

## 1. Bug avéré : données fausses affichées

| # | Endroit | Constat et scénario | Correction proposée | Effort |
|---|---|---|---|---|
| D1 | `src/services/AtmoMicroV2Service.ts:620` (et `AtmoMicroService.ts:233, 755`) | `value_ref ?? 0` avec `status: "active"`. Un capteur sans mesure sur le pas de temps s'affiche à 0, en vert et actif, au lieu de « pas de donnée ». L'effet est réel dès que `NEXT_PUBLIC_USE_MICROSPOT_API` est activé. | Garder `null` et le statut « sans donnée » quand `value_ref` est absent, sur le modèle du filtrage décrit dans la doc microspot. | S |
| D4 | `src/services/AtmoRefService.ts:472-479` (idem AtmoMicroService) | Tranches de 30 jours : `chunkEnd = start + 29 j`, mais la tranche suivante démarre à `start + 30 j`. Sur une période de plus de 30 jours, il manque 24 h de mesures à chaque jonction, et le graphique montre un trou. | Faire démarrer la tranche suivante à `chunkEnd` (borne exclusive) ou à `chunkEnd + 1 pas`, et ajouter un test sur 61 jours. | S |
| D9 | `src/services/NebuleAirService.ts:120` | `Math.round` est appliqué avant la qualification. Une valeur de 10,4 µg/m³ arrondie à 10 tombe dans la classe inférieure au seuil, la couleur du marqueur est fausse et la valeur affichée ne correspond pas à la valeur brute. | Qualifier sur la valeur brute et n'arrondir qu'à l'affichage. | S |
| D2 | `src/services/EffisLayerService.ts:593-606`, `BaseLayerControl.tsx:390` | Le seau EFFIS « 7 jours » est tronqué, alors que l'option 7 j reste proposée. L'utilisateur croit voir une semaine de points de chaleur et n'en voit qu'une partie. | Corriger la fenêtre, ou retirer l'option tant que l'API ne la couvre pas. | S |
| E1 | `src/hooks/useInstantSnapshot.ts:357` | La branche « instant déjà dans le tampon » n'incrémente pas `blockingIdRef` et appelle `applyCache(nextCache)`. Une requête bloquante lancée avant peut se résoudre ensuite et écraser l'instant choisi. | Incrémenter l'identifiant dans les deux branches. | S |
| E2 | `src/hooks/useAirQualityData.ts` | Aucun identifiant de requête. Si l'on change de polluant ou de pas de temps pendant un chargement lent, la réponse de l'ancien choix arrive en dernier et s'affiche sous le nouveau. | Ajouter un `requestIdRef` ou un `AbortController` par chargement. | M |
| B3 | `MicroSidePanel.tsx`, `NebuleAirSidePanel.tsx` | Même course dans les panneaux : `StationSidePanel` a un `requestIdRef` (7 occurrences), Micro et NebuleAir n'en ont aucun. Un clic rapide sur deux capteurs peut afficher la courbe du premier sous le nom du second. | Reprendre le garde de `StationSidePanel`. | S |
| B4 | `MicroSidePanel.tsx:333`, idem NebuleAir | `historicalData: { ...prev.historicalData, ...new }` et `!prev.historicalData[pollutant]`. Après un changement de période, un polluant déjà chargé n'est pas rechargé et garde les données de l'ancienne période. | Repartir d'un objet vide quand la période ou le pas de temps change. | S |
| A3 | `src/components/map/hooks/useVisibleDevices.ts:69` | Le hash qui décide de reconstruire la grille spatiale ne porte que sur les 10 premiers appareils. Si un rafraîchissement change les valeurs des appareils suivants (micro-capteurs au quart d'heure) mais pas des 10 premiers, la grille garde les anciens objets et les marqueurs restent sur les valeurs périmées. | Reconstruire à chaque nouvelle référence de `devices`, ce qui est peu coûteux, ou hacher toute la liste. | S |
| E7 | `src/utils/exportUtils.ts:664-671` | `valeur \|\| ""` : une mesure à 0 est exportée comme une cellule vide dans le CSV. | `valeur ?? ""`. | S |
| E11 | `src/utils/deviceStatisticsUtils.ts:87, 172` | `value > 0` exclut les mesures nulles des statistiques, ce qui fausse les moyennes et les comptes. | Filtrer sur `value != null`. | S |
| E6 | `src/components/panels/MobileAirDetailPanel.tsx:206` | L'appariement des points MobileAir se fait sur `sessionId` seul, sur toutes les routes. Deux capteurs qui partagent un identifiant de session voient leurs points mélangés. | Apparier sur le couple (capteur, session). | S |

## 2. Bug avéré : comportement cassé

| # | Endroit | Constat et scénario | Correction proposée | Effort |
|---|---|---|---|---|
| B5 (+C2) | `MicroSidePanel.tsx:1351-1356`, `charts/hooks/useAmChartsChart.ts:425-442` | `xAxisMin` et `xAxisMax` sont recalculés à chaque rendu par `getEffectiveDateRange`, qui fait `new Date()`. L'effet de zoom dépend de ces bornes : tout nouveau rendu du panneau annule le zoom de l'utilisateur sur le graphique. | Mémoriser la plage (`useMemo` sur `timeRange` et le mode historique). | S |
| B1 | `NebuleAirSidePanel.tsx:449, 460` | `loadingRef` bloque les chargements suivants. Un second chargement demandé pendant le premier est ignoré au lieu de remplacer le premier. | Remplacer le verrou par un identifiant de requête (voir B3). | S |
| B2 | `StationSidePanel.tsx:229-245`, `ComparisonSidePanel` | Pour un même identifiant de station, l'effet ne fait qu'un `setState`, alors que `historicalMode` fait partie des dépendances. Passer en mode historique ne recharge pas les données. `ComparisonSidePanel` ne reçoit même pas `historicalMode`. | Recharger quand le mode change, et passer `historicalMode` à la comparaison. | M |
| B6 | `MobileAirDetailPanel.tsx:618, 630-640` | Un intervalle de 100 ms est créé à chaque recréation du graphique (polluants, langue), mais seul celui du dernier graphique est nettoyé, au démontage. Les anciens intervalles tournent indéfiniment sur des graphiques détruits. | Nettoyer l'intervalle dans le `dispose` du graphique, ou remplacer le sondage par l'événement `cursormoved` d'amCharts. | S |
| B8 | `MicroSidePanel.tsx:1079` | En cas d'erreur, tout le bloc des contrôles (polluants, période) est remplacé par le message. L'utilisateur ne peut pas changer de période pour réessayer, il doit fermer le panneau. | Afficher l'erreur à la place du graphique seulement. | S |
| B10 | `modals/InformationModal.tsx:167-199`, `App.tsx:1801` | `onClose` est passé en fonction fléchée, ce qui relance l'effet clavier à chaque rendu d'`App`. Son nettoyage rend le focus à l'élément d'avant l'ouverture. Pendant que la modale est ouverte, un rafraîchissement des données fait sortir le focus de la modale (accessibilité). | Séparer la restauration du focus (effet sur `isOpen` seul) et l'écouteur clavier, ou lire `onClose` via une ref. | S |
| A4 | `map/handlers/comparisonHandlers.ts:51-120` | Pas d'identifiant de requête, et les stations sont chargées l'une après l'autre. Si l'on change de polluant pendant un chargement, la réponse la plus lente gagne et le polluant sélectionné revient à l'ancien. L'échec d'une seule station fait échouer toute la comparaison. | Ajouter un `requestId`, utiliser `Promise.allSettled` et signaler les erreurs station par station. | M |
| A7 | `map/hooks/useMapLayers.ts:115-165, 226` | `loadWindModeling` est asynchrone et non annulable. Si l'utilisateur quitte le vent avant la fin du chargement, le nettoyage passe (il n'y a encore rien à retirer), puis la couche vent s'ajoute quand même et reste affichée. | Ajouter un drapeau d'annulation dans l'effet, comme pour EFFIS. Remplacer aussi l'`alert()` par l'affichage d'erreur commun. | S |
| A8 | `map/hooks/useMapLayers.ts:386-390` | Si l'on désactive les points de chaleur EFFIS pendant leur chargement, le `finally` ne remet pas `loading` à faux (annulé) et le passage suivant de l'effet non plus. Le spinner reste affiché. | Remettre `setIsEffisHotspotsLoading(false)` dans le nettoyage. Même vérification à faire pour les surfaces brûlées. | S |
| C7 | `controls/HistoricalTimeRangeSelector.tsx:147, 162, 711` | `toISOString().split("T")[0]` donne la date UTC. Entre 0 h et 1 h ou 2 h, heure de Paris, « aujourd'hui » vaut hier : la date maximale est fausse et la période par défaut est décalée d'un jour. | Formater la date en heure locale (un utilitaire `toLocalDateInput`). | S |
| C8 | `controls/CustomSearchControl.tsx:135-160` | La recherche d'adresse n'a pas de garde. Une réponse lente pour « mars » peut arriver après celle de « marseille » et l'écraser. Si l'on efface la saisie pendant un appel, la liste se rouvre. | Ajouter un `AbortController` ou un identifiant de requête dans `performSearch`. | S |
| E3 | `src/hooks/useAirQualityData.ts:626` | `fetchData` est appelé deux fois au montage, par l'effet d'intervalle et par l'effet initial (via `fetchDataRef`). Toutes les requêtes initiales sont doublées. | Un seul déclencheur initial. | S |
| E5 | `src/hooks/useFeatureTour.ts:89` | Seul `onCloseClick` mémorise que la visite a été faite. Le bouton « Terminer » de driver.js appelle `destroy`, et `onDestroyed` ne mémorise rien : la visite revient à chaque visite de l'utilisateur. | Mémoriser dans `onDestroyed`. | S |
| E12 | `components/campaigns/CampaignChart.tsx:157` | Le nom de la série est fixé à la création du graphique et ne suit pas les changements de libellé qui arrivent ensuite. | Mettre à jour le `name` des séries dans l'effet de données. | S |

## 3. Sécurité et données

| # | Endroit | Constat et scénario | Correction proposée | Effort |
|---|---|---|---|---|
| A12 (+B13) **plausible** | `src/lib/serverDomain.ts:15-19`, `middleware.ts:10`, `app/robots.txt/route.ts`, `app/sitemap.xml/route.ts`, `seo/JsonLdDataset.tsx:15` | L'origine est déduite de `X-Forwarded-Host` / `Host` sans liste blanche, à quatre endroits dupliqués. Elle est injectée dans le JSON-LD via `JSON.stringify`, qui n'échappe pas `</script>`. Derrière le nginx fourni (`server_name` explicite), l'hôte est contraint. Le risque concerne un déploiement sans ce filtre, ou un cache partagé. | Une seule fonction `resolveOrigin` avec la liste des domaines de `DOMAIN_CONFIG`, et l'échappement de `<` dans le JSON-LD. | S |
| A13 **plausible** | `app/auth/callback/page.tsx:38` | `returnTo.startsWith(window.location.origin)` accepte `https://openairmap.atmosud.org.exemple.com`. L'exploitation suppose de contrôler le `state` OIDC, qui est généré par l'application : le risque est faible. | Comparer `new URL(returnTo).origin === location.origin`. | S |
| D6 | `src/services/AtmoMicroV2Service.ts:842-860` | L'en-tête `X-Truncated` est ignoré au motif qu'il ne serait pas exposé par CORS, alors qu'il est désormais lisible. Une réponse tronquée s'affiche comme complète, avec une partie du parc en moins. | Lire `X-Truncated` et compléter, ou signaler la troncature. | M |
| D7 | `src/services/SignalAirService.ts:91, 122` | Le cache est entouré d'un `catch {}` qui avale les erreurs, et `lastPeriod` est écrit avant les `await`. Après un échec, la même période est considérée comme en cache et n'est jamais rechargée. | Écrire `lastPeriod` après le succès, et journaliser l'erreur. | S |
| D10 | `src/services/SensorCommunityService.ts:65, 144` | `catch → []` : une panne de l'API se confond avec « aucun capteur ». | Propager l'erreur pour l'afficher (la source est désactivée aujourd'hui). | S |
| E14 | `src/utils/atmoMicroStationQaqc.ts:335` | `stationsCache ?? []` : si le chargement QAQC échoue, aucune station n'est filtrée et des mesures invalidées s'affichent. | Considérer l'échec comme « QAQC inconnu » et le signaler, ou réessayer. | S |
| E9 | `src/hooks/useInstantSnapshot.ts` | Quand SignalAir est actif, l'erreur de chargement de l'instant n'est pas affichée. | Remonter l'erreur, quelle que soit la combinaison de sources. | S |
| E10 | `src/hooks/useInstantSnapshot.ts:75, 100` | `typesCoveredByCache` renvoie vrai pour une sélection vide : le cache est jugé valide alors qu'il ne couvre rien de ce qui sera sélectionné ensuite. | Renvoyer faux, ou traiter explicitement le cas vide. | S |
| E8 **plausible** | `src/utils/exportUtils.ts:645, 681` | Le CSV est assemblé par `join(",")` sans échappement. Un nom de station contenant une virgule ou un guillemet décale les colonnes. | Échapper les champs (guillemets doublés), et `;` pour Excel FR. | S |

## 4. Incohérence

| # | Endroit | Constat et scénario | Correction proposée | Effort |
|---|---|---|---|---|
| D3 | Services de modélisation, AtmoRef, microspot | **Constat corrigé le 2026-12-11.** Les sources ne sont pas décalées entre elles. Un recalcul des agrégats à partir des données fines des API montre que AtmoRef (malgré son champ `date_debut`), microspot et AirCarto datent leurs moyennes 15 min et horaires en fin de créneau, comme la modélisation. Le défaut était côté application : la TimeBar affichait, pour chaque créneau, la moyenne du créneau précédent. Les graphiques dessinaient aussi les points une demi-heure trop tard, et le journalier AirCarto est daté du lendemain. | Corrigé : la TimeBar retient la valeur datée de fin de créneau, les points sont tracés sur leur date et le journalier NebuleAir est ramené au jour moyenné. | Fait |
| D5 | `src/services/AtmoMicroV2Service.ts` | Les tranches microspot ont des bornes inclusives qui se chevauchent : un point en double à chaque jonction. | Borne de début exclusive pour la tranche suivante, ou dédoublonnage par horodatage. | S |
| D8 | `src/services/microspot/campaignPeriod.ts` | La borne `to` des campagnes est inclusive, alors que les autres périodes sont semi-ouvertes. | S'aligner sur la convention retenue en D3 et D5. | S |
| C5 | `controls/ModelingLayerControl.tsx:66-83` | Le passage à un pas de temps sans modélisation désactive aussi le **vent**, qui n'en dépend pas (voir `useMapLayers.ts:225`). La couche n'est pas restaurée quand on revient au pas de temps précédent. | Exclure le vent de la désactivation automatique, et éventuellement mémoriser le choix. | S |
| C6 | `src/utils/mapInstant.ts:275-288` | `clampCustomRange` déplace le début d'une période personnalisée sans le dire à l'utilisateur. | Signaler l'ajustement (message près du sélecteur). | S |
| C10 | `charts/utils/historicalChartUtils.ts:38` | `"µg-m³"` est converti avec un mu grec (U+03BC), toutes les autres unités avec le signe micro (U+00B5). Deux unités identiques à l'œil sont différentes pour le code, ce qui peut donner deux axes Y au lieu d'un. | Utiliser U+00B5 partout et normaliser l'unité à l'entrée. | S |
| B12 | `panels/MicroSidePanel.tsx:338` | Le message « Aucune mesure disponible… » est codé en dur en français. | Passer par une clé i18n. | S |
| B11 | `panels/MobileAirDetailPanel.tsx:854` | `allRoutes.sort(...)` trie en place, au rendu, le tableau d'état du parent. | `[...allRoutes].sort(...)` ou `toSorted`. | S |
| C12 **plausible** | `controls/LanguageSwitcher.tsx:50-60` | Les paramètres d'URL sont restaurés dans un `requestAnimationFrame` après `router.replace`. Si la navigation se termine après, ils sont perdus au changement de langue. | Passer les paramètres à `router.replace({ pathname, query })`. | S |
| A9 **plausible** | `map/AirQualityMap.tsx:1016-1019` | `panTo` animé, suivi tout de suite de `setZoom(14)`. Le zoom interrompt le déplacement et se fait autour du centre intermédiaire : la carte peut ne pas finir centrée sur le site. | `map.setView([lat, lon], Math.max(zoom, 14))`. | S |
| C9 **plausible** | `controls/MobileAirSourceDisclosure.tsx:59-61` | Le brouillon de sélection est réaligné à chaque changement de `selectedMobileAirSensors`. Si ce tableau change pendant que l'utilisateur édite, ses cases cochées sont perdues. | Ne resynchroniser qu'à l'ouverture du menu. | S |

## 5. Dette et performance

| # | Endroit | Constat et scénario | Correction proposée | Effort |
|---|---|---|---|---|
| C1 | `charts/utils/historicalChartDataTransformers.ts:293-297` | Pour chaque horodatage et chaque station, un `find` parcourt toutes les mesures de la station en reparsant les dates, soit O(T² × N). Une comparaison de 5 stations sur un mois au quart d'heure fait environ 40 millions d'appels, et l'interface gèle. | Indexer chaque station par `Map<timestampMs, point>` avant la boucle. | S |
| A2 | `map/utils/mapIconUtils.ts:165-177` | La clé du marqueur contient la liste des identifiants sélectionnés. Sélectionner une station change la clé de **tous** les marqueurs, qui sont tous démontés et remontés. | Clé = `device.id`, la sélection passant par les props. | S |
| A1 | `map/CustomSpiderfiedMarkers.tsx:117`, `map/AirQualityMap.tsx:690` | Une nouvelle `L.divIcon` est créée à chaque rendu pour chaque marqueur, et react-leaflet appelle alors `setIcon`, qui reconstruit le DOM de chaque marqueur. | Mettre les icônes en cache par (valeur arrondie, état, source). | M |
| B9 | `panels/{Station,Micro,NebuleAir,Comparison}SidePanel.tsx` | Environ 5 300 lignes de structure dupliquée (contrôles, chargement, état). Les bugs B1 à B4 viennent de cette divergence. | Extraire un hook `useSensorHistory` et un squelette de panneau commun, panneau par panneau. | L |
| A11 | `map/hooks/usePlaneLayer.ts:29, 118` | `planeError` est alimenté mais jamais lu : une panne de la couche avions est muette. | L'afficher comme les autres erreurs de couche, ou le retirer. | S |
| A10 | `map/AirQualityMap.tsx:803` | Le panneau PurpleAir garde les valeurs du moment du clic, sans rafraîchissement. La source est désactivée : impact nul aujourd'hui. | À traiter si PurpleAir est réactivé. | S |
| C3 **plausible** | `charts/HistoricalChart.tsx:46`, `charts/ChartThresholdLegend.tsx:25` | `stations = []` par défaut crée un nouveau tableau à chaque rendu. C'est en partie compensé par `stationsKey`. | Constante `EMPTY_STATIONS` au niveau du module. | S |
| C11 **plausible** | `charts/AmChartsLineChart.tsx` | Le graphique est créé dès le montage, sans création différée, même quand il est hors écran. | Créer à la première visibilité (IntersectionObserver). | M |
| C13 **plausible** | `controls/TimeStepDropdown.tsx`, `src/utils/sourceCompatibility.ts`, `src/constants/sources.ts` | Les règles de compatibilité entre source et pas de temps sont réparties sur plusieurs fichiers : un risque de divergence. | Une seule source de vérité dans `sourceCompatibility.ts`. | M |

---

## Hors périmètre, à prévoir

- Retirer `ignoreBuildErrors` de `next.config.ts` et ajouter `tsc --noEmit` en CI (aujourd'hui à 0 erreur).
- Activer `@typescript-eslint/no-unused-vars` en erreur.
- Lancer `npm run knip` en CI.
