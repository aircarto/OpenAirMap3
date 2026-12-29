import React, { useEffect, useId, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  COMMUNAUTAIRE_SOURCE_CODES,
  MAIN_SOURCE_CODES,
} from "../../constants/sources";
import { Popover, PopoverContent, PopoverTrigger } from "../ui/popover";
import { DropdownButton } from "./DropdownButton";
import SourceGroupCheckbox from "./SourceGroupCheckbox";
import SourceCheckboxRow from "./SourceCheckboxRow";
import type { CustomTriggerProps } from "./dropdownTriggerContract";
import { cn } from "../../lib/utils";
import {
  isSourceCompatibleWithTimeStep,
  getSourceDisplayName,
  getSupportedTimeStepsForSource,
  getFirstCompatibleTimeStep,
} from "../../utils/sourceCompatibility";
import { Toast } from "../ui/toast";
import AutoRefreshToggle from "./AutoRefreshToggle";
import { SILENT_MAX_DAYS } from "../../utils/deviceEmission";

const SECTION_TITLE_CLASS =
  "mb-1 px-2 text-xs font-medium uppercase tracking-wide text-gray-500";

interface SourceDropdownProps extends CustomTriggerProps {
  selectedSources: string[];
  selectedTimeStep?: string;
  onSourceChange: (sources: string[]) => void;
  onTimeStepChange?: (timeStep: string) => void;
  onToast?: (toast: Omit<Toast, "id">) => void;
  /** Actualisation auto : affiche le toggle en tête du menu (au-dessus des sources) */
  autoRefreshEnabled?: boolean;
  onToggleAutoRefresh?: (enabled: boolean) => void;
  loading?: boolean;
  isHistoricalModeActive?: boolean;
  /**
   * Contrôles gelés pendant la lecture historique.
   *
   * Distinct de `isHistoricalModeActive` : le gel n'a lieu que lorsque la
   * lecture est EN COURS, pas dès l'entrée en mode historique.
   *
   * Le rail pose un `inert` sur sa section, mais le contenu de ce menu est
   * portalisé vers `document.body` : l'inert n'y arrive pas. Un menu déjà
   * ouvert au démarrage de la lecture resterait donc pleinement actionnable.
   * D'où une fermeture, plutôt qu'une désactivation de chaque contrôle.
   */
  controlsLocked?: boolean;
  /** Id du trigger pour association avec un <label htmlFor> (accessibilité) */
  triggerId?: string;
  /**
   * Dépliant MobileAir, qui forme la section « Mesures en mobilité ».
   *
   * Injecté par l'appelant plutôt que construit ici, sur le motif du
   * `modelingSlot` de `BaseLayerControl` : ce composant vit dans `controls/` et
   * n'a aucune raison de connaître le contexte de la carte ni les hooks de
   * MobileAir. Le couplage resterait sinon inversé.
   *
   * Fonction de rendu et non nœud : le flyout se referme après un chargement,
   * et son état d'ouverture appartient à ce composant.
   */
  mobileAirSlot?: (api: SourceSlotApi) => React.ReactNode;
  /** Dépliant SignalAir, qui forme à lui seul le groupe « signalements » */
  signalAirSlot?: (api: SourceSlotApi) => React.ReactNode;
  /**
   * Mode « mesure en mobilité » : sources non-MobileAir grisées ;
   * un clic sort du mode et réactive la source.
   */
  isMobileAirMobilityMode?: boolean;
  onExitMobilityModeViaSource?: (sourceCode: string | string[]) => void;
  /** Microcapteurs muets depuis longtemps affichés sur la carte. */
  showSilentSensors?: boolean;
  /** Absent : le réglage n'est pas proposé (sans effet sur un créneau passé). */
  onShowSilentSensorsChange?: (shown: boolean) => void;
}

export interface SourceSlotApi {
  /** Referme le flyout — l'utilisateur veut voir la carte après un chargement */
  close: () => void;
}

const SourceDropdown: React.FC<SourceDropdownProps> = ({
  selectedSources,
  selectedTimeStep,
  onSourceChange,
  onTimeStepChange,
  onToast,
  autoRefreshEnabled = false,
  onToggleAutoRefresh,
  loading = false,
  isHistoricalModeActive = false,
  controlsLocked = false,
  triggerId,
  mobileAirSlot,
  signalAirSlot,
  isMobileAirMobilityMode = false,
  onExitMobilityModeViaSource,
  showSilentSensors = false,
  onShowSilentSensorsChange,
  renderTrigger,
  menuSide,
  menuAlign,
  menuSideOffset,
  menuClassName,
}) => {
  const { t } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);
  const fixedLabelId = useId();
  const mobileLabelId = useId();

  const slotApi = useMemo<SourceSlotApi>(
    () => ({ close: () => setIsOpen(false) }),
    []
  );

  useEffect(() => {
    if (controlsLocked) setIsOpen(false);
  }, [controlsLocked]);

  const handleSourceToggle = (sourceCode: string) => {
    if (isMobileAirMobilityMode && onExitMobilityModeViaSource) {
      onExitMobilityModeViaSource(sourceCode);
      return;
    }

    const isCurrentlySelected = selectedSources.includes(sourceCode);

    // Si on essaie d'activer une source
    if (!isCurrentlySelected) {
      // Vérifier la compatibilité si le pas de temps est fourni
      if (selectedTimeStep && onToast) {
        const isCompatible = isSourceCompatibleWithTimeStep(
          sourceCode,
          selectedTimeStep
        );

        if (!isCompatible) {
          // Afficher une notification toast
          const supportedStepCodes = getSupportedTimeStepsForSource(sourceCode);
          const supportedStepsLabel = supportedStepCodes
            .map((step) => t(`timeSteps.${step}`))
            .join(", ");
          const firstCompatibleStep = getFirstCompatibleTimeStep(sourceCode);
          const sourceName = getSourceDisplayName(sourceCode, t);

          onToast({
            title: t("toast.sourceUnavailable", { name: sourceName }),
            description: t("toast.sourceAvailableOnlyFor", {
              steps: supportedStepsLabel,
            }),
            variant: "warning",
            action:
              firstCompatibleStep && onTimeStepChange
                ? {
                    label: t("toast.changeTo", {
                      step: t(`timeSteps.${firstCompatibleStep}`),
                    }),
                    onClick: () => onTimeStepChange(firstCompatibleStep),
                  }
                : undefined,
          });

          // Ne pas activer la source si elle n'est pas compatible
          return;
        }
      }
    }

    // Comportement normal : activer/désactiver
    const newSources = isCurrentlySelected
      ? selectedSources.filter((s) => s !== sourceCode)
      : [...selectedSources, sourceCode];
    onSourceChange(newSources);
  };

  /**
   * Tout cocher / tout décocher un groupe (principal ou communautaire).
   *
   * Ce chemin **contourne** la garde de compatibilité pas de temps appliquée aux
   * cases individuelles : cocher un groupe peut donc sélectionner une source que
   * le pas de temps courant ne sait pas servir (ex. AtmoRef à 2 min). Limite
   * connue, identique pour les deux groupes.
   */
  const handleGroupToggle = (codes: string[]) => {
    if (isMobileAirMobilityMode && onExitMobilityModeViaSource) {
      onExitMobilityModeViaSource([...codes]);
      return;
    }

    if (codes.every((code) => selectedSources.includes(code))) {
      onSourceChange(selectedSources.filter((code) => !codes.includes(code)));
      return;
    }

    onSourceChange([
      ...selectedSources,
      ...codes.filter((code) => !selectedSources.includes(code)),
    ]);
  };

  /** Case parente à trois états, puis une ligne en retrait par source. */
  const renderSourceGroup = (
    testId: string,
    label: string,
    codes: string[]
  ) => (
    <>
      <SourceGroupCheckbox
        testId={testId}
        label={label}
        scope={codes}
        selectedSources={selectedSources}
        onToggle={() => handleGroupToggle(codes)}
        muted={isMobileAirMobilityMode}
        hint={t("controls.sourceGroupCount", {
          selected: codes.filter((code) => selectedSources.includes(code))
            .length,
          total: codes.length,
        })}
      />
      {codes.map((code) => (
        <SourceCheckboxRow
          key={code}
          code={code}
          label={getSourceDisplayName(code, t)}
          checked={selectedSources.includes(code)}
          onToggle={() => handleSourceToggle(code)}
          indented
          muted={isMobileAirMobilityMode}
        />
      ))}
    </>
  );

  const getDisplayText = () => {
    if (selectedSources.length === 0) {
      return t("controls.chooseSources");
    }
    if (selectedSources.length === 1) {
      return getSourceDisplayName(selectedSources[0], t);
    }
    return t("controls.sourcesSelected", { count: selectedSources.length });
  };

  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <PopoverTrigger asChild>
        {renderTrigger ? (
          renderTrigger({ displayText: getDisplayText() })
        ) : (
          <DropdownButton
            id={triggerId}
            data-tour="global-sources"
            className="min-w-[88px] max-w-[200px]"
          >
            <span className="block truncate pr-6">{getDisplayText()}</span>
          </DropdownButton>
        )}
      </PopoverTrigger>
      <PopoverContent
        side={menuSide}
        align={menuAlign ?? "start"}
        sideOffset={menuSideOffset}
        aria-label={t("controls.sources")}
        data-testid="sources-flyout"
        className={cn(
          "flex flex-col",
          // Hauteur bornée sur la place réellement disponible, et défilement
          // délégué à la région interne : la racine doit rester non défilante
          // pour qu'un futur en-tête collant tienne.
          "max-h-[min(72vh,var(--radix-popover-content-available-height))]",
          !renderTrigger && "w-[var(--radix-popover-trigger-width)]",
          menuClassName
        )}
      >
        {/* Actualisation auto — en tête mais visuellement discrète */}
        {typeof onToggleAutoRefresh === "function" && (
          <div className="shrink-0 border-b border-black/[0.06] px-3 pt-2 pb-1.5">
            <AutoRefreshToggle
              enabled={autoRefreshEnabled}
              onToggle={onToggleAutoRefresh}
              loading={loading}
              disabled={isHistoricalModeActive}
              compact
            />
          </div>
        )}

        <div className="min-h-0 flex-1 overflow-y-auto p-1.5">
          {isMobileAirMobilityMode && (
            <p
              data-testid="sources-mobility-hint"
              className="mb-2 rounded-md bg-blue-50 px-2 py-1.5 text-xs text-blue-800"
            >
              {t("controls.mobilityModeHint")}
            </p>
          )}
          {/* Mesures fixes : sources principales et capteurs communautaires */}
          <div
            role="group"
            aria-labelledby={fixedLabelId}
            data-testid="sources-section-fixed"
          >
            <div id={fixedLabelId} className={SECTION_TITLE_CLASS}>
              {t("controls.fixedMeasurements")}
            </div>

            <div role="group" aria-label={t("controls.mainSources")}>
              {renderSourceGroup(
                "sources-group-main-all",
                t("controls.mainSources"),
                MAIN_SOURCE_CODES
              )}
              {/* Réglage d'affichage et non source : hors du compte du groupe */}
              {onShowSilentSensorsChange &&
                !isMobileAirMobilityMode &&
                selectedSources.includes("atmoMicro") && (
                  <div className="pl-8">
                    <SourceCheckboxRow
                      code="silent-sensors"
                      testId="show-silent-sensors"
                      label={t("controls.showSilentSensors", {
                        days: SILENT_MAX_DAYS,
                      })}
                      checked={showSilentSensors}
                      onToggle={() =>
                        onShowSilentSensorsChange(!showSilentSensors)
                      }
                    />
                  </div>
                )}
            </div>

            <div role="group" aria-label={t("controls.sourceCommunautaire")}>
              {renderSourceGroup(
                "sources-group-communautaire-all",
                t("controls.sourceCommunautaire"),
                COMMUNAUTAIRE_SOURCE_CODES
              )}
            </div>
          </div>

          {mobileAirSlot && (
            <>
              <div
                role="separator"
                className="my-1.5 border-t border-black/[0.06]"
              />
              <div
                role="group"
                aria-labelledby={mobileLabelId}
                data-testid="sources-section-mobile"
              >
                <div id={mobileLabelId} className={SECTION_TITLE_CLASS}>
                  {t("controls.mobileMeasurements")}
                </div>
                {mobileAirSlot(slotApi)}
              </div>
            </>
          )}

          {signalAirSlot && (
            <>
              <div
                role="separator"
                className="my-1.5 border-t border-black/[0.06]"
              />
              <div
                role="group"
                aria-label={t("controls.sourceSignalements")}
                data-testid="sources-group-signalements"
              >
                <div className={SECTION_TITLE_CLASS}>
                  {t("controls.sourceSignalements")}
                </div>
                {signalAirSlot(slotApi)}
              </div>
            </>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
};

export default SourceDropdown;
