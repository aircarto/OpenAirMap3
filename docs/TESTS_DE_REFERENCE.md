# Tests de référence

Ces 45 tests ont attrapé une vraie erreur, ou ont été vus en échec sur le code
bogué puis au vert sur le correctif, entre le 29 novembre et le 29 décembre 2026.
Relevé fait dans les sessions de développement locales : sur la même période, la
CI GitHub (59 exécutions depuis le 15 décembre) n'a connu aucun échec.

Ne pas les supprimer ni les alléger sans un remplaçant qui échoue pour le même bug.

## Tests e2e

- `e2e/chart-timestep.spec.ts`
  - side panel station : la courbe reste affichée au changement de pas de temps
    (a trouvé des libellés de boutons cassés le 18 décembre, puis un menu qui se
    refermait aussitôt rouvert, #76)
  - side panel microcapteur : voile de chargement sans remontage du graphique
    (mêmes libellés cassés)
- `e2e/panel-scroll.spec.ts`
  - molette sur le graphique : le panneau défile, le graphique ne zoome pas (#67)

## Tests unitaires

- `src/components/charts/controls/__tests__/PollutantChips.test.tsx`
  - multiple : chaque tentative sur le dernier polluant est annoncée de nouveau
- `src/components/charts/utils/__tests__/historicalChartDataTransformers.test.ts`
  - préfère la mesure réelle à un créneau vide en doublon (multi-sites)
- `src/components/map/handlers/__tests__/comparisonHandlers.test.ts`
  - affiche les stations chargées quand une seule station échoue
  - garde le dernier polluant demandé même si l'ancien répond après
  - signale une erreur quand toutes les stations échouent
- `src/components/map/hooks/__tests__/useVisibleDevices.test.tsx`
  - montre la nouvelle valeur d'un appareil au-delà des 10 premiers après rafraîchissement
- `src/components/modals/__tests__/InformationModal.test.tsx`
  - garde le focus dans la modale quand le parent se re-rend
- `src/components/panels/__tests__/ComparisonSidePanel.correction.test.tsx`
  - proposé en heure quand le microcapteur a des valeurs corrigées et brutes
  - proposé en instantane quand le microcapteur a des valeurs corrigées et brutes
  - proposé en quartHeure quand le microcapteur a des valeurs corrigées et brutes
- `src/components/panels/__tests__/ComparisonSidePanel.errors.test.tsx`
  - échec partiel : graphique affiché, bandeau et mention sur la station en échec
  - échec total : message traduit à la place du graphique, contrôles conservés
- `src/components/panels/__tests__/ComparisonSidePanel.historical.test.tsx`
  - charge la période et le pas de temps historiques, verrouille les contrôles
  - lancée en mode historique, charge une seule fois, sur la période historique
  - recharge quand la période historique change
  - revient à 24 h au pas horaire en quittant le mode historique
  - rouverte sur la même fenêtre historique, ne recharge pas
- `src/components/ui/__tests__/dropdown-menu.test.tsx`
  - se rouvre pendant son animation de fermeture
- `src/hooks/__tests__/useAirQualityData.test.ts`
  - après une veille, une seule actualisation au retour sur l'onglet
  - heure : recharge à H+08, puis H+20 et H+40, pas avant
  - ignore la réponse tardive d'un polluant abandonné
  - n'appelle pas le live MobileAir pour NO₂ et retire ses marqueurs (SignalAir coché)
  - n'appelle pas le live MobileAir pour NO₂ et retire ses marqueurs (live seul)
  - ne charge qu'une fois au montage avec l'auto-refresh actif
  - quart d'heure : recharge 8 min après chaque fin de créneau
- `src/hooks/__tests__/useFeatureTour.test.ts`
  - mémorise la visite terminée par « Terminer » sur la dernière étape
- `src/hooks/__tests__/useInstantSnapshot.test.ts`
  - ignore un chargement bloquant devenu inutile quand on revient dans le tampon
- `src/hooks/__tests__/useLiveSlot.test.ts`
  - au changement de pas de temps, le créneau suit l'heure du dernier chargement
  - sans nouveau chargement, la TimeBar reste sur le créneau des données affichées
- `src/services/__tests__/AtmoMicroService.test.ts`
  - conserve les vrais trous de gapfill (une seule ligne null par créneau)
- `src/services/__tests__/mapSlotValueBySource.test.ts`
  - heure : demande 180 min de delais, assez pour les stations à BAM
  - heure : la dernière valeur publiée appartient au créneau live
  - heure : le créneau 10h–11h (Paris) affiche la moyenne datée 10:00Z
  - jour : la dernière valeur publiée appartient au créneau live
  - jour : le 10/12 affiche la moyenne datée 2026-12-10T00:00Z
  - jour : le 11/12 affiche la moyenne datée 2026-12-11T00:00Z
  - jour : le 11/12 affiche la moyenne que l’API date 2026-12-12T00:00Z
  - quart d’heure : le créneau 10:15–10:30 (Paris) affiche la valeur datée 09:30Z
  - quartHeure : demande 180 min de delais, assez pour les stations à BAM
  - quartHeure : la dernière valeur publiée appartient au créneau live
  - réponse {"mesures": null} : les stations restent visibles, en gris
- `src/utils/__tests__/mobileAirContextMatch.test.ts`
  - n'attribue pas le signalement d'un capteur au trajet simultané d'un autre
