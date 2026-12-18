import React, { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "../ui/dropdown-menu";

interface ExportMenuProps {
  hasData: boolean;
  /** Peut lever une erreur : le menu l'affiche au lieu de se fermer. */
  onExportPNG: () => Promise<void> | void;
  /** Peut lever une erreur : le menu l'affiche au lieu de se fermer. */
  onExportCSV: () => Promise<void> | void;
}

type ExportFormat = "png" | "csv";

const ERROR_KEYS: Record<ExportFormat, string> = {
  png: "errors.exportPng",
  csv: "errors.exportCsv",
};

const DownloadIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg
    className={className}
    fill="none"
    stroke="currentColor"
    viewBox="0 0 24 24"
    aria-hidden="true"
  >
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth={2}
      d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"
    />
  </svg>
);

const Spinner: React.FC = () => (
  <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" aria-hidden="true">
    <circle
      className="opacity-25"
      cx="12"
      cy="12"
      r="10"
      stroke="currentColor"
      strokeWidth="4"
      fill="none"
    />
    <path
      className="opacity-75"
      fill="currentColor"
      d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
    />
  </svg>
);

/**
 * Menu « Télécharger » d'un graphique : image PNG ou données CSV.
 *
 * Menu Radix (clavier, focus, Échap) comme le reste de l'application. Le menu
 * reste ouvert pendant l'export : la ligne affiche sa progression, puis le
 * menu se ferme en cas de succès ou affiche l'erreur en cas d'échec.
 */
const ExportMenu: React.FC<ExportMenuProps> = React.memo(
  ({ hasData, onExportPNG, onExportCSV }) => {
    const { t } = useTranslation();
    const [isOpen, setIsOpen] = useState(false);
    const [exporting, setExporting] = useState<ExportFormat | null>(null);
    const [error, setError] = useState<string | null>(null);

    const runExport = async (format: ExportFormat) => {
      if (exporting || !hasData) return;
      setError(null);
      setExporting(format);
      try {
        await Promise.resolve(
          format === "png" ? onExportPNG() : onExportCSV()
        );
        setIsOpen(false);
      } catch (exportError) {
        console.error(`Erreur lors de l'export ${format}:`, exportError);
        setError(t(ERROR_KEYS[format]));
      } finally {
        setExporting(null);
      }
    };

    const itemClass =
      "flex cursor-pointer items-center gap-2 px-3 py-2 text-sm text-gray-700";

    return (
      <DropdownMenu
        open={isOpen}
        onOpenChange={(open) => {
          setIsOpen(open);
          if (open) setError(null);
        }}
      >
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            data-export-ignore="true"
            data-testid="chart-export-menu"
            aria-label={t("panels.downloadChart")}
            title={t("panels.downloadChart")}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-gray-200 bg-white text-gray-700 shadow-md transition-colors hover:bg-gray-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4271B3]/40"
          >
            <DownloadIcon className="h-5 w-5" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" sideOffset={6} className="w-64">
          <DropdownMenuLabel className="px-3 py-2 text-xs font-semibold text-gray-700">
            {t("panels.downloadChart")}
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            className={itemClass}
            disabled={!hasData || exporting !== null}
            onSelect={(event) => {
              event.preventDefault();
              void runExport("png");
            }}
          >
            {exporting === "png" ? (
              <>
                <Spinner />
                <span>{t("panels.exporting")}</span>
              </>
            ) : (
              <>
                <svg
                  className="h-4 w-4"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"
                  />
                </svg>
                <span>{t("panels.exportPNG")}</span>
              </>
            )}
          </DropdownMenuItem>
          <DropdownMenuItem
            className={itemClass}
            disabled={!hasData || exporting !== null}
            onSelect={(event) => {
              event.preventDefault();
              void runExport("csv");
            }}
          >
            {exporting === "csv" ? (
              <>
                <Spinner />
                <span>{t("panels.exporting")}</span>
              </>
            ) : (
              <>
                <svg
                  className="h-4 w-4"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M9 17v-2m3 2v-4m3 4v-6m2 10H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                  />
                </svg>
                <span>{t("panels.exportCSV")}</span>
              </>
            )}
          </DropdownMenuItem>
          {error ? (
            <p
              role="alert"
              className="mx-1 mt-1 rounded-sm bg-red-50 px-2 py-1.5 text-xs text-red-700"
            >
              {error}
            </p>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>
    );
  }
);

ExportMenu.displayName = "ExportMenu";

export default ExportMenu;
