# « Quoi de neuf » : les nouveautés présentées aux utilisateurs

La modale « Quoi de neuf ? » présente aux utilisateurs les évolutions **visibles** de l'application, regroupées par version.
Elle est distincte du `CHANGELOG.md` technique, généré depuis les commits : ici, chaque texte est **rédigé à la main** pour un usager.

## Comportement

| Situation | Effet |
|---|---|
| Premier passage sur l'app | Rien ne s'ouvre ; toutes les nouveautés existantes sont considérées comme vues |
| Retour avec une nouveauté `important` non vue | La modale s'ouvre seule (après le chargement, jamais pendant un tour guidé ou une autre modale) |
| Nouveauté non vue, non `important` | Pastille sur le bouton Infos du rail + compteur dans la modale d'informations |
| Fermeture de la modale | Toutes les nouveautés affichées sont marquées comme vues |

Accès manuel : bouton Infos du rail → section « Quoi de neuf ? ».
L'état « vu » est stocké dans le navigateur (`localStorage`, clé `openairmap-whats-new-seen`).

## Ajouter une nouveauté

Dans la PR qui apporte le changement visible :

1. **Métadonnées** : ajouter une entrée **en tête** de [`src/config/whatsNew/entries.json`](../src/config/whatsNew/entries.json) :

   ```json
   {
     "id": "signalair-durees",
     "date": "2026-11-30",
     "version": null,
     "important": false,
     "category": "fix"
   }
   ```

   | Champ | Règle |
   |---|---|
   | `id` | kebab-case, unique, stable : c'est la clé des textes et de l'état « vu » |
   | `date` | date de rédaction, `YYYY-MM-DD` |
   | `version` | toujours `null` : `npm run release` la renseigne à la release |
   | `important` | `true` seulement si l'usager doit le savoir (ouvre la modale chez tout le monde) |
   | `category` | `feature` (nouveauté), `improvement` (amélioration) ou `fix` (correction) |

2. **Textes** : dans **les 6 locales** `src/locales/{fr,en,es,it,de,ar}.json`, sous `whatsNew.entries.<id>` :

   ```json
   "signalair-durees": {
     "title": "Signalements SignalAir mieux placés dans le temps",
     "body": "Une nuisance signalée reste affichée pendant toute sa durée déclarée."
   }
   ```

3. `npm run test:run` : le test [`entries.test.ts`](../src/config/whatsNew/__tests__/entries.test.ts) échoue si une entrée est invalide ou s'il manque une traduction.

## Règles de rédaction

- Parler du **bénéfice pour l'usager**, pas de l'implémentation (« Choisissez le pas de temps Jour… », pas « ajout de l'agrégation daily »).
- Titre court (≤ 60 caractères), corps en 1 ou 2 phrases.
- Pas de jargon interne (noms d'API, de services, de tickets).
- Une entrée par évolution perceptible ; regrouper les petits correctifs sous une seule entrée si besoin.
- Usage d'`important` avec parcimonie : une ou deux par version au plus.

## Relire en préprod avant la prod

Les entrées `version: null` sont **masquées en prod** et affichées en préprod dans une section « Prochaine version », pour relire textes et traductions avant la mise en ligne.

- Préprod : `NEXT_PUBLIC_WHATS_NEW_SHOW_UNRELEASED=true` dans le `.env` (variable de build : rebuild nécessaire).
- En dev (`npm run dev`), elles sont toujours affichées.
- Pour revoir l'ouverture automatique : dans la console du navigateur, `localStorage.setItem('openairmap-whats-new-seen', '[]')` puis recharger.

## Publication

À la release (`npm run release`), les entrées `version: null` reçoivent le numéro de version : elles apparaissent alors en prod après le déploiement.
