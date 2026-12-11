import { describe, expect, it, vi } from 'vitest';
import { DOMAIN_CONFIG } from '../../config/domainConfig';
import { getLegalContent } from '../legal';

const text = (locale: string, key: string) =>
  JSON.stringify(
    getLegalContent(locale, {
      domainConfig: DOMAIN_CONFIG[key],
      operator: 'aircarto',
    })
  );

describe('getLegalContent, instance AirCarto', () => {
  it.each(['fr', 'en'])('lit les données de la config de domaine (%s)', (locale) => {
    const content = text(locale, 'openairmap.fr');
    expect(content).toContain('90388552300022');
    expect(content).toContain('Paul Vuarambon');
    expect(content).toContain('39 rue Auguste Blanqui');
  });

  it.each(['fr', 'en'])("n'affiche ni identité ni ligne vide sur le domaine par défaut (%s)", (locale) => {
    const content = text(locale, 'default');
    expect(content).not.toContain('90388552300022');
    expect(content).not.toContain('undefined');
    expect(content).not.toContain('""');
  });
});

describe('getLegalContent, instance AtmoSud', () => {
  const atmosud = (locale: string) =>
    getLegalContent(locale, {
      domainConfig: DOMAIN_CONFIG.atmosud,
      operator: 'atmosud',
    });
  const headings = (locale: string) => atmosud(locale).blocks.map((b) => b.heading);

  it('mentionne Matomo seulement quand la mesure d’audience envoie réellement', () => {
    vi.stubEnv('NEXT_PUBLIC_MATOMO_ENABLED', 'true');
    vi.stubEnv('NEXT_PUBLIC_MATOMO_SEND', 'false');
    expect(headings('fr')).not.toContain('Mesure d’audience');

    vi.stubEnv('NEXT_PUBLIC_MATOMO_SEND', 'true');
    expect(headings('fr')).toContain('Mesure d’audience');
    expect(headings('en')).toContain('Audience measurement');
    vi.unstubAllEnvs();
  });

  it('liste les cookies techniques, et la version anglaise est en anglais', () => {
    expect(JSON.stringify(atmosud('fr'))).toContain('NEXT_LOCALE');
    const en = atmosud('en');
    expect(en.blocks.map((b) => b.heading)).toContain('Cookies and local storage');
    expect(JSON.stringify(en)).not.toMatch(/Contactez AtmoSud|projet open source/);
  });

  it('affiche la fonction de chaque responsable, traduite en anglais', () => {
    vi.stubEnv('NEXT_PUBLIC_MATOMO_SEND', 'true');
    const fr = JSON.stringify(atmosud('fr'));
    expect(fr).toContain('Pierre-Charles MARIA, Président');
    expect(fr).toContain('Dominique ROBIN, Directeur général');

    const en = JSON.stringify(atmosud('en'));
    expect(en).toContain('Pierre-Charles MARIA, President');
    expect(en).toContain('Dominique ROBIN, Managing Director');
    expect(en).not.toMatch(
      /Adresse :|TVA :|Représentant légal|Directeur général|Président|Politique de confidentialité|Association loi 1901|Cloud XPR de Free Pro/
    );
    vi.unstubAllEnvs();
  });
});
