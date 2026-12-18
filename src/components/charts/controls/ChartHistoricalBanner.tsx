import React from "react";
import { useTranslation } from "react-i18next";

interface ChartHistoricalBannerProps {
  /** Quitte le mode historique pour toute la carte. */
  onGoLive?: () => void;
}

/**
 * Explique pourquoi la période et les valeurs du graphique ne se règlent pas :
 * en mode historique, c'est la frise qui les pilote. Propose d'en sortir.
 */
const ChartHistoricalBanner: React.FC<ChartHistoricalBannerProps> = ({
  onGoLive,
}) => {
  const { t } = useTranslation();

  return (
    <div
      className="flex shrink-0 items-center gap-2 rounded-[var(--r-md)] border border-blue-200 bg-blue-50 px-2.5 py-2 text-xs text-blue-900"
      data-testid="chart-historical-banner"
    >
      <svg
        className="h-4 w-4 shrink-0 text-blue-500"
        fill="none"
        stroke="currentColor"
        viewBox="0 0 24 24"
        aria-hidden="true"
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={2}
          d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"
        />
      </svg>
      <p className="min-w-0 flex-1 leading-normal">
        {t("chart.historicalBanner.message")}
      </p>
      {onGoLive ? (
        <button
          type="button"
          onClick={onGoLive}
          className="shrink-0 rounded px-1.5 py-0.5 font-medium text-blue-700 underline underline-offset-2 hover:bg-blue-100"
          data-testid="chart-historical-go-live"
        >
          {t("chart.historicalBanner.goLive")}
        </button>
      ) : null}
    </div>
  );
};

export default ChartHistoricalBanner;
