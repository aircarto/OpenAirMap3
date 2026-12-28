import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { ChartTimeStepOption } from './ChartTimeControls';
import {
  getLastMeasuresTimeRange,
  getMaxHistoryDays,
  PRESET_DAYS,
  resolveTimeRange,
  resolveTimeRangeChoice,
  resolveTimeStepChoice,
  type TimeControlsResolution,
  type TimeRange,
} from '../../utils/historicalTimeRange';

/** Pas de temps des graphiques des panneaux, du plus fin au plus grossier. */
export const CHART_TIME_STEPS = [
  { key: 'instantane' },
  { key: 'quartHeure' },
  { key: 'heure' },
  { key: 'jour' },
] as const;

export type ChartTimeStepKey = (typeof CHART_TIME_STEPS)[number]['key'];

/** Période et pas de temps affichés par un graphique. */
export interface ChartTimeSelection {
  timeRange: TimeRange;
  timeStep: string;
}

/** Message affiché quand un réglage a été adapté, avec de quoi l'annuler. */
export interface ChartTimeNotice {
  message: string;
  onUndo: () => void;
  onDismiss: () => void;
}

/** Action proposée par un graphique vide (voir `HistoricalChart`). */
export interface ChartEmptyAction {
  label: string;
  onClick: () => void;
}

/** Période proposée quand le graphique est vide. */
const WIDEN_PRESET = '30d' as const;

/** Précisions transmises telles quelles à `onApply`. */
export interface ChartTimeApplyOptions {
  /** Charger aussi la modélisation AZUR (elle vient d'être activée). */
  loadModeling?: boolean;
}

interface ChartTimeStepLabel {
  label: string;
  shortLabel?: string;
}

export interface UseChartTimeControlsParams extends ChartTimeSelection {
  /**
   * Applique une sélection : mise à jour de l'état du panneau et chargement
   * des données. Appelée avec une sélection toujours cohérente.
   */
  onApply: (
    selection: ChartTimeSelection,
    options?: ChartTimeApplyOptions
  ) => void;
  /** Mode historique : la frise pilote la période, les choix sont ignorés. */
  locked?: boolean;
  /** Pas que la source ne propose jamais : ils ne sont pas affichés. */
  isTimeStepOffered?: (timeStep: ChartTimeStepKey) => boolean;
  /**
   * Pas momentanément indisponibles (selon les polluants affichés ou les
   * stations comparées) : affichés grisés, avec `unavailableTitle`.
   */
  isTimeStepAvailable?: (timeStep: ChartTimeStepKey) => boolean;
  /** Infobulle d'un pas indisponible. Défaut : « non supporté ». */
  unavailableTitle?: (timeStep: ChartTimeStepKey) => string;
  /** Libellé propre à la source (ex. cadence réelle du capteur). */
  labelOverride?: (timeStep: ChartTimeStepKey) => ChartTimeStepLabel | undefined;
  /**
   * Dernière mesure connue du capteur (ISO), si la source la fournit : un
   * graphique vide peut alors mener droit à elle.
   */
  lastMeasureAt?: string;
}

const sameSelection = (a: ChartTimeSelection, b: ChartTimeSelection) =>
  a.timeStep === b.timeStep &&
  JSON.stringify(a.timeRange) === JSON.stringify(b.timeRange);

/**
 * Période et pas de temps d'un graphique de panneau.
 *
 * Les deux réglages se limitent l'un l'autre (mesures brutes sur 60 jours au
 * plus, moyennes 15 min sur 180 jours). Règle : **le dernier choix gagne**.
 * L'autre réglage s'adapte au plus proche, et un message unique, sans
 * effacement automatique, dit ce qui a changé et propose d'annuler. Aucun
 * bouton n'est grisé à cause de la période.
 *
 * Renvoie les options du sélecteur de pas de temps, les deux gestionnaires de
 * changement et le message éventuel, à passer à `ChartTimeControls`.
 */
export const useChartTimeControls = ({
  timeRange,
  timeStep,
  onApply,
  locked = false,
  isTimeStepOffered = () => true,
  isTimeStepAvailable = () => true,
  unavailableTitle,
  labelOverride,
  lastMeasureAt,
}: UseChartTimeControlsParams) => {
  const { t, i18n } = useTranslation();
  const [notice, setNotice] = useState<{
    message: string;
    previous: ChartTimeSelection;
  } | null>(null);
  /** Dernière sélection appliquée ici, pour reconnaître un changement extérieur. */
  const appliedRef = useRef<ChartTimeSelection | null>(null);

  const getLabel = (step: ChartTimeStepKey): ChartTimeStepLabel =>
    labelOverride?.(step) ?? {
      label: t(`chart.values.${step}`),
      shortLabel: t(`chart.values.${step}Short`),
    };

  const offeredSteps = CHART_TIME_STEPS.map(({ key }) => key).filter((key) =>
    isTimeStepOffered(key)
  );
  const availableSteps = offeredSteps.filter((key) => isTimeStepAvailable(key));

  const timeStepOptions: ChartTimeStepOption[] = offeredSteps.map((key) => {
    const { label, shortLabel } = getLabel(key);
    const available = isTimeStepAvailable(key);
    return {
      key,
      label,
      // Toujours renseigné : ChartTimeControls rend alors les deux libellés
      // (complet et court, l'un masqué selon la largeur), structure sur
      // laquelle s'appuient les tests e2e.
      shortLabel: shortLabel ?? label,
      disabled: !available,
      title: available
        ? label
        : unavailableTitle?.(key) ?? t('historical.timeStepNotSupported'),
    };
  });

  // Un changement venu d'ailleurs (autre station, frise historique, repli de
  // la comparaison) rend le message caduc.
  useEffect(() => {
    if (
      notice &&
      appliedRef.current &&
      !sameSelection(appliedRef.current, { timeRange, timeStep })
    ) {
      setNotice(null);
    }
  }, [timeRange, timeStep, notice]);

  const apply = (
    resolution: TimeControlsResolution,
    previous: ChartTimeSelection,
    reason?: { message: string; options?: ChartTimeApplyOptions }
  ) => {
    const next = { timeRange: resolution.timeRange, timeStep: resolution.timeStep };
    appliedRef.current = next;

    // Changement demandé par une autre option : son propre message suffit.
    let message: string | null = reason?.message ?? null;
    if (!reason && resolution.adapted === 'timeStep') {
      message = t('chart.timeControls.timeStepAdapted', {
        from: getLabel(previous.timeStep as ChartTimeStepKey).label,
        to: getLabel(resolution.timeStep as ChartTimeStepKey).label,
        max: getMaxHistoryDays(previous.timeStep),
      });
    } else if (!reason && resolution.adapted === 'timeRange') {
      message = t('chart.timeControls.timeRangeShortened', {
        step: getLabel(resolution.timeStep as ChartTimeStepKey).label,
        max: getMaxHistoryDays(resolution.timeStep),
      });
    }
    // Le choix de l'utilisateur est respecté : seul le réglage adapté mérite
    // un message. Un choix sans adaptation efface le message précédent.
    setNotice(message ? { message, previous } : null);
    onApply(next, reason?.options);
  };

  const onTimeRangeChange = (nextRange: TimeRange) => {
    if (locked) return;
    const previous = { timeRange, timeStep };
    apply(
      resolveTimeRangeChoice(nextRange, timeStep, availableSteps),
      previous
    );
  };

  const onTimeStepChange = (nextStep: string) => {
    if (locked) return;
    if (!availableSteps.includes(nextStep as ChartTimeStepKey)) return;
    const previous = { timeRange, timeStep };
    apply(resolveTimeStepChoice(timeRange, nextStep), previous);
  };

  /**
   * Une autre option a besoin d'un pas précis (la modélisation AZUR n'existe
   * qu'en valeurs horaires) : on y passe, avec un message et Annuler, comme
   * pour un conflit entre période et valeurs.
   */
  const switchTimeStep = (
    nextStep: ChartTimeStepKey,
    message: string,
    options?: ChartTimeApplyOptions
  ) => {
    if (locked) return;
    const previous = { timeRange, timeStep };
    apply(resolveTimeStepChoice(timeRange, nextStep), previous, {
      message,
      options,
    });
  };

  const dismissNotice = useCallback(() => setNotice(null), []);

  const undo = () => {
    if (!notice) return;
    appliedRef.current = notice.previous;
    setNotice(null);
    onApply(notice.previous);
  };

  const chartTimeNotice: ChartTimeNotice | null = notice
    ? { message: notice.message, onUndo: undo, onDismiss: dismissNotice }
    : null;

  /**
   * Graphique vide : proposer les 30 derniers jours, seulement depuis une
   * période rapide plus courte (3 h, 24 h, 7 jours), où c'est bien un
   * élargissement. Une période personnalisée a été choisie exprès, et passer
   * aux 30 derniers jours changerait ses dates. Rien en mode historique : la
   * frise pilote la période.
   */
  const widenAction: ChartEmptyAction | null =
    timeRange.type === 'preset' &&
    timeRange.preset !== undefined &&
    PRESET_DAYS[timeRange.preset] < PRESET_DAYS[WIDEN_PRESET]
      ? {
          label: t('chart.widenPeriod'),
          onClick: () =>
            onTimeRangeChange({ type: 'preset', preset: WIDEN_PRESET }),
        }
      : null;

  /**
   * Capteur muet depuis avant le début de la période (celle des 30 derniers
   * jours si on peut encore élargir) : la période est vide à coup sûr. On mène
   * à ses dernières mesures, y compris depuis une période personnalisée : le
   * libellé annonce le mois affiché.
   */
  const getLastMeasuresAction = (): ChartEmptyAction | null => {
    const lastMeasure = new Date(lastMeasureAt ?? NaN);
    if (Number.isNaN(lastMeasure.getTime())) return null;
    const { startDate } = resolveTimeRange(
      widenAction ? { type: 'preset', preset: WIDEN_PRESET } : timeRange
    );
    if (lastMeasure >= new Date(startDate)) return null;
    return {
      label: t('chart.showLastMeasures', {
        month: new Intl.DateTimeFormat(i18n.language || 'fr', {
          month: 'long',
          year: 'numeric',
        }).format(lastMeasure),
      }),
      onClick: () => onTimeRangeChange(getLastMeasuresTimeRange(lastMeasure)),
    };
  };

  const emptyAction = locked ? null : getLastMeasuresAction() ?? widenAction;

  return {
    timeStepOptions,
    onTimeRangeChange,
    onTimeStepChange,
    switchTimeStep,
    notice: chartTimeNotice,
    emptyAction,
  };
};
