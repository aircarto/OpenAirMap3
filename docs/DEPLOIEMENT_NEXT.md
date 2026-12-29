# Déploiement : Next.js standalone, livré automatiquement

OpenAirMap tourne comme une application **Next.js standalone** : un processus
Node que Nginx reverse-proxifie. La preprod et la prod sont **livrées
automatiquement** par un workflow Gitea. Une archive autonome est construite
hors des serveurs, puis un script posé sur chaque VM l'installe, la vérifie et
remet la version précédente si la nouvelle ne répond pas.

En pratique, livrer une version revient à fusionner une branche et à la pousser
(voir [Livrer une version](#livrer-une-version)). Personne n'a besoin de se
connecter aux serveurs.

## Prérequis

- Node.js `>= 20.19.0` (voir `engines.node` dans `package.json` ; Node 22 LTS
  recommandé), sur la machine qui construit et sur la VM.
- Unité systemd : [`deploy/openairmap.service`](../deploy/openairmap.service).
- Nginx : [`deploy/nginx-openairmap.conf.example`](../deploy/nginx-openairmap.conf.example).
- Fichier `.env` sur la VM (gabarit [`.env.inc`](../.env.inc)).
- Script d'installation : [`deploy/openairmap-install`](../deploy/openairmap-install),
  et ses réglages [`deploy/openairmap-install.conf.example`](../deploy/openairmap-install.conf.example).

## Construire et démarrer

Les variables `NEXT_PUBLIC_*` (et `NOINDEX` pour la preprod) doivent être
correctes **avant** le build : elles sont figées dans le JavaScript à la
compilation.

```bash
npm ci
npm run build
```

`npm run build` enchaîne :

1. `next build` (`output: 'standalone'`) ;
2. [`scripts/prepare-standalone.mjs`](../scripts/prepare-standalone.mjs), qui copie
   `public/` et `.next/static` dans `.next/standalone`.

**Aucun `cp` manuel n'est nécessaire** après le build.

Le dossier `.next/standalone` est autonome. Il contient `server.js`,
`package.json`, `public/`, `.next/` et les `node_modules` tracés par Next. C'est
lui qu'on livre, en archive : environ 15 Mo compressée, 45 Mo décompressée.

```bash
# Vérifier un build : démarre le serveur, teste les pages principales, l'arrête
scripts/verifier-standalone.sh .next/standalone 3099

# Démarrer à la main, derrière nginx sur la même machine
cd .next/standalone && HOSTNAME=localhost PORT=3000 node server.js

# Ou, en local (écoute sur toutes les interfaces)
npm run start
```

### Unité systemd et `HOSTNAME`

Sur les VM, l'unité ([`deploy/openairmap.service`](../deploy/openairmap.service))
lance `node server.js` depuis le dossier de l'application, qui a le contenu du
standalone. Points importants :

- `WorkingDirectory` = dossier de l'application (`APP_DIR` du script
  d'installation) ;
- `EnvironmentFile` pointe vers le `.env` de ce dossier. Le script
  d'installation le recopie d'une version à l'autre : c'est le `.env` de la VM
  qui fait foi, pas celui de l'archive ;
- `HOSTNAME=localhost` : le serveur n'écoute que sur la boucle locale, nginx étant
  sur la même machine. Sur Debian 12, `localhost` se résout d'abord en `::1` :
  vérifier l'adresse avec `ss -ltnp | grep :<port>` et mettre cette adresse
  exacte dans l'`upstream` de nginx (`[::1]:<port>`), pas `localhost:<port>`, que
  nginx résoudrait aussi en `127.0.0.1`, où rien n'écoute ;
- `HOSTNAME=0.0.0.0` fonctionne aussi, mais expose le port sur toutes les
  interfaces : il faut alors le fermer au pare-feu ;
- **ne jamais mettre `127.0.0.1`** : toutes les pages en français (locale par
  défaut, sans préfixe) renvoient alors un 307 vers `http://localhost:<port>/…`,
  ou un 500 si nginx envoie `X-Forwarded-Proto: https`. Next compare l'origine de
  la réécriture next-intl (`localhost`) à `protocole://<HOSTNAME>:<port>` et relaie
  la requête comme externe si elles diffèrent (vérifié le 2026-12-09, Next 15.5).

Un changement de `NEXT_PUBLIC_*` demande une nouvelle livraison : la valeur est
figée au build.

## Livraison automatique

```
main ──release vX.Y.Z──> preprod ──(vérification humaine)──> prod      [GitHub]
                            │                                   │
                            └───────── miroir Gitea ────────────┘
                                            │
                                            v
   Runner Gitea : contrôles → lint, tests, build → archive → test de démarrage
                                            │  SSH, clé limitée à une commande
                                            v
   VM : vérifie l'archive → échange les dossiers → teste → garde, ou revient en arrière
```

GitHub reste la source. Gitea en est un miroir interne : son runner peut joindre
les VM, qui ne sont pas accessibles depuis Internet.

### Le workflow

[`.gitea/workflows/livraison.yaml`](../.gitea/workflows/livraison.yaml) se
déclenche à chaque push sur l'une de ces branches :

| Branche | Cible | Contrôle de version | Envoi sur la VM |
|---------|-------|---------------------|-----------------|
| `preprod` | VM de preprod | non | oui |
| `prod` | VM de prod | **bloquant** | oui |
| `essai/prod-deploy` | aucune | avertissement seulement | non |

`essai/prod-deploy` sert à essayer une modification du workflow : tout tourne
sauf l'envoi. La branche se supprime après l'essai.

Les étapes, dans un seul job :

1. **Isolation du runner** : le job échoue s'il voit le socket Docker de la
   machine hôte.
2. **Contrôle de la version** (prod) : le contenu poussé doit être identique au
   tag `vX.Y.Z` de `package.json`, ce tag doit être dans `main`, et les checks
   GitHub « Lint, types et tests » et « Build de production » doivent être verts
   sur son commit (API publique de GitHub, sans jeton).
3. **Fichier .env du build** : écrit depuis la variable `PREPROD_ENV_FILE` ou
   `PROD_ENV_FILE`. Le workflow refuse `NOINDEX` hors preprod, et
   `MICROSPOT_PROXY_TARGET` partout.
4. **Dépendances, lint, tests unitaires, build.** Lint et tests sont sautés pour
   la prod : l'étape 2 a déjà exigé qu'ils soient verts sur le même contenu.
5. **Archive** du dossier standalone, avec son sha256 et son `BUILD_ID`. Le
   workflow vérifie que la version de `package.json` est bien dans le JavaScript
   construit.
6. **Démarrage de l'archive** : décompressée à part et testée par
   [`scripts/verifier-standalone.sh`](../scripts/verifier-standalone.sh).
7. **Envoi et installation** : l'archive part par SSH vers le script
   d'installation de la VM (voir plus bas).
8. **Site public** : le workflow vérifie que le site sert le nouveau `BUILD_ID`.
   Un échec ici ne donne qu'un avertissement.

Le workflow reconstruit l'application au lieu de reprendre le build de la CI
GitHub : ce build-là n'a pas la configuration de la preprod ou de la prod, et il
n'est pas conservé.

### Réglages dans Gitea

**Secrets**, un jeu par environnement (préfixe `PREPROD_` ou `PROD_`) :

| Secret | Contenu |
|--------|---------|
| `…_HOST` | adresse de la VM |
| `…_PORT` | port SSH de la VM |
| `…_USER` | compte SSH sur la VM |
| `…_SSH_KEY` | clé privée dédiée, limitée au script d'installation |
| `…_KNOWN_HOSTS` | ligne `known_hosts` de la VM (vérification de son identité) |

**Variables** : `PREPROD_ENV_FILE` et `PROD_ENV_FILE`, le `.env` utilisé au
build. Elles ne contiennent que des `NEXT_PUBLIC_*`, plus `NOINDEX=true` pour la
preprod. Ce sont des variables, pas des secrets : leur contenu finit de toute
façon dans le JavaScript public.

**Runner** : un `act_runner` en mode Docker, sur une machine interne qui joint
les VM en SSH, avec l'étiquette `prod-deploy`. Dans sa configuration :
`docker_host: "-"` (les jobs ne voient pas le socket Docker), `capacity: 1` (une
livraison à la fois) et une limite de mémoire pour les conteneurs.

### Livrer une version

1. **Publier la release** sur `main` : `npm run release`, puis
   `git push origin main --follow-tags` (voir
   [CHANGELOG_ET_RELEASES.md](CHANGELOG_ET_RELEASES.md)).
2. **Livrer en preprod** : fusionner le **tag** `vX.Y.Z` dans `preprod`, en local
   (commandes ci-dessous), puis pousser.
3. **Vérifier la preprod** dans un navigateur : carte, données, pages principales.
4. **Livrer en prod** : ouvrir la PR `preprod` → `prod` pour la trace et la
   relecture, **sans la fusionner depuis GitHub**. Faire la fusion en local, puis
   pousser : GitHub passe alors la PR en « Merged ».
5. Après chaque push, cliquer sur **Synchroniser** dans le dépôt Gitea pour
   lancer le workflow sans attendre la synchronisation automatique du miroir.
   Suivre l'exécution dans l'onglet Actions.

**Pourquoi fusionner le tag, et pas `main` ?** Le contrôle de version exige que
`prod` ait exactement le contenu du tag. Si `main` a reçu d'autres PR depuis la
release, fusionner `main` ferait entrer du code non publié, et la prod serait
refusée.

**Pourquoi fusionner en local ?** L'option « Allow merge commits » est désactivée
sur le dépôt GitHub. Depuis l'interface, une PR ne peut donc être fusionnée
qu'en squash ou en rebase, et les deux casseraient l'historique commun de
`preprod` et `prod`. Le push vers ces branches protégées demande le droit
d'administrateur : GitHub affiche alors `Bypassed rule violations`, c'est attendu.

La fusion se fait dans un dossier temporaire (`git worktree`), sans toucher au
dossier de travail. Si la vérification n'affiche pas `IDENTIQUE`, ne pas pousser.

```bash
# Preprod
git fetch origin --tags
git worktree add --detach /tmp/fusion-preprod origin/preprod
cd /tmp/fusion-preprod
git merge --no-ff -m "Merge tag 'vX.Y.Z' into preprod" vX.Y.Z
git diff --quiet vX.Y.Z HEAD && echo IDENTIQUE
git push origin HEAD:preprod
cd - && git worktree remove /tmp/fusion-preprod
```

```bash
# Prod, après avoir ouvert la PR preprod → prod (numéro NN)
git fetch origin --tags
git worktree add --detach /tmp/fusion-prod origin/prod
cd /tmp/fusion-prod
git merge --no-ff -m "Livraison de la vX.Y.Z en prod (#NN)" origin/preprod
git diff --quiet vX.Y.Z HEAD && echo IDENTIQUE
git push origin HEAD:prod
cd - && git worktree remove /tmp/fusion-prod
```

Entre deux releases, on peut fusionner `main` dans `preprod` pour essayer des
changements. Il faudra simplement refusionner un tag avant de passer en prod.

## Le script d'installation

[`deploy/openairmap-install`](../deploy/openairmap-install) est posé à la main
sur chaque VM, dans `/usr/local/sbin` (root, 755). Le pipeline ne peut donc pas
le modifier. Il lit ses réglages dans `/etc/openairmap-install.conf` : dossier
de l'application, dossier des versions, compte, service, adresse locale de Node,
nom du site, nombre de versions gardées.

```bash
openairmap-install "<BUILD_ID> <sha256>" < archive.tar.gz
```

Il reçoit l'archive sur son entrée standard, puis :

1. refuse tout argument qui n'est pas exactement `<BUILD_ID> <sha256>`, et toute
   installation déjà en cours (verrou) ;
2. vérifie la place libre, la taille de l'archive, son sha256, la présence de
   `server.js`, d'un vrai dossier `node_modules` et du bon `BUILD_ID` ;
3. recopie le `.env` de la version en service dans la nouvelle ;
4. arrête le service, échange les dossiers, redémarre : quelques secondes de
   502 ;
5. teste les pages principales directement sur Node, avec les en-têtes que
   nginx envoie, et vérifie le `BUILD_ID` servi ;
6. si le test échoue, remet la version précédente et la reteste ;
7. garde les `GARDER` versions précédentes et le dernier échec, supprime les
   plus anciens.

Root ne sert qu'à `systemctl` : les fichiers sont manipulés avec le compte de
l'application. Une coupure de la connexion SSH pendant l'échange n'interrompt
pas le script.

| Code de sortie | Situation |
|----------------|-----------|
| 0 | nouvelle version en service |
| 1 | refus avant l'échange, ou échec suivi d'un retour arrière réussi : l'ancienne version est en service |
| 2 | échec, et l'ancienne version ne répond pas non plus : **intervenir** |

Les versions précédentes sont dans `VERSIONS_DIR`, sous la forme
`<date>-<heure>_v<version>_<BUILD_ID>`. Une version refusée après l'échange est
gardée sous le nom `echec_<date>-<heure>_<BUILD_ID>`, pour qu'on puisse
l'examiner.

### Revenir en arrière à la main

Le retour arrière est automatique quand les tests échouent. Si un problème
apparaît plus tard (un bug repéré dans le navigateur), on remet une version
précédente à la main, en root sur la VM :

```bash
. /etc/openairmap-install.conf
ls "$VERSIONS_DIR"                       # choisir la version à remettre
PRECEDENTE="$VERSIONS_DIR/<dossier choisi>"
systemctl stop "$SERVICE"
runuser -u "$APP_USER" -- mv -T "$APP_DIR" "$VERSIONS_DIR/manuel_$(date +%Y%m%d-%H%M%S)"
runuser -u "$APP_USER" -- mv -T "$PRECEDENTE" "$APP_DIR"
systemctl start "$SERVICE"
```

Le script ne supprime pas les dossiers `manuel_…` : les effacer à la main une
fois le problème compris. La branche contient toujours la version retirée : la
corriger par une nouvelle release.

### Préparer une nouvelle VM

Une seule fois, en root. Le service de l'application doit déjà tourner depuis
`APP_DIR`, avec une première version et son `.env`.

```bash
install -o root -g root -m 755 deploy/openairmap-install /usr/local/sbin/openairmap-install
install -o root -g root -m 644 deploy/openairmap-install.conf.example /etc/openairmap-install.conf
# puis adapter /etc/openairmap-install.conf

echo '<compte> ALL=(root) NOPASSWD: /usr/local/sbin/openairmap-install' > /etc/sudoers.d/openairmap-deploy
chmod 440 /etc/sudoers.d/openairmap-deploy
visudo -cf /etc/sudoers.d/openairmap-deploy
```

La règle sudo n'autorise que ce script, sans mot de passe. Dans
`~<compte>/.ssh/authorized_keys`, la clé du pipeline est limitée à l'adresse du
runner et à cette seule commande :

```
from="<IP du runner>",restrict,command="sudo /usr/local/sbin/openairmap-install \"$SSH_ORIGINAL_COMMAND\"" ssh-ed25519 AAAA… livraison-openairmap
```

Vérification depuis la machine du runner : `ssh -i <clé> <compte>@<VM> id` doit
répondre `REFUS : commande attendue : <BUILD_ID> <sha256>`.

### Livrer à la main (secours)

Si le runner ou Gitea est indisponible, on peut construire l'archive sur une
machine qui a assez de mémoire (jamais sur une VM partagée), depuis le tag :

```bash
git clone --branch vX.Y.Z <dépôt> build-vX.Y.Z && cd build-vX.Y.Z
cp <.env de build> .env
npm ci && npm run build
scripts/verifier-standalone.sh .next/standalone
tar -czf ../openairmap.tar.gz -C .next/standalone .
BUILD=$(cat .next/BUILD_ID)
SHA=$(sha256sum ../openairmap.tar.gz | cut -d' ' -f1)
```

Puis la passer au même script, par la clé limitée ou en root sur la VM :

```bash
ssh -i <clé> <compte>@<VM> "$BUILD $SHA" < ../openairmap.tar.gz
# ou, après avoir copié l'archive sur la VM :
/usr/local/sbin/openairmap-install "$BUILD $SHA" < /tmp/openairmap.tar.gz
```

## En cas d'échec

| Message dans Gitea | Cause probable | Que faire |
|--------------------|----------------|-----------|
| `ÉCHEC : le contenu de refs/heads/prod diffère de vX.Y.Z` | `main` fusionné au lieu du tag, ou commit ajouté sur `preprod` | refusionner le tag dans `preprod`, puis `preprod` dans `prod` |
| `ÉCHEC : la CI GitHub n'est pas verte sur vX.Y.Z` | checks rouges ou absents sur le commit de release | corriger sur `main`, faire une nouvelle release |
| `ÉCHEC : NOINDEX dans le .env de prod` | variable `PROD_ENV_FILE` mal remplie | retirer `NOINDEX` de la variable |
| `Host key verification failed` | clé d'hôte de la VM changée | vérifier l'empreinte, mettre à jour `…_KNOWN_HOSTS` |
| `Permission denied (publickey)` | clé absente d'`authorized_keys`, ou runner sur une autre adresse que `from=` | vérifier la ligne de la clé sur la VM |
| `REFUS : …` | archive refusée avant l'échange : rien n'a changé sur la VM | lire le motif (sha256, place, BUILD_ID) |
| `ÉCHEC : retour à la version précédente` (code 1) | la nouvelle version ne répondait pas | lire `journalctl -u openairmap` sur la VM |
| `INTERVENTION NÉCESSAIRE` (code 2) | aucune version ne répond | intervenir sur la VM sans attendre |

Journaux utiles :

```bash
# Sur la VM
journalctl -t openairmap-install --since today --no-pager   # messages du script
journalctl -u openairmap -n 100 --no-pager                  # serveur Node

# Sur la machine du runner
systemctl status act_runner --no-pager
journalctl -u act_runner -n 100 --no-pager
```

## Variables importantes

| Variable | Rôle |
|----------|------|
| `NEXT_PUBLIC_*` | Flags client, injectés **au build** |
| `NOINDEX=true` | Preprod : `noindex` + robots Disallow + sitemap vide |
| `NEXT_PUBLIC_FORCE_DOMAIN_CONFIG` | Forcer `atmosud` / `default` sans DNS |

Liste complète des flags : [FEATURE_FLAGS.md](FEATURE_FLAGS.md).

Le Host virtuel (multi-domaine) est propagé aux pages via le cookie `oam-host`
posé par le middleware. `robots.txt` / `sitemap.xml` lisent directement le
header `Host` de la requête.

## Vérifications SEO

```bash
curl -sI -H 'Host: openairmap.atmosud.org' https://localhost/ | head
curl -s -H 'Host: openairmap.atmosud.org' https://localhost/ | grep -E '<title>|description|application/ld\+json'
curl -s -H 'Host: openairmap.fr' https://localhost/a-propos | head
curl -s -H 'Host: preprod-openairmap.atmosud.org' https://localhost/robots.txt
```

## Migration depuis l'ancien déploiement Vite (historique)

La migration vers Next.js standalone est la voie normale. Ne plus déployer
`dist/` ni un `try_files` SPA : Nginx doit `proxy_pass` vers le process Node.
Vérifier carte, `/a-propos`, `/mentions-legales`, préfixe de locale (`/en`, …)
et metadata via les `curl` ci-dessus.
