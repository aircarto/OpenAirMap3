import { defineConfig } from 'vitest/config';
import path from 'path';
import { fileURLToPath } from 'url';

const root = path.dirname(fileURLToPath(import.meta.url));

// Les créneaux de la TimeBar sont en heure de Paris, les API datent en UTC :
// les tests journaliers n'ont de sens que dans ce fuseau, quel que soit celui
// de la machine (CI comprise). Les workers héritent de cette variable.
process.env.TZ = 'Europe/Paris';

export default defineConfig({
  test: {
    globals: true,
    // jsdom coûte près d'une seconde par fichier : seuls les tests qui touchent
    // au DOM le demandent, par `// @vitest-environment jsdom` en première ligne.
    environment: 'node',
    // Chaque fichier reste isolé, mais jsdom n'est plus rechargé à chaque fois.
    pool: 'vmThreads',
    setupFiles: './src/tests/setupTests.ts',
    include: ['src/**/*.{test,spec}.{ts,tsx}'],
    restoreMocks: true,
    clearMocks: true,
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,tsx}'],
      exclude: [
        'node_modules',
        'src/tests',
        '**/*.d.ts',
        '**/*.config.{js,ts}',
      ],
    },
  },
  resolve: {
    alias: {
      '@': path.join(root, 'src'),
    },
  },
});
