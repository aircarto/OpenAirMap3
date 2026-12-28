export interface CustomTimeRange {
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  startTime?: string; // HH:mm (local), défaut "00:00"
  endTime?: string; // HH:mm (local), défaut "23:59"
}

export interface TimeRange {
  type: 'preset' | 'custom';
  preset?: '3h' | '24h' | '7d' | '30d' | '90d' | '365d';
  custom?: CustomTimeRange;
}

/** Convertit une plage personnalisée (date+heure locale) en ISO UTC pour les APIs. */
export const getCustomRangeISO = (
  custom: CustomTimeRange
): { startDate: string; endDate: string } => {
  const start = new Date(
    `${custom.startDate}T${custom.startTime ?? '00:00'}:00`
  );
  const end = new Date(`${custom.endDate}T${custom.endTime ?? '23:59'}:59.999`);

  return {
    startDate: start.toISOString(),
    endDate: end.toISOString(),
  };
};

/**
 * Plage du mode historique (ISO UTC) exprimée en plage personnalisée locale.
 *
 * La fin de la fenêtre historique tombe sur xx:59:59.999 : à la minute près,
 * `getCustomRangeISO` redonne exactement les mêmes bornes, si bien qu'un
 * panneau qui ne charge que par `TimeRange` (la comparaison) couvre la même
 * fenêtre que ceux qui reçoivent les ISO directement.
 */
export const isoRangeToCustomTimeRange = (
  startIso: string,
  endIso: string
): TimeRange => {
  const pad = (n: number) => String(n).padStart(2, '0');
  const localDate = (d: Date) =>
    `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const localTime = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  const start = new Date(startIso);
  const end = new Date(endIso);

  return {
    type: 'custom',
    custom: {
      startDate: localDate(start),
      startTime: localTime(start),
      endDate: localDate(end),
      endTime: localTime(end),
    },
  };
};

const PRESET_HOURS: Record<NonNullable<TimeRange["preset"]>, number> = {
  "3h": 3,
  "24h": 24,
  "7d": 7 * 24,
  "30d": 30 * 24,
  "90d": 90 * 24,
  "365d": 365 * 24,
};

/**
 * Convertit une `TimeRange` — preset ou plage personnalisée — en couple de
 * dates ISO exploitable par une API.
 *
 * Extraite de `MobileAirSelectionPanel`, où elle vivait en fonction locale : le
 * type appartient à ce module, la conversion aussi. Le repli sur `7d` reproduit
 * le `default` de l'original, atteignable si `type` vaut `"preset"` sans
 * `preset` — le type l'autorise.
 */
export const resolveTimeRange = (
  timeRange: TimeRange
): { startDate: string; endDate: string } => {
  if (timeRange.type === 'custom' && timeRange.custom) {
    return getCustomRangeISO(timeRange.custom);
  }

  const now = new Date();
  const hours = PRESET_HOURS[timeRange.preset ?? '7d'];

  return {
    startDate: new Date(now.getTime() - hours * 60 * 60 * 1000).toISOString(),
    endDate: now.toISOString(),
  };
};

/**
 * Parse une date du mode historique pour l'axe X du graphique.
 * Aligné sur AtmoMicroService.formatDateForHistoricalMode :
 * - YYYY-MM-DD → minuit local (début) ou minuit local du jour suivant (fin)
 * - ISO avec heure → conservé tel quel
 */
export const parseHistoricalAxisDate = (
  dateString: string,
  isEndDate = false
): number => {
  const hasTimeComponent = /T\d{2}:\d{2}/.test(dateString);

  if (!hasTimeComponent) {
    const [year, month, day] = dateString.split('-').map(Number);
    if (Number.isNaN(year) || Number.isNaN(month) || Number.isNaN(day)) {
      return Number.NaN;
    }
    if (isEndDate) {
      return new Date(year, month - 1, day + 1, 0, 0, 0, 0).getTime();
    }
    return new Date(year, month - 1, day, 0, 0, 0, 0).getTime();
  }

  return new Date(dateString).getTime();
};

const getTimeStepPaddingMs = (timeStep?: string): number => {
  switch (timeStep) {
    case 'quartHeure':
      return (15 * 60 * 1000) / 2;
    case 'heure':
      return (60 * 60 * 1000) / 2;
    case 'jour':
      return (24 * 60 * 60 * 1000) / 2;
    default:
      return 30 * 1000;
  }
};

/** Bornes de l'axe X pour le mode historique, avec marge pour éviter le rognage aux bords. */
export const getHistoricalAxisRange = (
  minStr: string,
  maxStr: string,
  timeStep?: string,
  dataPoints?: Array<{ timestampValue?: number }>
): { min: number; max: number } | null => {
  let min = parseHistoricalAxisDate(minStr, false);
  let max = parseHistoricalAxisDate(maxStr, true);

  if (Number.isNaN(min) || Number.isNaN(max)) {
    return null;
  }

  if (dataPoints?.length) {
    for (const point of dataPoints) {
      const ts = point.timestampValue;
      if (ts !== undefined && !Number.isNaN(ts)) {
        min = Math.min(min, ts);
        max = Math.max(max, ts);
      }
    }
  }

  const padding = getTimeStepPaddingMs(timeStep);
  return { min: min - padding, max: max + padding };
};

/** Limite maximale en jours selon le pas de temps (historique). */
export const getMaxHistoryDays = (timeStep?: string): number | null => {
  if (!timeStep) return null;

  switch (timeStep) {
    case 'instantane':
      return 60;
    case 'quartHeure':
      return 180;
    case 'heure':
    case 'jour':
      return null;
    default:
      return null;
  }
};

const DAY_MS = 24 * 60 * 60 * 1000;

/** Durée de chaque préréglage, en jours (3 h = 0,125 jour). */
export const PRESET_DAYS: Record<NonNullable<TimeRange['preset']>, number> = {
  '3h': PRESET_HOURS['3h'] / 24,
  '24h': PRESET_HOURS['24h'] / 24,
  '7d': PRESET_HOURS['7d'] / 24,
  '30d': PRESET_HOURS['30d'] / 24,
  '90d': PRESET_HOURS['90d'] / 24,
  '365d': PRESET_HOURS['365d'] / 24,
};

/**
 * Les 30 jours qui finissent le jour (local) de la dernière mesure, pour un
 * capteur muet depuis plus longtemps que la période affichée.
 */
export const getLastMeasuresTimeRange = (lastMeasure: Date): TimeRange => {
  const start = new Date(lastMeasure);
  start.setDate(start.getDate() - 30);
  const { custom } = isoRangeToCustomTimeRange(
    start.toISOString(),
    lastMeasure.toISOString()
  );
  return {
    type: 'custom',
    custom: { startDate: custom!.startDate, endDate: custom!.endDate },
  };
};

/**
 * Nombre de jours entre deux dates `YYYY-MM-DD`.
 *
 * `new Date("YYYY-MM-DD")` lit la date à minuit UTC : l'écart est un multiple
 * exact de 24 h, sans effet des changements d'heure.
 */
const getCustomRangeDays = (startDate: string, endDate: string): number =>
  Math.ceil(
    (new Date(endDate).getTime() - new Date(startDate).getTime()) / DAY_MS
  );

/**
 * Durée d'une période en jours, ou `null` si la période n'est pas définie
 * (préréglage absent, plage personnalisée absente).
 */
export const getTimeRangeDays = (timeRange: TimeRange): number | null => {
  if (timeRange.type === 'preset' && timeRange.preset) {
    return PRESET_DAYS[timeRange.preset];
  }
  if (timeRange.type === 'custom' && timeRange.custom) {
    return getCustomRangeDays(
      timeRange.custom.startDate,
      timeRange.custom.endDate
    );
  }
  return null;
};

/**
 * Le pas de temps est-il utilisable sur cette période ? Un pas sans limite
 * (`getMaxHistoryDays` nul) et une période non définie le sont toujours.
 */
export const isTimeStepValidForRange = (
  timeStep: string,
  timeRange: TimeRange
): boolean => {
  const maxDays = getMaxHistoryDays(timeStep);
  if (!maxDays) return true;

  const days = getTimeRangeDays(timeRange);
  if (days === null) return true;

  return days <= maxDays;
};

/**
 * Raccourcit la période si elle dépasse la limite du pas de temps.
 *
 * Un préréglage trop long devient une plage personnalisée qui finit
 * aujourd'hui. Une plage personnalisée trop longue garde sa date de fin et
 * avance sa date de début. Dans les deux cas, les heures repartent des
 * valeurs par défaut (00:00 et 23:59).
 */
export const adjustTimeRangeForTimeStep = (
  timeRange: TimeRange,
  timeStep: string,
  now: Date = new Date()
): { adjustedRange: TimeRange; wasAdjusted: boolean } => {
  const maxDays = getMaxHistoryDays(timeStep);
  if (!maxDays) return { adjustedRange: timeRange, wasAdjusted: false };

  if (timeRange.type === 'preset' && timeRange.preset) {
    if (PRESET_DAYS[timeRange.preset] <= maxDays) {
      return { adjustedRange: timeRange, wasAdjusted: false };
    }
    const maxStartDate = new Date(now.getTime() - maxDays * DAY_MS);
    return {
      adjustedRange: {
        type: 'custom',
        custom: {
          startDate: maxStartDate.toISOString().split('T')[0],
          endDate: now.toISOString().split('T')[0],
        },
      },
      wasAdjusted: true,
    };
  }

  if (timeRange.type === 'custom' && timeRange.custom) {
    const { startDate, endDate } = timeRange.custom;
    if (getCustomRangeDays(startDate, endDate) <= maxDays) {
      return { adjustedRange: timeRange, wasAdjusted: false };
    }
    const maxStartDate = new Date(
      new Date(endDate).getTime() - maxDays * DAY_MS
    );
    return {
      adjustedRange: {
        type: 'custom',
        custom: {
          startDate: maxStartDate.toISOString().split('T')[0],
          endDate,
        },
      },
      wasAdjusted: true,
    };
  }

  return { adjustedRange: timeRange, wasAdjusted: false };
};

/** Période et pas de temps d'un graphique, et ce qu'une résolution a dû adapter. */
export interface TimeControlsResolution {
  timeRange: TimeRange;
  timeStep: string;
  /** Réglage modifié pour rester compatible avec le choix de l'utilisateur. */
  adapted: 'timeStep' | 'timeRange' | null;
}

/**
 * L'utilisateur choisit une période : elle est respectée. Si le pas de temps
 * en cours ne la couvre pas, on passe au pas le plus proche qui la couvre,
 * en allant vers les pas plus grossiers. S'il n'en existe aucun (source qui
 * ne fournit que des mesures brutes, par exemple), la période est raccourcie.
 *
 * `orderedSteps` : pas disponibles, du plus fin au plus grossier.
 */
export const resolveTimeRangeChoice = (
  timeRange: TimeRange,
  currentTimeStep: string,
  orderedSteps: readonly string[]
): TimeControlsResolution => {
  if (isTimeStepValidForRange(currentTimeStep, timeRange)) {
    return { timeRange, timeStep: currentTimeStep, adapted: null };
  }

  const currentIndex = orderedSteps.indexOf(currentTimeStep);
  const fallback = orderedSteps
    .slice(currentIndex + 1)
    .find((step) => isTimeStepValidForRange(step, timeRange));
  if (fallback) {
    return { timeRange, timeStep: fallback, adapted: 'timeStep' };
  }

  const { adjustedRange } = adjustTimeRangeForTimeStep(timeRange, currentTimeStep);
  return { timeRange: adjustedRange, timeStep: currentTimeStep, adapted: 'timeRange' };
};

/**
 * L'utilisateur choisit un pas de temps : il est respecté, et la période est
 * raccourcie si elle dépasse la limite de ce pas.
 */
export const resolveTimeStepChoice = (
  timeRange: TimeRange,
  timeStep: string
): TimeControlsResolution => {
  const { adjustedRange, wasAdjusted } = adjustTimeRangeForTimeStep(
    timeRange,
    timeStep
  );
  return {
    timeRange: adjustedRange,
    timeStep,
    adapted: wasAdjusted ? 'timeRange' : null,
  };
};

/**
 * Période d'un graphique écrite en clair, à l'heure locale :
 * « 11 – 18 déc. 2026 », ou avec les heures quand elle tient en deux jours
 * (« 18 déc. 2026, 09:00 – 12:00 »).
 */
export const formatTimeRangeSummary = (
  timeRange: TimeRange,
  locale: string,
  now: Date = new Date()
): string => {
  let start: Date;
  let end: Date;
  if (timeRange.type === 'custom' && timeRange.custom) {
    const iso = getCustomRangeISO(timeRange.custom);
    start = new Date(iso.startDate);
    end = new Date(iso.endDate);
  } else {
    const hours = PRESET_HOURS[timeRange.preset ?? '7d'];
    end = now;
    start = new Date(now.getTime() - hours * 60 * 60 * 1000);
  }

  return formatDateRangeSummary(start, end, locale);
};

/**
 * Intervalle de dates écrit en clair, dans la langue de l'interface. Les
 * heures ne figurent que sur deux jours au plus : au-delà, elles encombrent
 * sans rien apprendre.
 */
export const formatDateRangeSummary = (
  start: Date,
  end: Date,
  locale: string
): string => {
  const withTime = end.getTime() - start.getTime() <= 2 * 24 * 60 * 60 * 1000;
  const format = new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    ...(withTime ? { hour: '2-digit', minute: '2-digit' } : {}),
  });
  return format.formatRange(start, end);
};
