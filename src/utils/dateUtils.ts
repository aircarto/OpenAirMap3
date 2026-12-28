/**
 * Utilitaires pour la gestion des dates UTC/Locale
 *
 * Règle principale :
 * - Les APIs consomment et retournent des dates en UTC
 * - L'utilisateur voit toujours les dates/heures en locale
 */

/** Fonction de traduction optionnelle pour formatTooltipDate (clé + options pour le pluriel) */
export type TooltipDateTranslateFn = (
  key: string,
  options?: Record<string, number | string>
) => string;

/**
 * Formate une date pour l'affichage dans un tooltip
 * Affiche la date et l'heure en locale avec format relatif si récent
 *
 * @param timestamp - Timestamp en format ISO string
 * @param t - Fonction de traduction (si fournie, les libellés relatifs sont traduits)
 * @param locale - Code de langue pour la date absolue (ex: "fr-FR", "en-US")
 * @returns Date formatée avec indication relative si récent
 */
export const formatTooltipDate = (
  timestamp: string,
  t?: TooltipDateTranslateFn,
  locale?: string
): string => {
  try {
    const date = new Date(timestamp);
    if (Number.isNaN(date.getTime())) {
      return t ? t("tooltip.date.unknown") : "Date inconnue";
    }
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMinutes = Math.floor(diffMs / (1000 * 60));
    const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
    const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
    const lang = locale || "fr";

    if (t) {
      if (diffMinutes < 1) return t("tooltip.date.instant");
      if (diffHours < 1)
        return t("tooltip.date.minutesAgo", { count: diffMinutes });
      if (diffDays < 1)
        return t("tooltip.date.hoursAgo", { count: diffHours });
      if (diffDays < 7) return t("tooltip.date.daysAgo", { count: diffDays });
      return date.toLocaleString(lang, {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
    }

    // Comportement par défaut (français) sans i18n
    if (diffMinutes < 1) return "À l'instant";
    if (diffHours < 1) {
      return `Il y a ${diffMinutes} minute${diffMinutes > 1 ? "s" : ""}`;
    }
    if (diffDays < 1) {
      return `Il y a ${diffHours} heure${diffHours > 1 ? "s" : ""}`;
    }
    if (diffDays < 7) {
      return `Il y a ${diffDays} jour${diffDays > 1 ? "s" : ""}`;
    }
    return date.toLocaleString("fr-FR", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch (error) {
    console.error("Erreur lors du formatage de la date:", error);
    return t ? t("tooltip.date.unknown") : "Date inconnue";
  }
};

/**
 * Date locale au format YYYY-MM-DD, celui des `<input type="date">`.
 * `toISOString().split("T")[0]` donne la date UTC : entre minuit et 1 h ou 2 h
 * à Paris, elle vaut encore la veille.
 */
export const toLocalDateInput = (date: Date): string => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};
