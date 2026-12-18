import { useCallback, useEffect, useRef, useState } from "react";

/** Durée d'affichage de l'indication « Ctrl + molette pour zoomer ». */
const HINT_DURATION_MS = 1500;

/**
 * La molette fait défiler la page, Ctrl (ou ⌘) + molette zoome le graphique.
 *
 * amCharts zoome sur l'axe du temps à chaque cran de molette et empêche alors
 * la page de défiler : dans un panneau qui défile, le pointeur qui passe sur le
 * graphique « vole » le défilement. Ce hook écoute la molette en phase de
 * capture sur un élément qui contient le graphique, donc avant le canevas
 * d'amCharts, et arrête l'événement quand aucune touche de zoom n'est
 * enfoncée. La page défile normalement et une indication s'affiche brièvement.
 *
 * Restent transmis à amCharts :
 * - Ctrl/⌘ + molette, et le pincement du pavé tactile, que les navigateurs
 *   signalent comme une molette avec `ctrlKey` ;
 * - les gestes surtout horizontaux (pavé tactile), qui déplacent la période
 *   affichée sans rien voler à la page, qui ne défile pas en largeur.
 *
 * `ref` est une ref de rappel : l'écoute suit l'élément même s'il n'apparaît
 * qu'après le premier rendu (graphique monté une fois les données reçues).
 * `showHint` vaut `true` tant que l'indication doit être affichée.
 */
export const useCtrlWheelZoom = (): {
  ref: (element: HTMLElement | null) => void;
  showHint: boolean;
} => {
  const [element, setElement] = useState<HTMLElement | null>(null);
  const [showHint, setShowHint] = useState(false);
  const hintTimerRef = useRef<number | null>(null);

  const ref = useCallback((node: HTMLElement | null) => setElement(node), []);

  useEffect(() => {
    if (!element) return;

    const handleWheel = (event: WheelEvent) => {
      if (event.ctrlKey || event.metaKey) return;
      if (Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;

      event.stopPropagation();
      setShowHint(true);
      if (hintTimerRef.current !== null) {
        window.clearTimeout(hintTimerRef.current);
      }
      hintTimerRef.current = window.setTimeout(() => {
        hintTimerRef.current = null;
        setShowHint(false);
      }, HINT_DURATION_MS);
    };

    element.addEventListener("wheel", handleWheel, { capture: true });
    return () => {
      element.removeEventListener("wheel", handleWheel, { capture: true });
    };
  }, [element]);

  useEffect(
    () => () => {
      if (hintTimerRef.current !== null) {
        window.clearTimeout(hintTimerRef.current);
      }
    },
    []
  );

  return { ref, showHint };
};
