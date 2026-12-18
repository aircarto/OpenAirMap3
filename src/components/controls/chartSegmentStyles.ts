import { cn } from '../../lib/utils';

/**
 * Déclencheur des menus au-dessus du graphique (Période, Valeurs, Options) :
 * petite étiquette au-dessus de la valeur choisie, 44 px de haut (cible
 * tactile confortable), sur une seule ligne même sur téléphone.
 */
export const chartQueryTriggerClass = cn(
  'relative flex h-11 min-w-0 flex-col items-start justify-center gap-px rounded-[var(--r-sm)] border border-[rgb(16_32_56_/_0.12)] bg-white pe-7 ps-2.5 text-start',
  'transition-colors motion-reduce:transition-none hover:bg-[rgb(16_32_56_/_0.03)]',
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4271B3]',
  'data-[state=open]:border-[#4271B3]',
  'disabled:cursor-not-allowed disabled:opacity-50'
);

export const chartQueryTriggerLabelClass =
  'text-[10px] font-medium uppercase leading-none tracking-wide text-[color:var(--fg-muted)]';

export const chartQueryTriggerValueClass =
  'max-w-full truncate text-[13px] font-semibold leading-tight text-[color:var(--fg)]';
