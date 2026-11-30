import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';
import { readFileSync } from 'node:fs';

const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts');

/** Cible du proxy same-origin `/microspot` (Bearer Keycloak fiable depuis localhost). */
const microspotProxyTarget = (
  process.env.MICROSPOT_PROXY_TARGET ||
  'http://172.16.13.183:3032/microspot'
).replace(/\/+$/, '');

/** Version de l'app (mise à jour par `npm run release`), affichée dans l'UI. */
const appVersion = (
  JSON.parse(readFileSync('./package.json', 'utf8')) as { version: string }
).version;

const nextConfig: NextConfig = {
  output: 'standalone',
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
  transpilePackages: ['geoportal-extensions-leaflet'],
  // Proxies same-origin vers les APIs qui bloquent le CORS navigateur
  // (et pour microspot : conserver le header Authorization depuis localhost).
  async rewrites() {
    return {
      beforeFiles: [
        {
          source: '/aircarto/:path*',
          destination: 'https://api.aircarto.fr/:path*',
        },
        {
          source: '/feuxdeforet/:path*',
          destination: 'https://feuxdeforet.fr/:path*',
        },
        {
          source: '/microspot/:path*',
          destination: `${microspotProxyTarget}/:path*`,
        },
      ],
    };
  },
};

export default withNextIntl(nextConfig);
