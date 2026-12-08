import React, {
  useEffect,
  useState,
  useCallback,
  useRef,
  useMemo,
} from "react";
import { useTranslation } from "react-i18next";
import {
  MapContainer,
  Marker,
  Popup,
  useMapEvents,
  AttributionControl,
} from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import "maplibre-gl/dist/maplibre-gl.css";
import "geoportal-extensions-leaflet";
import "leaflet-velocity";
import "leaflet-velocity/dist/leaflet-velocity.css";
import { DomainConfig } from "../../config/domainConfig";

// Déclaration de type pour l'extension Geoportal
declare module "leaflet" {
  namespace L {
    namespace geoportalControl {
      function SearchEngine(options?: any): any;
    }
  }
}
import {
  MeasurementDevice,
  SignalAirReport,
  StationInfo,
  WildfireReport,
  BoatTrack,
  PlaneTrack,
} from "../../types";
import { BaseLayerKey, ModelingLayerType } from "../../constants/mapLayers";
import {
  BurnedAreaPeriod,
  HotspotPeriod,
  isWithinHotspotsRetention,
} from "../../services/EffisLayerService";
import { MAX_COMPARISON_STATIONS } from "../../constants/comparison";
import CustomSearchControl from "../controls/CustomSearchControl";
import MapControlRail from "./rail/MapControlRail";
import { useMapControls } from "../../contexts/mapControlsContext";
import ScaleControl from "../controls/ScaleControl";
import NorthArrow from "../controls/NorthArrow";
import MapTimeBar from "../controls/MapTimeBar";
import Legend from "./Legend";
import MapReadyNotifier from "./MapReadyNotifier";
import MobileAirRoutes from "./MobileAirRoutes";
import CustomSpiderfiedMarkers from "./CustomSpiderfiedMarkers";
import CustomSpiderfiedSignalAirMarkers from "./CustomSpiderfiedSignalAirMarkers";
import MarkerWithTooltip from "./MarkerWithTooltip";
import DeviceStatistics from "./DeviceStatistics";
import MapPanelsContainer from "./MapPanelsContainer";
import MapDataMarkers from "./MapDataMarkers";
import MapOverlays from "./MapOverlays";
import MapViewSyncHandler from "./MapViewSyncHandler";
import PastLocationMarker from "./PastLocationMarker";
import { AtmoRefService } from "../../services/AtmoRefService";
import type {
  AtmoMicroLikeService,
  CenterLocationRequest,
  DeviceLocationStay,
} from "../../types";
import { NebuleAirService } from "../../services/NebuleAirService";
import { DataServiceFactory } from "../../services/DataServiceFactory";
// Hooks personnalisés
import { useMapView } from "./hooks/useMapView";
import { useMapLayers } from "./hooks/useMapLayers";
import { useWildfireLayer } from "./hooks/useWildfireLayer";
import { useBoatLayer } from "./hooks/useBoatLayer";
import { usePlaneLayer } from "./hooks/usePlaneLayer";
import { useZonesLayer } from "./hooks/useZonesLayer";
import { useSignalements } from "./hooks/useSignalements";
import { useMapAttribution } from "./hooks/useMapAttribution";
import { useSidePanels } from "./hooks/useSidePanels";
import { useSignalAir } from "./hooks/useSignalAir";
import { useMobileAir } from "./hooks/useMobileAir";
import { useMarkerTooltip } from "./hooks/useMarkerTooltip";
import { useVisibleDevices } from "./hooks/useVisibleDevices";
import { getObservedDailyPeriodStart } from "../../utils/dataPeriodUtils";
import { useMapSurfaceHints } from "./hooks/useMapSurfaceHints";

// Utilitaires
import {
  createCustomIcon,
  createSignalIcon,
  createWildfireIcon,
  getMarkerKey,
  isDeviceSelected,
  sortDevicesByPriority,
  calculateZIndexOffset,
  isValidLatLng,
} from "./utils/mapIconUtils";
import { getOptimalZoomLevel } from "./utils/mapMarkerUtils";
import {
  createLoadComparisonDataHandler,
  createRemoveStationFromComparisonHandler,
} from "./handlers/comparisonHandlers";
import { trackEvent, trackFeatureUsage } from "../../services/analyticsService";
import { featureFlags } from "../../config/featureFlags";
import { advertisingConfig } from "../../config/advertisingConfig";

// Couches optionnelles, chargées à la demande : absentes du téléchargement
// initial sur les déploiements qui ne les activent pas.
const BoatTracks = React.lazy(() => import("./BoatTracks"));
const PlaneTracks = React.lazy(() => import("./PlaneTracks"));
const PlaneRouteLine = React.lazy(() => import("./PlaneRouteLine"));
const ZoneOverlays = React.lazy(() => import("./ZoneOverlays"));
const SignalementMarkers = React.lazy(() => import("./SignalementMarkers"));
const SignalementRightClickHandler = React.lazy(() =>
  import("./SignalementMarkers").then((m) => ({
    default: m.SignalementRightClickHandler,
  }))
);

// Correction pour les icônes Leaflet
delete (L.Icon.Default.prototype as any)._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl:
    "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon-2x.png",
  iconUrl:
    "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon.png",
  shadowUrl:
    "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png",
});

interface AirQualityMapProps {
  devices: MeasurementDevice[];
  reports: SignalAirReport[];
  center: [number, number];
  zoom: number;
  selectedPollutant: string;
  selectedSources: string[];
  selectedTimeStep: string;
  currentModelingLayer: ModelingLayerType | null;
  /** Index Azur 0–47 ; `null` masque la couche (hors fenêtre) ; absent = heure live */
  modelingHourIndex?: number | null;
  loading?: boolean;
  signalAirSelectedTypes: string[];
  onSignalAirTypesChange: (types: string[]) => void;
  isSignalAirLoading?: boolean;
  signalAirHasLoaded?: boolean;
  signalAirReportsCount?: number;
  /** Mode historique avec des signalements chargés (0 dans fenêtre courante ≠ aucune donnée) */
  isHistoricalModeWithSignalAirData?: boolean;
  onSignalAirSourceDeselected?: () => void;
  onMobileAirSensorSelected?: (
    sensorIds: string[],
    period: { startDate: string; endDate: string },
  ) => void;
  /** Clic sur un marqueur live Scan → charge −24h + session du point. */
  onMobileAirLiveClick?: (payload: {
    sensorId: string;
    sessionId: number;
  }) => void;
  /** Sessions à privilégier au seed (clic live). */
  preferredMobileAirSessions?: Record<string, number>;
  onMobileAirSourceDeselected?: () => void;
  isHistoricalModeActive?: boolean;
  // Nouveaux props pour gérer SignalAir et MobileAir indépendamment
  isSignalAirEnabled?: boolean;
  isMobileAirEnabled?: boolean;
  isSignalAirVisible?: boolean;
  isMobileAirVisible?: boolean;
  onSignalAirToggle?: (visible: boolean) => void;
  onMobileAirToggle?: (visible: boolean) => void;
  selectedMobileAirSensors?: string[];
  mobileAirSensorVisibility?: Record<string, boolean>;
  mobileAirSensorPeriods?: Record<string, { startDate: string; endDate: string }>;
  mobileAirDefaultPeriod?: { startDate: string; endDate: string };
  mobileAirSensorStatus?: Record<string, 'idle' | 'loading' | 'ready' | 'error'>;
  isMobileAirLoading?: boolean;
  onMobileAirSensorRemove?: (sensorId: string) => void;
  onMobileAirSensorPeriodChange?: (
    sensorId: string,
    period: { startDate: string; endDate: string },
  ) => void;
  onMobileAirSensorVisibilityChange?: (sensorId: string, visible: boolean) => void;
  /** Date actuellement affichée en mode historique (pour la période dans DeviceStatistics) */
  historicalCurrentDate?: string;
  /** Plage formatée du mode « mesure en mobilité » (chip période) */
  mobilityPeriodRange?: string;
  historicalStartDate?: string;
  historicalEndDate?: string;
  historicalTimeStep?: string;
  historicalPlaybackDate?: string;
  /** Masque l'encart promo quand le panel historique de sélection de date est visible */
  isHistoricalDatePanelVisible?: boolean;
  /** Callback quand l'utilisateur déplace ou zoome la carte */
  onMapViewChange?: (center: [number, number], zoom: number) => void;
  /** Emprise de l'instance courante (voir DomainConfig.mapBounds) — limite les couches EFFIS */
  mapBounds: DomainConfig["mapBounds"];
}

const defaultSpiderfyConfig = {
  enabled: true, // active/desactive le spiderfier par defaut
  autoSpiderfy: true, // activation automatique du spiderfier au zoom
  autoSpiderfyZoomThreshold: 12, // seuil de zoom pour activer/désactiver le spiderfier
};

// Composant interne pour gérer les événements de la carte
const MapClickHandler: React.FC<{ onMapClick: () => void }> = ({
  onMapClick,
}) => {
  useMapEvents({
    click: (e) => {
      // Ne masquer le tooltip que si on clique directement sur la carte (pas sur un marqueur)
      // Les clics sur les marqueurs ont leur propre handler qui masque le tooltip
      const target = e.originalEvent?.target as HTMLElement;
      // Si le clic est sur un marqueur ou un élément de marqueur, ne pas masquer le tooltip ici
      // (il sera masqué par le handler du marqueur)
      if (
        target &&
        (target.closest(".leaflet-marker-icon") ||
          target.closest(".leaflet-marker-pane"))
      ) {
        return;
      }
      onMapClick();
    },
  });
  return null;
};

const AirQualityMap: React.FC<AirQualityMapProps> = ({
  devices,
  reports,
  center,
  zoom,
  selectedPollutant,
  selectedSources,
  selectedTimeStep,
  currentModelingLayer,
  modelingHourIndex,
  loading,
  signalAirSelectedTypes: _signalAirSelectedTypes,
  onSignalAirTypesChange: _onSignalAirTypesChange,
  isSignalAirLoading = false,
  signalAirHasLoaded = false,
  signalAirReportsCount = 0,
  isHistoricalModeWithSignalAirData = false,
  onSignalAirSourceDeselected,
  onMobileAirSensorSelected,
  onMobileAirLiveClick,
  preferredMobileAirSessions = {},
  onMobileAirSourceDeselected,
  isHistoricalModeActive = false,
  isSignalAirEnabled = false,
  isMobileAirEnabled = false,
  isSignalAirVisible = true,
  isMobileAirVisible = true,
  onSignalAirToggle,
  onMobileAirToggle,
  selectedMobileAirSensors = [],
  mobileAirSensorVisibility = {},
  mobileAirSensorPeriods = {},
  mobileAirDefaultPeriod,
  mobileAirSensorStatus = {},
  isMobileAirLoading = false,
  onMobileAirSensorRemove,
  onMobileAirSensorPeriodChange,
  onMobileAirSensorVisibilityChange,
  historicalCurrentDate,
  mobilityPeriodRange,
  historicalStartDate,
  historicalEndDate,
  historicalTimeStep,
  historicalPlaybackDate,
  isHistoricalDatePanelVisible = false,
  onMapViewChange,
  mapBounds,
}) => {
  const { t } = useTranslation();
  // AirQualityMap est rendu dans MapControlsProvider : il peut consommer le
  // contexte pour transmettre les notices applicatives à la pile unique.
  const mapControls = useMapControls();
  const mapColumnRef = useRef<HTMLDivElement | null>(null);
  // Configuration du spiderfier
  const [spiderfyConfig, setSpiderfyConfig] = useState(defaultSpiderfyConfig);
  const [currentBaseLayer, setCurrentBaseLayer] =
    useState<BaseLayerKey>("Carte standard");
  const [mapReadyVersion, setMapReadyVersion] = useState(0);
  const handleMapReady = useCallback(() => {
    setMapReadyVersion((v) => v + 1);
  }, []);
  const [isCommunalLayerEnabled, setIsCommunalLayerEnabled] = useState(false);
  const [isEffisHotspotsEnabled, setIsEffisHotspotsEnabled] = useState(false);
  const [isEffisBurnedAreasEnabled, setIsEffisBurnedAreasEnabled] =
    useState(false);
  /** 24 h par défaut : la demande porte d'abord sur la donnée la plus fraîche */
  const [effisHotspotsPeriod, setEffisHotspotsPeriod] =
    useState<HotspotPeriod>("24h");
  /**
   * Saison par défaut : `today` renvoie très souvent zéro polygone (MODIS met
   * plusieurs jours à cartographier un périmètre), un défaut vide serait trompeur.
   */
  const [effisBurnedAreasPeriod, setEffisBurnedAreasPeriod] =
    useState<BurnedAreaPeriod>("season");

  /**
   * Date rejouée par la timeline historique, source de vérité des couches feux.
   * Absente hors mode historique : les couches repassent alors en temps réel.
   */
  const effisReferenceDate = useMemo(() => {
    if (!historicalPlaybackDate) return undefined;
    // Les timestamps du mode historique peuvent arriver en "YYYY-MM-DD HH:mm:ss" :
    // Safari refuse ce format, d'où la normalisation en ISO avant parsing.
    const normalized = historicalPlaybackDate.includes("T")
      ? historicalPlaybackDate
      : historicalPlaybackDate.replace(" ", "T");
    const parsed = new Date(normalized);
    return Number.isNaN(parsed.getTime()) ? undefined : parsed;
  }, [historicalPlaybackDate]);

  /**
   * `all.hs.query` ne conserve que 365 jours glissants (mesuré sur le service).
   * Au-delà, mieux vaut désactiver la couche et l'expliquer que d'afficher un vide
   * que l'utilisateur prendrait pour une absence de feux.
   */
  const isHotspotsBeyondRetention = Boolean(
    effisReferenceDate && !isWithinHotspotsRetention(effisReferenceDate),
  );
  const [isWildfireLayerEnabledByControl, setIsWildfireLayerEnabledByControl] =
    useState(featureFlags.wildfireLayer);

  // Position du pinpoint affiché après une recherche de localisation (null = masqué)
  const [searchPinPosition, setSearchPinPosition] = useState<
    [number, number] | null
  >(null);

  // État pour les données PurpleAir (stockées par ID de station)
  const [purpleAirDeviceData, setPurpleAirDeviceData] = useState<
    Record<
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
    >
  >({});

  // Hooks personnalisés
  const mapView = useMapView({
    center,
    zoom,
    spiderfyConfig,
  });

  const mapLayers = useMapLayers({
    mapRef: mapView.mapRef,
    mapReadyVersion,
    currentBaseLayer,
    selectedTimeStep,
    selectedPollutant,
    currentModelingLayer,
    modelingHourIndex,
    isCommunalLayerEnabled,
    isEffisHotspotsEnabled:
      isEffisHotspotsEnabled && !isHotspotsBeyondRetention,
    isEffisBurnedAreasEnabled,
    effisHotspotsPeriod,
    effisBurnedAreasPeriod,
    effisReferenceDate,
    mapBounds,
  });

  const wildfire = useWildfireLayer(isWildfireLayerEnabledByControl);
  const isWildfireVisible = wildfire.isWildfireLayerEnabled;

  const isScanMode = selectedTimeStep === "instantane";
  const boats = useBoatLayer(selectedTimeStep);
  const planes = usePlaneLayer(selectedTimeStep);
  const zones = useZonesLayer();
  const signalements = useSignalements();

  // Le style propre aux signalements (curseur en croix, popups) ne s'applique
  // qu'aux déploiements qui les activent.
  useEffect(() => {
    const el = mapView.mapRef.current?.getContainer();
    if (!el) return;
    el.classList.toggle("oam-signalements", signalements.enabled);
    el.classList.toggle("oam-placing", signalements.placingMode);
  }, [signalements.enabled, signalements.placingMode, mapReadyVersion, mapView.mapRef]);

  // Ces panneaux n'existent qu'en temps réel : on les ferme en mode historique.
  useEffect(() => {
    if (!isHistoricalModeActive) return;
    boats.handleCloseBoatPanel();
    planes.handleClosePlanePanel();
    zones.closePanel();
    signalements.cancelDraft();
    // Uniquement à l'entrée en mode historique.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isHistoricalModeActive]);

  const sidePanels = useSidePanels({
    initialSelectedPollutant: selectedPollutant,
  });

  const signalAir = useSignalAir({
    signalAirHasLoaded,
    signalAirReportsCount,
    isSignalAirLoading,
    reports,
    mapRef: mapView.mapRef,
    isEnabled: isSignalAirEnabled,
    isHistoricalModeWithSignalAirData,
  });

  const mobileAir = useMobileAir({
    devices,
    mapRef: mapView.mapRef,
    onMobileAirSensorSelected,
    isEnabled: isMobileAirEnabled,
    sensorVisibility: mobileAirSensorVisibility,
    preferredSessionsBySensor: preferredMobileAirSessions,
  });

  // Hook pour gérer le tooltip au hover sur les marqueurs (désactivé - on utilise les tooltips Leaflet natifs maintenant)
  // const { tooltip, showTooltip, hideTooltip, isHidden } = useMarkerTooltip({
  //   minZoom: 11,
  //   mapRef: mapView.mapRef,
  // });

  // Hook pour filtrer les appareils visibles dans le viewport
  // OPTIMISATION : Récupère aussi les statistiques pré-calculées
  const { visibleDevices, visibleReports, statistics, sourceStatistics } =
    useVisibleDevices({
      mapRef: mapView.mapRef,
      devices,
      reports,
      debounceMs: 100,
    });

  // Jour réellement affiché en pas `jour`, lu sur l'ensemble des capteurs (pas
  // seulement ceux du viewport) pour que le libellé ne change pas au déplacement.
  const observedDailyPeriodStart = useMemo(
    () =>
      selectedTimeStep === "jour"
        ? getObservedDailyPeriodStart(devices)
        : undefined,
    [devices, selectedTimeStep]
  );

  // Trier les devices par priorité pour mettre en avant les valeurs hautes des sources fiables
  const sortedDevices = useMemo(() => {
    return sortDevicesByPriority(devices);
  }, [devices]);
  // Les métadonnées sont maintenant chargées directement dans MarkerWithTooltip
  // Plus besoin de charger les métadonnées ici

  const shouldShowStandardLegend =
    selectedSources.length > 0 || mapLayers.currentModelingWMTSLayer === null;

  const isComparisonPanelVisible =
    sidePanels.comparisonState.isComparisonMode &&
    sidePanels.comparisonState.comparedStations.length > 0;

  // Refs pour empêcher les clics multiples rapides
  const isProcessingClickRef = useRef(false);
  const lastClickedDeviceIdRef = useRef<string | null>(null);
  const clickTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const clickStartTimeRef = useRef<number | null>(null);

  // Réinitialiser le flag après un délai maximum pour éviter qu'il reste bloqué
  useEffect(() => {
    const checkAndReset = setInterval(() => {
      if (isProcessingClickRef.current && clickStartTimeRef.current) {
        const elapsed = Date.now() - clickStartTimeRef.current;
        // Si le flag est bloqué depuis plus de 3 secondes, le réinitialiser
        if (elapsed > 3000) {
          console.warn(
            "⚠️ [Map] Flag de traitement bloqué depuis trop longtemps, réinitialisation forcée",
            {
              elapsed: `${elapsed}ms`,
              lastClicked: lastClickedDeviceIdRef.current,
            },
          );
          isProcessingClickRef.current = false;
          lastClickedDeviceIdRef.current = null;
          clickStartTimeRef.current = null;
          if (clickTimeoutRef.current) {
            clearTimeout(clickTimeoutRef.current);
            clickTimeoutRef.current = null;
          }
        }
      }
    }, 500); // Vérifier toutes les 500ms pour une réactivité plus rapide

    return () => clearInterval(checkAndReset);
  }, []);

  /**
   * Un panneau, quelle que soit sa famille, occupe de la largeur dans la colonne
   * carte. « Occupe de la largeur » et non « est ouvert » : un panneau replié
   * (`panelSize === "hidden"`) sort du flux flex et la carte reprend sa place.
   *
   * Quatre familles de panneaux, donc quatre clauses. Nommé et calculé une fois
   * plutôt que réécrit à chaque consommateur — l'attribution Leaflet s'efface,
   * et le rail se resserre, sur exactement la même condition.
   */
  const isMapColumnSqueezed =
    (sidePanels.isSidePanelOpen && sidePanels.panelSize !== "hidden") ||
    (isComparisonPanelVisible && sidePanels.panelSize !== "hidden") ||
    (mobileAir.isMobileAirDetailPanelOpen &&
      mobileAir.mobileAirDetailPanelSize !== "hidden") ||
    (signalAir.isSignalAirDetailPanelOpen &&
      signalAir.signalAirDetailPanelSize !== "hidden") ||
    (Boolean(boats.selectedBoat) && boats.boatPanelSize !== "hidden") ||
    (Boolean(planes.selectedPlane) && planes.planePanelSize !== "hidden") ||
    (Boolean(zones.selectedZone) && zones.panelSize !== "hidden");

  // Gestion de l'attribution Leaflet
  useMapAttribution({ shouldHide: isMapColumnSqueezed });

  /**
   * Position du dernier capteur cliqué (carte ou recherche). À l'ouverture du
   * panneau, la colonne carte rétrécit par la gauche et `pan: false` garde le
   * coin haut-gauche fixe : un capteur cliqué à droite sortait de l'écran.
   */
  const focusedDeviceLatLngRef = useRef<L.LatLngTuple | null>(null);
  const isStationPanelShown =
    (sidePanels.isSidePanelOpen || isComparisonPanelVisible) &&
    sidePanels.panelSize !== "hidden";

  // Effet pour redimensionner la carte quand les panneaux latéraux changent de taille
  useEffect(() => {
    // Pour un développeur non familier React :
    // on "fige" l'instance de carte au début de l'effet pour que les timeouts
    // et le cleanup manipulent toujours la même référence.
    const mapInstance = mapView.mapRef.current;
    if (!mapInstance) return;

    // Appel immédiat pour les changements rapides.
    // `pan: false` : sinon Leaflet recentre à chaque resize pendant que le
    // panneau pousse la colonne — en conflit avec un panTo éventuel et avec la
    // sync moveend → setView, ce qui fait trembler la carte.
    const immediateTimeout = setTimeout(() => {
      mapInstance.invalidateSize({ animate: false, pan: false });
    }, 0);

    // Appel après la transition CSS (300ms + marge)
    const transitionTimeout = setTimeout(() => {
      mapInstance.invalidateSize({ animate: false, pan: false });
    }, 350);

    // Appel supplémentaire pour s'assurer que tout est bien redimensionné,
    // puis un unique déplacement minimal si le capteur cliqué est sorti de la
    // zone visible (après la transition : pas de conflit avec le resize).
    const finalTimeout = setTimeout(() => {
      mapInstance.invalidateSize({ animate: false, pan: false });
      const focused = focusedDeviceLatLngRef.current;
      if (isStationPanelShown && focused) {
        mapInstance.panInside(focused, {
          // Marges : rail et période en haut à gauche, légende et TimeBar en bas.
          paddingTopLeft: [128, 96],
          paddingBottomRight: [72, 160],
          animate: true,
        });
      }
    }, 500);

    return () => {
      clearTimeout(immediateTimeout);
      clearTimeout(transitionTimeout);
      clearTimeout(finalTimeout);
    };
  }, [
    mapView.mapRef,
    sidePanels.panelSize,
    sidePanels.isSidePanelOpen,
    isStationPanelShown,
    mobileAir.mobileAirDetailPanelSize,
    mobileAir.isMobileAirDetailPanelOpen,
    signalAir.signalAirDetailPanelSize,
    signalAir.isSignalAirDetailPanelOpen,
    isComparisonPanelVisible,
    boats.selectedBoat,
    boats.boatPanelSize,
    planes.selectedPlane,
    planes.planePanelSize,
    zones.selectedZone,
    zones.panelSize,
  ]);

  // Indices de surface consommés par les classes .glass-* (voir index.css)
  useMapSurfaceHints(
    mapColumnRef,
    mapView.mapRef,
    currentBaseLayer as BaseLayerKey,
    mapReadyVersion
  );

  const handleBaseLayerChange = (layerKey: BaseLayerKey) => {
    setCurrentBaseLayer(layerKey);
  };

  // Handlers pour la comparaison
  const handleLoadComparisonData = createLoadComparisonDataHandler(
    sidePanels.setComparisonState,
  );
  const removeStationFromComparisonBase =
    createRemoveStationFromComparisonHandler(
      sidePanels.comparisonState,
      sidePanels.setComparisonState,
      sidePanels.setIsSidePanelOpen,
      sidePanels.setSelectedStation,
    );
  const handleRemoveStationFromComparison = useCallback(
    (stationId: string) => {
      const removedStation = sidePanels.comparisonState.comparedStations.find(
        (station) => station.id === stationId,
      );
      removeStationFromComparisonBase(stationId);
      trackEvent(
        "comparison",
        "remove_station",
        removedStation?.source ?? "unknown",
      );
      trackFeatureUsage("comparison_station_removed", {
        source: removedStation?.source ?? "unknown",
        remainingStations: Math.max(
          sidePanels.comparisonState.comparedStations.length - 1,
          0,
        ),
      });
    },
    [
      sidePanels.comparisonState.comparedStations,
      removeStationFromComparisonBase,
    ],
  );

  // Handler pour ajouter une station à la comparaison
  // useCallback rend la fonction stable entre renders.
  // Cela évite que les callbacks dépendants se recréent inutilement.
  const handleAddStationToComparison = useCallback(
    async (device: MeasurementDevice) => {
      // Vérifier que la station n'est pas déjà dans la liste
      const isAlreadyAdded = sidePanels.comparisonState.comparedStations.some(
        (station) => station.id === device.id,
      );

      // Si la station est déjà ajoutée, la retirer (désélection)
      if (isAlreadyAdded) {
        handleRemoveStationFromComparison(device.id);
        return;
      }

      // Vérifier les limites (max N stations) seulement si on ajoute une nouvelle station
      if (
        sidePanels.comparisonState.comparedStations.length >=
        MAX_COMPARISON_STATIONS
      ) {
        console.warn(
          `Maximum ${MAX_COMPARISON_STATIONS} stations autorisées en comparaison`,
        );
        return;
      }

      try {
        let variables: Record<
          string,
          { label: string; code_iso: string; en_service: boolean }
        > = {};

        // Récupérer les informations détaillées selon la source
        let sensorModel: string | undefined;
        let lastSeenSec: number | undefined;

        if (device.source === "atmoRef") {
          const atmoRefService = DataServiceFactory.getService(
            "atmoRef",
          ) as AtmoRefService;
          variables = await atmoRefService.fetchStationVariables(device.id);
        } else if (device.source === "atmoMicro") {
          const atmoMicroService = DataServiceFactory.getService(
            "atmoMicro",
          ) as AtmoMicroLikeService;
          const siteInfo = await atmoMicroService.fetchSiteVariables(device.id);
          variables = siteInfo.variables;
          sensorModel = siteInfo.sensorModel;
        } else if (device.source === "nebuleair") {
          const nebuleAirService = new NebuleAirService();
          const siteInfo = await nebuleAirService.fetchSiteInfo(device.id);
          variables = siteInfo.variables;
          lastSeenSec = siteInfo.lastSeenSec;
        }

        const stationInfo: StationInfo = {
          id: device.id,
          name: device.name,
          address: device.address || "",
          departmentId: device.departmentId || "",
          source: device.source,
          variables,
          sensorModel,
          ...(lastSeenSec !== undefined && { lastSeenSec }),
        };

        sidePanels.setComparisonState((prev) => ({
          ...prev,
          comparedStations: [...prev.comparedStations, stationInfo],
        }));
        trackEvent("comparison", "add_station", device.source);
        trackFeatureUsage("comparison_station_added", {
          source: device.source,
          stationCount: sidePanels.comparisonState.comparedStations.length + 1,
        });
      } catch (error) {
        console.error(
          "Erreur lors de l'ajout de la station à la comparaison:",
          error,
        );
      }
    },
    [sidePanels, handleRemoveStationFromComparison],
  );

  // Wrapper pour createCustomIcon avec les états du composant
  // Wrappers pour les fonctions utilitaires avec les états du composant
  const createCustomIconWrapper = (device: MeasurementDevice) => {
    return createCustomIcon(device, {
      loading,
      comparisonState: sidePanels.comparisonState,
      selectedStation: sidePanels.selectedStation,
    });
  };

  const createSignalIconWrapper = (report: SignalAirReport) => {
    return createSignalIcon(report, loading);
  };

  const createWildfireIconWrapper = (report: WildfireReport) => {
    return createWildfireIcon(
      report,
      wildfire.wildfireLoading,
      wildfire.wildfireReports.length,
    );
  };

  const getMarkerKeyWrapper = (device: MeasurementDevice) => {
    return getMarkerKey(
      device,
      sidePanels.comparisonState,
      sidePanels.selectedStation,
    );
  };

  // Wrapper : en mode historique les signalements restent cliquables pour ouvrir le détail
  const handleSignalAirMarkerClickWrapper = (report: SignalAirReport) => {
    signalAir.handleSignalAirMarkerClick(report);
  };

  // Wrappers pour désactiver les clics MobileAir en mode historique
  const handleMobileAirPointClickWrapper = (route: any, point: any) => {
    if (isHistoricalModeActive) {
      return;
    }
    mobileAir.handleMobileAirPointClick(route, point);
  };

  const handleMobileAirRouteClickWrapper = (route: any) => {
    if (isHistoricalModeActive) {
      return;
    }
    mobileAir.handleMobileAirRouteClick(route);
  };

  const handleMarkerClick = useCallback(
    async (device: MeasurementDevice) => {
      if (isValidLatLng(device.latitude, device.longitude)) {
        focusedDeviceLatLngRef.current = [device.latitude, device.longitude];
      }

      // Empêcher uniquement les clics multiples rapides sur le même device
      // Permettre les clics sur d'autres devices même si un traitement est en cours
      if (
        isProcessingClickRef.current &&
        lastClickedDeviceIdRef.current === device.id
      ) {
        return;
      }

      // Si on clique sur un autre device, réinitialiser le flag immédiatement
      if (
        isProcessingClickRef.current &&
        lastClickedDeviceIdRef.current !== device.id
      ) {
        // Nettoyer le timeout précédent
        if (clickTimeoutRef.current) {
          clearTimeout(clickTimeoutRef.current);
          clickTimeoutRef.current = null;
        }
        isProcessingClickRef.current = false;
        lastClickedDeviceIdRef.current = null;
        clickStartTimeRef.current = null;
      }

      // Les tooltips sont maintenant gérés par Leaflet, pas besoin de les masquer manuellement

      // Exclure SignalAir
      if (device.source === "signalair") {
        return;
      }

      // Un seul panneau à la fois : fermer bateau / avion / zone
      boats.handleCloseBoatPanel();
      planes.handleClosePlanePanel();
      zones.closePanel();

      // Marquer comme en cours de traitement
      isProcessingClickRef.current = true;
      lastClickedDeviceIdRef.current = device.id;
      clickStartTimeRef.current = Date.now();

      try {
        // Gérer PurpleAir avec side panel
        if (device.source === "purpleair") {
          const purpleAirDevice = device as any;

          // Extraire les données PurpleAir
          const deviceData = {
            rssi: purpleAirDevice.rssi,
            uptime: purpleAirDevice.uptime,
            confidence: purpleAirDevice.confidence,
            temperature: purpleAirDevice.temperature,
            humidity: purpleAirDevice.humidity,
            pm1Value: purpleAirDevice.pm1Value,
            pm25Value: purpleAirDevice.pm25Value,
            pm10Value: purpleAirDevice.pm10Value,
          };

          // Stocker les données PurpleAir
          setPurpleAirDeviceData((prev) => ({
            ...prev,
            [device.id]: deviceData,
          }));

          const stationInfo: StationInfo = {
            id: device.id,
            name: device.name,
            address: device.address || "",
            departmentId: device.departmentId || "",
            source: device.source,
            variables: {}, // PurpleAir ne fournit pas de variables contrôlables
          };

          sidePanels.setSelectedStation(stationInfo);
          sidePanels.setIsSidePanelOpen(true);

          // Si le panneau est caché, le rouvrir automatiquement
          if (sidePanels.panelSize === "hidden") {
            sidePanels.setPanelSize("normal");
          }
          return;
        }

        // Gérer Sensor Community avec side panel
        if (device.source === "sensorCommunity") {
          // Extraire l'ID du capteur depuis l'ID du device (format: sensorId_locationId)
          // On stocke l'ID complet pour pouvoir l'afficher, mais le sensorId sera extrait dans le side panel
          const stationInfo: StationInfo = {
            id: device.id, // Format: sensorId_locationId ou sensorId directement
            name: device.name,
            address: device.address || "",
            departmentId: device.departmentId || "",
            source: device.source,
            variables: {}, // SensorCommunity ne fournit pas de variables contrôlables
          };

          sidePanels.setSelectedStation(stationInfo);
          sidePanels.setIsSidePanelOpen(true);

          // Si le panneau est caché, le rouvrir automatiquement
          if (sidePanels.panelSize === "hidden") {
            sidePanels.setPanelSize("normal");
          }
          return;
        }

        // En mode comparaison, gérer AtmoRef, AtmoMicro et NebuleAir
        if (sidePanels.comparisonState.isComparisonMode) {
          if (
            device.source === "atmoRef" ||
            device.source === "atmoMicro" ||
            device.source === "nebuleair"
          ) {
            await handleAddStationToComparison(device);
          }
          return;
        }

        // Supporter AtmoRef, AtmoMicro et NebuleAir en mode normal
        if (
          device.source !== "atmoRef" &&
          device.source !== "atmoMicro" &&
          device.source !== "nebuleair"
        ) {
          return;
        }

        // Initialiser les variables par défaut
        let variables: Record<
          string,
          { label: string; code_iso: string; en_service: boolean }
        > = {};
        let sensorModel: string | undefined;
        let lastSeenSec: number | undefined;

        try {
          // Récupérer les informations détaillées selon la source
          if (device.source === "atmoRef") {
            const atmoRefService = DataServiceFactory.getService(
              "atmoRef",
            ) as AtmoRefService;
            variables = await atmoRefService.fetchStationVariables(device.id);
          } else if (device.source === "atmoMicro") {
            const atmoMicroService = DataServiceFactory.getService(
              "atmoMicro",
            ) as AtmoMicroLikeService;
            const siteInfo = await atmoMicroService.fetchSiteVariables(
              device.id,
            );
            variables = siteInfo.variables;
            sensorModel = siteInfo.sensorModel;
          } else if (device.source === "nebuleair") {
            const nebuleAirService = DataServiceFactory.getService(
              "nebuleair",
            ) as NebuleAirService;
            const siteInfo = await nebuleAirService.fetchSiteInfo(device.id);
            variables = siteInfo.variables;
            lastSeenSec = siteInfo.lastSeenSec;
          }
        } catch (error) {
          console.error(
            `❌ [Map] Erreur lors de la récupération des informations de la station ${device.id}:`,
            error,
          );
          // Continuer avec des variables vides - le sidepanel s'ouvrira quand même
        }

        // Toujours ouvrir le sidepanel, même en cas d'erreur
        const stationInfo: StationInfo = {
          id: device.id,
          name: device.name,
          address: device.address || "",
          departmentId: device.departmentId || "",
          source: device.source,
          variables,
          sensorModel,
          ...(lastSeenSec !== undefined && { lastSeenSec }),
        };

        sidePanels.setSelectedStation(stationInfo);
        sidePanels.setIsSidePanelOpen(true);

        // Si le panneau est caché, le rouvrir automatiquement
        if (sidePanels.panelSize === "hidden") {
          sidePanels.setPanelSize("normal");
        }
      } catch (error) {
        console.error(
          `❌ [Map] Erreur lors du traitement du clic pour ${device.id}:`,
          error,
        );
        // Même en cas d'erreur, réinitialiser le flag pour permettre de nouveaux clics
      } finally {
        // Nettoyer le timeout précédent s'il existe
        if (clickTimeoutRef.current) {
          clearTimeout(clickTimeoutRef.current);
        }

        // Réinitialiser le flag après un court délai pour permettre les clics sur d'autres devices
        clickTimeoutRef.current = setTimeout(() => {
          isProcessingClickRef.current = false;
          // Ne réinitialiser lastClickedDeviceIdRef que si c'est toujours le même device
          if (lastClickedDeviceIdRef.current === device.id) {
            lastClickedDeviceIdRef.current = null;
          }
          clickStartTimeRef.current = null;
          clickTimeoutRef.current = null;
        }, 300); // Délai réduit à 300ms pour une meilleure réactivité
      }
    },
    [sidePanels, handleAddStationToComparison, boats, planes, zones],
  );

  // Sélection d'un bateau : traîne complète + side panel (pas en mode historique)
  const handleBoatSelect = useCallback(
    (track: BoatTrack) => {
      if (isHistoricalModeActive) return;
      sidePanels.handleCloseSidePanel();
      planes.handleClosePlanePanel();
      zones.closePanel();
      boats.handleSelectBoat(track);
      trackFeatureUsage("boat_selected", {
        shipType: track.shipType ?? "unknown",
      });
    },
    [isHistoricalModeActive, boats, planes, zones, sidePanels]
  );

  const handlePlaneSelect = useCallback(
    (track: PlaneTrack) => {
      if (isHistoricalModeActive) return;
      sidePanels.handleCloseSidePanel();
      boats.handleCloseBoatPanel();
      zones.closePanel();
      planes.handleSelectPlane(track);
      trackFeatureUsage("plane_selected", { type: track.type ?? "unknown" });
    },
    [isHistoricalModeActive, planes, boats, zones, sidePanels]
  );

  const handleZoneSelect = useCallback(
    (selection: { props: unknown; lat: number; lon: number }) => {
      if (isHistoricalModeActive) return;
      sidePanels.handleCloseSidePanel();
      boats.handleCloseBoatPanel();
      planes.handleClosePlanePanel();
      zones.selectZone(selection as never);
    },
    [isHistoricalModeActive, zones, boats, planes, sidePanels]
  );

  const centerMapOn = useCallback(
    (lat: number, lon: number, minZoom: number) => {
      const mapInstance = mapView.mapRef.current;
      if (!mapInstance) return;
      mapInstance.setView([lat, lon], Math.max(mapInstance.getZoom(), minZoom), {
        animate: true,
        duration: 1,
      });
    },
    [mapView.mapRef]
  );

  // Repère temporaire d'un ancien site AtmoMicro (« Voir sur la carte »).
  const [pastLocation, setPastLocation] = useState<DeviceLocationStay | null>(
    null,
  );

  const handleCenterLocation = useCallback(
    ({ latitude, longitude, stay }: CenterLocationRequest) => {
      const map = mapView.mapRef.current;
      if (map) {
        map.panTo([latitude, longitude], { animate: true, duration: 0.5 });
        if (map.getZoom() < 14) {
          map.setZoom(14);
        }
      }
      // Le site actuel a déjà son vrai marqueur : pas de repère.
      setPastLocation(stay && !stay.isCurrent ? stay : null);
    },
    [mapView.mapRef],
  );

  // Le repère ne survit pas à un changement de contexte du panneau.
  const selectedStationId = sidePanels.selectedStation?.id;
  const isComparisonMode = sidePanels.comparisonState.isComparisonMode;
  const comparedStationIds = sidePanels.comparisonState.comparedStations
    .map((station) => station.id)
    .join("|");
  useEffect(() => {
    setPastLocation(null);
  }, [
    selectedStationId,
    sidePanels.isSidePanelOpen,
    isComparisonMode,
    comparedStationIds,
  ]);

  // Callback pour la sélection d'un capteur depuis la recherche
  const handleSensorSelected = useCallback(
    (device: MeasurementDevice) => {
      // Centrer la carte sur le capteur
      if (mapView.mapRef.current) {
        mapView.mapRef.current.setView(
          [device.latitude, device.longitude],
          16,
          {
            animate: true,
            duration: 1.5,
          },
        );
      }

      // Sélectionner le capteur et ouvrir le sidepanel
      handleMarkerClick(device);
    },
    // mapView.mapRef est utilisé dans le callback: on le déclare explicitement.
    [handleMarkerClick, mapView.mapRef],
  );

  // Les handlers SignalAir et MobileAir sont maintenant dans leurs hooks respectifs
  // Utiliser signalAir.* et mobileAir.* pour accéder aux handlers

  return (
    <div className="w-full h-full flex items-stretch relative">
      <MapPanelsContainer
        sidePanels={sidePanels}
        signalAir={signalAir}
        mobileAir={mobileAir}
        boats={boats}
        planes={planes}
        zones={zones}
        onCenterOnBoat={(track: BoatTrack) =>
          centerMapOn(track.lastPoint.lat, track.lastPoint.lon, 13)
        }
        onCenterOnPlane={(track: PlaneTrack) =>
          centerMapOn(track.lastPoint.lat, track.lastPoint.lon, 11)
        }
        onCenterOnZone={(selection: { lat: number; lon: number }) =>
          centerMapOn(selection.lat, selection.lon, 12)
        }
        selectedPollutant={selectedPollutant}
        isComparisonPanelVisible={isComparisonPanelVisible}
        handleRemoveStationFromComparison={handleRemoveStationFromComparison}
        handleLoadComparisonData={handleLoadComparisonData}
        purpleAirDeviceData={purpleAirDeviceData}
        isHistoricalModeActive={isHistoricalModeActive}
        historicalStartDate={historicalStartDate}
        historicalEndDate={historicalEndDate}
        historicalTimeStep={historicalTimeStep}
        historicalPlaybackDate={historicalPlaybackDate}
        selectedMobileAirSensors={selectedMobileAirSensors}
        mobileAirSensorVisibility={mobileAirSensorVisibility}
        mobileAirSensorStatus={mobileAirSensorStatus}
        mobileAirSensorPeriods={mobileAirSensorPeriods}
        mobileAirDefaultPeriod={
          mobileAirDefaultPeriod ?? { startDate: "", endDate: "" }
        }
        onMobileAirSensorRemove={onMobileAirSensorRemove}
        onMobileAirSensorPeriodChange={onMobileAirSensorPeriodChange}
        onMobileAirSensorVisibilityChange={onMobileAirSensorVisibilityChange}
        onCenterLocation={handleCenterLocation}
      />

      {/* Conteneur de la carte */}
      {/* Cible du lien d'évitement : la carte elle-même, et non <main> qui
          englobe le rail. `tabIndex={-1}` rend l'ancre focalisable par script
          sans l'ajouter à l'ordre de tabulation. */}
      <div
        ref={mapColumnRef}
        id="main-content"
        tabIndex={-1}
        className="flex-1 relative focus:outline-none"
        role="region"
        aria-label={t("app.mapAriaLabel")}
      >
        {/* Rail de contrôles : absolute dans cette colonne, donc il glisse
            quand un panneau latéral la pousse. */}
        {/* Bande instrument : la rose des vents n'est plus un contrôle Leaflet,
            elle s'adosse à --rail-inset comme l'échelle. */}
        <NorthArrow
          isSidePanelOpen={sidePanels.isSidePanelOpen}
          panelSize={sidePanels.panelSize}
        />

        {/* Rail masqué en plein écran : le panneau le recouvre (fixed), et les
            contrôles carte ne sont plus pertinents tant que le panneau occupe
            tout le viewport. */}
        {sidePanels.panelSize !== "fullscreen" &&
          signalAir.signalAirDetailPanelSize !== "fullscreen" &&
          mobileAir.mobileAirDetailPanelSize !== "fullscreen" && (
        <MapControlRail
          compact={isMapColumnSqueezed}
          baseLayer={{
            currentBaseLayer: currentBaseLayer as BaseLayerKey,
            onBaseLayerChange: setCurrentBaseLayer,
            isCommunalLayerEnabled,
            onCommunalLayerToggle: setIsCommunalLayerEnabled,
            isEffisHotspotsEnabled,
            onEffisHotspotsToggle: setIsEffisHotspotsEnabled,
            effisHotspotsPeriod,
            onEffisHotspotsPeriodChange: setEffisHotspotsPeriod,
            isEffisBurnedAreasEnabled,
            onEffisBurnedAreasToggle: setIsEffisBurnedAreasEnabled,
            effisBurnedAreasPeriod,
            onEffisBurnedAreasPeriodChange: setEffisBurnedAreasPeriod,
            isWildfireLayerEnabled: isWildfireVisible,
            onWildfireLayerToggle: setIsWildfireLayerEnabledByControl,
            isBoatLayerAvailable: boats.isBoatLayerEnabled && isScanMode,
            isBoatLayerVisible: boats.isBoatLayerVisible,
            onBoatLayerToggle: boats.setIsBoatLayerVisible,
            isPlaneLayerAvailable: planes.isPlaneLayerEnabled && isScanMode,
            isPlaneLayerVisible: planes.isPlaneLayerVisible,
            onPlaneLayerToggle: planes.setIsPlaneLayerVisible,
            zonesVisible: zones.enabled ? zones.visible : undefined,
            zonesLoading: zones.loading,
            onZoneToggle: zones.toggle,
          }}
          shortcuts={{
            sidePanels,
            signalAir,
            mobileAir,
            isComparisonPanelVisible,
          }}
          signalements={
            signalements.enabled
              ? {
                  placingMode: signalements.placingMode,
                  onToggle: signalements.togglePlacing,
                }
              : undefined
          }
          communitySources={{
            onMobileAirLoadRoute: mobileAir.handleMobileAirSensorsSelected,
          }}
        />
        )}
        {/* Contrôle de recherche personnalisé */}
        <CustomSearchControl
          devices={devices}
          mapRef={mapView.mapRef}
          onSensorSelected={handleSensorSelected}
          onSearchLocationValidated={(lat, lng) =>
            setSearchPinPosition([lat, lng])
          }
        />

        <MapContainer
          center={center}
          zoom={zoom}
          style={{
            height: "100%",
            width: "100%",
            minHeight: "100%",
          }}
          ref={mapView.mapRef}
          zoomControl={false}
          attributionControl={false}
          scrollWheelZoom={true}
          doubleClickZoom={true}
          dragging={true}
          touchZoom={true}
          minZoom={1}
          maxZoom={18}
        >
          {/* Attribution sous la TimeBar, coin bas-droit — voir index.css. */}
          <AttributionControl position="bottomright" prefix={false} />

          {/* Gestionnaire d'événements pour les clics sur la carte */}
          <MapClickHandler onMapClick={() => setSearchPinPosition(null)} />
          <MapReadyNotifier onReady={handleMapReady} />
          {onMapViewChange && (
            <MapViewSyncHandler onViewChange={onMapViewChange} />
          )}

          {/* Contrôle d'échelle */}
          <ScaleControl
            isSidePanelOpen={sidePanels.isSidePanelOpen}
            panelSize={sidePanels.panelSize}
          />

          {/* Pinpoint de recherche (disparaît au clic sur la carte) */}
          {searchPinPosition && (
            <Marker
              position={searchPinPosition}
              zIndexOffset={2000}
              eventHandlers={{
                click: () => setSearchPinPosition(null),
              }}
            />
          )}

          {pastLocation && (
            <PastLocationMarker
              // Nouvelle clé par site : nouveau marqueur, animation rejouée.
              key={pastLocation.locationId}
              stay={pastLocation}
              onDismiss={() => setPastLocation(null)}
            />
          )}

          <MapDataMarkers
            sortedDevices={sortedDevices}
            spiderfyConfig={spiderfyConfig}
            createCustomIconWrapper={createCustomIconWrapper}
            handleMarkerClick={handleMarkerClick}
            getMarkerKeyWrapper={getMarkerKeyWrapper}
            mapRef={mapView.mapRef}
            calculateZIndexOffset={calculateZIndexOffset}
            isMobileAirVisible={isMobileAirVisible}
            mobileAir={mobileAir}
            selectedPollutant={selectedPollutant}
            handleMobileAirPointClickWrapper={handleMobileAirPointClickWrapper}
            handleMobileAirRouteClickWrapper={handleMobileAirRouteClickWrapper}
            onMobileAirLiveClick={onMobileAirLiveClick}
            isSignalAirVisible={isSignalAirVisible}
            reports={reports}
            createSignalIconWrapper={createSignalIconWrapper}
            handleSignalAirMarkerClickWrapper={
              handleSignalAirMarkerClickWrapper
            }
          />

          {/* Marqueurs pour les incendies en cours */}
          {isWildfireVisible &&
            wildfire.wildfireReports.map((incident) => (
              <Marker
                key={`wildfire-${incident.id}`}
                position={[incident.latitude, incident.longitude]}
                icon={createWildfireIconWrapper(incident)}
              >
                <Popup>
                  <div className="device-popup min-w-[280px]">
                    <h3 className="font-bold text-lg mb-2">{incident.title}</h3>
                    <div className="space-y-2 text-sm">
                      <p>
                        <strong>Statut:</strong> {incident.status || "Inconnu"}
                      </p>
                      {incident.fireState && (
                        <p>
                          <strong>État du feu:</strong> {incident.fireState}
                        </p>
                      )}
                      {incident.url && (
                        <p>
                          <a
                            href={incident.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-blue-600 hover:text-blue-700 underline"
                          >
                            Voir le signalement complet
                          </a>
                        </p>
                      )}
                      <p className="text-xs text-gray-500 pt-1 border-t border-gray-100">
                        Source :{" "}
                        <a
                          href="https://feuxdeforet.fr"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-blue-600 hover:text-blue-700 underline"
                        >
                          feuxdeforet.fr
                        </a>
                      </p>
                    </div>
                  </div>
                </Popup>
              </Marker>
            ))}
          <React.Suspense fallback={null}>
            {zones.enabled && (
              <ZoneOverlays
                visible={zones.visible}
                data={zones.data}
                onSelect={handleZoneSelect}
              />
            )}

            {/* Signalements GPS : clic droit pour créer, marqueurs + fil de discussion */}
            {signalements.enabled && (
              <>
                <SignalementRightClickHandler
                  onPlace={(lat, lon) => {
                    if (!isHistoricalModeActive) signalements.startDraft(lat, lon);
                  }}
                  placingMode={signalements.placingMode}
                  disabled={isHistoricalModeActive}
                />
                <SignalementMarkers
                  signalements={signalements.signalements}
                  draft={signalements.draft}
                  onReply={signalements.addReply}
                  onCreate={signalements.createSignalement}
                  onCancelDraft={signalements.cancelDraft}
                />
              </>
            )}

            {boats.isBoatLayerEnabled && boats.isBoatLayerVisible && isScanMode && (
              <BoatTracks
                tracks={boats.boatTracks}
                selectedBoatId={boats.selectedBoatId}
                onBoatSelect={handleBoatSelect}
                previewMaxAgeMs={boats.previewMaxAgeMs}
              />
            )}

            {planes.isPlaneLayerEnabled && planes.isPlaneLayerVisible && isScanMode && (
              <>
                <PlaneTracks
                  tracks={planes.planeTracks}
                  selectedPlaneId={planes.selectedPlaneId}
                  onPlaneSelect={handlePlaneSelect}
                  previewMaxAgeMs={planes.previewMaxAgeMs}
                />
                <PlaneRouteLine plane={planes.selectedPlane} />
              </>
            )}
          </React.Suspense>
        </MapContainer>

        <MapTimeBar {...mapControls.timeBar} />

        <MapOverlays
          signalAir={signalAir}
          promo={
            featureFlags.useAdvertising && advertisingConfig.sensorShopUrl
              ? {
                  shopUrl: advertisingConfig.sensorShopUrl,
                  hidden: Boolean(isHistoricalDatePanelVisible),
                }
              : null
          }
          appNotices={mapControls.ui.notices}
          t={t}
          sidePanels={sidePanels}
          isEffisHotspotsEnabled={isEffisHotspotsEnabled}
          effisHotspotsPeriod={effisHotspotsPeriod}
          isEffisBurnedAreasEnabled={isEffisBurnedAreasEnabled}
          effisBurnedAreasPeriod={effisBurnedAreasPeriod}
          isHotspotsBeyondRetention={isHotspotsBeyondRetention}
          isWildfireVisible={isWildfireVisible}
          shouldShowStandardLegend={shouldShowStandardLegend}
          selectedPollutant={selectedPollutant}
          isComparisonPanelVisible={isComparisonPanelVisible}
          mapLayers={mapLayers}
          wildfire={wildfire}
          boats={boats}
          signalements={signalements}
          visibleDevices={visibleDevices}
          visibleReports={visibleReports}
          totalDevices={devices.length}
          totalReports={reports.length}
          selectedSources={selectedSources}
          selectedTimeStep={selectedTimeStep}
          historicalCurrentDate={historicalCurrentDate}
          observedDailyPeriodStart={observedDailyPeriodStart}
          mobilityPeriodRange={mobilityPeriodRange}
          statistics={statistics}
          sourceStatistics={sourceStatistics}
        />
      </div>
    </div>
  );
};

export default AirQualityMap;
