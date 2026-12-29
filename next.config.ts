import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';
import { readFileSync } from 'node:fs';

const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts');

/**
 * Cible du proxy same-origin `/microspot` (Bearer Keycloak fiable depuis localhost).
 * Sans `MICROSPOT_PROXY_TARGET` au build, le proxy n'existe pas : en prod, le
 * navigateur appelle l'API microspot en direct (voir `getMicrospotApiBaseUrl`).
 * Aucun repli sur une adresse du réseau interne : le site public ne doit pas
 * relayer vers le LAN.
 */
const microspotProxyTarget = process.env.MICROSPOT_PROXY_TARGET?.trim().replace(
  /\/+$/,
  '',
);

/** `next dev` → development ; `next build` → production. */
const isDevBuild = process.env.NODE_ENV !== 'production';

/** Version de l'app (mise à jour par `npm run release`), affichée dans l'UI. */
const appVersion = (
  JSON.parse(readFileSync('./package.json', 'utf8')) as { version: string }
).version;

const nextConfig: NextConfig = {
  output: 'standalone',
  // Pas d'optimisation d'images à la volée (next/image n'est pas utilisé), donc
  // pas besoin de sharp en production. TypeScript ne sert qu'au build. À eux
  // deux, ils pesaient la moitié de l'archive livrée.
  images: { unoptimized: true },
  outputFileTracingExcludes: {
    '*': [
      'node_modules/typescript/**',
      'node_modules/@img/**',
      'node_modules/sharp/**',
    ],
  },
  env: {
    NEXT_PUBLIC_APP_VERSION: appVersion,
  },
  reactStrictMode: true,
  // Le dépôt historiquement typecheck via scripts/typecheck.sh (erreurs connues).
  // Next ne doit pas bloquer le build sur ces dettes.
  typescript: {
    ignoreBuildErrors: true,
  },
  eslint: {
    ignoreDuringBuilds: true,
  },
  // Proxies same-origin vers les APIs qui bloquent le CORS navigateur.
  async rewrites() {
    return {
      beforeFiles: [
        // feuxdeforet.fr refuse les appels navigateur : proxy utilisé aussi en prod.
        {
          source: '/feuxdeforet/:path*',
          destination: 'https://feuxdeforet.fr/:path*',
        },
        // api.aircarto.fr n'autorise en CORS que les origines déclarées (pas
        // localhost) : proxy de dev seulement. En prod, les services appellent
        // https://api.aircarto.fr en direct (`isDevRuntime`) ; un relais public
        // contournerait sa liste d'origines autorisées.
        ...(isDevBuild
          ? [
              {
                source: '/aircarto/:path*',
                destination: 'https://api.aircarto.fr/:path*',
              },
            ]
          : []),
        // Microspot : conserve le header Authorization depuis localhost (dev Keycloak).
        ...(microspotProxyTarget
          ? [
              {
                source: '/microspot/:path*',
                destination: `${microspotProxyTarget}/:path*`,
              },
            ]
          : []),
      ],
    };
  },
};

export default withNextIntl(nextConfig);
