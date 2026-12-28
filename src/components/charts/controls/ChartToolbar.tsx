import React, { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "../../../lib/utils";

/**
 * Bouton carré de la barre d'outils du graphique. Partagé avec le menu
 * d'export pour que la barre forme un seul ensemble.
 */
export const chartToolbarButtonClass = cn(
  "flex h-8 w-8 items-center justify-center rounded-[var(--r-sm)] border border-[rgb(16_32_56_/_0.12)] bg-white text-[color:var(--fg)]",
  "transition-colors motion-reduce:transition-none hover:bg-[rgb(16_32_56_/_0.04)]",
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4271B3]",
  "disabled:cursor-not-allowed disabled:opacity-40"
);

interface ChartToolbarProps {
  isZoomed: boolean;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onReset: () => void;
  /** Menu de téléchargement, en bout de barre. */
  exportMenu?: React.ReactNode;
}

const ZoomIcon: React.FC<{ plus?: boolean }> = ({ plus = false }) => (
  <svg
    className="h-4 w-4"
    fill="none"
    stroke="currentColor"
    viewBox="0 0 24 24"
    strokeWidth={2}
    aria-hidden="true"
  >
    <circle cx="11" cy="11" r="6.5" />
    <path strokeLinecap="round" d="M20 20l-4.2-4.2M8 11h6" />
    {plus ? <path strokeLinecap="round" d="M11 8v6" /> : null}
  </svg>
);

/**
 * Barre d'outils du graphique, au-dessus du tracé et hors des courbes :
 * « Tout afficher » (seulement une fois zoomé), zoom −, zoom +, puis
 * téléchargement. Les boutons doublent les gestes (molette avec Ctrl,
 * pincement, glisser), introuvables pour qui ne les connaît pas.
 */
const ChartToolbar: React.FC<ChartToolbarProps> = ({
  isZoomed,
  onZoomIn,
  onZoomOut,
  onReset,
  exportMenu,
}) => {
  const { t } = useTranslation();
  const toolbarRef = useRef<HTMLDivElement>(null);
  const zoomInRef = useRef<HTMLButtonElement>(null);
  /** Le focus clavier est dans la barre (ou y était quand un bouton a disparu). */
  const hasFocusRef = useRef(false);

  // « Tout afficher » disparaît et « zoom − » se désactive une fois le
  // graphique dézoomé : s'ils avaient le focus, il retomberait sur la page.
  // On le garde dans la barre, sur « zoom + ».
  useEffect(() => {
    if (isZoomed || !hasFocusRef.current) return;
    const active = document.activeElement;
    const lost =
      !active ||
      active === document.body ||
      (active instanceof HTMLButtonElement && active.disabled);
    if (lost || !toolbarRef.current?.contains(active)) {
      zoomInRef.current?.focus({ preventScroll: true });
    }
  }, [isZoomed]);

  return (
    <div
      ref={toolbarRef}
      onFocus={() => {
        hasFocusRef.current = true;
      }}
      onBlur={(event) => {
        const next = event.relatedTarget as Node | null;
        if (next) {
          if (!event.currentTarget.contains(next)) hasFocusRef.current = false;
          return;
        }
        // Sans cible : soit le bouton vient d'être retiré ou désactivé (on
        // rendra le focus), soit l'utilisateur a cliqué une zone non
        // focalisable, le graphique par exemple (il est vraiment parti).
        const left = event.target;
        window.setTimeout(() => {
          const gone =
            !left.isConnected ||
            (left instanceof HTMLButtonElement && left.disabled);
          if (!gone) hasFocusRef.current = false;
        }, 0);
      }}
      role="toolbar"
      aria-label={t("chart.toolbar.label")}
      className="flex shrink-0 items-center justify-end gap-1"
      data-export-ignore="true"
      data-testid="chart-toolbar"
    >
      {isZoomed ? (
        <button
          type="button"
          onClick={onReset}
          className={cn(
            chartToolbarButtonClass,
            "w-auto gap-1 px-2 text-xs font-semibold text-[#325a96]"
          )}
          data-testid="chart-zoom-reset"
        >
          <svg
            className="h-3.5 w-3.5"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
            strokeWidth={2}
            aria-hidden="true"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M4 9V4h5M20 15v5h-5M4 4l6 6M20 20l-6-6"
            />
          </svg>
          {t("chart.toolbar.reset")}
        </button>
      ) : null}
      <button
        type="button"
        onClick={onZoomOut}
        disabled={!isZoomed}
        aria-label={t("chart.toolbar.zoomOut")}
        title={t("chart.toolbar.zoomOut")}
        className={chartToolbarButtonClass}
        data-testid="chart-zoom-out"
      >
        <ZoomIcon />
      </button>
      <button
        ref={zoomInRef}
        type="button"
        onClick={onZoomIn}
        aria-label={t("chart.toolbar.zoomIn")}
        title={t("chart.toolbar.zoomIn")}
        className={chartToolbarButtonClass}
        data-testid="chart-zoom-in"
      >
        <ZoomIcon plus />
      </button>
      {exportMenu ? (
        <>
          <span
            aria-hidden="true"
            className="mx-0.5 h-5 w-px bg-[rgb(16_32_56_/_0.12)]"
          />
          {exportMenu}
        </>
      ) : null}
    </div>
  );
};

export default ChartToolbar;
