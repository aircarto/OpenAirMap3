# =====================================================
# Gabarit de configuration : copier vers .env
#
# Une copie telle quelle démarre avec les valeurs par défaut. Tout est commenté,
# sauf NEXT_PUBLIC_MICROSPOT_API_URL, nécessaire en dev. Décommenter uniquement
# les variables à changer. La valeur indiquée est la valeur par défaut ;
# « ex. » signale un exemple, sans valeur par défaut.
#
# Booléens : true/1/on/yes/enabled ou false/0/off/no/disabled.
# Les NEXT_PUBLIC_* sont injectées au build et visibles dans le navigateur :
# ne jamais y mettre de secret.
# =====================================================


# =====================================================
# Configuration generale de l'application
# =====================================================

# Active le mode maintenance
# NEXT_PUBLIC_MAINTENANCE_MODE=false

# Force une configuration de domaine, quel que soit le hostname
# (ex. atmosud, default, openairmap.fr)
# NEXT_PUBLIC_FORCE_DOMAIN_CONFIG=atmosud

# noindex + sitemap vide + Disallow (preprod). Variable serveur (pas NEXT_PUBLIC_).
# NOINDEX=false


# =====================================================
# Couches et affichage carte
# =====================================================

# Active la couche feux de foret (marqueurs feuxdeforet.fr)
# NEXT_PUBLIC_ENABLE_WILDFIRE_LAYER=false

# Fonctionnalités optionnelles : désactivées si la variable est absente.
# Bateaux (AIS) ; nécessite aussi NEXT_PUBLIC_BOAT_API_URL
# En prod, URL absolue (https://api.aircarto.fr/...) : le proxy /aircarto n'existe qu'en dev.
# NEXT_PUBLIC_ENABLE_BOAT_LAYER=false
# NEXT_PUBLIC_BOAT_API_URL=
# Avions (ADS-B) ; nécessite aussi NEXT_PUBLIC_PLANE_API_URL (même remarque)
# NEXT_PUBLIC_ENABLE_PLANE_LAYER=false
# NEXT_PUBLIC_PLANE_API_URL=
# Zones : aéroports, ports, sites Seveso
# NEXT_PUBLIC_ENABLE_ZONES_LAYER=false
# Pas de temps à l'ouverture : heure, ou "instantane" pour le Scan
# NEXT_PUBLIC_DEFAULT_TIME_STEP=heure

# Affiche les traces NebuleAir en ligne continue
# NEXT_PUBLIC_SOLID_LINE_NEBULEAIR=false

# Utilise un marqueur specifique pour NebuleAir
# NEXT_PUBLIC_MARKER_NEBULEAIR=true

# Zoom minimum pour afficher les tooltips des marqueurs (ex. 11)
# false (ou vide) : tooltips a tous les zooms
# NEXT_PUBLIC_TOOLTIP_MIN_ZOOM=false


# =====================================================
# Publicite / promotion
# =====================================================

# Active l'encart promotionnel capteurs sur la carte
# NEXT_PUBLIC_USE_ADVERTISING=false

# URL du bouton CTA "Acheter un capteur" (nouvel onglet)
# NEXT_PUBLIC_SENSOR_SHOP_URL=


# =====================================================
# Analytics Matomo
# =====================================================

# NEXT_PUBLIC_MATOMO_ENABLED=false
# NEXT_PUBLIC_MATOMO_DEBUG=false
# NEXT_PUBLIC_MATOMO_SEND=false
# NEXT_PUBLIC_MATOMO_STRIP_QUERY_PARAMS=true
# NEXT_PUBLIC_MATOMO_URL=
# NEXT_PUBLIC_MATOMO_SITE_ID=


# =====================================================
# Sources de donnees
# =====================================================

# AtmoMicro via l'API microspot (true) ou l'ancienne API AtmoSud (false)
# NEXT_PUBLIC_USE_MICROSPOT_API=true

# URL de base de l'API microspot (sans slash final) : appel direct, en dev comme
# en prod. En prod c'est déjà la valeur par défaut ; en dev, sans cette ligne,
# l'app appelle le proxy /microspot ci-dessous, absent par défaut.
NEXT_PUBLIC_MICROSPOT_API_URL=https://api-export-prod.uspot.probesys.net/microspot

# Proxy Next same-origin (dev avec Keycloak et une API locale, voir
# docs/KEYCLOAK_AUTH.md) : mettre NEXT_PUBLIC_MICROSPOT_API_URL=/microspot et la
# cible ici, en URL absolue, ex. http://<hote-api>:3032/microspot
# Lue au build, serveur only. Sans elle, la route /microspot n'existe pas.
# MICROSPOT_PROXY_TARGET=

# Masque les microcapteurs AtmoMicro co-localises sur une station de reference (QAQC)
# NEXT_PUBLIC_HIDE_ATMOMICRO_STATION_QAQC=true


# =====================================================
# Auth Keycloak (opt-in) — login optionnel
# =====================================================
# Active le bouton « Se connecter » et l'envoi du Bearer vers microspot.
# Requis aussi : URL + realm + client_id. Client public + PKCE.
# Côté API : ajouter le client_id dans KEYCLOAK_ACCEPTED_AZP (CSV).
# Redirect URI Keycloak : {origine_OAM}/auth/callback
# Voir docs/KEYCLOAK_AUTH.md

# NEXT_PUBLIC_KEYCLOAK_ENABLED=false
# NEXT_PUBLIC_KEYCLOAK_URL=
# NEXT_PUBLIC_KEYCLOAK_REALM=
# NEXT_PUBLIC_KEYCLOAK_CLIENT_ID=
# Origine OIDC forcée (redirect_uri), ex. http://localhost:3000
# Par défaut : l'origine de la page
# NEXT_PUBLIC_AUTH_ORIGIN=


# =====================================================
# Debug / diagnostics
# =====================================================

# NEXT_PUBLIC_HISTORICAL_MODE_LOGS=false

# =====================================================
# Quoi de neuf
# =====================================================

# Préprod : true pour relire les nouveautés pas encore publiées
# NEXT_PUBLIC_WHATS_NEW_SHOW_UNRELEASED=false
