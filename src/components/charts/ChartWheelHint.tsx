import React from "react";
import { useTranslation } from "react-i18next";
import { cn } from "../../lib/utils";

const isApplePlatform = (): boolean =>
  typeof navigator !== "undefined" &&
  /Mac|iPhone|iPad/i.test(navigator.platform || navigator.userAgent);

interface ChartWheelHintProps {
  visible: boolean;
}

/**
 * Indication brève « Ctrl + molette pour zoomer », par-dessus le graphique,
 * quand la molette fait défiler la page au lieu de zoomer
 * (voir `useCtrlWheelZoom`).
 *
 * Masquée aux lecteurs d'écran : elle répond à un geste de souris et se
 * répéterait à chaque cran de molette.
 */
const ChartWheelHint: React.FC<ChartWheelHintProps> = ({ visible }) => {
  const { t } = useTranslation();

  return (
    <div
      aria-hidden="true"
      data-export-ignore="true"
      data-testid="chart-wheel-hint"
      className={cn(
        "pointer-events-none absolute inset-0 z-10 flex items-center justify-center bg-[rgb(16_32_56_/_0.35)] transition-opacity duration-200 motion-reduce:transition-none",
        visible ? "opacity-100" : "opacity-0"
      )}
    >
      <span className="rounded-md bg-[rgb(16_32_56_/_0.85)] px-3 py-1.5 text-sm font-medium text-white">
        {t("chart.wheelZoomHint", { key: isApplePlatform() ? "⌘" : "Ctrl" })}
      </span>
    </div>
  );
};

export default ChartWheelHint;
