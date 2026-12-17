/**
 * URL de la carte pour les tests, avec le pas de temps figé à « heure ».
 *
 * Le pas de temps affiché à l'ouverture dépend du déploiement :
 * `NEXT_PUBLIC_DEFAULT_TIME_STEP=instantane` ouvre l'app en Scan
 * (cf. src/constants/timeSteps.ts). Un `.env` local réglé ainsi faisait échouer
 * toutes les specs qui supposent le pas horaire : pas de TimeBar en Scan,
 * SignalAir désactivé. Une variable passée par `webServer.env` ne suffirait pas,
 * puisque Playwright réutilise le serveur de dev déjà lancé : seul le paramètre
 * d'URL, lu par parseAppUrlParams, fige l'état quel que soit le serveur.
 *
 * À utiliser pour tout `page.goto` qui charge la carte.
 */
export const appUrl = (params: Record<string, string> = {}): string =>
  `/?${new URLSearchParams({ timeStep: "heure", ...params }).toString()}`;
