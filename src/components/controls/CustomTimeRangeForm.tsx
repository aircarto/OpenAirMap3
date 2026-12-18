import React, { useEffect, useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "../../lib/utils";
import { toLocalDateInput } from "../../utils/dateUtils";
import type { TimeRange } from "../../utils/historicalTimeRange";

interface CustomTimeRangeFormProps {
  /** Période en cours : une plage personnalisée pré-remplit les champs. */
  timeRange: TimeRange;
  onApply: (timeRange: TimeRange) => void;
  disabled?: boolean;
  /**
   * Largeur étroite (~270 px) : date et heure passent l'une sous l'autre
   * plutôt que d'écraser le sélecteur de date natif.
   */
  narrow?: boolean;
  className?: string;
}

const fieldClass =
  "px-2 py-1 text-xs border border-gray-300 rounded focus:outline-none focus:ring-1 focus:ring-blue-500 focus:border-blue-500";

/**
 * Dates et heures de début et de fin d'une période personnalisée, à l'heure
 * locale. Rien n'est chargé avant « Charger les données » : choisir deux dates
 * demande plusieurs gestes, un chargement à chacun serait inutile.
 *
 * Partagé par le menu Période des graphiques et le sélecteur de MobileAir.
 */
const CustomTimeRangeForm: React.FC<CustomTimeRangeFormProps> = ({
  timeRange,
  onApply,
  disabled = false,
  narrow = false,
  className,
}) => {
  const { t } = useTranslation();
  const id = useId();
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [startTime, setStartTime] = useState("00:00");
  const [endTime, setEndTime] = useState("23:59");
  // Reste affiché jusqu'à la correction : un message qui s'efface seul peut
  // disparaître avant d'avoir été lu (WCAG 2.2.1).
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (timeRange.type === "custom" && timeRange.custom) {
      setStartDate(timeRange.custom.startDate);
      setEndDate(timeRange.custom.endDate);
      setStartTime(timeRange.custom.startTime ?? "00:00");
      setEndTime(timeRange.custom.endTime ?? "23:59");
    } else {
      // Par défaut : les dernières 24 h.
      const now = new Date();
      setStartDate(toLocalDateInput(new Date(now.getTime() - 24 * 60 * 60 * 1000)));
      setEndDate(toLocalDateInput(now));
      setStartTime("00:00");
      setEndTime("23:59");
    }
  }, [timeRange]);

  const handleApply = () => {
    if (disabled) return;
    if (!startDate || !endDate) {
      setError(t("historical.selectStartAndEndDate"));
      return;
    }
    if (endDate < startDate) {
      setError(t("historical.validationEndAfterStart"));
      return;
    }
    setError(null);
    onApply({
      type: "custom",
      custom: { startDate, endDate, startTime, endTime },
    });
  };

  const today = toLocalDateInput(new Date());
  const rowClass = narrow ? "flex flex-wrap gap-2" : "flex gap-2";
  const dateClass = cn(fieldClass, "flex-1", narrow ? "min-w-[9.5rem]" : "min-w-0");
  const canApply = Boolean(startDate && endDate) && !disabled;

  return (
    <div className={cn("space-y-2", className)} data-testid="custom-time-range-form">
      <div>
        <label htmlFor={`${id}-start`} className="mb-1 block text-xs text-gray-600">
          {t("historical.startDate")}
        </label>
        <div className={rowClass}>
          <input
            id={`${id}-start`}
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            disabled={disabled}
            className={dateClass}
            max={endDate || today}
            data-testid="custom-range-start-date"
          />
          <input
            type="time"
            value={startTime}
            onChange={(e) => setStartTime(e.target.value)}
            disabled={disabled}
            aria-label={t("historical.startTime")}
            className={cn(fieldClass, "w-24")}
          />
        </div>
      </div>
      <div>
        <label htmlFor={`${id}-end`} className="mb-1 block text-xs text-gray-600">
          {t("historical.endDate")}
        </label>
        <div className={rowClass}>
          <input
            id={`${id}-end`}
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            disabled={disabled}
            className={dateClass}
            min={startDate}
            max={today}
            data-testid="custom-range-end-date"
          />
          <input
            type="time"
            value={endTime}
            onChange={(e) => setEndTime(e.target.value)}
            disabled={disabled}
            aria-label={t("historical.endTime")}
            className={cn(fieldClass, "w-24")}
          />
        </div>
      </div>
      <p className="text-[11px] text-gray-500">{t("historical.localTimeHint")}</p>

      {error ? (
        <div role="alert" className="rounded-md border border-red-200 bg-red-50 p-2">
          <p className="text-xs text-red-700">{error}</p>
        </div>
      ) : null}

      <button
        type="button"
        onClick={handleApply}
        disabled={!canApply}
        className={cn(
          "w-full rounded-md px-3 py-2 text-xs font-medium transition-colors",
          canApply
            ? "bg-blue-600 text-white shadow-sm hover:bg-blue-700"
            : "cursor-not-allowed bg-gray-200 text-gray-400"
        )}
        data-testid="custom-range-apply"
      >
        {t("historical.loadData")}
      </button>
    </div>
  );
};

export default CustomTimeRangeForm;
