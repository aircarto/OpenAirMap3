import { StationInfo, ComparisonState } from "../../../types";
import { AtmoRefService } from "../../../services/AtmoRefService";
import type { AtmoMicroService } from "../../../services/AtmoMicroService";
import { NebuleAirService } from "../../../services/NebuleAirService";
import { DataServiceFactory } from "../../../services/DataServiceFactory";
import { getCustomRangeISO } from "../../../utils/historicalTimeRange";

/**
 * Fonction utilitaire pour calculer les dates (réutilisée depuis les autres panels)
 */
export const getDateRange = (
  timeRange: any
): { startDate: string; endDate: string } => {
  const now = new Date();
  const endDate = now.toISOString();

  // Si c'est une plage personnalisée, utiliser les dates fournies
  if (timeRange.type === "custom" && timeRange.custom) {
    return getCustomRangeISO(timeRange.custom);
  }

  // Sinon, utiliser les périodes prédéfinies
  let startDate: Date;

  switch (timeRange.preset) {
    case "3h":
      startDate = new Date(now.getTime() - 3 * 60 * 60 * 1000);
      break;
    case "24h":
      startDate = new Date(now.getTime() - 24 * 60 * 60 * 1000);
      break;
    case "7d":
      startDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      break;
    case "30d":
      startDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
      break;
    default:
      startDate = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  }

  return {
    startDate: startDate.toISOString(),
    endDate,
  };
};

/**
 * Numéro du dernier chargement de comparaison. Le handler est recréé à chaque
 * rendu de la carte : le compteur vit donc au niveau du module (une seule
 * comparaison à la fois dans l'application).
 */
let latestComparisonRequestId = 0;

/** Code d'erreur d'un chargement de comparaison entièrement en échec (texte traduit par le panneau). */
export const COMPARISON_LOAD_ERROR = "comparison_load_failed";

/**
 * Charge les mesures d'une station pour la comparaison.
 */
const fetchStationComparisonData = async (
  station: StationInfo,
  pollutant: string,
  timeStep: string,
  startDate: string,
  endDate: string
): Promise<any[]> => {
  if (station.source === "atmoRef") {
    const atmoRefService = DataServiceFactory.getService('atmoRef') as AtmoRefService;
    return atmoRefService.fetchHistoricalData({
      stationId: station.id,
      pollutant,
      timeStep,
      startDate,
      endDate,
    });
  }
  if (station.source === "atmoMicro") {
    const atmoMicroService = DataServiceFactory.getService('atmoMicro') as AtmoMicroService;
    return atmoMicroService.fetchHistoricalData({
      siteId: station.id,
      pollutant,
      timeStep,
      startDate,
      endDate,
    });
  }
  if (station.source === "nebuleair") {
    const nebuleAirService = DataServiceFactory.getService('nebuleair') as NebuleAirService;
    return nebuleAirService.fetchHistoricalData({
      sensorId: station.id,
      pollutant,
      timeStep,
      startDate,
      endDate,
    });
  }
  return [];
};

/**
 * Crée un handler pour charger les données de comparaison
 */
export const createLoadComparisonDataHandler = (
  setComparisonState: React.Dispatch<React.SetStateAction<ComparisonState>>
) => {
  return async (
    stations: StationInfo[],
    pollutant: string,
    timeRange: any,
    timeStep: string
  ) => {
    // Une réponse arrivée après un chargement plus récent (autre polluant,
    // autre période) est ignorée : sinon la plus lente gagnait.
    const requestId = ++latestComparisonRequestId;
    const isStale = () => requestId !== latestComparisonRequestId;

    setComparisonState((prev) => ({ ...prev, loading: true, error: null }));

    try {
      const { startDate, endDate } = getDateRange(timeRange);

      // Stations chargées en parallèle. Une station en échec ne fait plus
      // échouer les autres : seules les stations chargées sont affichées.
      const results = await Promise.allSettled(
        stations.map((station) =>
          fetchStationComparisonData(
            station,
            pollutant,
            timeStep,
            startDate,
            endDate
          )
        )
      );
      if (isStale()) return;

      const newComparisonData: Record<string, Record<string, any[]>> = {
        [pollutant]: {},
      };
      const failedStationIds: string[] = [];
      stations.forEach((station, index) => {
        const result = results[index];
        if (result.status === "fulfilled") {
          newComparisonData[pollutant][station.id] = result.value;
        } else {
          failedStationIds.push(station.id);
          console.error(
            `Erreur lors du chargement de la station ${station.id} pour la comparaison:`,
            result.reason
          );
        }
      });

      if (stations.length > 0 && failedStationIds.length === stations.length) {
        throw new Error("Aucune station de la comparaison n'a pu être chargée");
      }

      setComparisonState((prev) => ({
        ...prev,
        comparisonData: newComparisonData,
        selectedPollutant: pollutant,
        timeRange,
        timeStep,
        loading: false,
        failedStationIds,
      }));
    } catch (error) {
      if (isStale()) return;
      console.error(
        "Erreur lors du chargement des données de comparaison:",
        error
      );
      setComparisonState((prev) => ({
        ...prev,
        loading: false,
        error: COMPARISON_LOAD_ERROR,
        failedStationIds: [],
      }));
    }
  };
};

/**
 * Crée un handler pour retirer une station de la comparaison
 */
export const createRemoveStationFromComparisonHandler = (
  comparisonState: ComparisonState,
  setComparisonState: React.Dispatch<React.SetStateAction<ComparisonState>>,
  setIsSidePanelOpen: (open: boolean) => void,
  setSelectedStation: (station: StationInfo | null) => void
) => {
  return (stationId: string) => {
    // Calculer la nouvelle longueur avant de mettre à jour l'état
    const currentLength = comparisonState.comparedStations.length;
    const willBeEmpty = currentLength === 1; // Si on supprime la dernière station

    setComparisonState((prev) => {
      const newComparedStations = prev.comparedStations.filter(
        (station) => station.id !== stationId
      );

      // Si la liste devient vide, désactiver le mode comparaison et nettoyer les données
      const shouldDisableComparison = newComparedStations.length === 0;

      return {
        ...prev,
        isComparisonMode: shouldDisableComparison
          ? false
          : prev.isComparisonMode,
        comparedStations: newComparedStations,
        // Supprimer aussi les données de cette station
        comparisonData: shouldDisableComparison
          ? {} // Nettoyer toutes les données si le mode comparaison est désactivé
          : Object.fromEntries(
              Object.entries(prev.comparisonData).map(
                ([pollutant, stationsData]) => [
                  pollutant,
                  Object.fromEntries(
                    Object.entries(stationsData).filter(
                      ([id]) => id !== stationId
                    )
                  ),
                ]
              )
            ),
      };
    });

    // Fermer le panneau si le mode comparaison est désactivé automatiquement
    if (willBeEmpty) {
      setIsSidePanelOpen(false);
      setSelectedStation(null);
    }
  };
};

