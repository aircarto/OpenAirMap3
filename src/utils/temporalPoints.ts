/**
 * Retire les points temporels en double (même instant), en gardant le premier.
 * Les requêtes découpées en tranches contiguës peuvent renvoyer le point de
 * jonction dans les deux tranches si l'API inclut ses deux bornes.
 */
export const dedupeTemporalPoints = <T extends { timestamp: string }>(
  points: T[]
): T[] => {
  const seen = new Set<number | string>();
  return points.filter((point) => {
    const instant = new Date(point.timestamp).getTime();
    const key = Number.isNaN(instant) ? point.timestamp : instant;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
};
