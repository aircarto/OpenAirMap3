import React, { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import type { ChartTimeStepOption } from './ChartTimeControls';
import {
  getMaxHistoryDays,
  isTimeStepValidForRange,
  type TimeRange,
} from '../../utils/historicalTimeRange';

/** Pas de temps proposés sous les graphiques des panneaux, dans l'ordre. */
export const CHART_TIME_STEPS = [
  { key: 'instantane', labelKey: 'timeStepScan' },
  { key: 'quartHeure', labelKey: 'timeStep15min' },
  { key: 'heure', labelKey: 'timeStep1h' },
  { key: 'jour', labelKey: 'timeStep1j' },
] as const;

export type ChartTimeStepKey = (typeof CHART_TIME_STEPS)[number]['key'];

interface ChartTimeStepLabel {
  label: string;
  shortLabel?: string;
}

export interface UseChartTimeStepOptionsParams {
  /** Période affichée : décide quels pas dépassent leur limite d'historique. */
  timeRange: TimeRange;
  /**
   * La source sait-elle fournir ce pas ? Un pas indisponible reste affiché,
   * grisé, avec `unavailableTitle` en infobulle.
   */
  isTimeStepAvailable: (timeStep: ChartTimeStepKey) => boolean;
  /** Infobulle d'un pas indisponible. Défaut : « non supporté ». */
  unavailableTitle?: (timeStep: ChartTimeStepKey) => string;
  /**
   * Libellé propre à la source (ex. cadence réelle du capteur pour le Scan).
   * `undefined` garde le libellé commun.
   */
  labelOverride?: (timeStep: ChartTimeStepKey) => ChartTimeStepLabel | undefined;
}

/**
 * Options du sélecteur de pas de temps et message expliquant les pas grisés
 * par la longueur de la période, pour `ChartTimeControls`.
 *
 * Les quatre panneaux à graphique (station, microcapteur, NebuleAir,
 * comparaison) construisaient chacun leur copie de cette logique ; seules
 * changent la disponibilité des pas selon la source et quelques libellés.
 */
export const useChartTimeStepOptions = ({
  timeRange,
  isTimeStepAvailable,
  unavailableTitle,
  labelOverride,
}: UseChartTimeStepOptionsParams): {
  timeStepOptions: ChartTimeStepOption[];
  timeStepHint: React.ReactNode;
} => {
  const { t } = useTranslation();

  const entries = CHART_TIME_STEPS.map(({ key, labelKey }) => {
    const common = t(`panels.stationSidePanel.${labelKey}`);
    const { label, shortLabel } = labelOverride?.(key) ?? { label: common };
    return {
      key,
      label,
      shortLabel,
      available: isTimeStepAvailable(key),
      validForRange: isTimeStepValidForRange(key, timeRange),
      maxDays: getMaxHistoryDays(key),
    };
  });

  const timeStepOptions: ChartTimeStepOption[] = entries.map((entry) => {
    let title = entry.label;
    if (!entry.available) {
      title = unavailableTitle?.(entry.key) ?? t('historical.timeStepNotSupported');
    } else if (!entry.validForRange && entry.maxDays) {
      title = t('panels.stationSidePanel.timeStepRangeLimit', {
        maxDays: entry.maxDays,
      });
    }
    return {
      key: entry.key,
      label: entry.label,
      // Toujours renseigné : ChartTimeControls rend alors les deux libellés
      // (complet et court, l'un masqué selon la largeur), structure sur
      // laquelle s'appuient les tests e2e.
      shortLabel: entry.shortLabel ?? entry.label,
      disabled: !entry.available || !entry.validForRange,
      title,
    };
  });

  // Seuls les pas que la source fournit, grisés par la seule période :
  // réduire la période les réactive, le message le dit.
  const limitedLabels = entries
    .filter((entry) => entry.available && !entry.validForRange && entry.maxDays)
    .map((entry) => {
      const maxDays = entry.maxDays as number;
      const daysText =
        maxDays === 60
          ? t('panels.comparisonSidePanel.twoMonths')
          : maxDays === 180
            ? t('panels.comparisonSidePanel.sixMonths')
            : t('panels.comparisonSidePanel.daysUnit', { count: maxDays });
      return `${entry.label} (max ${daysText})`;
    });
  const limitedLabelsKey = limitedLabels.join(', ');

  const timeStepHint = useMemo(
    () =>
      limitedLabelsKey ? (
        <div className="rounded-[var(--r-sm)] border border-amber-200 bg-amber-50 p-2">
          <p className="text-[11px] text-amber-700 sm:text-xs">
            {t('panels.stationSidePanel.timeStepsDisabledByRange', {
              labels: limitedLabelsKey,
            })}
          </p>
        </div>
      ) : null,
    [limitedLabelsKey, t]
  );

  return { timeStepOptions, timeStepHint };
};
