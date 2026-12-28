import React, {
  useState,
  useEffect,
  useRef,
  useMemo,
  useCallback,
} from "react";
import { DeviceLocationStay, HistoricalDataPoint, StationInfo } from "../../types";
import {
  exportAmChartsAsPNG,
  exportDataAsCSV,
  generateExportFilename,
} from "../../utils/exportUtils";
import { featureFlags } from "../../config/featureFlags";
import { useTranslation } from "react-i18next";
import ExportMenu from "./ExportMenu";
import ChartToolbar from "./controls/ChartToolbar";
import ChartWheelHint from "./ChartWheelHint";
import { useCtrlWheelZoom } from "./hooks/useCtrlWheelZoom";
import { useHistoricalChartData } from "./hooks/useHistoricalChartData";
import { useAmChartsChart } from "./hooks/useAmChartsChart";
import { getChartMargins } from "./utils/historicalChartConfig";

export interface HistoricalChartProps {
  data: Record<string, HistoricalDataPoint[]>;
  selectedPollutants: string[];
  source: string; // Source de données (atmoRef, atmoMicro, comparison, etc.)
  onHasCorrectedDataChange?: (hasCorrectedData: boolean) => void;
  stations?: any[]; // Stations pour le mode comparaison
  showRawData?: boolean; // Contrôler l'affichage des données brutes
  /** Superpose brute / N1 / N2 sur le graphique (AtmoMicro). */
  showCorrectionLevels?: boolean;
  stationInfo?: StationInfo | null; // Informations de la station pour les exports
  timeStep?: string; // Pas de temps sélectionné (pour les métadonnées d'export)
  sensorTimeStep?: number | null; // Pas de temps du capteur en secondes (pour le mode instantane)
  modelingData?: Record<string, HistoricalDataPoint[]>; // Données de modélisation
  hideThresholdBackgroundForColorblind?: boolean; // Masque le fond coloré par seuil (mode daltoniens)
  playbackMarkerDate?: string;
  xAxisMin?: string;
  xAxisMax?: string;
  locationStays?: DeviceLocationStay[];
  highlightedLocationId?: string | null;
  /** Action proposée quand il n'y a aucune mesure (ex. élargir la période). */
  emptyAction?: { label: string; onClick: () => void } | null;
}

const HistoricalChart: React.FC<HistoricalChartProps> = ({
  data,
  selectedPollutants,
  source,
  onHasCorrectedDataChange,
  stations = [],
  showRawData = true,
  showCorrectionLevels = false,
  stationInfo = null,
  timeStep,
  sensorTimeStep,
  modelingData,
  hideThresholdBackgroundForColorblind = false,
  playbackMarkerDate,
  xAxisMin,
  xAxisMax,
  locationStays = [],
  highlightedLocationId = null,
  emptyAction = null,
}) => {
  // État pour détecter le mode paysage sur mobile
  const [isLandscapeMobile, setIsLandscapeMobile] = useState(false);
  // État pour détecter si on est sur mobile
  const [isMobile, setIsMobile] = useState(false);

  // Références pour le conteneur
  const containerRef = useRef<HTMLDivElement>(null);
  const containerIdRef = useRef<string>(
    `historical-chart-${Math.random().toString(36).substr(2, 9)}`
  );

  const useSolidNebuleAirLines =
    featureFlags.solidLineNebuleAir &&
    (source?.toLowerCase() === "nebuleair" ||
      (source === "comparison" &&
        stations.some((station) => station.source === "nebuleair")));

  // Créer une clé stable basée sur les IDs des stations pour éviter les recréations inutiles
  const prevStationsKeyRef = useRef<string>("");
  const stationsKey = useMemo(() => {
    if (stations.length === 0) {
      const emptyKey = "";
      if (prevStationsKeyRef.current !== emptyKey) {
        prevStationsKeyRef.current = emptyKey;
      }
      return prevStationsKeyRef.current;
    }
    const newKey = stations
      .map((s) => s.id)
      .sort()
      .join(",");
    if (newKey !== prevStationsKeyRef.current) {
      prevStationsKeyRef.current = newKey;
    }
    return prevStationsKeyRef.current;
  }, [stations]);

  // Mémoriser stationInfo basé sur son ID pour éviter les recréations inutiles
  const stationInfoKey = useMemo(() => {
    return stationInfo?.id || null;
  }, [stationInfo?.id]);

  // Effet pour détecter le mode paysage sur mobile
  useEffect(() => {
    const checkOrientation = () => {
      const mobile = window.innerWidth <= 768;
      const isLandscape = window.innerHeight < window.innerWidth;
      setIsMobile(mobile);
      setIsLandscapeMobile(mobile && isLandscape);
    };

    checkOrientation();
    window.addEventListener("resize", checkOrientation);
    window.addEventListener("orientationchange", checkOrientation);

    return () => {
      window.removeEventListener("resize", checkOrientation);
      window.removeEventListener("orientationchange", checkOrientation);
    };
  }, []);

  // Utiliser le hook pour gérer les données transformées
  const {
    chartData,
    amChartsData,
    unitKeys,
    xAxisDateFormat,
    commonThresholds,
    seriesConfigs,
    hasCorrectedData,
  } = useHistoricalChartData({
    data,
    selectedPollutants,
    source,
    stations,
    isMobile,
    showRawData,
    showCorrectionLevels,
    useSolidNebuleAirLines,
    timeStep,
    modelingData,
  });

  // Calculer les marges du graphique
  const chartMargins = useMemo(() => {
    return getChartMargins(isLandscapeMobile, isMobile);
  }, [isLandscapeMobile, isMobile]);

  // Utiliser le hook pour gérer le graphique amCharts
  const { chartRef, rootRef, isZoomed, zoomIn, zoomOut, resetZoom } =
    useAmChartsChart({
    containerRef,
    containerId: containerIdRef.current,
    chartData,
    amChartsData,
    seriesConfigs,
    unitKeys,
    commonThresholds: hideThresholdBackgroundForColorblind
      ? null
      : commonThresholds,
    xAxisDateFormat,
    chartMargins,
    isMobile,
    isLandscapeMobile,
    stationInfo,
    timeStep,
    xAxisMin,
    xAxisMax,
    playbackMarkerDate,
    source,
    selectedPollutants,
    showRawData,
    locationStays,
    highlightedLocationId,
  });

  // Notifier le composant parent si des données corrigées sont disponibles
  useEffect(() => {
    if (onHasCorrectedDataChange) {
      onHasCorrectedDataChange(hasCorrectedData);
    }
  }, [hasCorrectedData, onHasCorrectedDataChange]);

  // Fonctions d'exportation - Mémorisées pour éviter les recréations inutiles.
  // Une erreur remonte à ExportMenu, qui l'affiche dans le menu.
  const handleExportPNG = useCallback(async () => {
    if (!chartData.length || !chartRef.current || !rootRef.current) return;

    const filename = generateExportFilename(
      source,
      selectedPollutants,
      stations,
      stationInfo
    );

    await exportAmChartsAsPNG(
      containerRef,
      filename,
      stationInfo,
      selectedPollutants,
      source,
      stations,
      timeStep,
      sensorTimeStep
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    chartData.length,
    source,
    selectedPollutants,
    stationsKey,
    stationInfoKey,
  ]);

  const handleExportCSV = useCallback(() => {
    if (!chartData.length) return;

    const filename = generateExportFilename(
      source,
      selectedPollutants,
      stations,
      stationInfo
    );
    exportDataAsCSV(
      chartData,
      filename,
      source,
      stations,
      selectedPollutants,
      stationInfo,
      timeStep,
      sensorTimeStep
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chartData, source, selectedPollutants, stationsKey, stationInfoKey]);

  const { t } = useTranslation();
  // La molette fait défiler le panneau ; Ctrl/⌘ + molette zoome.
  const { ref: wheelZoomRef, showHint: showWheelHint } = useCtrlWheelZoom();

  // Afficher un message si aucune donnée n'est disponible
  if (chartData.length === 0) {
    return (
      <div
        data-testid="chart-no-data"
        className="flex h-full flex-col items-center justify-center gap-3 px-4 text-center text-[color:var(--fg-muted)]"
      >
        <p>{t("chart.noData")}</p>
        {emptyAction ? (
          <button
            type="button"
            onClick={emptyAction.onClick}
            data-testid="chart-no-data-action"
            className="min-h-11 rounded-[var(--r-sm)] border border-[rgb(16_32_56_/_0.12)] bg-white px-4 text-sm font-medium text-[#4271B3] transition-colors hover:bg-[#eaf0f8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4271B3] motion-reduce:transition-none"
          >
            {emptyAction.label}
          </button>
        ) : null}
      </div>
    );
  }

  return (
    <div ref={wheelZoomRef} className="flex flex-col h-full relative gap-1">
      {/* Zoom et téléchargement au-dessus du tracé, jamais sur les courbes. */}
      <ChartToolbar
        isZoomed={isZoomed}
        onZoomIn={zoomIn}
        onZoomOut={zoomOut}
        onReset={resetZoom}
        exportMenu={
          <ExportMenu
            hasData={chartData.length > 0}
            onExportPNG={handleExportPNG}
            onExportCSV={handleExportCSV}
          />
        }
      />

      {/* Graphique (zoom Y via rail fin à gauche de l'axe) */}
      <div className="flex-1 min-h-0">
        <div
          ref={containerRef}
          id={containerIdRef.current}
          className="w-full h-full"
          style={{
            width: "100%",
            height: "100%",
          }}
        />
      </div>

      <ChartWheelHint visible={showWheelHint} />
    </div>
  );
};

export default HistoricalChart;
