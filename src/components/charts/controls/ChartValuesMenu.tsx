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
              disabled={option.disabled}
              data-time-step={option.key}
              className="cursor-pointer py-2 pe-3 ps-8"
            >
              <span className="flex flex-col gap-0.5">
                <span className="text-[13px]">{option.label}</span>
                {option.disabled && option.title ? (
                  <span className="text-[11px] text-gray-500">{option.title}</span>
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
