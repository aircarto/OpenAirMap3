/**
 * Fonctions utilitaires pour créer et configurer les éléments amCharts
 */

import * as am5 from "@amcharts/amcharts5";
import * as am5xy from "@amcharts/amcharts5/xy";
import i18n from "i18next";
import { pollutants } from "../../../constants/pollutants";
import { QUALITY_COLORS } from "../../../constants/qualityColors";
import { encodeUnit } from "./historicalChartUtils";
import { getLuminance } from "./historicalChartUtils";
import { SeriesConfig } from "./historicalChartConfig";

/**
 * Date de l'infobulle d'un point.
 *
 * En pas de temps journalier, la date seule : la moyenne du jour est datée de
 * minuit UTC, et l'heure affichée (01:00 l'hiver, 02:00 l'été à Paris) laissait
 * croire à une mesure ponctuelle.
 */
export const formatTooltipDate = (
  timestamp: number | string,
  locale: string,
  timeStep?: string
): string => {
  const date = new Date(timestamp);
  if (isNaN(date.getTime())) return "";
  return date.toLocaleString(locale, {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    ...(timeStep === "jour" ? {} : { hour: "2-digit", minute: "2-digit" }),
  });
};

/**
 * Points qu'aucun segment de la ligne ne relie à un voisin.
 *
 * Reprend la règle de tracé d'amCharts (`LineSeries`) : sans `connect`, la
 * ligne est coupée sur un point sans valeur et entre deux points plus éloignés
 * que `maxGapMs`. Un point coupé des deux côtés donne un segment de longueur
 * nulle, invisible, alors que l'infobulle le trouve. Avec `connect`, seul un
 * point unique dans toute la série est dans ce cas.
 */
export const findIsolatedPointIndices = (
  points: ReadonlyArray<{ x: number | null | undefined; y: number | null | undefined }>,
  connect: boolean,
  maxGapMs: number | null
): Set<number> => {
  const isValid = (i: number) => {
    const p = points[i];
    return p !== undefined && p.x != null && p.y != null && Number.isFinite(p.y);
  };
  const isolated = new Set<number>();

  if (connect) {
    const valid = points.map((_, i) => i).filter(isValid);
    if (valid.length === 1) isolated.add(valid[0]);
    return isolated;
  }

  const linked = (a: number, b: number) =>
    isValid(a) &&
    isValid(b) &&
    (maxGapMs === null || (points[b].x as number) - (points[a].x as number) <= maxGapMs);

  points.forEach((_, i) => {
    if (isValid(i) && !linked(i - 1, i) && !linked(i, i + 1)) {
      isolated.add(i);
    }
  });
  return isolated;
};

/** Points isolés par série, recalculés quand les données de la série changent. */
const isolatedPointsCache = new WeakMap<am5xy.LineSeries, Map<unknown, boolean>>();

const isIsolatedDataItem = (series: am5xy.LineSeries, dataItem: unknown): boolean => {
  let byItem = isolatedPointsCache.get(series);
  // Les data items sont recréés à chaque `data.setAll` : un item inconnu
  // signale de nouvelles données.
  if (!byItem || !byItem.has(dataItem)) {
    const items = series.dataItems;
    const xAxis = series.get("xAxis") as am5xy.DateAxis<am5xy.AxisRendererX> | undefined;
    const baseDuration =
      xAxis && typeof xAxis.baseDuration === "function" ? xAxis.baseDuration() : null;
    const maxGapMs =
      baseDuration !== null ? baseDuration * series.get("autoGapCount", 1.1) : null;
    const isolated = findIsolatedPointIndices(
      items.map((item) => ({
        x: item.get("valueX") as number | null | undefined,
        y: item.get("valueY") as number | null | undefined,
      })),
      series.get("connect", true),
      maxGapMs
    );
    byItem = new Map(items.map((item, i) => [item, isolated.has(i)]));
    isolatedPointsCache.set(series, byItem);
  }
  return byItem.get(dataItem) === true;
};

/**
 * Configure le tooltip pour une série
 */
export const createSeriesTooltip = (
  root: am5.Root,
  seriesConfig: SeriesConfig,
  timeStep?: string
): am5.Tooltip => {
  const seriesTooltip = am5.Tooltip.new(root, {
    getFillFromSprite: false,
    autoTextColor: false,
  });
  
  const backgroundColor = seriesConfig.color;
  const luminance = getLuminance(backgroundColor);
  const textColor = luminance > 128 ? "#000000" : "#ffffff";
  
  seriesTooltip.label.set("fill", am5.color(textColor));
  seriesTooltip.get("background")!.set("fill", am5.color(seriesConfig.color));
  seriesTooltip.get("background")!.set("fillOpacity", 0.9);
  seriesTooltip.get("background")!.set("stroke", am5.color(seriesConfig.color));
  seriesTooltip.get("background")!.set("strokeWidth", 1);
  
  seriesTooltip.label.adapters.add("text", (text, target) => {
    const dataItem = target.dataItem;
    if (!dataItem) return text || "";

    const data = (dataItem as any).dataContext as any;
    const value = data?.[seriesConfig.dataKey];
    
    // Formater la date (locale courante)
    const locale = i18n.language?.startsWith("fr") ? "fr-FR" : i18n.language?.startsWith("en") ? "en-GB" : i18n.language?.startsWith("es") ? "es-ES" : i18n.language?.startsWith("it") ? "it-IT" : i18n.language?.startsWith("de") ? "de-DE" : i18n.language?.startsWith("ar") ? "ar-SA" : "fr-FR";
    const dateStr = data?.timestamp
      ? formatTooltipDate(data.timestamp, locale, timeStep)
      : "";

    // Obtenir le nom du polluant (traduit)
    const isModeling = seriesConfig.dataKey.endsWith("_modeling");
    const isRaw = seriesConfig.dataKey.endsWith("_raw");
    const isCorrected = seriesConfig.dataKey.endsWith("_corrected");
    const pollutantKey = seriesConfig.dataKey.replace(/_corrected$|_raw$|_modeling$/, "");
    const pollutantName = i18n.exists(`pollutants.${pollutantKey}`) ? i18n.t(`pollutants.${pollutantKey}`) : (pollutants[pollutantKey]?.name || seriesConfig.name);

    // Obtenir l'unité
    let unit = data?.[`${pollutantKey}_unit`] || "";
    if (!unit && pollutants[pollutantKey]) {
      unit = pollutants[pollutantKey].unit;
    }
    const encodedUnit = encodeUnit(unit);

    // Construire le texte du tooltip
    let tooltipText = "";
    if (dateStr) {
      tooltipText += `${dateStr}\n`;
    }

    // Construire le label avec les indications appropriées (traduites)
    let label = pollutantName;
    if (isModeling) {
      label += " " + i18n.t("chart.modelingSuffix");
    } else if (isRaw) {
      label += " " + i18n.t("chart.rawSuffix");
    } else if (isCorrected) {
      label += " " + i18n.t("chart.correctedSuffix");
    }
    
    tooltipText += `${label}: ${typeof value === "number" ? value.toFixed(2) : value} ${encodedUnit}`;
    
    return tooltipText;
  });
  
  return seriesTooltip;
};

/**
 * Crée une série de ligne pour amCharts
 */
export const createLineSeries = (
  root: am5.Root,
  chart: am5xy.XYChart,
  xAxis: am5xy.DateAxis<am5xy.AxisRendererX>,
  yAxis: am5xy.ValueAxis<am5xy.AxisRendererY>,
  seriesConfig: SeriesConfig,
  amChartsData: any[],
  timeStep?: string
): am5xy.LineSeries => {
  const lineSeries = chart.series.push(
    am5xy.LineSeries.new(root, {
      name: seriesConfig.name,
      xAxis: xAxis,
      yAxis: yAxis,
      valueYField: seriesConfig.dataKey,
      valueXField: "timestamp",
      // Point sur sa date (défaut amCharts : milieu de l'intervalle de base,
      // une demi-heure plus tard en horaire). Les valeurs sont datées en fin
      // de créneau : la moyenne 10h–11h tombe sur la graduation 11:00.
      locationX: 0,
      stroke: am5.color(seriesConfig.color),
      visible: true,
    })
  );
  
  // S'assurer que la série est visible et que le stroke est bien configuré
  lineSeries.set("visible", true);
  lineSeries.strokes.template.set("stroke", am5.color(seriesConfig.color));
  lineSeries.strokes.template.set("strokeOpacity", 1);

  // Configurer l'épaisseur et le style de ligne
  lineSeries.strokes.template.set("strokeWidth", seriesConfig.strokeWidth);
  if (seriesConfig.strokeDasharray !== "0") {
    const dashArray = seriesConfig.strokeDasharray
      .split(" ")
      .map((d) => parseFloat(d))
      .filter((d) => !isNaN(d));
    if (dashArray.length > 0) {
      lineSeries.strokes.template.set("strokeDasharray", dashArray);
    }
  }

  // Configurer connectNulls pour gérer les gaps
  // Selon la doc amCharts 5 officielle:
  // - connect: false = ne pas connecter les points avec des valeurs null, dessine des segments séparés
  // - connect: true = connecter même les points null, dessine une ligne continue
  // 
  // APPROCHE CORRECTE selon la doc:
  // 1. Insérer des valeurs null dans les données pour les gaps (fait par fillGapsInData)
  // 2. Utiliser connect: false pour ne pas connecter les points null
  // 3. Les timestamps doivent être des nombres (millisecondes) - déjà fait
  // 
  // Utiliser connectNulls de la configuration si disponible, sinon calculer selon timeStep
  const shouldConnect = seriesConfig.connectNulls !== undefined 
    ? seriesConfig.connectNulls 
    : !(timeStep && ["quartHeure", "heure", "jour"].includes(timeStep));
  lineSeries.set("connect", shouldConnect);

  // Configurer le tooltip
  const seriesTooltip = createSeriesTooltip(root, seriesConfig, timeStep);
  lineSeries.set("tooltip", seriesTooltip);

  // Bullets pour l'interaction : invisibles, sauf sur un point isolé, que la
  // ligne seule ne dessinerait pas (voir findIsolatedPointIndices).
  // Ne créer des bullets que pour les points valides (pas undefined/null)
  lineSeries.bullets.push((root, series, dataItem) => {
    const data = dataItem.dataContext as any;
    const value = data?.[seriesConfig.dataKey];
    
    // Ne pas créer de bullet pour les points undefined/null
    if (value === undefined || value === null) {
      return undefined;
    }
    
    const isolated = isIsolatedDataItem(series as am5xy.LineSeries, dataItem);
    const circle = am5.Circle.new(root, {
      // Point isolé : à peine plus épais que la ligne (2 px), pour rester
      // discret à côté des segments.
      radius: isolated ? 2 : 3,
      fill: am5.color(seriesConfig.color),
      fillOpacity: isolated ? 1 : 0,
      strokeOpacity: 0,
    });
    
    return am5.Bullet.new(root, {
      locationX: 0,
      sprite: circle,
    });
  });

  // Ajouter les données
  lineSeries.data.setAll(amChartsData);
  
  // Vérifier que la série a bien des points valides
  const validPoints = amChartsData.filter(p => {
    const value = p[seriesConfig.dataKey];
    return value !== null && value !== undefined && !isNaN(value);
  }).length;
  
  if (validPoints === 0) {
    console.warn(`[amCharts] ATTENTION: La série "${seriesConfig.name}" n'a aucun point valide !`);
  }

  return lineSeries;
};

/**
 * Ajoute les zones de seuils aux axes Y
 */
export const addThresholdZones = (
  yAxisMap: Map<string, am5xy.ValueAxis<am5xy.AxisRendererY>>,
  thresholds: any
): void => {
  const levels = [
    { key: "bon", color: QUALITY_COLORS.bon },
    { key: "moyen", color: QUALITY_COLORS.moyen },
    { key: "degrade", color: QUALITY_COLORS.degrade },
    { key: "mauvais", color: QUALITY_COLORS.mauvais },
    { key: "tresMauvais", color: QUALITY_COLORS.tresMauvais },
    { key: "extrMauvais", color: QUALITY_COLORS.extrMauvais },
  ];

  yAxisMap.forEach((yAxis) => {
    levels.forEach((level) => {
      const threshold = thresholds[level.key as keyof typeof thresholds];
      if (threshold) {
        const range = yAxis.createAxisRange(yAxis.makeDataItem({
          value: threshold.min,
          endValue: threshold.max,
        }));

        range.get("axisFill")!.setAll({
          fill: am5.color(level.color),
          fillOpacity: 0.4,
          visible: true,
        });
      }
    });
  });
};

/**
 * Hauteur max de la légende (px) : ~3 lignes. Au-delà, scroll interne.
 * La légende vit dans le canvas à hauteur fixe : sans plafond, chaque série
 * ajoutée (mode comparaison) rognait la zone de tracé.
 */
const LEGEND_MAX_HEIGHT = 64;
/** Largeur max d'un libellé de légende avant troncature (nom complet en infobulle). */
const LEGEND_LABEL_MAX_WIDTH = { mobile: 120, desktop: 170 };

/**
 * Configure la légende du graphique.
 * Grille multi-colonnes et hauteur plafonnée en permanence : le nombre de
 * séries change après la création (ajout de stations en comparaison), donc
 * la décision ne peut pas être prise une fois pour toutes ici. amCharts
 * masque la barre de défilement tant que le contenu tient.
 */
export const setupLegend = (
  root: am5.Root,
  chart: am5xy.XYChart,
  seriesConfigs: SeriesConfig[],
  isMobile: boolean
): am5.Legend => {
  const legendOptions: am5.ILegendSettings = {
    centerX: am5.p50,
    x: am5.p50,
    marginTop: isMobile ? 2 : 8,
    marginBottom: 0,
    marginLeft: isMobile ? 0 : 8,
    marginRight: isMobile ? 0 : 8,
    layout: am5.GridLayout.new(root, {
      maxColumns: 3,
      fixedWidthGrid: true,
    }),
    maxHeight: LEGEND_MAX_HEIGHT,
    verticalScrollbar: am5.Scrollbar.new(root, {
      orientation: "vertical",
    }),
  };

  const legend = chart.children.push(am5.Legend.new(root, legendOptions));

  // Personnaliser les items de la légende
  legend.labels.template.setAll({
    fontSize: isMobile ? 9 : 12,
    maxWidth: isMobile
      ? LEGEND_LABEL_MAX_WIDTH.mobile
      : LEGEND_LABEL_MAX_WIDTH.desktop,
    oversizedBehavior: "truncate",
  });

  legend.markers.template.setAll({
    width: isMobile ? 10 : 12,
    height: isMobile ? 10 : 12,
  });

  // Créer des marqueurs personnalisés avec styles (plein/discontinu)
  legend.markers.template.adapters.add("strokeDasharray" as any, (strokeDasharray: any, target: any) => {
    const dataItem = target.dataItem;
    if (dataItem) {
      const series = dataItem.dataContext as am5xy.LineSeries;
      if (series) {
        const seriesName = series.get("name");
        const seriesConfig = seriesConfigs.find((s) => s.name === seriesName);
        if (seriesConfig) {
          return seriesConfig.strokeDasharray !== "0" ? [3, 3] : undefined;
        }
      }
    }
    return strokeDasharray;
  });

  // Adapter pour la couleur des marqueurs de la légende
  legend.markers.template.adapters.add("stroke" as any, (stroke: any, target: any) => {
    const dataItem = target.dataItem;
    if (dataItem) {
      const series = dataItem.dataContext as am5xy.LineSeries;
      if (series) {
        const seriesStroke = series.get("stroke");
        if (seriesStroke) {
          return seriesStroke;
        }
      }
    }
    return stroke;
  });

  legend.markers.template.adapters.add("fill" as any, (fill: any, target: any) => {
    const dataItem = target.dataItem;
    if (dataItem) {
      const series = dataItem.dataContext as am5xy.LineSeries;
      if (series) {
        const seriesStroke = series.get("stroke");
        if (seriesStroke) {
          return seriesStroke;
        }
      }
    }
    return fill;
  });

  legend.data.setAll(chart.series.values);

  // Gérer le clic sur la légende pour masquer/afficher les séries
  legend.itemContainers.template.events.on("tap" as keyof am5.IContainerEvents, (ev) => {
    const dataItem = ev.target.dataItem;
    if (dataItem) {
      const series = dataItem.dataContext as am5xy.LineSeries;
      if (series) {
        if (series.isHidden()) {
          series.show();
        } else {
          series.hide();
        }
      }
    }
  });

  return legend;
};

/**
 * Légende en mode export : 2 colonnes dès qu'il y a plus de 2 éléments.
 *
 * On ne s'appuie pas sur la détection automatique de GridLayout (qui retombe à
 * 1 colonne au moindre pixel de trop) : la légende prend toute la largeur et
 * chaque item une demi-largeur fixe, ce qui donne toujours 2 colonnes. Les
 * libellés passent à la ligne dans leur cellule au lieu d'être tronqués.
 */
const LEGEND_EXPORT_COLUMNS = 2;
/** Largeur d'un item en % de la légende (un peu moins de 50 % contre les arrondis). */
const LEGEND_EXPORT_ITEM_WIDTH_PERCENT = 49.5;
/** Valeur de repli pour la place prise par un item hors libellé (marqueur, marges). */
const LEGEND_EXPORT_ITEM_CHROME_FALLBACK_PX = 40;
/** Marge de sécurité entre la fin d'un libellé et la colonne suivante. */
const LEGEND_EXPORT_SAFETY_PX = 12;

/**
 * Largeur maximale d'un libellé pour qu'il tienne dans sa cellule : largeur de
 * la cellule moins la place réelle d'un item hors libellé (marqueur, marges),
 * mesurée sur le premier item.
 */
function computeExportLabelMaxWidth(legend: am5.Legend): number {
  const availableWidth =
    legend.maxWidth() -
    legend.get("paddingLeft", 0) -
    legend.get("paddingRight", 0);
  const cellWidth = (availableWidth * LEGEND_EXPORT_ITEM_WIDTH_PERCENT) / 100;

  let chrome = LEGEND_EXPORT_ITEM_CHROME_FALLBACK_PX;
  const item = legend.itemContainers.getIndex(0);
  const label = legend.labels.getIndex(0);
  if (item && label && item.width() > 0) {
    chrome = Math.max(0, item.width() - label.width());
  }

  return Math.max(60, Math.floor(cellWidth - chrome - LEGEND_EXPORT_SAFETY_PX));
}

export interface LegendExportState {
  verticalScrollbar: am5.Scrollbar | undefined;
  height: number | am5.Percent | undefined;
  maxHeight: number | undefined;
  width: number | am5.Percent | undefined;
  layout: am5.Layout | undefined;
  itemWidth: number | am5.Percent | undefined;
  labelMaxWidth: number | undefined;
  labelOversizedBehavior: am5.ILabelSettings["oversizedBehavior"] | undefined;
}

function toUndefined<T>(v: T | null | undefined): T | undefined {
  return v === null ? undefined : v;
}

/**
 * Trouve la légende du graphique (dernier enfant de type Legend du chart).
 */
function findChartLegend(root: am5.Root): am5.Legend | null {
  const container = root.container;
  const children = container.children;
  if (!children || !children.values || children.values.length === 0) return null;
  const chart = children.values[0];
  if (!chart || !("children" in chart)) return null;
  const chartChildren = (chart as am5.Container).children;
  if (!chartChildren || !chartChildren.values) return null;
  for (let i = chartChildren.values.length - 1; i >= 0; i--) {
    const child = chartChildren.values[i];
    if (child && child instanceof am5.Legend) return child as am5.Legend;
  }
  return null;
}

/**
 * Prépare la légende pour l'export image : retire le scroll, fixe une grille multi-colonnes
 * pour que toute la légende soit visible sans écraser le graphique.
 * @returns État sauvegardé à passer à restoreLegendAfterExport
 */
export function prepareLegendForExport(root: am5.Root): LegendExportState | null {
  const legend = findChartLegend(root);
  if (!legend) return null;
  const scrollbar = legend.get("verticalScrollbar");
  if (scrollbar === undefined) return null;

  const saved: LegendExportState = {
    verticalScrollbar: legend.get("verticalScrollbar"),
    height: toUndefined(legend.get("height")),
    maxHeight: toUndefined(legend.get("maxHeight")),
    width: toUndefined(legend.get("width")),
    layout: toUndefined(legend.get("layout")),
    itemWidth: toUndefined(legend.itemContainers.template.get("width")),
    labelMaxWidth: toUndefined(legend.labels.template.get("maxWidth")),
    labelOversizedBehavior: toUndefined(
      legend.labels.template.get("oversizedBehavior")
    ),
  };

  // Légende pleine : ni scroll, ni hauteur max (sinon les dernières lignes sont
  // coupées), ni troncature des libellés.
  legend.set("verticalScrollbar", undefined);
  legend.set("height", undefined);
  legend.set("maxHeight", undefined);
  // Mesure faite avant de changer les largeurs (le premier item est encore dans
  // son état d'affichage écran).
  const labelMaxWidth = computeExportLabelMaxWidth(legend);
  legend.set("width", am5.p100);
  legend.set(
    "layout",
    am5.GridLayout.new(root, {
      maxColumns: LEGEND_EXPORT_COLUMNS,
      fixedWidthGrid: true,
    })
  );
  legend.itemContainers.template.set(
    "width",
    am5.percent(LEGEND_EXPORT_ITEM_WIDTH_PERCENT)
  );
  legend.labels.template.setAll({
    maxWidth: labelMaxWidth,
    oversizedBehavior: "wrap",
  });

  return saved;
}

/**
 * Restaure la légende après l'export image (remet scroll et hauteur limitée).
 */
export function restoreLegendAfterExport(
  root: am5.Root,
  saved: LegendExportState | null
): void {
  if (!saved) return;
  const legend = findChartLegend(root);
  if (!legend) return;

  legend.set("verticalScrollbar", saved.verticalScrollbar);
  legend.set("height", saved.height);
  legend.set("maxHeight", saved.maxHeight);
  legend.set("width", saved.width);
  legend.set("layout", saved.layout);
  legend.itemContainers.template.set("width", saved.itemWidth);
  legend.labels.template.setAll({
    maxWidth: saved.labelMaxWidth,
    oversizedBehavior: saved.labelOversizedBehavior,
  });
}

const PLAYBACK_MARKER_SERIES_ID = "__playback_marker__";

export const getPlaybackMarkerSeriesId = (): string => PLAYBACK_MARKER_SERIES_ID;

const isValidChartValue = (value: unknown): boolean =>
  value !== null && value !== undefined && !Number.isNaN(value as number);

/**
 * Détermine la clé de la série principale pour le marqueur de lecture.
 *
 * En comparaison, les séries portent l'identifiant des stations et non le
 * polluant : le marqueur se pose sur la première série tracée qui a des
 * données (`seriesDataKeys`, dans l'ordre des stations).
 */
export const getPrimaryPlaybackDataKey = (
  source: string,
  selectedPollutants: string[],
  showRawData: boolean,
  chartData: any[],
  seriesDataKeys: string[] = []
): string | null => {
  if (!selectedPollutants.length || !chartData.length) {
    return null;
  }

  const pollutant = selectedPollutants[0];
  const normalizedSource = source?.toLowerCase() ?? "";

  if (normalizedSource === "comparison") {
    return (
      seriesDataKeys.find((key) =>
        chartData.some((point) => isValidChartValue(point[key]))
      ) ?? null
    );
  }

  if (normalizedSource === "atmomicro") {
    const correctedKey = `${pollutant}_corrected`;
    const hasCorrected = chartData.some((point) =>
      isValidChartValue(point[correctedKey])
    );
    if (hasCorrected && !showRawData) {
      return correctedKey;
    }

    const rawKey = `${pollutant}_raw`;
    const hasRaw = chartData.some((point) => isValidChartValue(point[rawKey]));
    if (hasRaw) {
      return rawKey;
    }
  }

  return pollutant;
};

/**
 * Trouve le point de mesure valide le plus proche du timestamp de lecture.
 */
export const findNearestPlaybackPoint = (
  chartData: any[],
  playbackTimestamp: number,
  dataKey: string
): { timestamp: number; value: number } | null => {
  if (!chartData.length || Number.isNaN(playbackTimestamp)) {
    return null;
  }

  let nearest: { timestamp: number; value: number } | null = null;
  let minDistance = Infinity;

  chartData.forEach((point) => {
    const value = point[dataKey];
    if (!isValidChartValue(value)) {
      return;
    }

    const timestamp =
      typeof point.timestamp === "number"
        ? point.timestamp
        : new Date(point.timestamp).getTime();

    if (Number.isNaN(timestamp)) {
      return;
    }

    const distance = Math.abs(timestamp - playbackTimestamp);
    if (distance < minDistance) {
      minDistance = distance;
      nearest = { timestamp, value: value as number };
    }
  });

  return nearest;
};

const SLIM_Y_RAIL_PX = 5;
const SLIM_Y_GRIP_PX = 9;

/**
 * Scrollbar Y fine et discrète : rail de 5px, grips circulaires miniatures.
 * Remplace la scrollbar amCharts par défaut (trop large en side panel).
 */
export const createSlimYScrollbar = (
  root: am5.Root,
  margins: { top: number; bottom: number }
): am5.Scrollbar => {
  const scrollbar = am5.Scrollbar.new(root, {
    orientation: 'vertical',
    width: SLIM_Y_RAIL_PX,
    minWidth: SLIM_Y_RAIL_PX,
    maxWidth: SLIM_Y_RAIL_PX,
    marginTop: margins.top,
    marginBottom: margins.bottom,
  });

  // Typé Graphics, mais amCharts crée un RoundedRectangle (Scrollbar.js) :
  // l'instanceof restreint le type pour les coins arrondis.
  const track = scrollbar.get('background');
  if (track instanceof am5.RoundedRectangle) {
    track.setAll({
      fill: am5.color(0x94a3b8),
      fillOpacity: 0.18,
      strokeOpacity: 0,
      cornerRadiusTL: 999,
      cornerRadiusTR: 999,
      cornerRadiusBL: 999,
      cornerRadiusBR: 999,
    });
  }

  scrollbar.thumb.setAll({
    width: SLIM_Y_RAIL_PX,
    fill: am5.color(0x64748b),
    fillOpacity: 0.55,
    strokeOpacity: 0,
    cornerRadiusTL: 999,
    cornerRadiusTR: 999,
    cornerRadiusBL: 999,
    cornerRadiusBR: 999,
  });

  scrollbar.thumb.states.create('hover', {
    fill: am5.color(0x475569),
    fillOpacity: 0.75,
  });

  scrollbar.thumb.states.create('down', {
    fill: am5.color(0x334155),
    fillOpacity: 0.9,
  });

  [scrollbar.startGrip, scrollbar.endGrip].forEach((grip) => {
    grip.setAll({
      width: SLIM_Y_GRIP_PX,
      height: SLIM_Y_GRIP_PX,
      scale: 1,
    });

    const bg = grip.get('background');
    if (bg instanceof am5.RoundedRectangle) {
      bg.setAll({
        fill: am5.color(0x475569),
        fillOpacity: 0.85,
        stroke: am5.color(0xffffff),
        strokeWidth: 1.5,
        strokeOpacity: 0.9,
        cornerRadiusTL: 999,
        cornerRadiusTR: 999,
        cornerRadiusBL: 999,
        cornerRadiusBR: 999,
      });
    }

    const icon = grip.get('icon');
    if (icon) {
      icon.set('forceHidden', true);
    }
  });

  return scrollbar;
};

