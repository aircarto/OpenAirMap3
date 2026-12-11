# Déploiement Next.js (standalone) derrière Nginx

OpenAirMap se déploie comme une application **Next.js standalone** (process Node)
que Nginx reverse-proxifie. Le build n’écrit plus une SPA statique dans `dist/`.

## Prérequis

- Node.js `>= 20.19.0` (voir `engines.node` dans `package.json` ; Node 22 LTS recommandé)
- Unité systemd : [`deploy/openairmap.service`](../deploy/openairmap.service)
- Nginx : [`deploy/nginx-openairmap.conf.example`](../deploy/nginx-openairmap.conf.example)
- Fichier `.env` sur la VM (gabarit [`.env.inc`](../.env.inc))

## Build et démarrage

Les variables `NEXT_PUBLIC_*` (et `NOINDEX` pour la preprod) doivent être
correctes **avant** le build : elles sont injectées à la compilation, pas au
runtime navigateur.

```bash
npm ci
npm run build
```

`npm run build` enchaîne :

1. `next build` (`output: 'standalone'`) ;
2. [`scripts/prepare-standalone.mjs`](../scripts/prepare-standalone.mjs), qui copie
   `public/` et `.next/static` dans `.next/standalone`.

**Aucun `cp` manuel n’est nécessaire** après le build.

Démarrage :

```bash
# Manuel, derrière nginx sur la même machine
HOSTNAME=localhost PORT=3000 node .next/standalone/server.js

# Ou (écoute sur toutes les interfaces, pratique en local)
npm run start

# Ou via systemd
sudo systemctl restart openairmap
```

Points importants de l’unité systemd ([`deploy/openairmap.service`](../deploy/openairmap.service)) :

- `WorkingDirectory` = racine du déploiement (là où se trouve `.next/standalone`) ;
- `EnvironmentFile` pointe vers le `.env` de la VM ;
- `HOSTNAME=localhost` : le serveur n’écoute que sur la boucle locale, nginx étant sur la même machine. Sur Debian 12, `localhost` se résout d’abord en `::1` : vérifier l’adresse avec `ss -ltnp | grep :<port>` et mettre cette adresse exacte dans l’`upstream` de nginx (`[::1]:<port>`), pas `localhost:<port>`, que nginx résoudrait aussi en `127.0.0.1`, où rien n’écoute ;
- `HOSTNAME=0.0.0.0` fonctionne aussi, mais expose le port sur toutes les interfaces : il faut alors le fermer au pare-feu ;
- **ne jamais mettre `127.0.0.1`** : toutes les pages en français (locale par défaut, sans préfixe) renvoient alors un 307 vers `http://localhost:<port>/…`, ou un 500 si nginx envoie `X-Forwarded-Proto: https`. Next compare l’origine de la réécriture next-intl (`localhost`) à `protocole://<HOSTNAME>:<port>` et relaie la requête comme externe si elles diffèrent (vérifié le 2026-12-09, Next 15.5) ;
- `ExecStart=… node .next/standalone/server.js`.

Après tout changement de `NEXT_PUBLIC_*` : rebuild puis `systemctl restart openairmap`.

## Preprod (`web-preprod`)

La preprod ne suit pas l’unité système ci-dessus :

- dossier : `~/webapps/preprod-openairmap.atmosud.org` (user `airpaca`) ;
- service **systemd user** `openairmap` (`~/.config/systemd/user/`), port **3001** ;
- Nginx `proxy_pass http://127.0.0.1:3001`.

```bash
cd ~/webapps/preprod-openairmap.atmosud.org
git pull --ff-only origin preprod
npm ci
npm run build
systemctl --user restart openairmap
systemctl --user status openairmap --no-pager
journalctl --user -u openairmap -n 50 --no-pager
```

Le workflow Gitea [`preprod-deploy`](../.gitea/workflows/preprod-deploy.yaml)
fait la même chose à chaque push sur `preprod`.

## Prod : déploiement par archive

La VM de prod ne construit pas : elle est partagée et sa mémoire est juste. On
construit ailleurs une archive autonome, qu’on installe par échange de dossiers.

### Construire l’archive

Depuis un clone propre, sur le tag de la release :

```bash
git clone --branch vX.Y.Z <dépôt> build-vX.Y.Z && cd build-vX.Y.Z
cp <chemin>/env-prod .env        # NEXT_PUBLIC_* de prod, lus au build
npm ci
npm run build
cp .env .next/standalone/.env    # le serveur standalone lit le .env de son dossier
tar -C .next/standalone -czf openairmap-vX.Y.Z.tar.gz .
sha256sum openairmap-vX.Y.Z.tar.gz
cat .next/BUILD_ID; echo
```

L’archive contient `server.js`, `.env`, `package.json`, `public/`, `.next/` et
les `node_modules` tracés par Next (environ 33 Mo compressée, 90 Mo décompressée).

Faute de place pour un `npm ci`, une copie en liens physiques des `node_modules`
d’un autre clone à jour (`cp -al <autre clone>/node_modules .`) convient. **Un
lien symbolique ne convient pas** : le standalone contiendrait alors un lien au
lieu des modules.

Avant de livrer, démarrer l’archive décompressée en local
(`HOSTNAME=localhost PORT=3099 node server.js`) et vérifier que `/`, `/en`,
`/a-propos`, `/robots.txt` et `/sitemap.xml` répondent 200.

### Installer sur la VM

L’unité systemd lance `node server.js` depuis
`WorkingDirectory=/home/airpaca/webapps/openairmap-v4`. On prépare la nouvelle
version à côté, puis on échange les dossiers : le site n’est coupé que le temps
du redémarrage (quelques secondes de 502). nginx, l’unité et le `.env` restent
inchangés.

```bash
D=/home/airpaca/webapps/openairmap-v4
NEW=$D-new
OLD=/home/airpaca/webapps/openairmap-v<version installée>

# 1. Préparer, sans rien couper
sha256sum /tmp/openairmap-vX.Y.Z.tar.gz          # comparer à celui du build
cat $D/.next/BUILD_ID; echo                        # version installée
mkdir -p $NEW && tar -xzf /tmp/openairmap-vX.Y.Z.tar.gz -C $NEW
cp -a $D/.env $NEW/.env                            # garder le .env de la VM
chown -R airpaca:airpaca $NEW
cat $NEW/.next/BUILD_ID; echo; grep '"version"' $NEW/package.json

# 2. Échanger et redémarrer
systemctl stop openairmap && mv $D $OLD && mv $NEW $D && systemctl start openairmap
sleep 3; systemctl is-active openairmap; ss -ltnp | grep ':<port>'

# 3. Vérifier, en contournant nginx
A=$(ss -ltn | awk '$4 ~ /:<port>$/ {print $4}' | head -1)
for p in / /a-propos /en/about /mentions-legales /robots.txt; do
  echo "$p $(curl -s -o /dev/null -w '%{http_code}' -H 'Host: openairmap.atmosud.org' -H 'X-Forwarded-Proto: https' http://$A$p)"
done
journalctl -u openairmap --since "-5 min" --no-pager | tail -5
```

Retour arrière :

```bash
systemctl stop openairmap && mv $D $D-ko && mv $OLD $D && systemctl start openairmap
```

Garder le dossier de la version précédente quelques jours, puis le supprimer.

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

## Migration depuis l’ancien déploiement Vite (historique)

La migration vers Next.js standalone est la voie normale. Ne plus déployer
`dist/` ni un `try_files` SPA : Nginx doit `proxy_pass` vers le process Node
(port 3000). Vérifier carte, `/a-propos`, `/mentions-legales`, préfixe de locale
(`/en`, …) et metadata via les `curl` ci-dessus.
