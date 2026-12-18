/**
 * Hook pour gérer la création et la mise à jour du graphique amCharts
 */

import { useCallback, useEffect, useRef, useState } from "react";
import i18n from "i18next";
import * as am5 from "@amcharts/amcharts5";
import * as am5xy from "@amcharts/amcharts5/xy";
import am5themes_Animated from "@amcharts/amcharts5/themes/Animated";
import { SeriesConfig } from "../utils/historicalChartConfig";
import {
  createLineSeries,
  addThresholdZones,
  setupLegend,
  getPrimaryPlaybackDataKey,
  findNearestPlaybackPoint,
  getPlaybackMarkerSeriesId,
  createSlimYScrollbar,
} from "../utils/amChartsHelpers";
import {
  getHistoricalAxisRange,
  parseHistoricalAxisDate,
} from "../../../utils/historicalTimeRange";
import type { DeviceLocationStay } from "../../../types";
import {
  getLocationChangeMarkers,
  getLocationHighlightBands,
} from "../utils/deviceLocationChartOverlays";
import { isWindowZoomed, scaleZoomWindow } from "../utils/chartZoom";

const applyFixedXAxisRange = (
  xAxis: am5xy.DateAxis<am5xy.AxisRenderer>,
  minStr?: string,
  maxStr?: string,
  zoomToFullRange = true,
  timeStep?: string,
  dataPoints?: Array<{ timestampValue?: number }>
): boolean => {
  if (!minStr || !maxStr) {
    xAxis.set("strictMinMax", false);
    xAxis.set("min", undefined);
    xAxis.set("max", undefined);
    xAxis.set("extraMin", 0);
    xAxis.set("extraMax", 0);
    return false;
  }

  const range = getHistoricalAxisRange(minStr, maxStr, timeStep, dataPoints);
  if (!range) {
    return false;
  }

  xAxis.set("strictMinMax", true);
  xAxis.set("min", range.min);
  xAxis.set("max", range.max);
  xAxis.set("extraMin", 0.01);
  xAxis.set("extraMax", 0.01);

  if (zoomToFullRange) {
    try {
      xAxis.zoomToDates(new Date(range.min), new Date(range.max));
    } catch {
      // Ignorer les erreurs de zoom
    }
  }

  return true;
};

interface UseAmChartsChartProps {
  containerRef: React.RefObject<HTMLDivElement | null>;
  containerId: string;
  chartData: any[];
  amChartsData: any[];
  seriesConfigs: SeriesConfig[];
  unitKeys: string[];
  commonThresholds: any | null;
  xAxisDateFormat: { type: string; format: (date: Date) => string };
  chartMargins: { top: number; right: number; left: number; bottom: number };
  isMobile: boolean;
  isLandscapeMobile: boolean;
  stationInfo: any | null;
  timeStep?: string;
  xAxisMin?: string;
  xAxisMax?: string;
  playbackMarkerDate?: string;
  source?: string;
  selectedPollutants?: string[];
  showRawData?: boolean;
  /** Sites successifs AtmoMicro (séparateurs verticaux). */
  locationStays?: DeviceLocationStay[];
  /** Site survolé / sélectionné (bande légère). */
  highlightedLocationId?: string | null;
}

export const useAmChartsChart = ({
  containerRef,
  containerId,
  chartData,
  amChartsData,
  seriesConfigs,
  unitKeys,
  commonThresholds,
  xAxisDateFormat,
  chartMargins,
  isMobile,
  isLandscapeMobile,
  stationInfo,
  timeStep,
  xAxisMin,
  xAxisMax,
  playbackMarkerDate,
  source = "",
  selectedPollutants = [],
  showRawData = true,
  locationStays = [],
  highlightedLocationId = null,
}: UseAmChartsChartProps) => {
  const chartRef = useRef<am5xy.XYChart | null>(null);
  const rootRef = useRef<am5.Root | null>(null);
  // Graphique zoomé sur l'un de ses axes : commande l'affichage du bouton
  // « Tout afficher ».
  const [isZoomed, setIsZoomed] = useState(false);
  const xAxisDateFormatRef = useRef<{ format: (date: Date) => string } | null>(
    null
  );
  const unitKeysRef = useRef<string[]>(unitKeys);
  const seriesConfigsRef = useRef<SeriesConfig[]>(seriesConfigs);
  const xAxisMinRef = useRef(xAxisMin);
  const xAxisMaxRef = useRef(xAxisMax);
  const timeStepRef = useRef(timeStep);
  // Dernier jeu de données connu : les mises à jour différées (setTimeout) doivent
  // TOUJOURS repartir de cette ref et jamais de la valeur capturée dans leur closure,
  // sinon un jeu obsolète peut écraser des données déjà appliquées.
  const amChartsDataRef = useRef(amChartsData);
  unitKeysRef.current = unitKeys;
  seriesConfigsRef.current = seriesConfigs;
  xAxisMinRef.current = xAxisMin;
  xAxisMaxRef.current = xAxisMax;
  timeStepRef.current = timeStep;
  amChartsDataRef.current = amChartsData;

  // Mettre à jour la ref du formatter quand xAxisDateFormat change
  useEffect(() => {
    xAxisDateFormatRef.current = xAxisDateFormat;
  }, [xAxisDateFormat]);

  // Création du graphique.
  // Dépend de la présence de données : quand il n'y en a pas, HistoricalChart
  // n'affiche pas le conteneur DOM et la création est impossible. L'effet doit
  // donc être rejoué dès que des données arrivent (et le graphique détruit quand
  // elles disparaissent), sinon le graphique ne serait jamais créé pour cette
  // instance et resterait vide définitivement.
  const hasChartData = chartData.length > 0;
  useEffect(() => {
    if (!hasChartData) {
      return;
    }

    if (!containerRef.current) {
      console.warn("[HistoricalChart] Conteneur DOM non disponible");
      return;
    }

    if (rootRef.current && chartRef.current) {
      return;
    }

    // Créer le root amCharts
    const root = am5.Root.new(containerId);
    rootRef.current = root;

    // Appliquer le thème animé
    root.setThemes([am5themes_Animated.new(root)]);

    // Créer le graphique XY
    const chart = root.container.children.push(
      am5xy.XYChart.new(root, {
        panX: true,
        // Pas de glissement vertical : l'axe Y a son rail de zoom dédié.
        panY: false,
        wheelX: "panX",
        // Molette : zoom sur l'axe X. Sans Ctrl/⌘, useCtrlWheelZoom arrête
        // l'événement avant amCharts pour laisser défiler le panneau.
        wheelY: "zoomX",
        pinchZoomX: true,
        pinchZoomY: false, // Zoom Y dédié via le rail fin (scrollbarY)
        layout: root.verticalLayout,
        paddingTop: chartMargins.top,
        paddingRight: chartMargins.right,
        paddingBottom: chartMargins.bottom,
        paddingLeft: chartMargins.left,
      })
    );
    chartRef.current = chart;

    // Créer l'axe X (dates)
    // IMPORTANT: baseInterval doit correspondre à la granularité des données
    // pour que les gaps fonctionnent correctement avec connect: false
    let baseInterval: {
      timeUnit: "minute" | "hour" | "day" | "second";
      count: number;
    };
    if (timeStep === "quartHeure") {
      baseInterval = { timeUnit: "minute", count: 15 };
    } else if (timeStep === "heure") {
      baseInterval = { timeUnit: "hour", count: 1 };
    } else if (timeStep === "jour") {
      baseInterval = { timeUnit: "day", count: 1 };
    } else {
      // Par défaut, utiliser la seconde pour les données non agrégées
      baseInterval = { timeUnit: "second", count: 1 };
    }

    const xAxis = chart.xAxes.push(
      am5xy.DateAxis.new(root, {
        baseInterval: baseInterval,
        renderer: am5xy.AxisRendererX.new(root, {
          minGridDistance: isMobile ? 70 : 50,
          cellStartLocation: 0,
          cellEndLocation: 1,
        }),
      })
    );

    applyFixedXAxisRange(xAxis, xAxisMin, xAxisMax, true, timeStep, amChartsData);

    // Configurer la grille verticale
    xAxis.get("renderer").grid.template.setAll({
      stroke: am5.color("#e0e0e0"),
      strokeDasharray: [3, 3],
      location: 0,
      strokeOpacity: 0.5,
    });

    // Formatter personnalisé pour l'axe X
    xAxis
      .get("renderer")
      .labels.template.adapters.add("text", (text, target) => {
        if (target.dataItem) {
          const value = (target.dataItem as any).get("value");
          if (value) {
            const date =
              typeof value === "number"
                ? new Date(value)
                : new Date(String(value));
            if (!isNaN(date.getTime()) && xAxisDateFormatRef.current) {
              return xAxisDateFormatRef.current.format(date);
            }
          }
        }
        return text;
      });

    // Configurer la taille de police et la rotation selon le mode
    xAxis.get("renderer").labels.template.setAll({
      fontSize: isMobile ? 7 : isLandscapeMobile ? 9 : 12,
      fill: am5.color("#666"),
      rotation: isMobile ? 0 : -45,
      centerY: am5.p50,
      centerX: am5.p50,
    });

    // Créer les axes Y
    const yAxisMap = new Map<string, am5xy.ValueAxis<am5xy.AxisRendererY>>();

    unitKeys.forEach((unit, unitIndex) => {
      const yAxisId = unitIndex === 0 ? "left" : "right";
      const yAxis = chart.yAxes.push(
        am5xy.ValueAxis.new(root, {
          id: yAxisId,
          min: 0,
          renderer: am5xy.AxisRendererY.new(root, {
            opposite: yAxisId === "right",
          }),
        })
      );

      // Label axe droit uniquement ; l'axe gauche a son label à part (Label → Rail → Graduation)
      if (yAxisId === "right") {
        yAxis.children.push(
          am5.Label.new(root, {
            rotation: -90,
            text: i18n.t("chart.concentrationLabel", { unit }),
            y: am5.p50,
            centerX: am5.p50,
            fontSize: isMobile ? 8 : isLandscapeMobile ? 10 : 12,
          })
        );
      }

      // Configurer la taille de police
      yAxis.get("renderer").labels.template.setAll({
        fontSize: isMobile ? 9 : isLandscapeMobile ? 10 : 12,
      });

      yAxisMap.set(yAxisId, yAxis as am5xy.ValueAxis<am5xy.AxisRendererY>);
    });

    // Configurer la grille horizontale
    yAxisMap.forEach((yAxis) => {
      yAxis.get("renderer").grid.template.setAll({
        stroke: am5.color("#e0e0e0"),
        strokeDasharray: [3, 3],
      });
    });

    // Ajouter les zones colorées des seuils
    if (commonThresholds) {
      addThresholdZones(yAxisMap, commonThresholds);
    }

    // Créer les séries de données
    seriesConfigs.forEach((seriesConfig) => {
      const yAxis = yAxisMap.get(seriesConfig.yAxisId);
      if (!yAxis) {
        console.warn(
          `[HistoricalChart] Axe Y "${seriesConfig.yAxisId}" non trouvé pour la série "${seriesConfig.dataKey}"`
        );
        return;
      }

      createLineSeries(
        root,
        chart,
        xAxis as am5xy.DateAxis<am5xy.AxisRendererX>,
        yAxis,
        seriesConfig,
        amChartsData,
        timeStep
      );
    });

    // Rail Y fin : zoom/pan vertical uniquement (indépendant de Ctrl+glisser = zoom X)
    const scrollbarY = createSlimYScrollbar(root, {
      top: chartMargins.top,
      bottom: chartMargins.bottom,
    });
    chart.set("scrollbarY", scrollbarY);
    chart.leftAxesContainer.children.push(scrollbarY);

    // Suivre le zoom des axes (molette, pincement, rail Y, boutons) pour
    // n'afficher « Tout afficher » que lorsqu'il sert.
    const zoomableAxes: am5xy.Axis<am5xy.AxisRenderer>[] = [xAxis];
    chart.yAxes.each((axis) => zoomableAxes.push(axis));
    const updateZoomState = () => {
      const zoomed = zoomableAxes.some((axis) =>
        isWindowZoomed({
          start: axis.get("start") ?? 0,
          end: axis.get("end") ?? 1,
        })
      );
      setIsZoomed((previous) => (previous === zoomed ? previous : zoomed));
    };
    zoomableAxes.forEach((axis) => {
      axis.on("start", updateZoomState);
      axis.on("end", updateZoomState);
    });

    // Ordre axe gauche : Label → Rail → Graduation
    if (unitKeys.length > 0) {
      const yAxisLabel = am5.Label.new(root, {
        rotation: -90,
        text: i18n.t("chart.concentrationLabel", { unit: unitKeys[0] }),
        y: am5.p50,
        centerX: am5.p50,
        fontSize: isMobile ? 8 : isLandscapeMobile ? 10 : 12,
      });
      chart.leftAxesContainer.children.insertIndex(0, yAxisLabel);
      chart.leftAxesContainer.children.moveValue(scrollbarY, 1);
    }

    // Créer le curseur : par défaut pas de zoom au drag (le drag sert au déplacement)
    // Ctrl maintenu => zoom X uniquement (le Y reste piloté par le rail)
    const cursor = chart.set(
      "cursor",
      am5xy.XYCursor.new(root, {
        behavior: "none",
        xAxis: xAxis,
      })
    );

    if (chart.series.length > 0) {
      cursor.set("snapToSeries", chart.series.values);
    }
    cursor.lineY.set("visible", false);
    cursor.lineX.set("visible", true);

    // Basculer le mode du curseur selon Ctrl :
    // - Ctrl enfoncé => zoom temporel (X)
    // - Ctrl relâché => drag = pan
    const setCursorBehaviorFromCtrl = (ctrlPressed: boolean) => {
      cursor.set("behavior", ctrlPressed ? "zoomX" : "none");
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey) {
        setCursorBehaviorFromCtrl(true);
      }
    };

    const handleKeyUp = (event: KeyboardEvent) => {
      // Quand Ctrl est relâché, revenir en mode déplacement
      if (!event.ctrlKey) {
        setCursorBehaviorFromCtrl(false);
      }
    };

    const handleWindowBlur = () => {
      // Sécurité : si la fenêtre perd le focus avec Ctrl appuyé,
      // on force le retour au mode déplacement.
      setCursorBehaviorFromCtrl(false);
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);
    window.addEventListener("blur", handleWindowBlur);

    // Créer la légende
    setupLegend(root, chart, seriesConfigs, isMobile);

    // Suivre les changements de taille du conteneur (flex-grow, fullscreen,
    // ouverture de sections) : sans cela amCharts garde souvent la taille initiale.
    const resizeObserver = new ResizeObserver(() => {
      root.resize();
    });
    resizeObserver.observe(containerRef.current);

    // Nettoyage au démontage
    return () => {
      resizeObserver.disconnect();
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
      window.removeEventListener("blur", handleWindowBlur);
      if (rootRef.current) {
        rootRef.current.dispose();
        rootRef.current = null;
        chartRef.current = null;
      }
      setIsZoomed(false);
      // Le graphique est détruit : les mémos de comparaison doivent repartir de
      // zéro pour que les données et les séries soient bien réappliquées si un
      // nouveau graphique est créé.
      lastAmChartsDataRef.current = "";
      lastSeriesConfigsRef.current = "";
      isUpdatingRef.current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- création/destruction pilotée par la disponibilité des données ; mises à jour via les autres effets et i18n.on
  }, [hasChartData]);

  useEffect(() => {
    if (!chartRef.current) return;

    const xAxis = chartRef.current.xAxes.getIndex(
      0
    ) as am5xy.DateAxis<am5xy.AxisRendererX>;

    if (!xAxis) return;

    applyFixedXAxisRange(
      xAxis,
      xAxisMin,
      xAxisMax,
      true,
      timeStep,
      amChartsData
    );
  }, [xAxisMin, xAxisMax, timeStep, amChartsData]);

  // Mettre à jour les labels de l'axe Y et la légende quand la langue change (au re-render)
  useEffect(() => {
    if (!chartRef.current || !unitKeys.length) return;
    const chart = chartRef.current;
    // Label axe gauche : dans leftAxesContainer à l'index 0
    if (unitKeys[0]) {
      const leftLabel = chart.leftAxesContainer.children.values[0];
      if (leftLabel && typeof (leftLabel as any).set === "function") {
        (leftLabel as any).set("text", i18n.t("chart.concentrationLabel", { unit: unitKeys[0] }));
      }
    }
    // Labels axes droits : dans yAxis.children
    chart.yAxes.values.forEach((yAxis, index) => {
      if (index === 0) return; // gauche déjà traité
      const unit = unitKeys[index];
      if (unit && yAxis.children && yAxis.children.length > 0) {
        const label = yAxis.children.values[0];
        if (label && typeof (label as any).set === "function") {
          (label as any).set("text", i18n.t("chart.concentrationLabel", { unit }));
        }
      }
    });
    // Noms des séries et légende
    if (seriesConfigs.length > 0) {
      chart.series.values.forEach((series, i) => {
        const name = seriesConfigs[i]?.name ?? (series as any).get("name");
        if (name != null) (series as any).set("name", name);
      });
      chart.children.each((child) => {
        if (child instanceof am5.Legend) {
          (child as am5.Legend).data.setAll(chart.series.values);
        }
      });
    }
  }, [unitKeys, seriesConfigs]);

  // Mise à jour des labels et légende au changement de langue (sans dépendre du re-render)
  useEffect(() => {
    const updateChartLanguage = () => {
      const chart = chartRef.current;
      const units = unitKeysRef.current;
      const configs = seriesConfigsRef.current;
      if (!chart || !units.length) return;

      // Label axe gauche
      if (units[0]) {
        const leftLabel = chart.leftAxesContainer.children.values[0];
        if (leftLabel && typeof (leftLabel as any).set === "function") {
          (leftLabel as any).set("text", i18n.t("chart.concentrationLabel", { unit: units[0] }));
        }
      }
      // Labels axes droits
      chart.yAxes.values.forEach((yAxis, index) => {
        if (index === 0) return;
        const unit = units[index];
        if (unit && yAxis.children && yAxis.children.length > 0) {
          const label = yAxis.children.values[0];
          if (label && typeof (label as any).set === "function") {
            (label as any).set("text", i18n.t("chart.concentrationLabel", { unit }));
          }
        }
      });
      // Noms des séries et légende
      if (configs.length > 0) {
        chart.series.values.forEach((series, i) => {
          const name = configs[i]?.name ?? (series as any).get("name");
          if (name != null) (series as any).set("name", name);
        });
        chart.children.each((child) => {
          if (child instanceof am5.Legend) {
            (child as am5.Legend).data.setAll(chart.series.values);
          }
        });
      }
    };

    i18n.on("languageChanged", updateChartLanguage);
    return () => {
      i18n.off("languageChanged", updateChartLanguage);
    };
  }, []);

  // Ref pour mémoriser les dernières données et éviter les mises à jour inutiles
  const lastAmChartsDataRef = useRef<string>("");
  const isUpdatingRef = useRef(false);
  const updateTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const zoomTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Mise à jour des données sans recréer le graphique
  useEffect(() => {
    if (!chartRef.current || !rootRef.current || !amChartsData.length) return;

    // Créer une clé de comparaison basée sur le contenu
    const dataKey = JSON.stringify(amChartsData);

    // Si les données n'ont pas changé, ne pas mettre à jour
    if (lastAmChartsDataRef.current === dataKey) {
      return;
    }

    // Si une mise à jour est déjà en cours, annuler le timeout précédent et programmer une nouvelle mise à jour
    if (isUpdatingRef.current) {
      if (updateTimeoutRef.current) {
        clearTimeout(updateTimeoutRef.current);
      }
      // Programmer une mise à jour après un court délai
      updateTimeoutRef.current = setTimeout(() => {
        updateTimeoutRef.current = null;
        // Toujours repartir des données les plus récentes (ref), jamais de la
        // closure : de nouvelles données peuvent être arrivées pendant l'attente.
        const latestData = amChartsDataRef.current;
        const currentDataKey = JSON.stringify(latestData);
        if (lastAmChartsDataRef.current !== currentDataKey) {
          lastAmChartsDataRef.current = currentDataKey;
          isUpdatingRef.current = false;
          // Déclencher une mise à jour en modifiant une dépendance fictive
          // En fait, on va juste mettre à jour directement
          if (chartRef.current && rootRef.current) {
            const chart = chartRef.current;
            const xAxis = chart.xAxes.getIndex(
              0
            ) as am5xy.DateAxis<am5xy.AxisRendererX>;
            if (xAxis) {
              chart.series.values.forEach((lineSeries) => {
                (lineSeries as am5xy.LineSeries).data.setAll(latestData);
              });
              if (xAxisMinRef.current && xAxisMaxRef.current) {
                applyFixedXAxisRange(
                  xAxis,
                  xAxisMinRef.current,
                  xAxisMaxRef.current,
                  true,
                  timeStepRef.current,
                  latestData
                );
              }
            }
          }
        }
      }, 100);
      return;
    }

    // Annuler tout timeout précédent
    if (updateTimeoutRef.current) {
      clearTimeout(updateTimeoutRef.current);
      updateTimeoutRef.current = null;
    }

    isUpdatingRef.current = true;
    lastAmChartsDataRef.current = dataKey;

    const chart = chartRef.current;
    const xAxis = chart.xAxes.getIndex(
      0
    ) as am5xy.DateAxis<am5xy.AxisRendererX>;
    if (!xAxis) {
      isUpdatingRef.current = false;
      return;
    }

    const hasFixedHistoricalRange = Boolean(
      xAxisMinRef.current && xAxisMaxRef.current
    );

    // Préserver l'état du zoom uniquement hors mode historique figé
    let zoomStart: number | undefined;
    let zoomEnd: number | undefined;
    if (!hasFixedHistoricalRange) {
      try {
        const start = (xAxis as any).getPrivate("start");
        const end = (xAxis as any).getPrivate("end");
        if (start !== undefined && end !== undefined) {
          zoomStart = start as number;
          zoomEnd = end as number;
        }
      } catch {
        // Ignorer si on ne peut pas récupérer le zoom
      }
    }

    // Mettre à jour les données de chaque série
    chart.series.values.forEach((lineSeries) => {
      (lineSeries as am5xy.LineSeries).data.setAll(amChartsData);
    });

    // Restaurer le zoom ou cadrer sur toute la période historique
    zoomTimeoutRef.current = setTimeout(() => {
      zoomTimeoutRef.current = null;
      try {
        if (hasFixedHistoricalRange) {
          applyFixedXAxisRange(
            xAxis,
            xAxisMinRef.current,
            xAxisMaxRef.current,
            true,
            timeStepRef.current,
            amChartsDataRef.current
          );
        } else if (zoomStart !== undefined && zoomEnd !== undefined) {
          xAxis.zoomToDates(new Date(zoomStart), new Date(zoomEnd));
        }
      } catch {
        // Ignorer les erreurs de zoom
      }
      isUpdatingRef.current = false;
    }, 10);

    // Nettoyage au démontage
    return () => {
      if (updateTimeoutRef.current) {
        clearTimeout(updateTimeoutRef.current);
        updateTimeoutRef.current = null;
      }
      if (zoomTimeoutRef.current) {
        clearTimeout(zoomTimeoutRef.current);
        zoomTimeoutRef.current = null;
        isUpdatingRef.current = false;
      }
    };
  }, [amChartsData]);

  // Ref pour mémoriser la dernière configuration des séries
  const lastSeriesConfigsRef = useRef<string>("");
  const seriesDataTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Annuler la mise à jour différée des séries au démontage
  useEffect(() => {
    return () => {
      if (seriesDataTimeoutRef.current) {
        clearTimeout(seriesDataTimeoutRef.current);
        seriesDataTimeoutRef.current = null;
      }
    };
  }, []);

  // Mise à jour des séries (quand la configuration change)
  useEffect(() => {
    if (!chartRef.current || !rootRef.current || !seriesConfigs.length) return;

    // Créer une clé de comparaison pour la configuration
    // IMPORTANT: Inclure timeStep car il affecte connectNulls qui change le comportement des séries
    const seriesConfigsKey = JSON.stringify({
      configs: seriesConfigs.map((s) => ({
        dataKey: s.dataKey,
        name: s.name,
        yAxisId: s.yAxisId,
        connectNulls: s.connectNulls,
        strokeDasharray: s.strokeDasharray,
      })),
      timeStep, // Inclure timeStep car il affecte connectNulls
    });

    // Si la configuration n'a pas changé, ne pas recréer les séries
    if (lastSeriesConfigsRef.current === seriesConfigsKey) {
      return;
    }

    lastSeriesConfigsRef.current = seriesConfigsKey;

    const chart = chartRef.current;
    const xAxis = chart.xAxes.getIndex(
      0
    ) as am5xy.DateAxis<am5xy.AxisRendererX>;
    const yAxisMap = new Map<string, am5xy.ValueAxis<am5xy.AxisRendererY>>();

    chart.yAxes.values.forEach((yAxis) => {
      const id = (yAxis as any).get("id");
      if (id) {
        yAxisMap.set(id, yAxis as am5xy.ValueAxis<am5xy.AxisRendererY>);
      }
    });

    // Retirer la référence du curseur aux séries avant de les supprimer
    const cursor = chart.get("cursor") as am5xy.XYCursor;
    if (cursor) {
      cursor.set("snapToSeries", []);
    }

    // Supprimer toutes les séries existantes
    chart.series.clear();

    // Recréer les séries avec la nouvelle configuration
    // IMPORTANT: Passer timeStep pour que connect: false soit appliqué pour les pas de temps agrégés
    seriesConfigs.forEach((seriesConfig) => {
      const yAxis = yAxisMap.get(seriesConfig.yAxisId);
      if (!yAxis) return;

      createLineSeries(
        rootRef.current!,
        chart,
        xAxis as am5xy.DateAxis<am5xy.AxisRendererX>,
        yAxis,
        seriesConfig,
        amChartsData,
        timeStep
      );
    });

    // Remettre la référence du curseur aux nouvelles séries
    if (cursor) {
      cursor.set("snapToSeries", chart.series.values);
    }

    // Mettre à jour la légende
    chart.children.each((child) => {
      if (child instanceof am5.Legend) {
        const legend = child as am5.Legend;
        legend.data.setAll(chart.series.values);
      }
    });

    // Forcer une mise à jour du graphique après recréation des séries
    // Cela garantit que les données sont bien appliquées avec le bon connectNulls
    // Utiliser un petit délai pour s'assurer que les séries sont bien créées
    if (seriesDataTimeoutRef.current) {
      clearTimeout(seriesDataTimeoutRef.current);
    }
    seriesDataTimeoutRef.current = setTimeout(() => {
      seriesDataTimeoutRef.current = null;
      // IMPORTANT: repartir des données les plus récentes (ref) et non de la
      // closure. Sinon, si de nouvelles données ont été appliquées entre-temps
      // (ex. réponse API arrivée en moins de 50 ms après un changement de pas
      // de temps), ce timeout réécrirait le jeu obsolète et la courbe
      // disparaîtrait (points isolés entourés de null avec connect: false).
      const latestData = amChartsDataRef.current;
      if (chartRef.current && latestData && latestData.length > 0) {
        const chart = chartRef.current;
        const xAxis = chart.xAxes.getIndex(
          0
        ) as am5xy.DateAxis<am5xy.AxisRendererX>;
        // Mettre à jour les données de toutes les séries
        chart.series.values.forEach((lineSeries) => {
          const series = lineSeries as am5xy.LineSeries;
          series.data.setAll(latestData);
          // S'assurer que connect est bien configuré selon timeStep
          const currentTimeStep = timeStepRef.current;
          const isAggregatedTimeStep =
            currentTimeStep &&
            ["quartHeure", "heure", "jour"].includes(currentTimeStep);
          const shouldConnect = !isAggregatedTimeStep;
          series.set("connect" as keyof am5xy.IXYSeriesSettings, shouldConnect);
        });
        if (xAxis && xAxisMinRef.current && xAxisMaxRef.current) {
          applyFixedXAxisRange(
            xAxis,
            xAxisMinRef.current,
            xAxisMaxRef.current,
            true,
            timeStepRef.current,
            latestData
          );
        }
      }
    }, 50);
  }, [seriesConfigs, amChartsData, timeStep]);

  // Mise à jour des zones de seuils
  useEffect(() => {
    if (!chartRef.current || !rootRef.current) return;

    const chart = chartRef.current;
    const yAxisMap = new Map<string, am5xy.ValueAxis<am5xy.AxisRendererY>>();

    chart.yAxes.values.forEach((yAxis) => {
      const id = (yAxis as any).get("id");
      if (id) {
        yAxisMap.set(id, yAxis as am5xy.ValueAxis<am5xy.AxisRendererY>);
      }
    });

    // Supprimer toutes les zones existantes
    yAxisMap.forEach((yAxis) => {
      yAxis.axisRanges.clear();
    });

    // Ajouter les nouvelles zones si les seuils sont communs
    if (commonThresholds) {
      addThresholdZones(yAxisMap, commonThresholds);
    }
  }, [commonThresholds]);

  // Mise à jour du baseInterval de l'axe X quand timeStep change
  useEffect(() => {
    if (!chartRef.current || !rootRef.current || !timeStep) return;

    const chart = chartRef.current;
    const xAxis = chart.xAxes.getIndex(
      0
    ) as am5xy.DateAxis<am5xy.AxisRendererX>;

    if (!xAxis) return;

    // Déterminer le nouveau baseInterval selon le pas de temps
    let baseInterval: {
      timeUnit: "minute" | "hour" | "day" | "second";
      count: number;
    };
    if (timeStep === "quartHeure") {
      baseInterval = { timeUnit: "minute", count: 15 };
    } else if (timeStep === "heure") {
      baseInterval = { timeUnit: "hour", count: 1 };
    } else if (timeStep === "jour") {
      baseInterval = { timeUnit: "day", count: 1 };
    } else {
      // Par défaut, utiliser la seconde pour les données non agrégées
      baseInterval = { timeUnit: "second", count: 1 };
    }

    // Mettre à jour le baseInterval de l'axe X
    xAxis.set("baseInterval", baseInterval);

    // Ajuster minGridDistance selon le nombre de points attendus
    // Plus de points = distance minimale plus petite pour éviter la surcharge
    const renderer = xAxis.get("renderer") as am5xy.AxisRendererX;
    if (renderer) {
      // Pour 15min, on a 4x plus de points qu'en 1h, donc réduire minGridDistance
      if (timeStep === "quartHeure") {
        renderer.set("minGridDistance", isMobile ? 50 : 40);
      } else if (timeStep === "heure") {
        renderer.set("minGridDistance", isMobile ? 70 : 50);
      } else {
        renderer.set("minGridDistance", isMobile ? 70 : 50);
      }
    }

    // Forcer une mise à jour de l'axe pour appliquer les changements
    // En amCharts 5, la mise à jour se fait automatiquement quand on change les propriétés
    // Les changements de baseInterval et minGridDistance déclenchent automatiquement un redraw

  }, [timeStep, isMobile]);

  // Mise à jour des marges et des propriétés de l'axe X lors des changements d'orientation
  useEffect(() => {
    if (!chartRef.current || !rootRef.current) return;

    const chart = chartRef.current;
    const xAxis = chart.xAxes.getIndex(
      0
    ) as am5xy.DateAxis<am5xy.AxisRendererX>;

    if (!xAxis) return;

    // Mettre à jour les paddings du graphique
    chart.set("paddingTop", chartMargins.top);
    chart.set("paddingRight", chartMargins.right);
    chart.set("paddingBottom", chartMargins.bottom);
    chart.set("paddingLeft", chartMargins.left);

    // Mettre à jour le minGridDistance de l'axe X (sauf si déjà mis à jour par timeStep)
    const renderer = xAxis.get("renderer") as am5xy.AxisRendererX;
    if (renderer && !timeStep) {
      renderer.set("minGridDistance", isMobile ? 70 : 50);
    }

    // Mettre à jour la taille de police des labels de l'axe X
    xAxis.get("renderer").labels.template.setAll({
      fontSize: isMobile ? 7 : isLandscapeMobile ? 9 : 12,
    });
  }, [chartMargins, isMobile, isLandscapeMobile, timeStep]);

  const playbackRangeDataItemRef = useRef<am5.DataItem<am5xy.IDateAxisDataItem> | null>(
    null
  );
  const playbackRangeRef = useRef<am5.DataItem<am5xy.IDateAxisDataItem> | null>(
    null
  );
  const playbackSeriesRef = useRef<am5xy.LineSeries | null>(null);

  useEffect(() => {
    const chart = chartRef.current;
    const root = rootRef.current;
    if (!chart || !root) {
      return;
    }

    const xAxis = chart.xAxes.getIndex(
      0
    ) as am5xy.DateAxis<am5xy.AxisRendererX>;
    if (!xAxis) {
      return;
    }

    const clearPlaybackMarker = () => {
      if (playbackRangeRef.current) {
        xAxis.axisRanges.removeValue(playbackRangeRef.current);
        playbackRangeRef.current.dispose();
        playbackRangeRef.current = null;
        playbackRangeDataItemRef.current = null;
      }

      if (playbackSeriesRef.current) {
        if (chart.series.values.includes(playbackSeriesRef.current)) {
          chart.series.removeValue(playbackSeriesRef.current);
        }
        playbackSeriesRef.current.dispose();
        playbackSeriesRef.current = null;
      }
    };

    if (!playbackMarkerDate) {
      clearPlaybackMarker();
      return;
    }

    const playbackTimestamp = new Date(playbackMarkerDate).getTime();
    if (Number.isNaN(playbackTimestamp) || amChartsData.length === 0) {
      clearPlaybackMarker();
      return;
    }

    const dataKey = getPrimaryPlaybackDataKey(
      source,
      selectedPollutants,
      showRawData,
      amChartsData,
      seriesConfigs.map((config) => config.dataKey)
    );
    if (!dataKey) {
      clearPlaybackMarker();
      return;
    }

    const nearestPoint = findNearestPlaybackPoint(
      amChartsData,
      playbackTimestamp,
      dataKey
    );
    if (!nearestPoint) {
      clearPlaybackMarker();
      return;
    }

    const primarySeriesConfig = seriesConfigs.find(
      (config) => config.dataKey === dataKey
    );
    const markerColor = primarySeriesConfig?.color ?? "#4271B3";
    const yAxisId = primarySeriesConfig?.yAxisId ?? "left";

    const yAxis = chart.yAxes.values.find(
      (axis) => (axis as any).get("id") === yAxisId
    ) as am5xy.ValueAxis<am5xy.AxisRendererY> | undefined;
    if (!yAxis) {
      clearPlaybackMarker();
      return;
    }

    // Le graphique a pu être reconstruit depuis le dernier passage : une ligne
    // restée sur l'ancien axe ne s'afficherait plus, il faut la recréer.
    if (
      playbackRangeRef.current &&
      !xAxis.axisRanges.contains(playbackRangeRef.current)
    ) {
      playbackRangeRef.current = null;
      playbackRangeDataItemRef.current = null;
    }

    if (!playbackRangeDataItemRef.current || !playbackRangeRef.current) {
      const rangeDataItem = xAxis.makeDataItem({
        value: playbackTimestamp,
      });
      const range = xAxis.createAxisRange(rangeDataItem);
      range.get("grid")!.setAll({
        stroke: am5.color("#4271B3"),
        strokeOpacity: 0.5,
        strokeDasharray: [4, 4],
        visible: true,
        location: 0,
      });
      // Pas d'étiquette : entre deux graduations, elle chevaucherait leurs
      // dates ; la TimeBar affiche déjà le créneau.
      range.get("label")?.set("forceHidden", true);
      playbackRangeDataItemRef.current = rangeDataItem;
      playbackRangeRef.current = range;
    } else {
      playbackRangeDataItemRef.current.set("value", playbackTimestamp);
    }

    const playbackSeriesId = getPlaybackMarkerSeriesId();
    const markerData = [
      { timestamp: nearestPoint.timestamp, value: nearestPoint.value },
    ];

    let playbackSeries = chart.series.values.find(
      (series) => (series as any).get("id") === playbackSeriesId
    ) as am5xy.LineSeries | undefined;

    if (!playbackSeries) {
      playbackSeries = chart.series.push(
        am5xy.LineSeries.new(root, {
          id: playbackSeriesId,
          name: "",
          xAxis,
          yAxis,
          valueYField: "value",
          valueXField: "timestamp",
          locationX: 0,
        })
      );
      playbackSeries.strokes.template.set("strokeOpacity", 0);
      playbackSeries.set("connect", false);
      playbackSeries.bullets.push(() =>
        am5.Bullet.new(root, {
          locationX: 0,
          sprite: am5.Circle.new(root, {
            radius: 6,
            fill: am5.color(markerColor),
            stroke: am5.color("#ffffff"),
            strokeWidth: 2,
          }),
        })
      );
      playbackSeriesRef.current = playbackSeries;
    } else {
      playbackSeriesRef.current = playbackSeries;
    }

    playbackSeries.data.setAll(markerData);

    chart.children.each((child) => {
      if (child instanceof am5.Legend) {
        const legend = child as am5.Legend;
        legend.data.setAll(
          chart.series.values.filter(
            (series) => (series as any).get("id") !== playbackSeriesId
          )
        );
      }
    });

    const cursor = chart.get("cursor") as am5xy.XYCursor;
    if (cursor) {
      cursor.set(
        "snapToSeries",
        chart.series.values.filter(
          (series) => (series as any).get("id") !== playbackSeriesId
        )
      );
    }
  }, [
    playbackMarkerDate,
    amChartsData,
    seriesConfigs,
    source,
    selectedPollutants,
    showRawData,
  ]);

  // Séparateurs verticaux + bande légère pour les changements de localisation
  const locationOverlayRangesRef = useRef<
    Array<am5.DataItem<am5xy.IDateAxisDataItem>>
  >([]);

  useEffect(() => {
    const chart = chartRef.current;
    const root = rootRef.current;
    if (!chart || !root) {
      return;
    }

    const xAxis = chart.xAxes.getIndex(
      0
    ) as am5xy.DateAxis<am5xy.AxisRendererX>;
    if (!xAxis) {
      return;
    }

    // Nettoyer uniquement nos overlays (pas le curseur de playback).
    locationOverlayRangesRef.current.forEach((range) => {
      try {
        xAxis.axisRanges.removeValue(range);
        range.dispose();
      } catch {
        // ignore
      }
    });
    locationOverlayRangesRef.current = [];

    if (!locationStays.length) {
      return;
    }

    let rangeMin: number | undefined;
    let rangeMax: number | undefined;
    if (xAxisMin && xAxisMax) {
      rangeMin = parseHistoricalAxisDate(xAxisMin, false);
      rangeMax = parseHistoricalAxisDate(xAxisMax, true);
      if (Number.isNaN(rangeMin)) rangeMin = undefined;
      if (Number.isNaN(rangeMax)) rangeMax = undefined;
    }

    const markers = getLocationChangeMarkers(
      locationStays,
      rangeMin,
      rangeMax
    );
    markers.forEach((marker) => {
      const rangeDataItem = xAxis.makeDataItem({
        value: marker.timestamp,
      });
      const range = xAxis.createAxisRange(rangeDataItem);
      range.get("grid")!.setAll({
        stroke: am5.color("#64748b"),
        strokeOpacity: 0.85,
        strokeWidth: 1.5,
        strokeDasharray: [2, 3],
        visible: true,
        location: 0,
      });
      const label = range.get("label");
      if (label) {
        label.setAll({
          text: marker.label,
          inside: true,
          rotation: -90,
          centerY: am5.p100,
          centerX: am5.p50,
          dy: -8,
          fontSize: isMobile ? 8 : 10,
          fill: am5.color("#475569"),
          background: am5.Rectangle.new(root, {
            fill: am5.color("#ffffff"),
            fillOpacity: 0.75,
          }),
        });
      }
      locationOverlayRangesRef.current.push(range);
    });

    const highlighted = locationStays.find(
      (s) => s.locationId === highlightedLocationId
    );
    const bands = getLocationHighlightBands(highlighted, rangeMin, rangeMax);
    bands.forEach((band) => {
      const rangeDataItem = xAxis.makeDataItem({
        value: band.start,
        endValue: band.end,
      });
      const range = xAxis.createAxisRange(rangeDataItem);
      range.get("axisFill")!.setAll({
        visible: true,
        fill: am5.color("#3b82f6"),
        fillOpacity: 0.08,
      });
      range.get("grid")!.set("visible", false);
      locationOverlayRangesRef.current.push(range);
    });
  }, [
    locationStays,
    highlightedLocationId,
    xAxisMin,
    xAxisMax,
    amChartsData,
    isMobile,
  ]);

  // Boutons de zoom : sur l'axe du temps, autour du centre de la vue.
  const zoomTimeAxis = useCallback((factor: number) => {
    const xAxis = chartRef.current?.xAxes.getIndex(0);
    if (!xAxis) return;
    const next = scaleZoomWindow(
      { start: xAxis.get("start") ?? 0, end: xAxis.get("end") ?? 1 },
      factor
    );
    xAxis.zoom(next.start, next.end);
  }, []);
  const zoomIn = useCallback(() => zoomTimeAxis(0.5), [zoomTimeAxis]);
  const zoomOut = useCallback(() => zoomTimeAxis(2), [zoomTimeAxis]);
  // Tout afficher : les deux axes, y compris un zoom fait au rail vertical.
  const resetZoom = useCallback(() => {
    chartRef.current?.zoomOut();
  }, []);

  return {
    chartRef: chartRef as React.RefObject<am5xy.XYChart | null>,
    rootRef: rootRef as React.RefObject<am5.Root | null>,
    isZoomed,
    zoomIn,
    zoomOut,
    resetZoom,
  };
};
