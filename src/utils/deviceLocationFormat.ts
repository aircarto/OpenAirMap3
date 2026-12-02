import type { DeviceLocationInterval } from "../types";

/** Locale `Intl` à partir de la langue i18next (fr-FR par défaut). */
export const resolveDateLocale = (language: string | undefined): string => {
  if (language?.startsWith("fr")) return "fr-FR";
  if (language?.startsWith("en")) return "en-GB";
  return language || "fr-FR";
};

/** « 03 mars 2025 – 12 juin 2025 », ou une seule date si début et fin coïncident. */
export const formatLocationInterval = (
  start: string,
  end: string,
  locale: string,
): string => {
  const opts: Intl.DateTimeFormatOptions = {
    day: "2-digit",
    month: "short",
    year: "numeric",
  };
  const startLabel = new Date(start).toLocaleDateString(locale, opts);
  const endLabel = new Date(end).toLocaleDateString(locale, opts);
  if (startLabel === endLabel) {
    return startLabel;
  }
  return `${startLabel} – ${endLabel}`;
};

/** Intervalles d'un site joints par « · ». */
export const formatLocationIntervals = (
  intervals: DeviceLocationInterval[],
  locale: string,
): string =>
  intervals
    .map((interval) =>
      formatLocationInterval(interval.start, interval.end, locale),
    )
    .join(" · ");
