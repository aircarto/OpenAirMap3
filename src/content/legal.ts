import type { DomainConfig, LegalRole } from '../config/domainConfig';
import { env, parseBooleanEnv } from '../lib/env';
import type { AboutOperator } from './about';

type LegalContext = {
  domainConfig: DomainConfig;
  operator: AboutOperator;
};

type LegalBlock = {
  heading: string;
  lines: string[];
  link?: { href: string; label: string };
};

export type LegalContent = {
  title: string;
  intro: string;
  blocks: LegalBlock[];
};

/** Matomo n'envoie rien tant que `SEND` est faux (mode debug local). */
const isAudienceMeasured = (): boolean =>
  parseBooleanEnv(env.matomoEnabled, false) &&
  parseBooleanEnv(env.matomoSend, false);

const LEGAL_ROLE_LABELS: Record<'fr' | 'en', Record<LegalRole, string>> = {
  fr: { president: 'Président', generalDirector: 'Directeur général' },
  en: { president: 'President', generalDirector: 'Managing Director' },
};

/** « Nom, fonction » dans la langue de la page ; le nom seul sans fonction. */
const withRole = (
  name: string,
  role: LegalRole | undefined,
  lang: 'fr' | 'en'
): string => (role ? `${name}, ${LEGAL_ROLE_LABELS[lang][role]}` : name);

const AUDIENCE_HEADING_FR = 'Mesure d’audience';
const STORAGE_HEADING_FR = 'Cookies et stockage local';

/** Constat du code : `disableCookies` et `setDoNotTrack` (analyticsService). */
const audienceBlock = (lang: 'fr' | 'en'): LegalBlock | null => {
  if (!isAudienceMeasured()) return null;
  return lang === 'fr'
    ? {
        heading: AUDIENCE_HEADING_FR,
        lines: [
          'Ce site mesure sa fréquentation avec l’outil Matomo, configuré sans cookie de mesure d’audience. Le réglage « Ne pas me suivre » (Do Not Track) de votre navigateur est respecté : aucune visite n’est alors comptée.',
        ],
      }
    : {
        heading: 'Audience measurement',
        lines: [
          'This site measures its traffic with Matomo, configured without audience-measurement cookies. Your browser’s “Do Not Track” setting is honoured: no visit is counted in that case.',
        ],
      };
};

const storageBlock = (lang: 'fr' | 'en'): LegalBlock =>
  lang === 'fr'
    ? {
        heading: STORAGE_HEADING_FR,
        lines: [
          'Deux cookies techniques, nécessaires au fonctionnement du site, sont déposés : la langue d’affichage (NEXT_LOCALE) et le domaine consulté (oam-host).',
          'Vos préférences d’affichage (tutoriels vus, nouveautés lues, langue) sont conservées dans le stockage local de votre navigateur et ne sont pas transmises.',
        ],
      }
    : {
        heading: 'Cookies and local storage',
        lines: [
          'Two technical cookies, required for the site to work, are set: the display language (NEXT_LOCALE) and the domain visited (oam-host).',
          'Your display preferences (tutorials seen, news read, language) are kept in your browser’s local storage and are not transmitted.',
        ],
      };

const atmosudFr = (cfg: DomainConfig): LegalContent => {
  const legal = cfg.legal;
  const host = legal?.hostingProvider;
  return {
    title: 'Mentions légales',
    intro: `Informations légales relatives à l’instance ${cfg.title} opérée par AtmoSud.`,
    blocks: [
      {
        heading: 'Éditeur',
        lines: [
          `Association AtmoSud — ${legal?.legalForm ?? 'Association loi 1901'}`,
          `SIRET : ${legal?.siret ?? '—'}`,
          legal?.vatNumber ? `TVA : ${legal.vatNumber}` : '',
          `Adresse : ${legal?.address ?? '—'}`,
          `Représentant légal : ${
            legal
              ? withRole(legal.legalRepresentative, legal.legalRepresentativeRole, 'fr')
              : '—'
          }`,
          `Contact : ${cfg.links.contact}`,
        ].filter(Boolean),
      },
      {
        heading: 'Directeur de la publication',
        lines: [
          legal
            ? withRole(legal.publicationDirector, legal.publicationDirectorRole, 'fr')
            : cfg.organization,
        ],
      },
      {
        heading: 'Hébergement',
        lines: [
          legal?.hosting ?? 'AtmoSud',
          host
            ? `${host.name} — ${host.legalForm}, RCS ${host.rcs}, SIRET ${host.siret}, capital ${host.shareCapital}`
            : '',
          host ? `Adresse : ${host.address}` : '',
          host ? `Contact : ${host.email} — ${host.phone}` : '',
        ].filter(Boolean),
        link: host
          ? { href: host.website, label: host.website }
          : undefined,
      },
      {
        heading: 'Délégué à la protection des données',
        lines: [
          legal?.dpo
            ? `Pour exercer vos droits RGPD : ${legal.dpo}`
            : 'Contactez AtmoSud pour toute demande relative aux données personnelles.',
        ],
        link: legal?.privacyPolicyUrl
          ? {
              href: legal.privacyPolicyUrl,
              label: 'Politique de confidentialité AtmoSud',
            }
          : undefined,
      },
      ...[audienceBlock('fr'), storageBlock('fr')].filter(
        (block): block is LegalBlock => block !== null
      ),
      {
        heading: 'Logiciel libre',
        lines: [
          'OpenAirMap est un projet open source. Le code source et les licences des composants sont décrits dans le dépôt du projet et dans la modale Informations de l’application.',
        ],
      },
    ],
  };
};

const withoutEmptyBlocks = (blocks: LegalBlock[]): LegalBlock[] =>
  blocks
    .map((b) => ({ ...b, lines: b.lines.filter(Boolean) }))
    .filter((b) => b.lines.length > 0);

// Le domaine par défaut laisse le bloc `legal` vide : seules les lignes renseignées s'affichent.
const aircartoFr = (cfg: DomainConfig): LegalContent => {
  const legal = cfg.legal;
  const host = legal?.hostingProvider;
  return {
    title: 'Mentions légales',
    intro: `Informations légales relatives à l’instance ${cfg.title} opérée par AirCarto. Le projet OpenAirMap est porté par AirCarto et AtmoSud ; l’exploitation de ce domaine relève d’AirCarto.`,
    blocks: withoutEmptyBlocks([
      {
        heading: 'Éditeur',
        lines: [
          legal?.legalName
            ? `${legal.legalName}, ${legal.legalForm} au capital de ${legal.shareCapital}`
            : 'AirCarto',
          legal?.siret
            ? `RCS ${legal.rcs} — SIRET ${legal.siret} — TVA ${legal.vatNumber}`
            : '',
          legal?.address ? `Siège social : ${legal.address}` : '',
          legal?.phone ? `Téléphone : ${legal.phone}` : '',
          legal?.email
            ? `E-mail : ${legal.email}`
            : `Contact : ${cfg.links.contact}`,
          `Site : ${cfg.links.website}`,
        ],
      },
      {
        heading: 'Directeur de la publication',
        lines: [
          legal?.publicationDirector
            ? `${legal.publicationDirector}, président d’AirCarto`
            : '',
        ],
      },
      {
        heading: 'Hébergement',
        lines: [
          host?.name
            ? `Site auto-hébergé par ${host.name}, ${host.address} — ${host.phone}`
            : '',
        ],
      },
      {
        heading: 'Projet',
        lines: [
          'OpenAirMap est un projet open source co-porté par AirCarto et AtmoSud. Les mentions légales détaillées d’AtmoSud s’appliquent uniquement aux instances hébergées sur les domaines .atmosud.org.',
        ],
      },
      {
        heading: 'Données personnelles',
        lines: [
          'L’application cartographique affiche des mesures environnementales. Pour toute demande relative aux données personnelles, contactez l’éditeur de cette instance.',
        ],
      },
    ]),
  };
};

const atmosudEn = (cfg: DomainConfig): LegalContent => {
  const legal = cfg.legal;
  const host = legal?.hostingProvider;
  return {
    title: 'Legal notice',
    intro: `Legal information for the ${cfg.title} instance operated by AtmoSud.`,
    blocks: [
      {
        heading: 'Publisher',
        lines: [
          'AtmoSud, a French non-profit association (loi 1901)',
          `SIRET: ${legal?.siret ?? '—'}`,
          legal?.vatNumber ? `VAT: ${legal.vatNumber}` : '',
          `Address: ${legal?.address ?? '—'}`,
          `Legal representative: ${
            legal
              ? withRole(legal.legalRepresentative, legal.legalRepresentativeRole, 'en')
              : '—'
          }`,
          `Contact: ${cfg.links.contact}`,
        ].filter(Boolean),
      },
      {
        heading: 'Publication director',
        lines: [
          legal
            ? withRole(legal.publicationDirector, legal.publicationDirectorRole, 'en')
            : cfg.organization,
        ],
      },
      {
        heading: 'Hosting',
        lines: [
          host ? `AtmoSud, on the ${host.name} XPR Cloud` : 'AtmoSud',
          host
            ? `${host.name} — ${host.legalForm}, RCS ${host.rcs}, SIRET ${host.siret}, share capital ${host.shareCapital}`
            : '',
          host ? `Address: ${host.address}` : '',
          host ? `Contact: ${host.email} — ${host.phone}` : '',
        ].filter(Boolean),
        link: host ? { href: host.website, label: host.website } : undefined,
      },
      {
        heading: 'Data protection officer',
        lines: [
          legal?.dpo
            ? `To exercise your GDPR rights: ${legal.dpo}`
            : 'Contact AtmoSud for any request regarding personal data.',
        ],
        link: legal?.privacyPolicyUrl
          ? { href: legal.privacyPolicyUrl, label: 'AtmoSud privacy policy' }
          : undefined,
      },
      ...[audienceBlock('en'), storageBlock('en')].filter(
        (block): block is LegalBlock => block !== null
      ),
      {
        heading: 'Open source',
        lines: [
          'OpenAirMap is an open-source project. The source code and component licences are described in the project repository and in the app’s Information window.',
        ],
      },
    ],
  };
};

const aircartoEn = (cfg: DomainConfig): LegalContent => {
  const legal = cfg.legal;
  const host = legal?.hostingProvider;
  return {
    title: 'Legal notice',
    intro: `Legal information for the ${cfg.title} instance operated by AirCarto. OpenAirMap is a joint AirCarto and AtmoSud project; this domain is operated by AirCarto.`,
    blocks: withoutEmptyBlocks([
      {
        heading: 'Publisher',
        lines: [
          legal?.legalName
            ? `${legal.legalName}, a French ${legal.legalForm} with share capital of ${legal.shareCapital}`
            : 'AirCarto',
          legal?.siret
            ? `RCS ${legal.rcs} — SIRET ${legal.siret} — VAT ${legal.vatNumber}`
            : '',
          legal?.address ? `Registered office: ${legal.address}` : '',
          legal?.phone ? `Phone: ${legal.phone}` : '',
          legal?.email
            ? `Email: ${legal.email}`
            : `Contact: ${cfg.links.contact}`,
          `Website: ${cfg.links.website}`,
        ],
      },
      {
        heading: 'Publication director',
        lines: [
          legal?.publicationDirector
            ? `${legal.publicationDirector}, President of AirCarto`
            : '',
        ],
      },
      {
        heading: 'Hosting',
        lines: [
          host?.name
            ? `Self-hosted by ${host.name}, ${host.address} — ${host.phone}`
            : '',
        ],
      },
      {
        heading: 'Project',
        lines: [
          'OpenAirMap is an open-source project by AirCarto and AtmoSud. Detailed AtmoSud legal notices apply only to instances on .atmosud.org domains.',
        ],
      },
      {
        heading: 'Personal data',
        lines: [
          'The map displays environmental measurements. For personal-data requests, contact the publisher of this instance.',
        ],
      },
    ]),
  };
};

export const getLegalContent = (
  locale: string,
  ctx: LegalContext
): LegalContent => {
  if (ctx.operator === 'atmosud') {
    return locale === 'fr'
      ? atmosudFr(ctx.domainConfig)
      : atmosudEn(ctx.domainConfig);
  }
  return locale === 'fr'
    ? aircartoFr(ctx.domainConfig)
    : aircartoEn(ctx.domainConfig);
};
