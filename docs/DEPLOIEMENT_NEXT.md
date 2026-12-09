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
# Manuel (équivalent au script npm)
HOSTNAME=0.0.0.0 PORT=3000 node .next/standalone/server.js

# Ou
npm run start

# Ou via systemd
sudo systemctl restart openairmap
```

Points importants de l’unité systemd ([`deploy/openairmap.service`](../deploy/openairmap.service)) :

- `WorkingDirectory` = racine du déploiement (là où se trouve `.next/standalone`) ;
- `EnvironmentFile` pointe vers le `.env` de la VM ;
- `HOSTNAME=0.0.0.0` — **ne jamais passer à `127.0.0.1`** : toutes les pages en français (locale par défaut, sans préfixe) renvoient alors un 307 vers `http://localhost:<port>/…`, ou un 500 si nginx envoie `X-Forwarded-Proto: https`. Next compare l’origine de la réécriture next-intl (`localhost`) à `protocole://<HOSTNAME>:<port>` et relaie la requête comme externe si elles diffèrent (vérifié le 2026-12-09, Next 15.5). Pour ne pas exposer le port 3000, le fermer au pare-feu ;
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
