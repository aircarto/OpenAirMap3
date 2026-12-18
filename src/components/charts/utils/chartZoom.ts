/**
 * Calculs du zoom des graphiques, en fraction de l'axe (0 = début, 1 = fin),
 * l'unité des réglages `start` et `end` des axes amCharts.
 */

export interface ZoomWindow {
  start: number;
  end: number;
}

/**
 * Au-delà de 95 % de l'axe visible, on considère le graphique « entier » : la
 * période fixe de l'axe X ajoute déjà 1 % de marge de chaque côté.
 */
const FULL_WIDTH_THRESHOLD = 0.95;

/** Plus petite fenêtre atteignable avec les boutons (1 % de l'axe). */
const MIN_WIDTH = 0.01;

export const isWindowZoomed = ({ start, end }: ZoomWindow): boolean =>
  end - start < FULL_WIDTH_THRESHOLD;

/**
 * Fenêtre zoomée autour de son centre : `factor` < 1 rapproche, > 1 éloigne.
 * La fenêtre reste dans [0, 1] : en butée, elle glisse au lieu de déborder.
 */
export const scaleZoomWindow = (
  { start, end }: ZoomWindow,
  factor: number
): ZoomWindow => {
  const width = Math.min(1, Math.max(MIN_WIDTH, (end - start) * factor));
  const center = (start + end) / 2;
  let nextStart = center - width / 2;
  let nextEnd = center + width / 2;
  if (nextStart < 0) {
    nextEnd -= nextStart;
    nextStart = 0;
  }
  if (nextEnd > 1) {
    nextStart -= nextEnd - 1;
    nextEnd = 1;
  }
  return { start: Math.max(0, nextStart), end: Math.min(1, nextEnd) };
};
