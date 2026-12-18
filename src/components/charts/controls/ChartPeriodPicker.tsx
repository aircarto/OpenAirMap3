import React, { useState } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "../../../lib/utils";
import { Popover, PopoverContent, PopoverTrigger } from "../../ui/popover";
import { ToggleGroup, ToggleGroupItem } from "../../ui/button-group";
import CustomTimeRangeForm from "../../controls/CustomTimeRangeForm";
import {
  chartQueryTriggerClass,
  chartQueryTriggerLabelClass,
  chartQueryTriggerValueClass,
} from "../../controls/chartSegmentStyles";
import type { TimeRange } from "../../../utils/historicalTimeRange";
import ChartQueryChevron from "./ChartQueryChevron";

type Preset = NonNullable<TimeRange["preset"]>;

/** Périodes rapides des graphiques, de la plus courte à la plus longue. */
export const CHART_PERIOD_PRESETS: readonly Preset[] = [
  "3h",
  "24h",
  "7d",
  "30d",
  "90d",
  "365d",
];

interface ChartPeriodPickerProps {
  timeRange: TimeRange;
  onTimeRangeChange: (timeRange: TimeRange) => void;
  disabled?: boolean;
}

/**
 * Menu Période des graphiques : périodes rapides et période personnalisée.
 *
 * Popover plutôt que menu : la période personnalisée contient des champs de
 * date, qu'un menu (sémantique `menuitem`, saisie au clavier interceptée)
 * gérerait mal.
 */
const ChartPeriodPicker: React.FC<ChartPeriodPickerProps> = ({
  timeRange,
  onTimeRangeChange,
  disabled = false,
}) => {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const isCustom = timeRange.type === "custom";
  const [customOpen, setCustomOpen] = useState(false);

  const presetLabel = (preset: Preset) => t(`chart.period.presets.${preset}`);
  const presetShortLabel = (preset: Preset) =>
    t(`chart.period.presetsShort.${preset}`);

  const current = isCustom ? null : timeRange.preset ?? "24h";

  const choose = (range: TimeRange) => {
    onTimeRangeChange(range);
    setOpen(false);
  };

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        // À la réouverture, les dates ne s'affichent d'emblée que si la
        // période en cours est personnalisée.
        if (next) setCustomOpen(isCustom);
      }}
    >
      <PopoverTrigger asChild>
        <button
          type="button"
          disabled={disabled}
          className={cn(chartQueryTriggerClass, "flex-1")}
          data-testid="chart-period-trigger"
          data-period={current ?? "custom"}
        >
          <span className={chartQueryTriggerLabelClass}>
            {t("chart.period.label")}
          </span>
          <span className={chartQueryTriggerValueClass}>
            {current ? (
              <>
                <span className="time-step-button-full">{presetLabel(current)}</span>
                <span className="time-step-button-short">
                  {presetShortLabel(current)}
                </span>
              </>
            ) : (
              t("chart.period.custom")
            )}
          </span>
          <ChartQueryChevron />
        </button>
      </PopoverTrigger>
      <PopoverContent
        sideOffset={6}
        className="w-64 rounded-[var(--r-md)] border border-[rgb(16_32_56_/_0.10)] bg-white p-1.5 shadow-lg"
        data-testid="chart-period-menu"
      >
        <ToggleGroup
          type="single"
          orientation="vertical"
          // Radix pose role="group" : des éléments radio appartiennent à un
          // radiogroup.
          role="radiogroup"
          aria-label={t("chart.period.label")}
          value={current ?? ""}
          onValueChange={(value) => {
            if (!value) return;
            choose({ type: "preset", preset: value as Preset });
          }}
          className="flex w-full flex-col items-stretch gap-0.5 border-0 bg-transparent p-0 shadow-none"
        >
          {CHART_PERIOD_PRESETS.map((preset) => (
            <ToggleGroupItem
              key={preset}
              value={preset}
              data-period={preset}
              className={cn(
                "relative w-full flex-none justify-start rounded-md py-2 pe-2 ps-7 text-[13px] font-normal after:hidden",
                "data-[state=off]:text-[color:var(--fg)] hover:data-[state=off]:bg-[rgb(16_32_56_/_0.04)]",
                "data-[state=on]:bg-[#f1f5fb] data-[state=on]:font-semibold data-[state=on]:text-[color:var(--fg)] data-[state=on]:shadow-none",
                "data-[state=on]:before:absolute data-[state=on]:before:start-2.5 data-[state=on]:before:top-1/2 data-[state=on]:before:h-2 data-[state=on]:before:w-2 data-[state=on]:before:-translate-y-1/2 data-[state=on]:before:rounded-full data-[state=on]:before:bg-[#325a96]"
              )}
            >
              {presetLabel(preset)}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>

        <div className="my-1 border-t border-[rgb(16_32_56_/_0.08)]" />

        <button
          type="button"
          aria-expanded={customOpen}
          onClick={() => setCustomOpen((value) => !value)}
          className={cn(
            "relative flex w-full flex-col items-start rounded-md py-2 pe-2 ps-7 text-start text-[13px] hover:bg-[rgb(16_32_56_/_0.04)]",
            isCustom && "bg-[#f1f5fb] font-semibold"
          )}
          data-testid="chart-period-custom"
        >
          {isCustom ? (
            <span
              aria-hidden="true"
              className="absolute start-2.5 top-[1.05rem] h-2 w-2 rounded-full bg-[#325a96]"
            />
          ) : null}
          {t("chart.period.customEllipsis")}
          <span className="text-[11px] font-normal text-[color:var(--fg-muted)]">
            {t("chart.period.customDescription")}
          </span>
        </button>

        {customOpen ? (
          <CustomTimeRangeForm
            className="px-2 pb-1.5 pt-1"
            timeRange={timeRange}
            narrow
            onApply={choose}
          />
        ) : null}
      </PopoverContent>
    </Popover>
  );
};

export default ChartPeriodPicker;
