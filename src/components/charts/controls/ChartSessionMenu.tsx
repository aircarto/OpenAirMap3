import React, { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "../../../lib/utils";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "../../ui/dropdown-menu";
import {
  chartQueryTriggerClass,
  chartQueryTriggerLabelClass,
  chartQueryTriggerValueClass,
} from "../../controls/chartSegmentStyles";
import type { MobileAirRoute } from "../../../types";
import ChartQueryChevron from "./ChartQueryChevron";

interface ChartSessionMenuProps {
  /** Sessions chargées, tous capteurs confondus. */
  routes: MobileAirRoute[];
  /** Session affichée dans le graphique. */
  current: MobileAirRoute;
  onSelect: (route: MobileAirRoute) => void;
  /** Durée lisible d'une session, en minutes. */
  formatDuration: (minutes: number) => string;
  disabled?: boolean;
}

const sessionKey = (route: MobileAirRoute): string =>
  `${route.sensorId}::${route.sessionId}`;

/**
 * Menu Session du graphique MobileAir. Un capteur mobile n'a pas de période
 * propre au graphique : l'unité est la session (un trajet). Le menu tient la
 * place de Période dans les autres panneaux, avec le même déclencheur.
 *
 * Sessions groupées par capteur quand plusieurs capteurs sont chargés, les
 * plus récentes d'abord.
 */
const ChartSessionMenu: React.FC<ChartSessionMenuProps> = ({
  routes,
  current,
  onSelect,
  formatDuration,
  disabled = false,
}) => {
  const { t, i18n } = useTranslation();

  const formatStart = useMemo(() => {
    const format = new Intl.DateTimeFormat(i18n.language || "fr", {
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });
    return (route: MobileAirRoute) => format.format(new Date(route.startTime));
  }, [i18n.language]);

  const groups = useMemo(() => {
    const bySensor = new Map<string, MobileAirRoute[]>();
    routes.forEach((route) => {
      const list = bySensor.get(route.sensorId) ?? [];
      list.push(route);
      bySensor.set(route.sensorId, list);
    });
    return Array.from(bySensor.entries()).map(([sensorId, list]) => ({
      sensorId,
      routes: [...list].sort(
        (a, b) =>
          new Date(b.startTime).getTime() - new Date(a.startTime).getTime()
      ),
    }));
  }, [routes]);

  const byKey = useMemo(
    () => new Map(routes.map((route) => [sessionKey(route), route])),
    [routes]
  );

  const describe = (route: MobileAirRoute) =>
    `${formatStart(route)} · ${formatDuration(route.duration)}`;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          disabled={disabled}
          className={cn(chartQueryTriggerClass, "flex-1")}
          data-testid="chart-session-trigger"
          data-session-key={sessionKey(current)}
        >
          <span className={chartQueryTriggerLabelClass}>
            {t("chart.session.label")}
          </span>
          <span className={chartQueryTriggerValueClass}>{describe(current)}</span>
          <ChartQueryChevron />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        sideOffset={6}
        className="max-h-[min(60vh,24rem)] w-72 overflow-y-auto"
        data-testid="chart-session-menu"
      >
        <DropdownMenuRadioGroup
          value={sessionKey(current)}
          onValueChange={(value) => {
            const route = byKey.get(value);
            if (route) onSelect(route);
          }}
        >
          {groups.map((group, index) => (
            <React.Fragment key={group.sensorId}>
              {groups.length > 1 ? (
                <>
                  {index > 0 ? <DropdownMenuSeparator /> : null}
                  <DropdownMenuLabel className="px-3 py-1.5 text-[11px] font-medium uppercase tracking-wide text-gray-500">
                    {t("chart.session.sensorGroup", {
                      sensorId: group.sensorId,
                    })}
                  </DropdownMenuLabel>
                </>
              ) : null}
              {group.routes.map((route) => (
                <DropdownMenuRadioItem
                  key={sessionKey(route)}
                  value={sessionKey(route)}
                  data-session-key={sessionKey(route)}
                  className="cursor-pointer py-2 pe-3 ps-8"
                >
                  <span className="flex flex-col gap-0.5">
                    <span className="text-[13px]">{describe(route)}</span>
                    <span className="text-[11px] text-gray-500">
                      {t("panels.mobileAirDetail.pointsCount", {
                        count: route.points.length,
                      })}
                    </span>
                  </span>
                </DropdownMenuRadioItem>
              ))}
            </React.Fragment>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

export default ChartSessionMenu;
