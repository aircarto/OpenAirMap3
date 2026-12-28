import React, { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { pollutants } from "../../constants/pollutants";
import { getQualityThresholdLegendItems } from "../../utils/qualityLegend";
import { getCommonThresholds } from "./utils/historicalChartConfig";

interface ChartThresholdLegendProps {
  selectedPollutants: string[];
  source: string;
  stations?: unknown[];
  /** Fond coloré des seuils derrière les courbes. */
  backgroundShown?: boolean;
  /** Réglage du fond coloré, posé à côté de la légende qu'il concerne. */
  onBackgroundShownChange?: (shown: boolean) => void;
  /** Masque la légende si le graphique n'a aucune série à tracer. */
  hasData?: boolean;
}

/**
 * Plusieurs polluants qui ont chacun des seuils, mais pas les mêmes : le
 * graphique ne peut pas tracer de bandes communes.
 */
const hasMismatchedThresholds = (selectedPollutants: string[]): boolean =>
  selectedPollutants.length > 1 &&
  selectedPollutants.every((code) => Boolean(pollutants[code]?.thresholds));

/**
 * Échelle compacte des seuils qualité, alignée sur les bandes colorées du
 * graphique. Textes à 11 px au moins : en dessous, ils ne sont plus lisibles
 * sans zoomer. Les plages sont toujours visibles : contrairement à la légende
 * carte, les couleurs du graphe n'ont aucun libellé au survol.
 *
 * Quand les polluants affichés n'ont pas les mêmes seuils, une phrase le dit
 * au lieu de faire disparaître bandes et légende sans un mot.
 */
const ChartThresholdLegend: React.FC<ChartThresholdLegendProps> = ({
  selectedPollutants,
  source,
  stations = [],
  backgroundShown = true,
  onBackgroundShownChange,
  hasData = true,
}) => {
  const { t, i18n } = useTranslation();
  const isRtl = i18n.language === "ar";

  const thresholds = useMemo(
    () => getCommonThresholds(selectedPollutants, source, stations),
    [selectedPollutants, source, stations]
  );

  const firstPollutant = selectedPollutants[0];
  const unit = firstPollutant ? pollutants[firstPollutant]?.unit ?? "" : "";

  const items = useMemo(
    () => (thresholds ? getQualityThresholdLegendItems(thresholds, t) : []),
    [thresholds, t]
  );

  if (!hasData) {
    return null;
  }

  if (!thresholds || items.length === 0) {
    if (source === "comparison" || !hasMismatchedThresholds(selectedPollutants)) {
      return null;
    }
    return (
      <p
        className="mt-1.5 shrink-0 px-0.5 text-[11px] text-[color:var(--fg-muted)] sm:text-xs"
        data-testid="chart-thresholds-mismatch"
      >
        {t("chart.thresholds.mismatch")}
      </p>
    );
  }

  return (
    <div
      className="mt-1.5 shrink-0 px-0.5"
      data-testid="chart-threshold-legend"
      role="region"
      aria-label={t("chart.thresholdLegendAria", { unit })}
    >
      <div className="flex items-center gap-1.5">
        <div
          className="flex h-2 min-w-0 flex-1 overflow-hidden rounded-[var(--r-sm)]"
          aria-hidden="true"
        >
          {items.map((item) => (
            <div
              key={item.key}
              className="min-w-0 flex-1"
              style={{ backgroundColor: item.color }}
            />
          ))}
        </div>
        {unit ? (
          <span className="shrink-0 text-[11px] font-medium text-[color:var(--fg-muted)]">
            {unit}
          </span>
        ) : null}
      </div>
      <ul className="mt-1 grid grid-cols-6 gap-x-0.5" role="list">
        {items.map((item) => (
          <li key={item.key} className="min-w-0 text-center">
            <span
              className="block truncate text-[11px] font-medium leading-tight text-[color:var(--fg)]"
              dir={isRtl ? "rtl" : "ltr"}
            >
              {item.shortLabel}
            </span>
            <span className="block truncate text-[11px] tabular-nums leading-tight text-[color:var(--fg-muted)]">
              {item.range}
            </span>
          </li>
        ))}
      </ul>
      {onBackgroundShownChange ? (
        <div className="mt-1.5 flex justify-end">
          <button
            type="button"
            role="switch"
            aria-checked={backgroundShown}
            onClick={() => onBackgroundShownChange(!backgroundShown)}
            title={t("chart.thresholds.backgroundDescription")}
            className="inline-flex items-center gap-2 rounded px-1 py-0.5 text-[11px] text-[color:var(--fg-muted)] hover:text-[color:var(--fg)] sm:text-xs"
            data-testid="chart-threshold-background-switch"
          >
            {t("chart.thresholds.background")}
            <span
              aria-hidden="true"
              className={`relative inline-flex h-4 w-7 shrink-0 items-center rounded-full transition-colors motion-reduce:transition-none ${
                backgroundShown ? "bg-[#4271B3]" : "bg-[rgb(16_32_56_/_0.16)]"
              }`}
            >
              <span
                className={`inline-block h-3 w-3 rounded-full bg-white shadow-sm transition-transform motion-reduce:transition-none ${
                  backgroundShown
                    ? "translate-x-3.5 rtl:-translate-x-3.5"
                    : "translate-x-0.5 rtl:-translate-x-0.5"
                }`}
              />
            </span>
          </button>
        </div>
      ) : null}
    </div>
  );
};

export default ChartThresholdLegend;
