import React, { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import type { MobileAirRoute } from "../../types";
import HistoricalTimeRangeSelector from "../controls/HistoricalTimeRangeSelector";
import {
  resolveTimeRange,
  type TimeRange,
} from "../../utils/historicalTimeRange";
import { cn } from "../../lib/utils";
import type { MobileAirSensorStatus } from "../../constants/mobileAir";
import MobileAirMovingBadge from "./MobileAirMovingBadge";

export interface MobileAirManageSectionProps {
  sensorIds: string[];
  allRoutes: MobileAirRoute[];
  sensorVisibility: Record<string, boolean>;
  sensorStatus: Record<string, MobileAirSensorStatus>;
  sensorPeriods: Record<string, { startDate: string; endDate: string }>;
  defaultPeriod: { startDate: string; endDate: string };
  focusRoute: MobileAirRoute | null;
  isSessionOnMap: (route: MobileAirRoute) => boolean;
  onSensorVisibilityChange: (sensorId: string, visible: boolean) => void;
  onSensorRemove: (sensorId: string) => void;
  onSensorPeriodChange: (
    sensorId: string,
    period: { startDate: string; endDate: string }
  ) => void;
  onToggleSessionOnMap: (route: MobileAirRoute, visible: boolean) => void;
  onSetSensorSessionsVisible: (sensorId: string, visible: boolean) => void;
  /** Affiche la session dans le graphique (et sur la carte si elle était masquée). */
  onFocusRoute: (route: MobileAirRoute) => void;
  /** Survol / focus clavier d'une session : mise en évidence du tracé (null en sortie). */
  onPreviewRoute?: (route: MobileAirRoute | null) => void;
}

/** Œil ouvert / barré : visibilité sur la carte (capteur comme session). */
const EyeIcon: React.FC<{ open: boolean; className?: string }> = ({
  open,
  className,
}) => (
  <svg
    className={className}
    viewBox="0 0 20 20"
    fill="none"
    stroke="currentColor"
    strokeWidth={1.6}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M1.75 10S4.75 4.25 10 4.25 18.25 10 18.25 10 15.25 15.75 10 15.75 1.75 10 1.75 10z" />
    <circle cx="10" cy="10" r="2.5" />
    {!open && <path d="M3 3l14 14" />}
  </svg>
);

/** Courbe : repère de la session affichée dans le graphique. */
const ChartIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg
    className={className}
    viewBox="0 0 20 20"
    fill="none"
    stroke="currentColor"
    strokeWidth={1.8}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M3 3v14h14" />
    <path d="M6 12.5l3-3.5 2.5 2.5L16 6" />
  </svg>
);

const statusTone = (status: MobileAirSensorStatus | undefined): string => {
  switch (status) {
    case "loading":
      return "text-amber-600";
    case "error":
      return "text-red-600";
    case "ready":
      return "text-emerald-600";
    default:
      return "text-[color:var(--fg-muted)]";
  }
};

/**
 * Liste des capteurs MobileAir chargés : visibilité, période, sessions.
 * Deux gestes distincts par session : l'œil l'affiche ou la masque sur la carte,
 * un clic sur la ligne l'affiche dans le graphique (repère bleu « En graphique »).
 */
export const MobileAirManageSection: React.FC<MobileAirManageSectionProps> = ({
  sensorIds,
  allRoutes,
  sensorVisibility,
  sensorStatus,
  sensorPeriods,
  defaultPeriod,
  focusRoute,
  isSessionOnMap,
  onSensorVisibilityChange,
  onSensorRemove,
  onSensorPeriodChange,
  onToggleSessionOnMap,
  onSetSensorSessionsVisible,
  onFocusRoute,
  onPreviewRoute,
}) => {
  const { t } = useTranslation();
  const [expandedId, setExpandedId] = useState<string | null>(
    sensorIds[0] ?? null
  );

  // Panneau fermé pendant un survol : ne pas laisser un halo orphelin sur la carte.
  useEffect(() => () => onPreviewRoute?.(null), [onPreviewRoute]);

  /** Une session ne s'affiche que si son capteur est visible : le rendre visible au besoin. */
  const ensureSensorVisible = (sensorId: string) => {
    if (sensorVisibility[sensorId] === false) {
      onSensorVisibilityChange(sensorId, true);
    }
  };

  if (sensorIds.length === 0) return null;

  return (
    <div
      data-testid="mobileair-manage-section"
      className="border border-[rgb(16_32_56_/_0.09)] rounded-[var(--r-md)] p-3 sm:p-4 space-y-2"
    >
      <h3 className="text-sm font-medium text-[color:var(--fg-muted)] text-center">
        {t("panels.mobileAirManage.title", { count: sensorIds.length })}
      </h3>

      <ul className="space-y-2">
        {sensorIds.map((sensorId) => {
          const expanded = expandedId === sensorId;
          const visible = sensorVisibility[sensorId] !== false;
          const status = sensorStatus[sensorId] ?? "idle";
          const period = sensorPeriods[sensorId] ?? defaultPeriod;
          const sensorRoutes = allRoutes
            .filter((r) => r.sensorId === sensorId)
            .sort(
              (a, b) =>
                new Date(b.startTime).getTime() -
                new Date(a.startTime).getTime()
            );
          const onMapCount = sensorRoutes.filter((r) =>
            isSessionOnMap(r)
          ).length;

          return (
            <li
              key={sensorId}
              className="rounded-[var(--r-md)] border border-[rgb(16_32_56_/_0.09)] bg-white/60"
            >
              <div className="flex items-center gap-1 p-2">
                <button
                  type="button"
                  className="min-h-11 min-w-11 flex items-center justify-center rounded-md text-[color:var(--fg-muted)] hover:bg-black/[0.04]"
                  aria-expanded={expanded}
                  aria-label={t("panels.mobileAirManage.expandSensor", {
                    sensorId,
                  })}
                  onClick={() =>
                    setExpandedId((prev) =>
                      prev === sensorId ? null : sensorId
                    )
                  }
                >
                  <svg
                    className={cn(
                      "h-4 w-4 transition-transform",
                      expanded && "rotate-90"
                    )}
                    viewBox="0 0 20 20"
                    fill="currentColor"
                    aria-hidden="true"
                  >
                    <path
                      fillRule="evenodd"
                      d="M7.21 14.77a.75.75 0 01.02-1.06L11.168 10 7.23 6.29a.75.75 0 111.04-1.08l4.5 4.25a.75.75 0 010 1.08l-4.5 4.25a.75.75 0 01-1.06-.02z"
                      clipRule="evenodd"
                    />
                  </svg>
                </button>

                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium text-[color:var(--fg)]">
                    {sensorId}
                  </div>
                  <div className={cn("text-[10px]", statusTone(status))}>
                    {t(`panels.mobileAirManage.status.${status}`)}
                    {sensorRoutes.length > 0 && (
                      <span className="text-[color:var(--fg-muted)]">
                        {" · "}
                        {t("panels.mobileAirManage.onMapCount", {
                          count: onMapCount,
                          total: sensorRoutes.length,
                        })}
                      </span>
                    )}
                    {status === "loading" && (
                      <span
                        aria-hidden="true"
                        className="ml-1 inline-block h-2.5 w-2.5 animate-spin rounded-full border border-amber-500 border-t-transparent align-middle"
                      />
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  className="min-h-11 min-w-11 flex items-center justify-center rounded-md hover:bg-black/[0.04]"
                  aria-pressed={visible}
                  title={
                    visible
                      ? t("panels.mobileAirManage.hideSensor", { sensorId })
                      : t("panels.mobileAirManage.showSensor", { sensorId })
                  }
                  aria-label={
                    visible
                      ? t("panels.mobileAirManage.hideSensor", { sensorId })
                      : t("panels.mobileAirManage.showSensor", { sensorId })
                  }
                  onClick={() =>
                    onSensorVisibilityChange(sensorId, !visible)
                  }
                >
                  <EyeIcon
                    open={visible}
                    className={cn(
                      "h-4 w-4",
                      visible
                        ? "text-[color:var(--fg)]"
                        : "text-[color:var(--fg-muted)]"
                    )}
                  />
                </button>

                <button
                  type="button"
                  className="min-h-11 min-w-11 flex items-center justify-center rounded-md text-red-600 hover:bg-red-50"
                  aria-label={t("panels.mobileAirManage.removeSensor", {
                    sensorId,
                  })}
                  onClick={() => onSensorRemove(sensorId)}
                >
                  <svg
                    className="h-4 w-4"
                    viewBox="0 0 20 20"
                    fill="currentColor"
                    aria-hidden="true"
                  >
                    <path d="M6.28 5.22a.75.75 0 00-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 101.06 1.06L10 11.06l3.72 3.72a.75.75 0 101.06-1.06L11.06 10l3.72-3.72a.75.75 0 00-1.06-1.06L10 8.94 6.28 5.22z" />
                  </svg>
                </button>
              </div>

              {expanded && (
                <div className="space-y-3 border-t border-[rgb(16_32_56_/_0.06)] px-3 pb-3 pt-2">
                  <div>
                    <p className="mb-1 text-[10px] font-medium text-[color:var(--fg-muted)]">
                      {t("panels.mobileAirManage.periodLabel")}
                    </p>
                    <SensorPeriodEditor
                      period={period}
                      onApply={(next) => onSensorPeriodChange(sensorId, next)}
                      isLoading={status === "loading"}
                    />
                  </div>

                  <div>
                    <div className="mb-1 flex items-center justify-between gap-2">
                      <p className="text-[10px] font-medium text-[color:var(--fg-muted)]">
                        {t("panels.mobileAirManage.sessionsOnMap", {
                          count: sensorRoutes.length,
                        })}
                        {sensorRoutes.length > 0 && (
                          <>
                            {" · "}
                            {t("panels.mobileAirManage.onMapCount", {
                              count: onMapCount,
                              total: sensorRoutes.length,
                            })}
                          </>
                        )}
                      </p>
                      {sensorRoutes.length > 0 && (
                        <div className="flex gap-1">
                          <button
                            type="button"
                            className="min-h-9 rounded px-2 text-[10px] font-medium text-blue-700 hover:bg-blue-50"
                            onClick={() => {
                              ensureSensorVisible(sensorId);
                              onSetSensorSessionsVisible(sensorId, true);
                            }}
                          >
                            {t("panels.mobileAirManage.selectAllSessions")}
                          </button>
                          <button
                            type="button"
                            className="min-h-9 rounded px-2 text-[10px] font-medium text-[color:var(--fg-muted)] hover:bg-black/[0.04]"
                            onClick={() =>
                              onSetSensorSessionsVisible(sensorId, false)
                            }
                          >
                            {t("panels.mobileAirManage.selectNoSessions")}
                          </button>
                        </div>
                      )}
                    </div>
                    {sensorRoutes.length === 0 ? (
                      <p className="text-xs text-[color:var(--fg-muted)]">
                        {status === "error"
                          ? t("panels.mobileAirManage.sensorError")
                          : t("panels.mobileAirManage.noSessions")}
                      </p>
                    ) : (
                      <>
                        <p className="mb-1.5 text-[10px] text-[color:var(--fg-muted)]">
                          {t("panels.mobileAirManage.sessionsHint")}
                        </p>
                        <ul className="max-h-48 space-y-1 overflow-y-auto">
                          {sensorRoutes.map((route) => {
                            const onMap = isSessionOnMap(route);
                            // Tracé réellement dessiné : session cochée et capteur visible
                            const drawn = onMap && visible;
                            const isFocus =
                              focusRoute?.sensorId === route.sensorId &&
                              focusRoute?.sessionId === route.sessionId;
                            return (
                              <li
                                key={`${route.sensorId}-${route.sessionId}`}
                                data-testid="mobileair-session-row"
                                className={cn(
                                  "relative flex items-stretch rounded-md border transition-colors duration-300",
                                  isFocus
                                    ? "border-blue-400 bg-blue-50"
                                    : "border-[rgb(16_32_56_/_0.09)] hover:bg-black/[0.03]"
                                )}
                                onMouseEnter={() => onPreviewRoute?.(route)}
                                onMouseLeave={() => onPreviewRoute?.(null)}
                              >
                                <span
                                  aria-hidden="true"
                                  className={cn(
                                    "absolute inset-y-1 left-0 w-1 rounded-full bg-blue-600 transition-opacity duration-300",
                                    isFocus ? "opacity-100" : "opacity-0"
                                  )}
                                />
                                <button
                                  type="button"
                                  className={cn(
                                    "min-w-0 flex-1 rounded-l-md py-1.5 pl-3 pr-1 text-left text-xs transition-opacity duration-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-500",
                                    !drawn && !isFocus && "opacity-60"
                                  )}
                                  aria-current={isFocus ? "true" : undefined}
                                  title={t(
                                    "panels.mobileAirManage.showSessionInChart",
                                    { sessionId: route.sessionId }
                                  )}
                                  onClick={() => {
                                    ensureSensorVisible(sensorId);
                                    onFocusRoute(route);
                                  }}
                                  onFocus={() => onPreviewRoute?.(route)}
                                  onBlur={() => onPreviewRoute?.(null)}
                                >
                                  <span className="flex items-center gap-1.5">
                                    {isFocus && (
                                      <ChartIcon className="h-3.5 w-3.5 shrink-0 text-blue-600" />
                                    )}
                                    <span className="truncate font-medium text-[color:var(--fg)]">
                                      {t("panels.mobileAirDetail.sessionLabel", {
                                        sessionId: route.sessionId,
                                      })}
                                    </span>
                                    {isFocus && (
                                      <span className="shrink-0 rounded-full bg-blue-600 px-1.5 py-px text-[10px] font-medium text-white">
                                        {t("panels.mobileAirManage.inChartBadge")}
                                      </span>
                                    )}
                                  </span>
                                  <span className="mt-0.5 flex items-center gap-1.5 text-[10px] text-[color:var(--fg-muted)]">
                                    <span>
                                      {new Date(route.startTime).toLocaleString()}
                                    </span>
                                    <MobileAirMovingBadge moving={route.moving} />
                                  </span>
                                </button>
                                <button
                                  type="button"
                                  className={cn(
                                    "flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-r-md hover:bg-black/[0.05]",
                                    drawn
                                      ? "text-[color:var(--fg)]"
                                      : "text-[color:var(--fg-muted)]"
                                  )}
                                  aria-pressed={onMap}
                                  aria-label={
                                    onMap
                                      ? t("panels.mobileAirManage.hideSessionOnMap", {
                                          sessionId: route.sessionId,
                                        })
                                      : t("panels.mobileAirManage.showSessionOnMap", {
                                          sessionId: route.sessionId,
                                        })
                                  }
                                  title={
                                    onMap
                                      ? t("panels.mobileAirManage.hideSessionOnMap", {
                                          sessionId: route.sessionId,
                                        })
                                      : t("panels.mobileAirManage.showSessionOnMap", {
                                          sessionId: route.sessionId,
                                        })
                                  }
                                  onClick={() => {
                                    if (!onMap) ensureSensorVisible(sensorId);
                                    onToggleSessionOnMap(route, !onMap);
                                  }}
                                >
                                  <EyeIcon open={onMap} className="h-4 w-4" />
                                </button>
                              </li>
                            );
                          })}
                        </ul>
                      </>
                    )}
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {/* Annonce du changement de session du graphique (ex. après avoir masqué celle affichée) */}
      <p className="sr-only" aria-live="polite">
        {focusRoute
          ? t("panels.mobileAirManage.chartFocusAnnouncement", {
              sessionId: focusRoute.sessionId,
            })
          : ""}
      </p>
    </div>
  );
};

const SensorPeriodEditor: React.FC<{
  period: { startDate: string; endDate: string };
  onApply: (period: { startDate: string; endDate: string }) => void;
  isLoading: boolean;
}> = ({ period, onApply, isLoading }) => {
  const { t } = useTranslation();
  const [timeRange, setTimeRange] = useState<TimeRange>(() => ({
    type: "custom",
    custom: {
      startDate: period.startDate.slice(0, 10),
      endDate: period.endDate.slice(0, 10),
    },
  }));

  return (
    <div className="space-y-2">
      <HistoricalTimeRangeSelector
        timeRange={timeRange}
        onTimeRangeChange={setTimeRange}
        customRangePresentation="inline"
      />
      <button
        type="button"
        disabled={isLoading}
        className={cn(
          "min-h-11 w-full rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
          isLoading
            ? "cursor-not-allowed bg-black/[0.06] text-[color:var(--fg-muted)]"
            : "bg-blue-600 text-white hover:bg-blue-700"
        )}
        onClick={() => {
          const resolved = resolveTimeRange(timeRange);
          onApply(resolved);
        }}
      >
        {t("panels.mobileAirManage.applyPeriod")}
      </button>
    </div>
  );
};

export default MobileAirManageSection;
