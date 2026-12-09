import { useEffect, useRef } from "react";
import { useFeatureTourContext } from "./featureTourContext";

interface HistoricalModeTourControllerProps {
  isHistoricalModeAllowed: boolean;
  /** Une modale est ouverte ou va s'ouvrir (« Quoi de neuf ») : on attend. */
  isBlocked?: boolean;
}

/**
 * Tutoriel TimeBar : démarrage automatique au premier passage sur un pas
 * de temps qui l'affiche (15 min / heure / jour).
 */
const HistoricalModeTourController: React.FC<
  HistoricalModeTourControllerProps
> = ({ isHistoricalModeAllowed, isBlocked = false }) => {
  const { isTourActive, isTourCompleted, startTour } = useFeatureTourContext();
  const hasAutoStartedRef = useRef(false);

  useEffect(() => {
    if (
      hasAutoStartedRef.current ||
      isBlocked ||
      !isHistoricalModeAllowed ||
      isTourCompleted("historical_mode") ||
      isTourActive
    ) {
      return;
    }

    const timeoutId = window.setTimeout(() => {
      hasAutoStartedRef.current = true;
      startTour("historical_mode");
    }, 1200);

    return () => window.clearTimeout(timeoutId);
  }, [isBlocked, isHistoricalModeAllowed, isTourActive, isTourCompleted, startTour]);

  return null;
};

export default HistoricalModeTourController;
