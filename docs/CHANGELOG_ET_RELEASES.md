# Changelog et releases

OpenAirMap tient deux changelogs, pour deux publics :

| Public | Support | Source |
|---|---|---|
| Équipe | [`CHANGELOG.md`](../CHANGELOG.md) + GitHub Releases | **Généré** depuis les messages de commit ([git-cliff](https://git-cliff.org)) |
| Utilisateurs | Modale « Quoi de neuf » dans l'app (à venir) | **Rédigé** à la main, dans les 6 langues |

Les deux sont reliés par le numéro de version (`vX.Y.Z`), visible en pied de la modale d'informations.

## 1. Au quotidien : des commits qui font un bon changelog

Chaque commit sur `main` devient une ligne de `CHANGELOG.md`. Le format est imposé par le hook `commit-msg` (commitlint) :

```
<emoji> <type>(<scope>): <résumé>
```

Types, emojis et scopes autorisés : [`commitlint.config.mjs`](../commitlint.config.mjs).

- Les PR sont fusionnées en **squash merge**, avec le message « Pull request title and description » :
  - **titre de PR** = ligne du changelog → même format que les commits ;
  - **description de PR** = corps du commit → c'est là que vont les pieds ci-dessous. Restez concis.
- Pieds reconnus :
  - `Closes #N` / `Refs #N` : lien vers le ticket ;
  - `BREAKING CHANGE: <explication>` (ou `!` après le scope) : version majeure ;
  - `changelog: skip` : commit exclu du changelog (ex. correctif d'une feature pas encore en prod).

Aperçu de ce que contiendra la prochaine release :

```bash
npm run changelog
```

### Effet sur la version

| Commits depuis la dernière release | Version |
|---|---|
| au moins un cassant (`!` / `BREAKING CHANGE`) | majeure (`5.0.0`) |
| au moins un `feat` | mineure (`4.1.0`) |
| le reste (`fix`, `perf`, `docs`, `chore`…) | patch (`4.0.1`) |

`test` et `changelog: skip` n'apparaissent pas dans le changelog. Les commits de merge et les anciens commits hors format sont ignorés.

## 2. Publier une release (avant chaque mise en prod)

Prérequis : Node 22, être sur `main` à jour, aucune modification en cours.

```bash
git switch main && git pull
npm run release
```

Le script ([`scripts/release.mjs`](../scripts/release.mjs)) :

1. vérifie la branche, l'arbre propre et la synchro avec `origin/main` ;
2. calcule la version suivante depuis les commits (`--version 4.2.0` pour la forcer) ;
3. affiche les notes de version et demande confirmation (`--yes` pour l'éviter) ;
4. régénère `CHANGELOG.md`, met à jour `version` dans `package.json` / `package-lock.json` ;
5. rattache à cette version les entrées « Quoi de neuf » non publiées (quand ce mécanisme existera) ;
6. crée le commit `🔖 chore(release): vX.Y.Z` et le tag annoté `vX.Y.Z` — **en local uniquement**.

Puis, comme indiqué par le script :

```bash
git push origin main --follow-tags
```

1. **GitHub Release** : ouvrir `https://github.com/aircarto/OpenAirMap3/releases/new?tag=vX.Y.Z` et coller les notes de `npx git-cliff --latest --strip all`.
2. **Mise en prod** : fusionner le tag `vX.Y.Z` dans `preprod` (livraison automatique), vérifier, puis `preprod` → `prod`. Les fusions se font en local : commandes et explications dans [DEPLOIEMENT_NEXT.md](DEPLOIEMENT_NEXT.md#livrer-une-version).

Annuler une release **avant le push** :

```bash
git tag -d vX.Y.Z && git reset --hard HEAD~1
```

> `main` doit accepter le push direct du commit de release. Si une protection de branche l'interdit, il faudra autoriser les mainteneurs à la contourner ou passer la release par une PR.

## 3. Ne pas faire

- Tagger à la main ou modifier `version` dans `package.json` : seul `npm run release` le fait.
- Éditer `CHANGELOG.md` à la main : il est régénéré à chaque release. Pour corriger une ligne, c'est le message de commit qui compte (avant release).
- Utiliser `🔖 chore(release)` ailleurs que dans le script.

## Point de départ

Le tag `v3.0.0` est posé sur `2aadaeb`, le dernier commit commun à `prod` et `main` : il représente la version en prod en novembre 2026 (OpenAirMap 3). Les commits antérieurs restent consultables avec `git log v3.0.0`.

La **première release est la v4** : la version calculée automatiquement serait une mineure (`3.1.0`), il faut donc la forcer :

```bash
npm run release -- --version 4.0.0
```

Les releases suivantes utilisent le calcul automatique.
