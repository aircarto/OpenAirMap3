#!/usr/bin/env bash
#
# Démarre l'application construite (dossier standalone de Next.js), vérifie
# qu'elle sert ses pages principales, puis l'arrête.
#
#   scripts/verifier-standalone.sh [dossier] [port]
#
# dossier : .next/standalone par défaut, après `npm run build`.
# port    : 3099 par défaut ; il doit être libre.
#
# Lancé par la CI après le build, et par le workflow de livraison sur le
# dossier qui part en archive. Un build réussi peut encore donner un serveur
# qui ne démarre pas, ou qui répond en erreur.

set -euo pipefail

DOSSIER=${1:-.next/standalone}
PORT=${2:-3099}
ATTENTE=30 # secondes laissées au serveur pour démarrer

# Mêmes pages que deploy/openairmap-install, qui les reteste sur la VM.
PAGES=(/ /en /a-propos /en/about /mentions-legales /campagnes /robots.txt /sitemap.xml)

echec() {
  echo "ÉCHEC : $*"
  if [ -s "${JOURNAL:-}" ]; then
    echo "--- dernières lignes du serveur ---"
    tail -n 40 "$JOURNAL"
  fi
  exit 1
}

code_http() {
  curl -s -o /dev/null -w '%{http_code}' --max-time 10 "http://localhost:$PORT$1" || true
}

[ -f "$DOSSIER/server.js" ] || echec "$DOSSIER/server.js absent : lancer npm run build"
[ -d "$DOSSIER/.next/static" ] ||
  echec "$DOSSIER/.next/static absent : lancer scripts/prepare-standalone.mjs"
BUILD=$(cat "$DOSSIER/.next/BUILD_ID")
[ "$(code_http /)" = 000 ] || echec "le port $PORT est déjà pris"

JOURNAL=$(mktemp)
# HOSTNAME=localhost, jamais 127.0.0.1 : les pages françaises répondraient par
# une redirection. Il faut le donner : Docker le fixe dans les conteneurs de CI.
# exec : $! est alors le PID de node lui-même, que l'on pourra arrêter.
(cd "$DOSSIER" && exec env PORT="$PORT" HOSTNAME=localhost NODE_ENV=production \
  node server.js) >"$JOURNAL" 2>&1 &
PID=$!

arreter() {
  kill "$PID" 2>/dev/null || true
  wait "$PID" 2>/dev/null || true
  rm -f "$JOURNAL"
}
trap arreter EXIT

for ((essai = 0; essai < ATTENTE; essai++)); do
  [ "$(code_http /)" = 200 ] && break
  kill -0 "$PID" 2>/dev/null || echec "le serveur s'est arrêté au démarrage"
  sleep 1
done
[ "$(code_http /)" = 200 ] || echec "/ ne répond pas 200 après ${ATTENTE} s"

for page in "${PAGES[@]}"; do
  code=$(code_http "$page")
  [ "$code" = 200 ] || echec "$page répond $code au lieu de 200"
  echo "  $page : 200"
done

# Le serveur sert bien ce build, et pas un autre resté sur le port.
html=$(curl -s --max-time 10 "http://localhost:$PORT/")
[[ $html == *"$BUILD"* ]] || echec "le BUILD_ID servi n'est pas $BUILD"

echo "Démarrage vérifié : ${#PAGES[@]} pages en 200, BUILD_ID $BUILD"
