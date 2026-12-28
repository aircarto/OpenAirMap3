import React, { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { useTranslation } from "react-i18next";
import {
  MeasurementDevice,
  StationInfo,
  HistoricalDataPoint,
  SidePanelState,
  DeviceLocationStay,
  CenterLocationRequest,
} from "../../types";
import { pollutants } from "../../constants/pollutants";
import type { AtmoMicroService } from "../../services/AtmoMicroService";
import { ModelingService } from "../../services/ModelingService";
import { DataServiceFactory } from "../../services/DataServiceFactory";
import { getSensorModelImage } from "../../constants/sensorModels";
import PanelChartBlock from "../charts/PanelChartBlock";
import ChartTimeControls from "../controls/ChartTimeControls";
import {
  useChartTimeControls,
  type ChartTimeApplyOptions,
  type ChartTimeSelection,
} from "../controls/useChartTimeControls";
import PollutantChips from "../charts/controls/PollutantChips";
import ChartHistoricalBanner from "../charts/controls/ChartHistoricalBanner";
import {
  resolveTimeRange,
  type TimeRange,
} from "../../utils/historicalTimeRange";
import ExpertMenu, { type CorrectionMode } from "../controls/ExpertMenu";
import { formatTooltipDate } from "../../utils/dateUtils";
import { getNoValueReasonKey } from "../../utils/deviceEmission";
import { cn } from "../../lib/utils";
import { sources } from "../../constants/sources";
import CorrectionLevelsInfo from "./CorrectionLevelsInfo";
import SidePanelShell, {
  CHART_PANEL_BODY_CLASS,
  type PanelSize,
} from "./SidePanelShell";
import CollapsiblePanelSection from "./CollapsiblePanelSection";
import DeviceLocationsList from "./DeviceLocationsList";
import { labelStaysWithAddresses } from "../../services/geocoding/stayAddresses";
import PanelReopenBadge from "./PanelReopenBadge";

interface MicroSidePanelProps {
  isOpen: boolean;
  selectedStation: StationInfo | null;
  /** Le capteur tel qu'affiché sur la carte : dernière émission, valeur ou non. */
  mapDevice?: MeasurementDevice;
  onClose: () => void;
  onHidden?: () => void;
  onSizeChange: (size: PanelSize) => void;
  initialPollutant: string;
  panelSize: PanelSize;
  onComparisonModeToggle?: (pollutantToPreserve?: string) => void;
  isComparisonMode?: boolean;
  historicalMode?: {
    startDate: string;
    endDate: string;
    timeStep: string;
    currentDate?: string;
  } | null;
  /** Centre la carte sur une ancienne / actuelle localisation du capteur. */
  onCenterLocation?: (request: CenterLocationRequest) => void;
  /** Quitte le mode historique pour toute la carte. */
  onHistoricalGoLive?: () => void;
}

const ATMOMICRO_DISCOVER_URL =
  "https://www.atmosud.org/article/utiliser-mon-microcapteur-citoyen";

const MicroSidePanel: React.FC<MicroSidePanelProps> = ({
  isOpen,
  selectedStation,
  mapDevice,
  onClose,
  onHidden,
  onSizeChange,
  initialPollutant,
  panelSize,
  onComparisonModeToggle,
  isComparisonMode = false,
  historicalMode = null,
  onCenterLocation,
  onHistoricalGoLive,
}) => {
  const { t, i18n } = useTranslation();
  const isHistoricalLocked = Boolean(historicalMode);
  const [state, setState] = useState<SidePanelState>({
    isOpen: false,
    selectedStation: null,
    chartControls: {
      selectedPollutants: [initialPollutant],
      timeRange: {
        type: "preset",
        preset: "24h",
      },
      timeStep: "heure",
    },
    historicalData: {},
    loading: false,
    error: null,
    infoMessage: null,
  });

  // Pas de temps auquel correspondent les données actuellement affichées.
  // Distinct de `state.chartControls.timeStep` (pas de temps sélectionné) : le
  // graphique doit toujours recevoir un couple cohérent (données, pas de temps)
  // et basculer d'un seul coup quand les nouvelles données arrivent.
  const [dataTimeStep, setDataTimeStep] = useState<string>(
    historicalMode ? historicalMode.timeStep : "heure"
  );

  const [hasCorrectedData, setHasCorrectedData] = useState(false);
  const [correctionMode, setCorrectionMode] =
    useState<CorrectionMode>("corrected");
  // Les données brutes n'existent que si le capteur a des valeurs corrigées.
  const effectiveCorrectionMode: CorrectionMode =
    correctionMode === "raw" && !hasCorrectedData ? "corrected" : correctionMode;
  const showRawData = effectiveCorrectionMode === "raw";
  const showCorrectionLevels = effectiveCorrectionMode === "levels";
  const [sensorTimeStep, setSensorTimeStep] = useState<number | null>(null);
  const stationIdRef = useRef<string | null>(null);
  // Période historique (ou null) pour laquelle le panneau a été chargé.
  const historicalKeyRef = useRef<string | null>(null);
  // Chaque chargement complet prend un numéro ; une réponse arrivée après
  // un chargement plus récent (autre capteur, autre période) est ignorée.
  const requestIdRef = useRef(0);

  // États pour la modélisation
  const [showModeling, setShowModeling] = useState(false);
  const [modelingData, setModelingData] = useState<
    Record<string, HistoricalDataPoint[]>
  >({});
  const [stationCoordinates, setStationCoordinates] = useState<{
    latitude: number;
    longitude: number;
  } | null>(null);
  const [loadingModeling, setLoadingModeling] = useState(false);

  const [locationStays, setLocationStays] = useState<DeviceLocationStay[]>([]);
  const [highlightedLocationId, setHighlightedLocationId] = useState<
    string | null
  >(null);

  // Premier chargement (aucune donnée à afficher) : écran de chargement plein.
  // Rechargements suivants : voile par-dessus le graphique, qui reste monté.
  const isInitialChartLoading =
    state.loading && Object.keys(state.historicalData).length === 0;
  // Les contrôles restent visibles sous le voile : les désactiver évite de
  // lancer un second chargement pendant qu'un autre est en cours.
  const chartControlsDisabled = state.loading;
  const microSupportedTimeSteps = sources.atmoMicro.supportedTimeSteps || [];
  const isTimeStepSupportedByAtmoMicro = (timeStep: string): boolean =>
    microSupportedTimeSteps.includes(timeStep);

  // Utiliser DataServiceFactory pour obtenir une instance singleton partagée
  const atmoMicroService = useRef(DataServiceFactory.getService('atmoMicro') as AtmoMicroService).current;
  const modelingService = useRef(new ModelingService()).current;

  // Fonction utilitaire pour vérifier si un polluant est disponible dans la station
  const isPollutantAvailable = (pollutantCode: string): boolean => {
    return Object.entries(selectedStation?.variables || {}).some(
      ([code, variable]) => {
        return code === pollutantCode && variable.en_service;
      }
    );
  };

  // Fonction utilitaire pour obtenir les polluants disponibles dans la station
  const getAvailablePollutants = (): string[] => {
    if (!selectedStation) return [];

    return Object.entries(pollutants)
      .filter(([pollutantCode]) => {
        return isPollutantAvailable(pollutantCode);
      })
      .map(([pollutantCode]) => pollutantCode);
  };

  const getEffectiveDateRange = useCallback(
    (timeRange: TimeRange): { startDate: string; endDate: string } => {
      if (historicalMode) {
        return {
          startDate: historicalMode.startDate,
          endDate: historicalMode.endDate,
        };
      }

      return resolveTimeRange(timeRange);
    },
    [historicalMode]
  );

  const loadHistoricalData = useCallback(
    async (
      station: StationInfo,
      selectedPollutants: string[],
      timeRange: TimeRange,
      timeStep: string,
      shouldLoadModeling: boolean = false,
      coords: { latitude: number; longitude: number } | null = null
    ) => {
      const requestId = ++requestIdRef.current;
      const isStale = () => requestId !== requestIdRef.current;

      setState((prev) => ({
        ...prev,
        loading: true,
        error: null,
        infoMessage: null,
      }));

      try {
        const { startDate, endDate } = getEffectiveDateRange(timeRange);
        const newHistoricalData: Record<string, HistoricalDataPoint[]> = {};

        // Charger les données pour chaque polluant sélectionné
        for (const pollutant of selectedPollutants) {
          const data = await atmoMicroService.fetchHistoricalData({
            siteId: station.id,
            pollutant,
            timeStep,
            startDate,
            endDate,
          });
          newHistoricalData[pollutant] = data;
        }

        if (isStale()) return;

        // Charger les données de modélisation si demandé et si on a les coordonnées
        const newModelingData: Record<string, HistoricalDataPoint[]> = {};
        if (shouldLoadModeling && coords && timeStep === "heure") {
          setLoadingModeling(true);
          try {
            // Utiliser la date de fin comme datetime_echeance pour récupérer les données autour de cette date
            const datetimeEcheance = new Date(endDate).toISOString();

            // Charger les données de modélisation pour chaque polluant sélectionné
            const modelingPromises = selectedPollutants.map(
              async (pollutant) => {
                if (!modelingService.isPollutantSupported(pollutant)) {
                  return null;
                }

                try {
                  const data = await modelingService.fetchModelingData({
                    longitude: coords.longitude,
                    latitude: coords.latitude,
                    pollutant,
                    datetimeEcheance,
                    withList: true, // Récupérer toutes les échéances
                  });

                  // Filtrer les données pour inclure la plage de temps sélectionnée + les prévisions (+24h)
                  const filteredData = data.filter((point) => {
                    const pointDate = new Date(point.timestamp);
                    const start = new Date(startDate);
                    const end = new Date(endDate);
                    // Ajouter 24 heures pour inclure les prévisions
                    const endWithForecast = new Date(end.getTime() + 24 * 60 * 60 * 1000);
                    return (
                      pointDate >= start &&
                      pointDate <= endWithForecast
                    );
                  });

                  return { pollutant, data: filteredData };
                } catch (error) {
                  console.error(
                    `Erreur lors du chargement de la modélisation pour ${pollutant}:`,
                    error
                  );
                  return null;
                }
              }
            );

            const modelingResults = await Promise.all(modelingPromises);
            if (isStale()) return;
            modelingResults.forEach((result) => {
              if (result && result.data.length > 0) {
                newModelingData[`${result.pollutant}_modeling`] = result.data;
              }
            });

            setModelingData(newModelingData);
          } catch (error) {
            console.error(
              "Erreur lors du chargement des données de modélisation:",
              error
            );
            setModelingData({});
          } finally {
            if (!isStale()) setLoadingModeling(false);
          }
        } else if (!shouldLoadModeling) {
          // Si la modélisation est désactivée, vider les données
          setModelingData({});
          setLoadingModeling(false);
        }

        if (isStale()) return;

        // Les données affichées correspondent désormais à ce pas de temps.
        // Même lot de mises à jour que celui des données : le graphique ne voit
        // jamais un couple (données, pas de temps) incohérent.
        setDataTimeStep(timeStep);

        setState((prev) => ({
          ...prev,
          // Remplacer, pas fusionner : un polluant désélectionné garderait
          // sinon les données de l'ancienne période et serait réaffiché tel
          // quel à sa resélection.
          historicalData: newHistoricalData,
          loading: false,
          error: null,
          // Aucune mesure : c'est le graphique qui le dit, avec l'action
          // « Élargir » ou « Voir les dernières mesures » (emptyAction).
          infoMessage: null,
        }));
      } catch (error) {
        console.error(
          "Erreur lors du chargement des données historiques:",
          error
        );
        if (isStale()) return;
        setState((prev) => ({
          ...prev,
          loading: false,
          error: t("panels.stationSidePanel.historicalDataLoadError"),
          infoMessage: null,
        }));
      }
    },
    [t, atmoMicroService, modelingService, getEffectiveDateRange]
  );

  // Bornes de l'axe X. Calculées une fois par période et par chargement :
  // recalculées à chaque rendu (`new Date()`), elles changeaient sans cesse et
  // le graphique annulait le zoom de l'utilisateur.
  const chartAxisRange = useMemo(
    () => getEffectiveDateRange(state.chartControls.timeRange),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- historicalData : recaler la fenêtre glissante à chaque chargement
    [getEffectiveDateRange, state.chartControls.timeRange, state.historicalData]
  );

  // Mettre à jour l'état uniquement lors de l'ouverture du panel ou du changement de station
  useEffect(() => {
    if (!isOpen) {
      requestIdRef.current++;
      // Réinitialiser la référence de station quand le panel est fermé
      stationIdRef.current = null;
      setState((prev) => ({
        ...prev,
        isOpen: false,
        selectedStation: null,
      }));
      // Réinitialiser les états de modélisation quand le panel est fermé
      setShowModeling(false);
      setModelingData({});
      setLoadingModeling(false);
      setStationCoordinates(null);
      setLocationStays([]);
      setHighlightedLocationId(null);
      return;
    }

    if (!selectedStation) return;

    const currentStationId = selectedStation.id;
    const isNewStation = currentStationId !== stationIdRef.current;
    const historicalKey = historicalMode
      ? `${historicalMode.startDate}|${historicalMode.endDate}|${historicalMode.timeStep}`
      : null;

    // Initialiser uniquement lors de l'ouverture du panel ou du changement de station
    if (isNewStation) {
      stationIdRef.current = currentStationId;
      historicalKeyRef.current = historicalKey;

      // Déterminer quels polluants sont disponibles dans cette station
      const availablePollutants = getAvailablePollutants();

      // Sélectionner le polluant initial s'il est disponible, sinon le premier disponible
      const selectedPollutants = availablePollutants.includes(initialPollutant)
        ? [initialPollutant]
        : availablePollutants.length > 0
        ? [availablePollutants[0]]
        : [];
      const defaultTimeRange: TimeRange = historicalMode
        ? {
            type: "custom",
            custom: {
              startDate: historicalMode.startDate.split("T")[0],
              endDate: historicalMode.endDate.split("T")[0],
            },
          }
        : {
            type: "preset",
            preset: "24h",
          };
      const defaultTimeStep = historicalMode ? historicalMode.timeStep : "heure";
      setDataTimeStep(defaultTimeStep);

      setState((prev) => ({
        ...prev,
        isOpen,
        selectedStation,
        chartControls: {
          ...prev.chartControls,
          selectedPollutants,
          timeRange: defaultTimeRange,
          timeStep: defaultTimeStep,
        },
        historicalData: {},
        loading: false,
        error: null,
        infoMessage: null,
      }));

      // Réinitialiser la taille du panel
      setHasCorrectedData(false);
      setCorrectionMode("corrected"); // Valeurs corrigées par défaut à chaque capteur

      // Réinitialiser les états de modélisation AVANT le chargement des données
      setShowModeling(false);
      setModelingData({});
      setStationCoordinates(null);
      setLoadingModeling(false);
      setLocationStays([]);
      setHighlightedLocationId(null);

      // Historique multi-sites (indépendant de la plage du graphique)
      atmoMicroService
        .fetchDeviceLocationHistory({ deviceId: selectedStation.id })
        .then((stays) => {
          if (stationIdRef.current !== selectedStation.id) return;
          setLocationStays(stays);
          // « Site A » d'abord, puis l'adresse BAN quand elle arrive.
          void labelStaysWithAddresses(stays).then((labelled) => {
            if (labelled !== stays && stationIdRef.current === selectedStation.id) {
              setLocationStays(labelled);
            }
          });
        })
        .catch((error) => {
          console.error(
            'Erreur lors du chargement des localisations du capteur:',
            error
          );
          setLocationStays([]);
        });

      // Charger le pas de temps par défaut du capteur
      if (selectedPollutants.length > 0) {
        atmoMicroService
          .fetchSensorTimeStep(selectedStation.id, selectedPollutants[0])
          .then((timeStep) => {
            setSensorTimeStep(timeStep);
          })
          .catch((error) => {
            console.error(
              "Erreur lors de la récupération du pas de temps:",
              error
            );
            setSensorTimeStep(null);
          });

        // Charger les données historiques initiales
        loadHistoricalData(
          selectedStation,
          selectedPollutants,
          defaultTimeRange,
          defaultTimeStep,
          false, // Ne pas charger la modélisation au chargement initial
          null
        );
      }
    } else if (historicalKey !== historicalKeyRef.current) {
      // Même capteur, mais le mode historique vient de changer (entrée, sortie
      // ou autre période) : recharger sur la nouvelle période en gardant les
      // polluants choisis, sans quoi le panneau verrouillé montrerait encore
      // l'ancienne période.
      historicalKeyRef.current = historicalKey;
      const nextTimeRange: TimeRange = historicalMode
        ? {
            type: "custom",
            custom: {
              startDate: historicalMode.startDate.split("T")[0],
              endDate: historicalMode.endDate.split("T")[0],
            },
          }
        : { type: "preset", preset: "24h" };
      const nextTimeStep = historicalMode
        ? historicalMode.timeStep
        : "heure";
      const pollutants = state.chartControls.selectedPollutants;

      setState((prev) => ({
        ...prev,
        isOpen,
        selectedStation,
        chartControls: {
          ...prev.chartControls,
          timeRange: nextTimeRange,
          timeStep: nextTimeStep,
        },
      }));

      if (pollutants.length > 0) {
        loadHistoricalData(
          selectedStation,
          pollutants,
          nextTimeRange,
          nextTimeStep,
          nextTimeStep === "heure" && showModeling,
          stationCoordinates
        );
      }
    } else {
      // Si c'est la même station, juste mettre à jour isOpen et selectedStation sans réinitialiser les polluants
      setState((prev) => ({
        ...prev,
        isOpen,
        selectedStation,
      }));
    }
    // Ouverture / changement de station uniquement (timeRange/timeStep via setState précédent).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    isOpen,
    selectedStation,
    initialPollutant,
    historicalMode?.startDate,
    historicalMode?.endDate,
    historicalMode?.timeStep,
  ]);

  // Récupérer les coordonnées du site
  useEffect(() => {
    const fetchCoordinates = async () => {
      if (!selectedStation) return;

      try {
        const coords = await atmoMicroService.fetchSiteCoordinates(
          selectedStation.id
        );
        if (coords) {
          setStationCoordinates(coords);
        }
      } catch (error) {
        console.error("Erreur lors de la récupération des coordonnées:", error);
      }
    };

    if (selectedStation && selectedStation.source === "atmoMicro") {
      fetchCoordinates();
    }
  }, [selectedStation, atmoMicroService]);

  // Recharger les données de modélisation quand les coordonnées sont disponibles et que la modélisation est activée
  const prevModelingStateRef = useRef<{
    showModeling: boolean;
    hasCoords: boolean;
    stationId: string | null;
  }>({
    showModeling: false,
    hasCoords: false,
    stationId: null,
  });

  useEffect(() => {
    // Ne charger la modélisation que si :
    // 1. La modélisation est activée
    // 2. On a les coordonnées
    // 3. On a une station sélectionnée
    // 4. Le pas de temps est horaire
    // 5. L'état a vraiment changé

    const currentState = {
      showModeling,
      hasCoords: !!stationCoordinates,
      stationId: selectedStation?.id || null,
    };

    const prevState = prevModelingStateRef.current;
    const stateChanged =
      currentState.showModeling !== prevState.showModeling ||
      currentState.hasCoords !== prevState.hasCoords ||
      currentState.stationId !== prevState.stationId;

    // Si la station a changé, vider immédiatement les données de modélisation
    if (
      currentState.stationId !== prevState.stationId &&
      prevState.stationId !== null
    ) {
      setModelingData({});
      setLoadingModeling(false);
    }

    if (!stateChanged) {
      return;
    }

    prevModelingStateRef.current = currentState;

    if (
      showModeling &&
      stationCoordinates &&
      selectedStation &&
      state.chartControls.timeStep === "heure"
    ) {
      // Capturer les valeurs actuelles pour éviter les problèmes de closure
      const currentPollutants = state.chartControls.selectedPollutants;
      const currentTimeRange = state.chartControls.timeRange;
      const currentTimeStep = state.chartControls.timeStep;

      loadHistoricalData(
        selectedStation,
        currentPollutants,
        currentTimeRange,
        currentTimeStep,
        true,
        stationCoordinates
      );
    } else if (!showModeling) {
      // Si la modélisation est désactivée, vider les données immédiatement
      setModelingData({});
      setLoadingModeling(false);
    }
  }, [
    showModeling,
    stationCoordinates,
    selectedStation,
    state.chartControls.timeStep,
    state.chartControls.selectedPollutants,
    state.chartControls.timeRange,
    loadHistoricalData,
  ]);

  const handlePollutantToggle = (pollutant: string) => {
    setState((prev) => {
      // Empêcher la désélection du dernier polluant
      if (
        prev.chartControls.selectedPollutants.includes(pollutant) &&
        prev.chartControls.selectedPollutants.length === 1
      ) {
        // Ne rien faire si c'est le dernier polluant sélectionné
        return prev;
      }

      const newSelectedPollutants =
        prev.chartControls.selectedPollutants.includes(pollutant)
          ? prev.chartControls.selectedPollutants.filter((p) => p !== pollutant)
          : [...prev.chartControls.selectedPollutants, pollutant];

      const isAddingPollutant =
        !prev.chartControls.selectedPollutants.includes(pollutant);

      // Recharger les données si le polluant n'était pas encore chargé et qu'on l'ajoute
      if (
        isAddingPollutant &&
        selectedStation &&
        !prev.historicalData[pollutant]
      ) {
        // Charger les données de manière asynchrone pour ne pas bloquer la mise à jour de l'état
        setTimeout(() => {
          // Si la modélisation est activée, charger la modélisation pour TOUS les polluants sélectionnés
          // Sinon, charger seulement les données historiques pour le nouveau polluant
          if (
            showModeling &&
            stationCoordinates &&
            prev.chartControls.timeStep === "heure"
          ) {
            // Charger les données historiques ET la modélisation pour tous les polluants sélectionnés
            loadHistoricalData(
              selectedStation,
              newSelectedPollutants, // Tous les polluants sélectionnés (y compris le nouveau)
              prev.chartControls.timeRange,
              prev.chartControls.timeStep,
              true, // Charger la modélisation
              stationCoordinates
            );
          } else {
            // Charger seulement les données historiques pour le nouveau polluant
            const { startDate, endDate } = getEffectiveDateRange(
              prev.chartControls.timeRange
            );
            const requestId = requestIdRef.current;
            atmoMicroService
              .fetchHistoricalData({
                siteId: selectedStation.id,
                pollutant,
                timeStep: prev.chartControls.timeStep,
                startDate,
                endDate,
              })
              .then((data) => {
                if (requestId !== requestIdRef.current) return;
                setState((current) => ({
                  ...current,
                  historicalData: {
                    ...current.historicalData,
                    [pollutant]: data,
                  },
                }));
              })
              .catch((error) => {
                console.error(
                  `Erreur lors du chargement des données pour ${pollutant}:`,
                  error
                );
              });
          }
        }, 0);
      }

      return {
        ...prev,
        chartControls: {
          ...prev.chartControls,
          selectedPollutants: newSelectedPollutants,
        },
      };
    });
  };

  const handleCenterDeviceLocation = useCallback(
    (stay: DeviceLocationStay) => {
      onCenterLocation?.({ latitude: stay.lat, longitude: stay.lon, stay });
    },
    [onCenterLocation]
  );

  // Applique une période et un pas de temps déjà rendus cohérents par
  // useChartTimeControls, puis recharge les données.
  const applyTimeSelection = (
    { timeRange, timeStep }: ChartTimeSelection,
    options?: ChartTimeApplyOptions
  ) => {
    const loadModeling = options?.loadModeling ?? showModeling;
    // La modélisation n'existe qu'au pas horaire.
    if (timeStep !== "heure" && showModeling) {
      setShowModeling(false);
      setModelingData({});
      setLoadingModeling(false);
    }

    setState((prev) => ({
      ...prev,
      chartControls: {
        ...prev.chartControls,
        timeStep,
        timeRange,
      },
      infoMessage: null,
    }));

    // IMPORTANT: hors de l'updater de setState. Appelé à l'intérieur, le
    // `setState({ loading: true })` déclenché par loadHistoricalData serait
    // perdu (mise à jour émise pendant la phase de rendu) : aucun indicateur de
    // chargement n'apparaîtrait.
    if (selectedStation) {
      loadHistoricalData(
        selectedStation,
        state.chartControls.selectedPollutants,
        timeRange,
        timeStep,
        timeStep === "heure" && loadModeling,
        stationCoordinates
      );
    }
  };

  const handleLoadDeviceLocationPeriod = (stay: DeviceLocationStay) => {
    if (isHistoricalLocked || !selectedStation) {
      return;
    }
    const starts = stay.intervals.map((i) => new Date(i.start).getTime());
    const ends = stay.intervals.map((i) => new Date(i.end).getTime());
    const startMs = Math.min(...starts);
    const endMs = Math.max(...ends);
    const toDateOnly = (ms: number) =>
      new Date(ms).toISOString().split('T')[0];
    timeControls.onTimeRangeChange({
      type: 'custom',
      custom: {
        startDate: toDateOnly(startMs),
        endDate: toDateOnly(endMs),
        startTime: '00:00',
        endTime: '23:59',
      },
    });
  };

  const handleHasCorrectedDataChange = (hasCorrected: boolean) => {
    setHasCorrectedData(hasCorrected);
  };

  // Cadence réelle du capteur (« 2 min »), pour le choix « Chaque mesure ».
  const formatSensorInterval = (seconds: number): string => {
    const [value, unit] =
      seconds < 60
        ? [seconds, "second"]
        : seconds < 3600
          ? [Math.round(seconds / 60), "minute"]
          : [Math.round(seconds / 3600), "hour"];
    return new Intl.NumberFormat(i18n.language || "fr", {
      style: "unit",
      unit,
      unitDisplay: "short",
    }).format(value);
  };

  // Modélisation AZUR. Hors valeurs horaires, l'activer fait passer le graphique
  // en horaire (avec Annuler), au lieu d'une option grisée.
  const handleModelingChange = (checked: boolean) => {
    if (!checked) {
      setShowModeling(false);
      setModelingData({});
      return;
    }
    setShowModeling(true);
    if (!selectedStation || !stationCoordinates) return;
    if (state.chartControls.timeStep !== "heure") {
      timeControls.switchTimeStep(
        "heure",
        t("chart.timeControls.switchedToHourlyForModeling"),
        { loadModeling: true }
      );
      return;
    }
    loadHistoricalData(
      selectedStation,
      state.chartControls.selectedPollutants,
      state.chartControls.timeRange,
      state.chartControls.timeStep,
      true,
      stationCoordinates
    );
  };

  // Période et valeurs du graphique. « Chaque mesure » porte la cadence réelle
  // du capteur quand elle est connue (« Toutes les 2 min »).
  const timeControls = useChartTimeControls({
    timeRange: state.chartControls.timeRange,
    timeStep: state.chartControls.timeStep,
    onApply: applyTimeSelection,
    locked: isHistoricalLocked,
    isTimeStepOffered: isTimeStepSupportedByAtmoMicro,
    lastMeasureAt: mapDevice?.lastEmission,
    labelOverride: (timeStep) => {
      if (timeStep !== "instantane" || sensorTimeStep === null) return undefined;
      const interval = formatSensorInterval(sensorTimeStep);
      return {
        label: t("chart.values.everyInterval", { interval }),
        shortLabel: interval,
      };
    },
  });

  // Fonction pour rendre le contenu du panel
  const renderPanelContent = () => {
    if (!selectedStation) return null;

    const noValueReasonKey = getNoValueReasonKey(mapDevice);
    const lastEmissionLabel = mapDevice?.lastEmission
      ? `${t("tooltip.lastEmission")} ${formatTooltipDate(
          mapDevice.lastEmission,
          t,
          i18n.language
        )}`
      : undefined;

    return (
      <SidePanelShell
        isOpen={isOpen}
        panelSize={panelSize}
        onSizeChange={onSizeChange}
        onHidden={onHidden}
        testId="micro-side-panel"
        bodyClassName={CHART_PANEL_BODY_CLASS}
        title={t("panels.stationSidePanel.comparisonTitle")}
        // Capteur gris : la date va dans l'encadré, l'en-tête tronque les dates longues.
        subtitle={noValueReasonKey ? undefined : lastEmissionLabel}
        badge={
          <PanelReopenBadge
            label={t("panels.stationSidePanel.reopenButtonTooltip")}
          />
        }
        headerExtra={
          onComparisonModeToggle ? (
            <button
              type="button"
              onClick={() => {
                // Passer le polluant actuellement sélectionné dans le panel
                const currentPollutant =
                  state.chartControls.selectedPollutants[0] ||
                  initialPollutant;
                onComparisonModeToggle(currentPollutant);
              }}
              className={cn(
                'flex min-h-11 shrink-0 items-center rounded-[var(--r-sm)] px-2.5 text-xs transition-all duration-200',
                'motion-reduce:transition-none',
                isComparisonMode
                  ? 'border border-green-200 bg-green-50 text-green-700'
                  : 'border border-[rgb(16_32_56_/_0.09)] text-[color:var(--fg-muted)] hover:bg-black/5'
              )}
            >
              <svg
                className="mr-1 h-3 w-3"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"
                />
              </svg>
              {isComparisonMode
                ? t("panels.stationSidePanel.disableComparison")
                : t("panels.stationSidePanel.enableComparison")}
            </button>
          ) : undefined
        }
      >
        <CollapsiblePanelSection
          title={selectedStation.name}
          defaultOpen={false}
          storageKey="micro-meta"
          trailing={
            locationStays.length >= 2 ? (
              <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600">
                {t("panels.deviceLocations.count", {
                  count: locationStays.length,
                })}
              </span>
            ) : undefined
          }
        >
          <p className="text-xs text-[color:var(--fg-muted)]">
            {t("panels.microSidePanel.sourceLabel")}
            {selectedStation.address ? ` · ${selectedStation.address}` : ""}
          </p>
          {locationStays.length >= 2 ? (
            <div className="mt-3">
              <h3 className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-[color:var(--fg-muted)]">
                {t("panels.deviceLocations.title")}
              </h3>
              <DeviceLocationsList
                stays={locationStays}
                highlightedLocationId={highlightedLocationId}
                onCenterLocation={handleCenterDeviceLocation}
                onHighlightLocation={setHighlightedLocationId}
                onLoadPeriod={handleLoadDeviceLocationPeriod}
              />
            </div>
          ) : null}
        </CollapsiblePanelSection>

        {mapDevice && noValueReasonKey ? (
          <div className="shrink-0 rounded-[var(--r-md)] bg-[rgb(16_32_56_/_0.05)] px-3 py-2 text-xs text-[color:var(--fg)]">
            <p className="font-medium">{lastEmissionLabel}</p>
            <p>
              {t(noValueReasonKey, {
                pollutant:
                  pollutants[mapDevice.pollutant]?.name || mapDevice.pollutant,
              })}
            </p>
          </div>
        ) : null}

        {/* Graphique avec contrôles intégrés */}
        <div className="flex shrink-0 flex-col gap-2">
          {isInitialChartLoading ? (
            <div className="flex h-[clamp(16rem,40vh,26rem)] shrink-0 items-center justify-center sm:h-[clamp(18rem,42vh,28rem)] rounded-[var(--r-md)] bg-[rgb(16_32_56_/_0.03)] sm:min-h-[18rem]">
              <div className="flex flex-col items-center space-y-2">
                <div className="animate-spin rounded-full h-6 w-6 sm:h-8 sm:w-8 border-b-2 border-[#4271B3]"></div>
                <span className="text-xs sm:text-sm text-[color:var(--fg-muted)]">
                  {t("panels.loadingData")}
                </span>
              </div>
            </div>
          ) : (
            <>
              {isHistoricalLocked ? (
                <ChartHistoricalBanner onGoLive={onHistoricalGoLive} />
              ) : null}

              {/* Polluants affichés */}
              <div className="flex shrink-0 items-end gap-2">
                <PollutantChips
                  mode="multiple"
                  className="flex-1"
                  label={t("panels.microSidePanel.pollutantsLabel")}
                  pollutantCodes={getAvailablePollutants()}
                  selected={state.chartControls.selectedPollutants}
                  onToggle={handlePollutantToggle}
                  disabled={isHistoricalLocked || chartControlsDisabled}
                />
              </div>

              {/* Période, valeurs et options : la question posée au
                  graphique, réglée avant de le lire. */}
              <ChartTimeControls
                timeRange={state.chartControls.timeRange}
                onTimeRangeChange={timeControls.onTimeRangeChange}
                timeStep={state.chartControls.timeStep}
                onTimeStepChange={timeControls.onTimeStepChange}
                disabled={isHistoricalLocked || chartControlsDisabled}
                timeStepOptions={timeControls.timeStepOptions}
                notice={timeControls.notice}
                options={
                  <ExpertMenu
                    showModeling={showModeling}
                    onModelingChange={handleModelingChange}
                    loadingModeling={loadingModeling}
                    modelingSwitchesToHourly={
                      state.chartControls.timeStep !== "heure"
                    }
                    correctionMode={effectiveCorrectionMode}
                    onCorrectionModeChange={setCorrectionMode}
                    correctionModes={
                      hasCorrectedData
                        ? ["corrected", "raw", "levels"]
                        : ["corrected", "levels"]
                    }
                    historicalLocked={isHistoricalLocked}
                  />
                }
              />

              {state.infoMessage && (
                <div className="flex shrink-0 items-start space-x-2 rounded-[var(--r-md)] border border-blue-100 bg-blue-50 p-3 text-xs text-blue-800 sm:text-sm">
                  <svg
                    className="w-4 h-4 sm:w-5 sm:h-5 text-blue-500 flex-shrink-0 mt-0.5"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                    />
                  </svg>
                  <span className="leading-normal">
                    {state.infoMessage}
                  </span>
                </div>
              )}

              {showCorrectionLevels ? (
                <CorrectionLevelsInfo className="shrink-0" />
              ) : null}

              {/* Une erreur remplace le graphique seulement : les choix de
                  polluants et de période restent disponibles pour réessayer. */}
              {state.error ? (
                <div className="flex h-[clamp(16rem,40vh,26rem)] shrink-0 items-center justify-center sm:h-[clamp(18rem,42vh,28rem)] rounded-[var(--r-md)] bg-red-50 sm:min-h-[18rem]">
                  <div className="text-center">
                    <svg
                      className="w-6 h-6 sm:w-8 sm:h-8 text-red-400 mx-auto mb-2"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                      />
                    </svg>
                    <p className="text-xs sm:text-sm text-red-600">
                      {state.error}
                    </p>
                  </div>
                </div>
              ) : (
                <PanelChartBlock
                  loading={state.loading}
                  emptyAction={timeControls.emptyAction}
                  data={state.historicalData}
                  selectedPollutants={state.chartControls.selectedPollutants}
                  source="atmoMicro"
                  onHasCorrectedDataChange={handleHasCorrectedDataChange}
                  showRawData={showRawData}
                  showCorrectionLevels={showCorrectionLevels}
                  stationInfo={selectedStation}
                  timeStep={dataTimeStep}
                  sensorTimeStep={sensorTimeStep}
                  modelingData={
                    showModeling && Object.keys(modelingData).length > 0
                      ? modelingData
                      : undefined
                  }
                  playbackMarkerDate={historicalMode?.currentDate}
                  xAxisMin={chartAxisRange.startDate}
                  xAxisMax={chartAxisRange.endDate}
                  locationStays={locationStays}
                  highlightedLocationId={highlightedLocationId}
                />
              )}
            </>
          )}
        </div>

        {/* Photo du capteur */}
        <CollapsiblePanelSection
          title={t("panels.microSidePanel.sensorAlt", {
            model:
              selectedStation.sensorModel ||
              t("panels.microSidePanel.sensorFallback"),
          })}
          defaultOpen={false}
          storageKey="micro-photo"
        >
          <div className="overflow-hidden rounded-[var(--r-md)]">
            {getSensorModelImage(selectedStation.sensorModel) ? (
              <div className="relative w-full aspect-video">
                <img
                  src={getSensorModelImage(selectedStation.sensorModel)!}
                  alt={t("panels.microSidePanel.sensorAlt", {
                    model: selectedStation.sensorModel || "AtmoMicro",
                  })}
                  className="w-full h-full object-cover"
                  onError={(e) => {
                    // Masquer l'image si elle ne se charge pas
                    (e.target as HTMLImageElement).style.display = "none";
                  }}
                />
                {selectedStation.sensorModel && (
                  <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/70 to-transparent p-2">
                    <p className="text-white text-xs sm:text-sm font-medium">
                      {t("tooltip.model")} {selectedStation.sensorModel}
                    </p>
                  </div>
                )}
              </div>
            ) : (
              <div className="w-full aspect-video bg-gradient-to-br from-blue-50 to-blue-100 flex items-center justify-center">
                <div className="text-center">
                  <svg
                    className="w-12 h-12 text-blue-400 mx-auto mb-2"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={1.5}
                      d="M9 3v2m6-2v2M9 19v2m6-2v2M5 9H3m2 6H3m18-6h-2m2 6h-2M7 19h10a2 2 0 002-2V7a2 2 0 00-2-2H7a2 2 0 00-2 2v10a2 2 0 002 2zM9 9h6v6H9V9z"
                    />
                  </svg>
                  <p className="text-blue-600 text-xs font-medium">
                    {selectedStation.sensorModel ||
                      t("panels.microSidePanel.sensorFallback")}
                  </p>
                </div>
              </div>
            )}
          </div>
        </CollapsiblePanelSection>

        {/* Encart Informations */}
        <CollapsiblePanelSection
          title={t("panels.microSidePanel.infoCardTitle")}
          defaultOpen={false}
          storageKey="micro-infos"
        >
          <div className="space-y-2">
            <div className="flex items-start">
              <div className="flex-shrink-0 w-1.5 h-1.5 rounded-full bg-blue-500 mt-1.5 mr-2"></div>
              <div className="flex-1">
                <p className="text-xs text-[color:var(--fg-muted)]">
                  {t("panels.microSidePanel.infoCardComingSoon")}
                </p>
              </div>
            </div>
          </div>
          <a
            href={ATMOMICRO_DISCOVER_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-3 flex min-h-11 w-full items-center justify-center rounded-[var(--r-sm)] bg-[#4271B3] px-3 text-xs font-medium text-white transition-colors hover:bg-[#325a96] sm:text-sm"
          >
            {t("panels.microSidePanel.buttonDiscover")}
          </a>
        </CollapsiblePanelSection>
      </SidePanelShell>
    );
  };

  if (!selectedStation) {
    return null;
  }

  // Le montage, l'animation de sortie et son portail appartiennent
  // désormais à SidePanelShell : il ne reste que la garde sur les données.
  return renderPanelContent();
};

export default MicroSidePanel;
