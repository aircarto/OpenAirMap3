import React from "react";
import { useTranslation } from "react-i18next";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
  DropdownMenuCheckboxItem,
  DropdownMenuSeparator,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
} from "../ui/dropdown-menu";
import { cn } from "../../lib/utils";

/**
 * Valeurs d'un microcapteur : corrigées seules (défaut), corrigées et brutes
 * superposées, ou détail des niveaux de correction N1/N2. Trois états d'une
 * même question, d'où un groupe radio plutôt que deux cases.
 */
export type CorrectionMode = "corrected" | "raw" | "levels";

interface ExpertMenuProps {
  // Modélisation AZUR, uniquement au pas horaire
  showModeling?: boolean;
  onModelingChange?: (checked: boolean) => void;
  loadingModeling?: boolean;
  /**
   * Le pas affiché n'est pas horaire : l'option reste proposée, et l'activer
   * fait passer le graphique en valeurs horaires (le dernier choix gagne).
   */
  modelingSwitchesToHourly?: boolean;

  // Correction des microcapteurs
  correctionMode?: CorrectionMode;
  onCorrectionModeChange?: (mode: CorrectionMode) => void;
  /** Modes proposés ; le groupe n'apparaît qu'à partir de deux. */
  correctionModes?: CorrectionMode[];

  // Mode historique : la modélisation suit la frise, la correction reste libre
  historicalLocked?: boolean;
}

const CORRECTION_LABEL_KEYS: Record<
  CorrectionMode,
  { label: string; description: string }
> = {
  corrected: {
    label: "controls.correction.corrected",
    description: "controls.correction.correctedDescription",
  },
  raw: {
    label: "controls.correction.raw",
    description: "controls.correction.rawDescription",
  },
  levels: {
    label: "controls.correction.levels",
    description: "controls.correction.levelsDescription",
  },
};

const ExpertMenu: React.FC<ExpertMenuProps> = ({
  showModeling = false,
  onModelingChange,
  loadingModeling = false,
  modelingSwitchesToHourly = false,
  correctionMode = "corrected",
  onCorrectionModeChange,
  correctionModes = [],
  historicalLocked = false,
}) => {
  const { t } = useTranslation();
  const showCorrectionGroup =
    Boolean(onCorrectionModeChange) && correctionModes.length > 1;
  // Nombre d'options qui s'écartent du réglage par défaut
  const activeOptionsCount =
    (showModeling ? 1 : 0) +
    (showCorrectionGroup && correctionMode !== "corrected" ? 1 : 0);

  if (!onModelingChange && !showCorrectionGroup) {
    return null;
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className={cn(
            "relative flex h-11 items-center gap-1.5 rounded-[var(--r-sm)] border border-[rgb(16_32_56_/_0.12)] bg-white px-2.5 text-[13px] font-semibold text-[color:var(--fg)]",
            "transition-colors motion-reduce:transition-none hover:bg-[rgb(16_32_56_/_0.03)]",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4271B3] data-[state=open]:border-[#4271B3]"
          )}
          aria-label={t("controls.advancedOptions")}
          title={t("controls.advancedOptions")}
          data-testid="expert-menu-trigger"
        >
          {/* Icône d'engrenage */}
          <svg
            className="h-4 w-4 shrink-0 text-[color:var(--fg-muted)]"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
            strokeWidth={2}
            aria-hidden="true"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"
            />
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
            />
          </svg>
          {/* Libellé masqué quand la barre est étroite : l'engrenage suffit. */}
          <span className="time-step-button-full">
            {t("controls.advancedOptionsShort")}
          </span>

          {/* Indicateur d'options actives */}
          {activeOptionsCount > 0 && (
            <span className="flex h-[18px] w-[18px] items-center justify-center rounded-full bg-[#4271B3] text-[11px] font-semibold text-white">
              {activeOptionsCount}
            </span>
          )}

          <svg
            className="h-3.5 w-3.5 shrink-0 text-[color:var(--fg-muted)]"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
            strokeWidth={2}
            aria-hidden="true"
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
          </svg>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="w-64 sm:w-72"
        sideOffset={5}
      >
        <DropdownMenuLabel className="px-3 py-2 text-xs font-semibold uppercase tracking-wide text-gray-500">
          {t("controls.advancedOptions")}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />

        {/* Modélisation AZUR */}
        {onModelingChange && (
          <DropdownMenuCheckboxItem
            checked={showModeling}
            onCheckedChange={onModelingChange}
            disabled={loadingModeling || historicalLocked}
            className="py-2.5 pl-8 pr-3 cursor-pointer"
            data-testid="expert-menu-modeling"
          >
            <div className="flex flex-col gap-1">
              <div className="flex items-center gap-2">
                {loadingModeling && (
                  <div className="animate-spin rounded-full h-3 w-3 border-b-2 border-[#4271B3]"></div>
                )}
                <span className="text-sm font-medium text-gray-900">
                  {t("controls.modelingAzur")}
                </span>
              </div>
              <span className="text-xs text-gray-500">
                {t("controls.modelingAzurDescription")}
              </span>
              {modelingSwitchesToHourly && !showModeling ? (
                <span className="text-xs font-medium text-[#325a96]">
                  {t("controls.modelingSwitchesToHourly")}
                </span>
              ) : null}
            </div>
          </DropdownMenuCheckboxItem>
        )}

        {/* Correction des microcapteurs */}
        {showCorrectionGroup && (
          <>
            {onModelingChange && <DropdownMenuSeparator />}
            <DropdownMenuLabel className="px-3 pb-1 pt-2 text-xs font-semibold text-gray-700">
              {t("controls.correction.label")}
            </DropdownMenuLabel>
            <DropdownMenuRadioGroup
              value={correctionMode}
              onValueChange={(value) =>
                onCorrectionModeChange?.(value as CorrectionMode)
              }
            >
              {correctionModes.map((mode) => (
                <DropdownMenuRadioItem
                  key={mode}
                  value={mode}
                  className="py-2 pl-8 pr-3 cursor-pointer"
                  data-testid={`expert-menu-correction-${mode}`}
                >
                  <div className="flex flex-col gap-0.5">
                    <span className="text-sm font-medium text-gray-900">
                      {t(CORRECTION_LABEL_KEYS[mode].label)}
                    </span>
                    <span className="text-xs text-gray-500">
                      {t(CORRECTION_LABEL_KEYS[mode].description)}
                    </span>
                  </div>
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

export default ExpertMenu;
