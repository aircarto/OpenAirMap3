import React, { Suspense, lazy, useRef } from "react";
import {
  MeasurementDevice,
  StationInfo,
  SignalAirReport,
  MobileAirRoute,
  MobileAirDataPoint,
  CenterLocationRequest,
} from "../../types";
import SignalAirDetailPanel from "../panels/SignalAirDetailPanel";
import type { TimeRange } from "../../utils/historicalTimeRange";
import { slotDataIsoFromLocalIso } from "../../utils/mapInstant";

// Panneaux à graphique : amCharts n'est téléchargé et analysé qu'à la première
// ouverture d'un panneau, pas à l'arrivée sur la carte.
const StationSidePanel = lazy(() => import("../panels/StationSidePanel"));
const MicroSidePanel = lazy(() => import("../panels/MicroSidePanel"));
const NebuleAirSidePanel = lazy(() => import("../panels/NebuleAirSidePanel"));
const SensorCommunitySidePanel = lazy(() => import("../panels/SensorCommunitySidePanel"));
const PurpleAirSidePanel = lazy(() => import("../panels/PurpleAirSidePanel"));
const ComparisonSidePanel = lazy(() => import("../panels/ComparisonSidePanel"));
const MobileAirDetailPanel = lazy(() => import("../panels/MobileAirDetailPanel"));

// Chargés à la demande : absents du téléchargement initial sur les déploiements
// qui n'activent pas ces fonctionnalités.
const BoatSidePanel = lazy(() => import("../panels/BoatSidePanel"));
const PlaneSidePanel = lazy(() => import("../panels/PlaneSidePanel"));
const ZoneDetailPanel = lazy(() => import("../panels/ZoneDetailPanel"));

interface MapPanelsContainerProps {
  /** Appareils affichés sur la carte, pour l'état courant du capteur ouvert. */
  devices: MeasurementDevice[];
  sidePanels: any;
  signalAir: any;
  mobileAir: any;
  boats?: any;
  planes?: any;
  zones?: any;
  onCenterOnBoat?: (boat: any) => void;
  onCenterOnPlane?: (plane: any) => void;
  onCenterOnZone?: (selection: any) => void;
  selectedPollutant: string;
  isComparisonPanelVisible: boolean;
  handleRemoveStationFromComparison: (stationId: string) => void;
  handleLoadComparisonData: (
    stations: StationInfo[],
    pollutant: string,
    timeRange: TimeRange,
    timeStep: string
  ) => Promise<void>;
  purpleAirDeviceData: Record<
    string,
    {
      rssi: number;
      uptime: number;
      confidence: number;
      temperature: number;
      humidity: number;
      pm1Value: number;
      pm25Value: number;
      pm10Value: number;
    }
  >;
  isHistoricalModeActive?: boolean;
  /** Quitte le mode historique (bandeau des graphiques). */
  onHistoricalGoLive?: () => void;
  historicalStartDate?: string;
  historicalEndDate?: string;
  historicalTimeStep?: string;
  historicalPlaybackDate?: string;
  selectedMobileAirSensors?: string[];
  mobileAirSensorVisibility?: Record<string, boolean>;
  mobileAirSensorStatus?: Record<string, string>;
  mobileAirSensorPeriods?: Record<string, { startDate: string; endDate: string }>;
  mobileAirDefaultPeriod?: { startDate: string; endDate: string };
  onMobileAirSensorRemove?: (sensorId: string) => void;
  onMobileAirSensorPeriodChange?: (
    sensorId: string,
    period: { startDate: string; endDate: string }
  ) => void;
  onMobileAirSensorVisibilityChange?: (sensorId: string, visible: boolean) => void;
  /** Centre la carte sur lat/lon (localisations historiques AtmoMicro). */
  onCenterLocation?: (request: CenterLocationRequest) => void;
}

const MapPanelsContainer: React.FC<MapPanelsContainerProps> = ({
  devices,
  sidePanels,
  signalAir,
  mobileAir,
  boats,
  planes,
  zones,
  onCenterOnBoat,
  onCenterOnPlane,
  onCenterOnZone,
  selectedPollutant,
  isComparisonPanelVisible,
  handleRemoveStationFromComparison,
  handleLoadComparisonData,
  purpleAirDeviceData,
  isHistoricalModeActive = false,
  onHistoricalGoLive,
  historicalStartDate,
  historicalEndDate,
  historicalTimeStep,
  historicalPlaybackDate,
  selectedMobileAirSensors = [],
  mobileAirSensorVisibility = {},
  mobileAirSensorStatus = {},
  mobileAirSensorPeriods = {},
  mobileAirDefaultPeriod = { startDate: "", endDate: "" },
  onMobileAirSensorRemove,
  onMobileAirSensorPeriodChange,
  onMobileAirSensorVisibilityChange,
  onCenterLocation,
}) => {
  const historicalMode =
    isHistoricalModeActive &&
    historicalStartDate &&
    historicalEndDate &&
    historicalTimeStep
      ? {
          startDate: historicalStartDate,
          endDate: historicalEndDate,
          timeStep: historicalTimeStep,
          // Ligne de lecture sur la valeur du créneau (sa fin en 15 min / heure).
          currentDate: historicalPlaybackDate
            ? slotDataIsoFromLocalIso(historicalPlaybackDate, historicalTimeStep)
            : undefined,
        }
      : null;

  // Monté à la première ouverture, puis gardé : il conserve ses réglages.
  const mobileAirPanelUsedRef = useRef(false);
  if (mobileAir.isMobileAirDetailPanelOpen) {
    mobileAirPanelUsedRef.current = true;
  }

  return (
    <>
      <Suspense fallback={null}>
        {sidePanels.comparisonState.isComparisonMode &&
          sidePanels.comparisonState.comparedStations.length > 0 &&
          sidePanels.panelSize !== "hidden" && (
            <ComparisonSidePanel
              isOpen={true}
              comparisonState={sidePanels.comparisonState}
              onClose={sidePanels.handleCloseSidePanel}
              onHidden={() => sidePanels.handleSidePanelSizeChange("hidden")}
              onSizeChange={sidePanels.handleSidePanelSizeChange}
              panelSize={sidePanels.panelSize}
              onRemoveStation={handleRemoveStationFromComparison}
              onComparisonModeToggle={sidePanels.handleComparisonModeToggle}
              onLoadComparisonData={handleLoadComparisonData}
              onCenterLocation={onCenterLocation}
              historicalMode={historicalMode}
              onHistoricalGoLive={onHistoricalGoLive}
            />
          )}

        {!sidePanels.comparisonState.isComparisonMode &&
          sidePanels.selectedStation?.source === "atmoRef" &&
          sidePanels.panelSize !== "hidden" && (
            <StationSidePanel
              isOpen={sidePanels.isSidePanelOpen}
              selectedStation={sidePanels.selectedStation as StationInfo}
              onClose={sidePanels.handleCloseSidePanel}
              onHidden={() => sidePanels.handleSidePanelSizeChange("hidden")}
              onSizeChange={sidePanels.handleSidePanelSizeChange}
              panelSize={sidePanels.panelSize}
              initialPollutant={selectedPollutant}
              onComparisonModeToggle={sidePanels.handleComparisonModeToggle}
              isComparisonMode={sidePanels.comparisonState.isComparisonMode}
              historicalMode={historicalMode}
              onHistoricalGoLive={onHistoricalGoLive}
            />
          )}

        {!sidePanels.comparisonState.isComparisonMode &&
          sidePanels.selectedStation?.source === "atmoMicro" &&
          sidePanels.panelSize !== "hidden" && (
            <MicroSidePanel
              mapDevice={devices.find(
                (device) =>
                  device.source === "atmoMicro" &&
                  device.id === sidePanels.selectedStation.id
              )}
              isOpen={sidePanels.isSidePanelOpen}
              selectedStation={sidePanels.selectedStation as StationInfo}
              onClose={sidePanels.handleCloseSidePanel}
              onHidden={() => sidePanels.handleSidePanelSizeChange("hidden")}
              onSizeChange={sidePanels.handleSidePanelSizeChange}
              panelSize={sidePanels.panelSize}
              initialPollutant={selectedPollutant}
              onComparisonModeToggle={sidePanels.handleComparisonModeToggle}
              isComparisonMode={sidePanels.comparisonState.isComparisonMode}
              historicalMode={historicalMode}
              onHistoricalGoLive={onHistoricalGoLive}
              onCenterLocation={onCenterLocation}
            />
          )}

        {!sidePanels.comparisonState.isComparisonMode &&
          sidePanels.selectedStation?.source === "nebuleair" &&
          sidePanels.panelSize !== "hidden" && (
            <NebuleAirSidePanel
              isOpen={sidePanels.isSidePanelOpen}
              selectedStation={sidePanels.selectedStation as StationInfo}
              onClose={sidePanels.handleCloseSidePanel}
              onHidden={() => sidePanels.handleSidePanelSizeChange("hidden")}
              onSizeChange={sidePanels.handleSidePanelSizeChange}
              panelSize={sidePanels.panelSize}
              initialPollutant={selectedPollutant}
              onComparisonModeToggle={sidePanels.handleComparisonModeToggle}
              isComparisonMode={sidePanels.comparisonState.isComparisonMode}
              historicalMode={historicalMode}
              onHistoricalGoLive={onHistoricalGoLive}
            />
          )}

        {!sidePanels.comparisonState.isComparisonMode &&
          sidePanels.selectedStation?.source === "sensorCommunity" &&
          sidePanels.panelSize !== "hidden" && (
            <SensorCommunitySidePanel
              isOpen={sidePanels.isSidePanelOpen}
              selectedStation={sidePanels.selectedStation as StationInfo}
              onClose={sidePanels.handleCloseSidePanel}
              onHidden={() => sidePanels.handleSidePanelSizeChange("hidden")}
              onSizeChange={sidePanels.handleSidePanelSizeChange}
              panelSize={sidePanels.panelSize}
              initialPollutant={selectedPollutant}
            />
          )}

        {!sidePanels.comparisonState.isComparisonMode &&
          sidePanels.selectedStation?.source === "purpleair" &&
          sidePanels.panelSize !== "hidden" && (
            <PurpleAirSidePanel
              isOpen={sidePanels.isSidePanelOpen}
              selectedStation={sidePanels.selectedStation as StationInfo}
              deviceData={
                sidePanels.selectedStation
                  ? purpleAirDeviceData[sidePanels.selectedStation.id]
                  : undefined
              }
              onClose={sidePanels.handleCloseSidePanel}
              onHidden={() => sidePanels.handleSidePanelSizeChange("hidden")}
              onSizeChange={sidePanels.handleSidePanelSizeChange}
              panelSize={sidePanels.panelSize}
              initialPollutant={selectedPollutant}
            />
          )}
      </Suspense>

      <SignalAirDetailPanel
        isOpen={signalAir.isSignalAirDetailPanelOpen}
        report={signalAir.selectedSignalAirReport as SignalAirReport}
        onClose={signalAir.handleCloseSignalAirDetailPanel}
        onSizeChange={signalAir.handleSignalAirDetailPanelSizeChange}
        panelSize={signalAir.signalAirDetailPanelSize}
        onCenterMap={signalAir.handleCenterOnSignalAirReport}
      />

      <Suspense fallback={null}>
        {boats?.isBoatLayerEnabled && boats.selectedBoat && (
          <BoatSidePanel
            isOpen
            boat={boats.selectedBoat}
            onClose={boats.handleCloseBoatPanel}
            onSizeChange={boats.setBoatPanelSize}
            panelSize={boats.boatPanelSize}
            onCenterMap={onCenterOnBoat}
          />
        )}
        {planes?.isPlaneLayerEnabled && planes.selectedPlane && (
          <PlaneSidePanel
            isOpen
            plane={planes.selectedPlane}
            onClose={planes.handleClosePlanePanel}
            onSizeChange={planes.setPlanePanelSize}
            panelSize={planes.planePanelSize}
            onCenterMap={onCenterOnPlane}
          />
        )}
        {zones?.enabled && zones.selectedZone && (
          <ZoneDetailPanel
            isOpen
            selection={zones.selectedZone}
            onClose={zones.closePanel}
            onSizeChange={zones.setPanelSize}
            panelSize={zones.panelSize}
            onCenterMap={onCenterOnZone}
          />
        )}
      </Suspense>

      {mobileAirPanelUsedRef.current && (
        <Suspense fallback={null}>
          <MobileAirDetailPanel
            isOpen={mobileAir.isMobileAirDetailPanelOpen}
            selectedRoute={mobileAir.selectedMobileAirRoute as MobileAirRoute | null}
            activeRoute={mobileAir.activeMobileAirRoute as MobileAirRoute | null}
            allRoutes={mobileAir.mobileAirRoutes as MobileAirRoute[]}
            initialPollutant={selectedPollutant}
            highlightedPoint={mobileAir.highlightedMobileAirPoint as MobileAirDataPoint | null}
            onClose={mobileAir.handleCloseMobileAirDetailPanel}
            onHidden={() => mobileAir.handleMobileAirDetailPanelSizeChange("hidden")}
            onSizeChange={mobileAir.handleMobileAirDetailPanelSizeChange}
            panelSize={mobileAir.mobileAirDetailPanelSize}
            onPointHover={mobileAir.handleMobileAirPointHover}
            onPointHighlight={mobileAir.handleMobileAirPointHighlight}
            onRouteSelect={mobileAir.showRouteInChart}
            onRoutePreview={mobileAir.handleMobileAirRoutePreview}
            loadedSensorIds={selectedMobileAirSensors}
            sensorVisibility={mobileAirSensorVisibility}
            sensorStatus={
              mobileAirSensorStatus as Record<
                string,
                import("../../constants/mobileAir").MobileAirSensorStatus
              >
            }
            sensorPeriods={mobileAirSensorPeriods}
            defaultPeriod={mobileAirDefaultPeriod}
            isSessionOnMap={mobileAir.isSessionOnMap}
            onSensorVisibilityChange={onMobileAirSensorVisibilityChange}
            onSensorRemove={onMobileAirSensorRemove}
            onSensorPeriodChange={onMobileAirSensorPeriodChange}
            onToggleSessionOnMap={mobileAir.toggleSessionOnMap}
            onSetSensorSessionsVisible={mobileAir.setSensorSessionsVisible}
            matchedReports={mobileAir.matchedReports ?? []}
          />
        </Suspense>
      )}
    </>
  );
};

export default MapPanelsContainer;
