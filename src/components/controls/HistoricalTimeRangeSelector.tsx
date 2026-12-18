import React, {
  useState,
  useRef,
  useEffect,
  useId,
} from "react";
import { useTranslation } from "react-i18next";
import { ToggleGroup, ToggleGroupItem } from "../ui/button-group";
import { cn } from "../../lib/utils";
import type { TimeRange } from "../../utils/historicalTimeRange";
import { toLocalDateInput } from "../../utils/dateUtils";
import CustomTimeRangeForm from "./CustomTimeRangeForm";

interface HistoricalTimeRangeSelectorProps {
  timeRange: TimeRange;
  onTimeRangeChange: (timeRange: TimeRange) => void;
  className?: string;
  disabled?: boolean;
  /**
   * Rendu du bloc de période personnalisée.
   *
   * `"popover"` (défaut) le superpose en `absolute` sous son déclencheur, et
   * arme un écouteur `mousedown` sur `document` pour le refermer au clic
   * extérieur. C'est le comportement historique des cinq panneaux latéraux qui
   * consomment ce composant.
   *
   * `"inline"` le rend dans le flux et n'arme aucun écouteur. Nécessaire dès que
   * le composant vit dans un conteneur défilant : un enfant `absolute` y est
   * rogné par l'`overflow`, et aucun `z-index` n'y change rien puisqu'il se
   * résout dans le contexte d'empilement de l'ancêtre. L'écouteur `document`
   * ferait par ailleurs doublon avec le `DismissableLayer` d'un popover Radix
   * hôte.
   */
  customRangePresentation?: "popover" | "inline";
}

type Preset = NonNullable<TimeRange["preset"]>;

const PRESETS: readonly Preset[] = ["3h", "24h", "7d", "30d"];

/**
 * Sélecteur de période : préréglages, sélections rapides et plage
 * personnalisée.
 *
 * Il ne connaît pas le pas de temps : toute période est acceptée. Dans les
 * graphiques des panneaux, c'est `useChartTimeControls` qui adapte le pas si la
 * période choisie le dépasse (le dernier choix gagne).
 */
const HistoricalTimeRangeSelector: React.FC<
  HistoricalTimeRangeSelectorProps
> = ({
  timeRange,
  onTimeRangeChange,
  className = "",
  disabled = false,
  customRangePresentation = "popover",
}) => {
  const { t, i18n } = useTranslation();
  const [isCustomOpen, setIsCustomOpen] = useState(false);
  const isInlineCustomRange = customRangePresentation === "inline";
  const customRangeId = useId();

  const dropdownRef = useRef<HTMLDivElement>(null);

  // Fermeture au clic extérieur, réservée au rendu superposé. En `inline` le bloc
  // est dans le flux : il ne masque rien, donc rien ne justifie de le refermer
  // sur un clic ailleurs — et l'écouteur ferait doublon avec le
  // `DismissableLayer` d'un popover Radix hôte, qui écoute lui aussi sur
  // `document`.
  useEffect(() => {
    if (isInlineCustomRange) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node)
      ) {
        setIsCustomOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [isInlineCustomRange]);

  const handlePresetChange = (preset: Preset) => {
    if (disabled) {
      return;
    }
    onTimeRangeChange({
      type: "preset",
      preset,
    });
  };

  const handleCustomToggle = () => {
    if (disabled) {
      return;
    }
    setIsCustomOpen(!isCustomOpen);
  };

  const handleQuickSelect = (option: { type: "days" | "months"; value: number }) => {
    if (disabled) {
      return;
    }
    const end = new Date();
    const start = new Date();

    if (option.type === "days") {
      start.setDate(start.getDate() - option.value);
    } else {
      const currentDay = start.getDate();
      start.setMonth(start.getMonth() - option.value);
      // Corriger les mois avec moins de jours en se rabattant sur le dernier jour disponible
      if (start.getDate() !== currentDay) {
        start.setDate(0);
      }
    }

    const startDateStr = toLocalDateInput(start);
    const endDateStr = toLocalDateInput(end);

    onTimeRangeChange({
      type: "custom",
      custom: {
        startDate: startDateStr,
        endDate: endDateStr,
        startTime: "00:00",
        endTime: "23:59",
      },
    });
    setIsCustomOpen(false);
  };

  const getDisplayText = () => {
    if (timeRange.type === "custom" && timeRange.custom) {
      const locale = i18n.language || "fr";
      const formatDateTime = (dateString: string, timeString?: string): string => {
        const date = new Date(dateString);
        const datePart = date.toLocaleDateString(locale, {
          day: "2-digit",
          month: "2-digit",
          year: "numeric",
        });
        if (timeString) {
          return `${datePart} ${timeString}`;
        }
        return datePart;
      };
      return `${formatDateTime(timeRange.custom.startDate, timeRange.custom.startTime)} - ${formatDateTime(
        timeRange.custom.endDate,
        timeRange.custom.endTime
      )}`;
    }

    return t(`historical.preset${timeRange.preset || "24h"}`);
  };

  const isCustomSelected = timeRange.type === "custom";

  return (
    <div className={`relative rtl-on-ar ${className}`} ref={dropdownRef}>
      <div className="mb-2.5 flex items-center space-x-2 sm:mb-3">
        <svg
          className="h-4 w-4 flex-shrink-0 text-gray-600"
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
        <span className="text-sm font-medium text-gray-700">
          {t("historical.periodLabel")}
        </span>
      </div>

      {/* Boutons des périodes prédéfinies */}
      <ToggleGroup
        type="single"
        value={timeRange.type === "preset" ? timeRange.preset : undefined}
        onValueChange={(value) => {
          if (PRESETS.includes(value as Preset)) {
            handlePresetChange(value as Preset);
          }
        }}
        className="mb-2 w-full"
      >
        {PRESETS.map((key) => (
          <ToggleGroupItem
            key={key}
            value={key}
            disabled={disabled}
            className="min-w-0 text-xs"
          >
            {t(`historical.preset${key}`)}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>

      {/* Bouton pour la sélection personnalisée */}
      <button
        type="button"
        onClick={handleCustomToggle}
        disabled={disabled}
        aria-expanded={isCustomOpen}
        aria-controls={customRangeId}
        className={cn(
          "w-full text-left transition-colors motion-reduce:transition-none",
          "min-h-11 rounded-md border px-2.5 py-1.5 text-xs",
          isCustomSelected
            ? "border-blue-200 bg-blue-50 text-blue-700"
            : "border-gray-200 bg-gray-50 text-gray-700 hover:bg-gray-100"
        )}
      >
        <div className="flex items-center justify-between">
          <span className="flex items-center">
            <svg
              className="w-3 h-3 mr-1"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"
              />
            </svg>
            {isCustomSelected ? getDisplayText() : t("historical.customPeriod")}
          </span>
          <svg
            className={`w-3 h-3 transition-transform ${
              isCustomOpen ? "rotate-180" : ""
            }`}
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M19 9l-7 7-7-7"
            />
          </svg>
        </div>
      </button>

      {/* Dropdown pour la sélection personnalisée */}
      {isCustomOpen && (
        <div
          id={customRangeId}
          className={cn(
            "mt-1 rounded-md border border-gray-300 bg-white",
            isInlineCustomRange
              ? // Dans le flux : la largeur vient du parent, et aucune ombre —
                // un bloc dépliant n'a pas à se présenter comme une surface
                // flottante au-dessus du reste.
                "w-full"
              : "absolute z-popover w-full shadow-lg"
          )}
        >
          <div className="p-3 space-y-3">
            <div>
              <div className="text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">
                {t("historical.quickSelectLabel")}
              </div>
              <div className="grid grid-cols-1 gap-1">
                <button
                  type="button"
                  onClick={() => handleQuickSelect({ type: "months", value: 3 })}
                  data-testid="period-quick-3-months"
                  className="rounded px-2 py-1 text-left text-xs text-gray-700 transition-colors hover:bg-gray-50"
                  disabled={disabled}
                >
                  {t("historical.last3Months")}
                </button>
                <button
                  type="button"
                  onClick={() => handleQuickSelect({ type: "days", value: 365 })}
                  data-testid="period-quick-365-days"
                  className="rounded px-2 py-1 text-left text-xs text-gray-700 transition-colors hover:bg-gray-50"
                  disabled={disabled}
                >
                  {t("historical.last365Days")}
                </button>
              </div>
            </div>

            {/* Séparateur */}
            <div className="border-t border-gray-200"></div>

            <div>
              <div className="text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">
                {t("historical.customPeriod")}
              </div>
              <CustomTimeRangeForm
                timeRange={timeRange}
                disabled={disabled}
                narrow={isInlineCustomRange}
                onApply={(range) => {
                  onTimeRangeChange(range);
                  setIsCustomOpen(false);
                }}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default HistoricalTimeRangeSelector;
