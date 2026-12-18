import React from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from '../../lib/utils';
import {
  formatTimeRangeSummary,
  type TimeRange,
} from '../../utils/historicalTimeRange';
import type { ChartTimeNotice } from './useChartTimeControls';
import ChartPeriodPicker from '../charts/controls/ChartPeriodPicker';
import ChartValuesMenu from '../charts/controls/ChartValuesMenu';

export interface ChartTimeStepOption {
  key: string;
  label: string;
  shortLabel?: string;
  disabled?: boolean;
  title?: string;
}

export interface ChartTimeControlsProps {
  timeRange: TimeRange;
  onTimeRangeChange: (timeRange: TimeRange) => void;
  timeStep: string;
  onTimeStepChange: (timeStep: string) => void;
  timeStepOptions: ChartTimeStepOption[];
  disabled?: boolean;
  /** Précision propre à la source, sous les choix de valeurs. */
  timeStepHint?: React.ReactNode;
  /** Réglage adapté au dernier choix, avec de quoi l'annuler. */
  notice?: ChartTimeNotice | null;
  /** Menu Options de la source, en bout de ligne. */
  options?: React.ReactNode;
  className?: string;
}

/**
 * Réglages du graphique, au-dessus du tracé : une ligne de trois menus
 * compacts [Période] [Valeurs] [Options], la période affichée écrite en
 * clair, puis le message éventuel du « dernier choix gagne ».
 */
const ChartTimeControls: React.FC<ChartTimeControlsProps> = ({
  timeRange,
  onTimeRangeChange,
  timeStep,
  onTimeStepChange,
  timeStepOptions,
  disabled = false,
  timeStepHint,
  notice,
  options,
  className,
}) => {
  const { t, i18n } = useTranslation();

  return (
    <div
      className={cn(
        'chart-time-controls shrink-0 space-y-1.5 rtl-on-ar',
        className
      )}
      data-testid="chart-time-controls"
    >
      <div className="flex items-stretch gap-1.5">
        <ChartPeriodPicker
          timeRange={timeRange}
          onTimeRangeChange={onTimeRangeChange}
          disabled={disabled}
        />
        <ChartValuesMenu
          timeStep={timeStep}
          options={timeStepOptions}
          onTimeStepChange={onTimeStepChange}
          disabled={disabled}
        />
        {options ? <div className="flex flex-none">{options}</div> : null}
      </div>

      <p
        className="text-[11px] text-[color:var(--fg-muted)] sm:text-xs"
        data-testid="chart-period-summary"
      >
        {t('chart.timeControls.periodSummary', {
          range: formatTimeRangeSummary(timeRange, i18n.language || 'fr'),
        })}
      </p>

      {timeStepHint ? <div>{timeStepHint}</div> : null}

      {/* Région annoncée toujours présente : un lecteur d'écran n'annonce que
          les changements d'une région déjà dans la page. */}
      <div aria-live="polite" data-testid="chart-time-notice-region">
        {notice ? (
          <div
            className="flex items-start gap-2 rounded-[var(--r-md)] border border-blue-200 bg-blue-50 p-2.5 text-xs text-blue-900"
            data-testid="chart-time-notice"
          >
            <svg
              className="mt-0.5 h-4 w-4 shrink-0 text-blue-500"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
              />
            </svg>
            <p className="min-w-0 flex-1 leading-normal">{notice.message}</p>
            <button
              type="button"
              onClick={notice.onUndo}
              className="shrink-0 rounded px-1.5 py-0.5 font-medium text-blue-700 underline underline-offset-2 hover:bg-blue-100"
              data-testid="chart-time-notice-undo"
            >
              {t('chart.timeControls.undo')}
            </button>
            <button
              type="button"
              onClick={notice.onDismiss}
              aria-label={t('chart.timeControls.dismiss')}
              title={t('chart.timeControls.dismiss')}
              className="-m-0.5 shrink-0 rounded p-0.5 text-blue-500 hover:bg-blue-100 hover:text-blue-700"
            >
              <svg
                className="h-4 w-4"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M6 18L18 6M6 6l12 12"
                />
              </svg>
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
};

export default ChartTimeControls;
