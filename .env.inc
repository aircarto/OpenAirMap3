# =====================================================
# Configuration generale de l'application
# =====================================================

# Active le mode maintenance (true/false)
NEXT_PUBLIC_MAINTENANCE_MODE=boolean

# Force une configuration de domaine (ex: atmosud, default, aircrowd.atmosud.org)
NEXT_PUBLIC_FORCE_DOMAIN_CONFIG=string

# noindex + sitemap vide + Disallow (preprod). Variable serveur (pas NEXT_PUBLIC_).
NOINDEX=boolean


# =====================================================
# Couches et affichage carte
# =====================================================

# Active la couche feux de foret (marqueurs feuxdeforet.fr)
NEXT_PUBLIC_ENABLE_WILDFIRE_LAYER=boolean

# Fonctionnalités optionnelles : désactivées si la variable est absente.
# Bateaux (AIS) ; nécessite aussi NEXT_PUBLIC_BOAT_API_URL
# En prod, URL absolue (https://api.aircarto.fr/...) : le proxy /aircarto n'existe qu'en dev.
NEXT_PUBLIC_ENABLE_BOAT_LAYER=boolean
NEXT_PUBLIC_BOAT_API_URL=url
# Avions (ADS-B) ; nécessite aussi NEXT_PUBLIC_PLANE_API_URL (même remarque)
NEXT_PUBLIC_ENABLE_PLANE_LAYER=boolean
NEXT_PUBLIC_PLANE_API_URL=url
# Zones : aéroports, ports, sites Seveso
NEXT_PUBLIC_ENABLE_ZONES_LAYER=boolean
# Commentaires sur les capteurs/bateaux/zones et signalements GPS
NEXT_PUBLIC_ENABLE_CONTEXT_COMMENTS=boolean
# Pas de temps à l'ouverture : "instantane" pour le Scan (défaut : heure)
NEXT_PUBLIC_DEFAULT_TIME_STEP=string

# Affiche les traces NebuleAir en ligne continue
NEXT_PUBLIC_SOLID_LINE_NEBULEAIR=boolean

# Utilise un marqueur specifique pour NebuleAir
NEXT_PUBLIC_MARKER_NEBULEAIR=boolean

# Zoom minimum pour afficher les tooltips des marqueurs (ex: 11)
# Mettre false (ou laisser vide) pour afficher les tooltips a tous les zooms
NEXT_PUBLIC_TOOLTIP_MIN_ZOOM=number|false


# =====================================================
# Publicite / promotion
# =====================================================

# Active l'encart promotionnel capteurs sur la carte
NEXT_PUBLIC_USE_ADVERTISING=boolean

# URL du bouton CTA "Acheter un capteur" (nouvel onglet)
NEXT_PUBLIC_SENSOR_SHOP_URL=url


# =====================================================
# Analytics Matomo
# =====================================================

NEXT_PUBLIC_MATOMO_ENABLED=boolean
NEXT_PUBLIC_MATOMO_DEBUG=boolean
NEXT_PUBLIC_MATOMO_SEND=boolean
NEXT_PUBLIC_MATOMO_STRIP_QUERY_PARAMS=boolean
NEXT_PUBLIC_MATOMO_URL=url
NEXT_PUBLIC_MATOMO_SITE_ID=string|number


# =====================================================
# Sources de donnees
# =====================================================

NEXT_PUBLIC_USE_MICROSPOT_API=boolean

# URL de base de l'API microspot (sans slash final).
# Dev recommandé : /microspot (proxy Next same-origin, Bearer OK)
# Cible du proxy (lue au build, serveur only) : MICROSPOT_PROXY_TARGET=http://<ip-lan>:3032/microspot
#   Sans MICROSPOT_PROXY_TARGET, la route /microspot n'existe pas.
# Prod : laisser les deux variables vides → appel direct à
#   https://api-export-prod.uspot.probesys.net/microspot (valeur par défaut).
NEXT_PUBLIC_MICROSPOT_API_URL=url
MICROSPOT_PROXY_TARGET=url

# Masque les microcapteurs AtmoMicro co-localises sur une station de reference (QAQC)
NEXT_PUBLIC_HIDE_ATMOMICRO_STATION_QAQC=boolean


# =====================================================
# Auth Keycloak (opt-in) — login optionnel
# =====================================================
# Active le bouton « Se connecter » et l'envoi du Bearer vers microspot.
# Requis aussi : URL + realm + client_id. Client public + PKCE.
# Côté API : ajouter le client_id dans KEYCLOAK_ACCEPTED_AZP (CSV).
# Redirect URI Keycloak : {origine_OAM}/auth/callback
# Voir docs/KEYCLOAK_AUTH.md

NEXT_PUBLIC_KEYCLOAK_ENABLED=boolean
NEXT_PUBLIC_KEYCLOAK_URL=url
NEXT_PUBLIC_KEYCLOAK_REALM=string
NEXT_PUBLIC_KEYCLOAK_CLIENT_ID=string
# Origine OIDC forcée (redirect_uri). Ex. http://localhost:3000
NEXT_PUBLIC_AUTH_ORIGIN=url


# =====================================================
# Debug / diagnostics
# =====================================================

NEXT_PUBLIC_HISTORICAL_MODE_LOGS=boolean

# =====================================================
# Quoi de neuf
# =====================================================

# Préprod : true pour relire les nouveautés pas encore publiées
NEXT_PUBLIC_WHATS_NEW_SHOW_UNRELEASED=boolean
