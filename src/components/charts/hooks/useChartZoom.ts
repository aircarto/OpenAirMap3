import { useCallback, useRef, useState } from "react";
import type * as am5xy from "@amcharts/amcharts5/xy";
import { isWindowZoomed, scaleZoomWindow } from "../utils/chartZoom";

interface Disposer {
  dispose: () => void;
}

/**
 * Zoom d'un graphique amCharts piloté par des boutons, et suivi de l'état
 * « zoomé » (molette, pincement, rail, boutons) pour n'afficher
 * « Tout afficher » que lorsqu'il sert.
 *
 * `attach(chart)` branche le suivi sur un graphique créé ; il renvoie de quoi
 * le débrancher. Rebrancher sur un nouveau graphique débranche l'ancien.
 */
export const useChartZoom = () => {
  const chartRef = useRef<am5xy.XYChart | null>(null);
  const detachRef = useRef<(() => void) | null>(null);
  const [isZoomed, setIsZoomed] = useState(false);

  const detach = useCallback(() => {
    detachRef.current?.();
    detachRef.current = null;
  }, []);

  const attach = useCallback(
    (chart: am5xy.XYChart) => {
      detach();
      chartRef.current = chart;
      setIsZoomed(false);

      const axes: am5xy.Axis<am5xy.AxisRenderer>[] = [];
      chart.xAxes.each((axis) => axes.push(axis));
      chart.yAxes.each((axis) => axes.push(axis));

      const update = () => {
        const zoomed = axes.some((axis) =>
          isWindowZoomed({
            start: axis.get("start") ?? 0,
            end: axis.get("end") ?? 1,
          })
        );
        setIsZoomed((previous) => (previous === zoomed ? previous : zoomed));
      };

      const disposers: Disposer[] = [];
      axes.forEach((axis) => {
        disposers.push(axis.on("start", update), axis.on("end", update));
      });

      detachRef.current = () => {
        if (!chart.isDisposed()) {
          disposers.forEach((disposer) => disposer.dispose());
        }
        if (chartRef.current === chart) {
          chartRef.current = null;
          setIsZoomed(false);
        }
      };
      return detach;
    },
    [detach]
  );

  /** Graphique branché et toujours vivant, sinon null. */
  const liveChart = () => {
    const chart = chartRef.current;
    return chart && !chart.isDisposed() ? chart : null;
  };

  // Boutons de zoom : sur l'axe du temps, autour du centre de la vue.
  const zoomTimeAxis = useCallback((factor: number) => {
    const xAxis = liveChart()?.xAxes.getIndex(0);
    if (!xAxis) return;
    const next = scaleZoomWindow(
      { start: xAxis.get("start") ?? 0, end: xAxis.get("end") ?? 1 },
      factor
    );
    xAxis.zoom(next.start, next.end);
  }, []);

  const zoomIn = useCallback(() => zoomTimeAxis(0.5), [zoomTimeAxis]);
  const zoomOut = useCallback(() => zoomTimeAxis(2), [zoomTimeAxis]);
  // Tout afficher : tous les axes, y compris un zoom fait au rail vertical.
  const resetZoom = useCallback(() => {
    liveChart()?.zoomOut();
  }, []);

  return { attach, isZoomed, zoomIn, zoomOut, resetZoom };
};
