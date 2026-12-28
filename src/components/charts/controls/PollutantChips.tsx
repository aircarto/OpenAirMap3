import React, { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "../../../lib/utils";
import { ToggleGroup, ToggleGroupItem } from "../../ui/button-group";
import { getPollutantColor } from "../utils/historicalChartUtils";

interface PollutantChipsBaseProps {
  /** Polluants mesurés par la source, dans l'ordre d'affichage. */
  pollutantCodes: string[];
  /** Titre du groupe, visible et annoncé. */
  label: string;
  disabled?: boolean;
  className?: string;
}

interface MultiplePollutantChipsProps extends PollutantChipsBaseProps {
  mode: "multiple";
  selected: string[];
  onToggle: (pollutantCode: string) => void;
}

interface SinglePollutantChipsProps extends PollutantChipsBaseProps {
  mode: "single";
  selected: string;
  onSelect: (pollutantCode: string) => void;
}

export type PollutantChipsProps =
  | MultiplePollutantChipsProps
  | SinglePollutantChipsProps;

const chipClass = cn(
  "inline-flex h-8 min-w-0 items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium",
  "transition-colors motion-reduce:transition-none",
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4271B3] focus-visible:ring-offset-1",
  "disabled:cursor-not-allowed disabled:opacity-50"
);

const selectedChipClass =
  "border-[rgb(16_32_56_/_0.14)] bg-white text-[color:var(--fg)] shadow-sm";
const idleChipClass =
  "border-transparent bg-[rgb(16_32_56_/_0.04)] text-[color:var(--fg-muted)] hover:bg-[rgb(16_32_56_/_0.08)] hover:text-[color:var(--fg)]";

const Dot: React.FC<{ color?: string; filled: boolean }> = ({
  color,
  filled,
}) => (
  <span
    aria-hidden="true"
    className="h-2.5 w-2.5 shrink-0 rounded-full border-2"
    style={{
      borderColor: color ?? "currentColor",
      backgroundColor: filled ? color ?? "currentColor" : "transparent",
    }}
  />
);

/**
 * Choix des polluants du graphique, en puces.
 *
 * - `multiple` (station, microcapteur, NebuleAir) : cases à cocher. La
 *   pastille prend la couleur de la courbe, si bien que les puces servent aussi
 *   de légende. Le dernier polluant affiché ne peut pas être retiré : la
 *   tentative est expliquée sous les puces, au lieu d'un bouton grisé muet.
 * - `single` (comparaison) : boutons radio, navigables aux flèches. Les
 *   courbes y sont colorées par station : pas de pastille de couleur.
 *
 * Seuls les polluants mesurés sont proposés.
 */
const PollutantChips: React.FC<PollutantChipsProps> = (props) => {
  const { pollutantCodes, label, disabled = false, className } = props;
  const { t } = useTranslation();
  // Nombre de tentatives de retirer le dernier polluant (0 : message masqué).
  // Le message est réinséré à chaque tentative : un lecteur d'écran n'annonce
  // qu'un changement de contenu, et un message laissé affiché n'était plus lu
  // dès la deuxième tentative.
  const [atLeastOneAttempts, setAtLeastOneAttempts] = useState(0);
  const showAtLeastOneHint = atLeastOneAttempts > 0;
  const hintId = useId();

  const pollutantLabel = (code: string) =>
    t(`pollutants.${code}`, { defaultValue: code });

  if (pollutantCodes.length === 0) return null;

  return (
    <div
      className={cn("min-w-0", className)}
      data-testid="pollutant-chips"
    >
      <div className="mb-1 text-[11px] font-medium uppercase tracking-wide text-[color:var(--fg-muted)]">
        {label}
      </div>

      {props.mode === "single" ? (
        <ToggleGroup
          type="single"
          value={props.selected}
          onValueChange={(value) => {
            if (!value || disabled) return;
            props.onSelect(value);
          }}
          // Radix pose role="group" : des éléments radio appartiennent à un
          // radiogroup.
          role="radiogroup"
          aria-label={label}
          disabled={disabled}
          className="flex flex-wrap justify-start gap-1.5 border-0 bg-transparent p-0 shadow-none"
        >
          {pollutantCodes.map((code) => (
            <ToggleGroupItem
              key={code}
              value={code}
              data-pollutant={code}
              className={cn(
                chipClass,
                "flex-none after:hidden",
                "data-[state=on]:bg-white data-[state=on]:text-[color:var(--fg)] data-[state=on]:shadow-sm",
                "data-[state=on]:border-[rgb(16_32_56_/_0.14)]",
                "data-[state=off]:border-transparent data-[state=off]:bg-[rgb(16_32_56_/_0.04)] data-[state=off]:text-[color:var(--fg-muted)]"
              )}
            >
              <Dot filled={props.selected === code} />
              {pollutantLabel(code)}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      ) : (
        <div
          role="group"
          aria-label={label}
          className="flex flex-wrap gap-1.5"
        >
          {pollutantCodes.map((code) => {
            const isSelected = props.selected.includes(code);
            const color = getPollutantColor(
              code,
              Math.max(0, props.selected.indexOf(code))
            );
            return (
              <button
                key={code}
                type="button"
                role="checkbox"
                aria-checked={isSelected}
                // Tant qu'il est affiché, le message décrit la puce : il est
                // relu quand le focus y revient.
                aria-describedby={
                  showAtLeastOneHint && isSelected ? hintId : undefined
                }
                data-pollutant={code}
                disabled={disabled}
                onClick={() => {
                  if (isSelected && props.selected.length === 1) {
                    setAtLeastOneAttempts((attempts) => attempts + 1);
                    return;
                  }
                  setAtLeastOneAttempts(0);
                  props.onToggle(code);
                }}
                className={cn(
                  chipClass,
                  isSelected ? selectedChipClass : idleChipClass
                )}
              >
                <Dot color={color} filled={isSelected} />
                {pollutantLabel(code)}
              </button>
            );
          })}
        </div>
      )}

      {/* Zone d'annonce toujours présente : seul son contenu change. Pas de
          role="status" : le statut du panneau reste le voile de chargement. */}
      <div
        aria-live="polite"
        aria-atomic="true"
        data-testid="pollutant-chips-live"
      >
        {props.mode === "multiple" && showAtLeastOneHint ? (
          <p
            // Nouvelle clé à chaque tentative : le paragraphe est remplacé,
            // donc annoncé de nouveau.
            key={atLeastOneAttempts}
            id={hintId}
            className="mt-1 text-[11px] text-[color:var(--fg-muted)] sm:text-xs"
            data-testid="pollutant-chips-hint"
          >
            {t("chart.pollutants.atLeastOne")}
          </p>
        ) : null}
      </div>
    </div>
  );
};

export default PollutantChips;
