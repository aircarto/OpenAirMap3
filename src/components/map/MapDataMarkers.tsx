import React from "react";
import L from "leaflet";
import CustomSpiderfiedMarkers from "./CustomSpiderfiedMarkers";
import MarkerWithTooltip from "./MarkerWithTooltip";
import MobileAirRoutes from "./MobileAirRoutes";
import MobileAirLiveMarkers, {
  type MobileAirLiveDevice,
} from "./MobileAirLiveMarkers";
import CustomSpiderfiedSignalAirMarkers from "./CustomSpiderfiedSignalAirMarkers";
import { MOBILEAIR_LIVE_SOURCE } from "../../constants/mobileAir";

interface MapDataMarkersProps {
  sortedDevices: any[];
  spiderfyConfig: { enabled: boolean; autoSpiderfyZoomThreshold: number };
  createCustomIconWrapper: (device: any) => L.Icon | L.DivIcon;
  handleMarkerClick: (device: any) => void;
  getMarkerKeyWrapper: (device: any) => string;
  mapRef: React.RefObject<L.Map | null>;
  calculateZIndexOffset: (device: any) => number;
  isMobileAirVisible: boolean;
  mobileAir: any;
  selectedPollutant: string;
  handleMobileAirPointClickWrapper: (route: any, point: any) => void;
  handleMobileAirRouteClickWrapper: (route: any) => void;
  onMobileAirLiveClick?: (payload: {
    sensorId: string;
    sessionId: number;
  }) => void;
  isSignalAirVisible: boolean;
  reports: any[];
  createSignalIconWrapper: (report: any) => L.Icon | L.DivIcon;
  handleSignalAirMarkerClickWrapper: (report: any) => void;
}

const MapDataMarkers: React.FC<MapDataMarkersProps> = ({
  sortedDevices,
  spiderfyConfig,
  createCustomIconWrapper,
  handleMarkerClick,
  getMarkerKeyWrapper,
  mapRef,
  calculateZIndexOffset,
  isMobileAirVisible,
  mobileAir,
  selectedPollutant,
  handleMobileAirPointClickWrapper,
  handleMobileAirRouteClickWrapper,
  onMobileAirLiveClick,
  isSignalAirVisible,
  reports,
  createSignalIconWrapper,
  handleSignalAirMarkerClickWrapper,
}) => {
  const devicesWithoutMobileAir = sortedDevices.filter(
    (device) =>
      device.source !== "mobileair" && device.source !== MOBILEAIR_LIVE_SOURCE
  );
  const liveDevices = sortedDevices.filter(
    (device) => device.source === MOBILEAIR_LIVE_SOURCE
  ) as MobileAirLiveDevice[];

  return (
    <>
      {spiderfyConfig.enabled ? (
        <CustomSpiderfiedMarkers
          devices={devicesWithoutMobileAir}
          createCustomIcon={createCustomIconWrapper}
          handleMarkerClick={handleMarkerClick}
          enabled={spiderfyConfig.enabled}
          nearbyDistance={10}
          zoomThreshold={spiderfyConfig.autoSpiderfyZoomThreshold}
          getMarkerKey={getMarkerKeyWrapper}
          mapRef={mapRef}
        />
      ) : (
        devicesWithoutMobileAir.map((device) => (
          <MarkerWithTooltip
            key={getMarkerKeyWrapper(device)}
            device={device}
            position={[device.latitude, device.longitude]}
            icon={createCustomIconWrapper(device)}
            interactive={true}
            bubblingMouseEvents={true}
            minZoom={11}
            mapRef={mapRef as React.RefObject<L.Map>}
            zIndexOffset={calculateZIndexOffset(device)}
            eventHandlers={{ click: () => handleMarkerClick(device) }}
          />
        ))
      )}

      {isMobileAirVisible && (
        <MobileAirRoutes
          routes={mobileAir.visibleRoutes ?? []}
          selectedPollutant={selectedPollutant}
          onPointClick={handleMobileAirPointClickWrapper}
          onPointHover={mobileAir.handleMobileAirPointHover}
          onRouteClick={handleMobileAirRouteClickWrapper}
          highlightedPoint={mobileAir.highlightedMobileAirPoint}
          hoveredPoint={mobileAir.hoveredMobileAirPoint}
          focusedRoute={mobileAir.activeMobileAirRoute ?? null}
          previewedRoute={mobileAir.previewedMobileAirRoute ?? null}
        />
      )}

      <MobileAirLiveMarkers
        devices={liveDevices}
        selectedPollutant={selectedPollutant}
        onLiveClick={(device) => {
          const live = device.mobileAirLive;
          if (!live || !onMobileAirLiveClick) return;
          onMobileAirLiveClick({
            sensorId: live.sensorId,
            sessionId: live.sessionId,
          });
        }}
      />

      {isSignalAirVisible && (
        <CustomSpiderfiedSignalAirMarkers
          reports={reports}
          createSignalIcon={createSignalIconWrapper}
          handleMarkerClick={handleSignalAirMarkerClickWrapper}
          enabled={spiderfyConfig.enabled}
          zoomThreshold={spiderfyConfig.autoSpiderfyZoomThreshold}
        />
      )}
    </>
  );
};

export default MapDataMarkers;
