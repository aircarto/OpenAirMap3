import React from "react";
import { useTranslation } from "react-i18next";
import { cn } from "../../../lib/utils";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "../../ui/dropdown-menu";
import {
  chartQueryTriggerClass,
  chartQueryTriggerLabelClass,
  chartQueryTriggerValueClass,
} from "../../controls/chartSegmentStyles";
import type { ChartTimeStepOption } from "../../controls/ChartTimeControls";
import ChartQueryChevron from "./ChartQueryChevron";

interface ChartValuesMenuProps {
  timeStep: string;
  options: ChartTimeStepOption[];
  onTimeStepChange: (timeStep: string) => void;
  disabled?: boolean;
}

/**
 * Menu Valeurs des graphiques : chaque mesure, moyennes 15 min, horaires ou
 * journalières. Un choix indisponible reste listé, grisé, avec sa raison
 * écrite en clair (pas seulement au survol).
 */
const ChartValuesMenu: React.FC<ChartValuesMenuProps> = ({
  timeStep,
  options,
  onTimeStepChange,
  disabled = false,
}) => {
  const { t } = useTranslation();
  const current = options.find((option) => option.key === timeStep);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          disabled={disabled}
          className={cn(chartQueryTriggerClass, "flex-1")}
          data-testid="chart-values-trigger"
          data-time-step={timeStep}
        >
          <span className={chartQueryTriggerLabelClass}>
            {t("chart.values.label")}
          </span>
          <span className={chartQueryTriggerValueClass}>
            {current ? (
              <>
                <span className="time-step-button-full">{current.label}</span>
                <span className="time-step-button-short">
                  {current.shortLabel ?? current.label}
                </span>
              </>
            ) : (
              timeStep
            )}
          </span>
          <ChartQueryChevron />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        sideOffset={6}
        className="w-60"
        data-testid="chart-values-menu"
      >
        <DropdownMenuRadioGroup
          value={timeStep}
          onValueChange={(value) => {
            const option = options.find((o) => o.key === value);
            if (!option || option.disabled) return;
            onTimeStepChange(value);
          }}
        >
          {options.map((option) => (
            <DropdownMenuRadioItem
              key={option.key}
              value={option.key}
              // Pas de `disabled` Radix : un choix désactivé est sauté aux
              // flèches, et sa raison n'était jamais lue au clavier ni par un
              // lecteur d'écran. Il reste atteignable, annoncé indisponible,
              // et le valider ne fait rien (le menu reste ouvert).
              aria-disabled={option.disabled || undefined}
              onSelect={(event) => {
                if (option.disabled) event.preventDefault();
              }}
              data-time-step={option.key}
              data-unavailable={option.disabled ? "true" : undefined}
              className={cn(
                "py-2 pe-3 ps-8",
                option.disabled ? "cursor-not-allowed" : "cursor-pointer"
              )}
            >
              <span className="flex flex-col gap-0.5">
                <span
                  className={cn(
                    "text-[13px]",
                    option.disabled && "text-[color:var(--fg-muted)] line-through decoration-[rgb(16_32_56_/_0.35)]"
                  )}
                >
                  {option.label}
                </span>
                {option.disabled && option.title ? (
                  <span className="text-[11px] text-[color:var(--fg-muted)]">
                    {option.title}
                  </span>
                ) : null}
              </span>
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

export default ChartValuesMenu;
