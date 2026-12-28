import React from "react";
import { useTranslation } from "react-i18next";
import { pollutants } from "../../constants/pollutants";
import { getQualityThresholdLegendItems } from "../../utils/qualityLegend";

interface LegendProps {
  selectedPollutant: string;
  isSidePanelOpen?: boolean;
  panelSize?: "normal" | "fullscreen" | "hidden";
  isComparisonPanelVisible?: boolean;
}

const Legend: React.FC<LegendProps> = ({
  selectedPollutant,
  isSidePanelOpen = false,
  panelSize = "normal",
  isComparisonPanelVisible = false,
}) => {
  const { t, i18n } = useTranslation();
  const isRtl = i18n.language === "ar";

  const pollutant = pollutants[selectedPollutant];
  const thresholds = pollutant?.thresholds;

  if (!thresholds) {
    return null;
  }

  const legendItems = getQualityThresholdLegendItems(thresholds, t, {
    includeNoData: true,
  });

  // Position fixe de la légende pour éviter les décalages
  const getLegendPosition = () => {
    // Mobile : à droite, au-dessus de l'encart d'attribution.
    // Desktop : réellement centrée sur la colonne carte. Le rail n'occupe que le
    // haut du bord gauche, il n'y a donc rien à compenser en bas — ce que faisait
    // approximativement le `ml-[-20px]` d'origine. La largeur réservée l'empêche
    // de passer sous la bande instrument à gauche et la colonne de stats à droite.
    // `w` et non `max-w` : un absolu ancré à `left: 50%` se replie sur la moitié
    // de la carte, d'où une légende sur deux lignes même avec de la place.
    return "absolute right-2 bottom-[calc(var(--rail-bottom-inset,0px)+var(--timebar-inset,0px)+0.75rem)] md:bottom-[calc(var(--rail-bottom-inset,0px)+var(--timebar-inset,0px)+0.75rem)] lg:right-auto lg:left-1/2 lg:-translate-x-1/2 lg:w-[calc(100%-26rem)]";
  };

  const visibilityClass =
    isComparisonPanelVisible && panelSize !== "hidden"
      ? "hidden"
      : isSidePanelOpen && panelSize !== "hidden"
      ? "hidden md:block"
      : "block";

  return (
    <div
      data-testid="map-legend"
      data-pollutant={selectedPollutant}
      className={`map-legend pointer-events-none ${getLegendPosition()} z-map-info transition-all duration-300 ease-in-out max-w-[95vw] md:max-w-none ${visibilityClass}`}
    >
      {/* Le conteneur peut être plus large que l'encart visible : lui seul capte
          le pointeur et porte l'ancre du tutoriel. */}
      <div
        className="glass-3 pointer-events-auto rounded-[var(--r-md)] px-2 py-1.5 lg:mx-auto lg:w-fit lg:px-3 lg:py-2"
        data-tour="global-legend"
      >
        {/* Grille des seuils - verticale sur mobile et petits écrans, horizontale sur grands écrans */}
        <div className="flex flex-col gap-1 lg:flex-row lg:flex-wrap lg:gap-2 lg:justify-center">
          {legendItems.map((item) => (
            <div
              key={item.key}
              className="flex items-center space-x-1 lg:space-x-1.5 group relative"
              title={
                item.range
                  ? `${item.label}: ${item.range} ${pollutant.unit}`
                  : item.label
              }
            >
              {/* Indicateur de couleur - à gauche du texte en RTL */}
              <div
                className="w-2.5 h-2.5 lg:w-3 lg:h-3 rounded-sm border border-gray-300/50 flex-shrink-0"
                style={{ backgroundColor: item.color }}
              />

              {/* Texte - RTL uniquement sur le texte */}
              <span className="text-[10px] lg:text-xs font-medium whitespace-nowrap text-[color:var(--fg)]" dir={isRtl ? "rtl" : "ltr"}>
                <span className="map-legend-short">{item.shortLabel}</span>
                <span className="map-legend-full">{item.label}</span>
              </span>

              {/* Tooltip au hover - grands écrans uniquement */}
              {item.range && (
                <div className="hidden lg:block absolute bottom-full left-1/2 transform -translate-x-1/2 mb-1 px-2 py-1 bg-gray-800 text-white text-xs rounded opacity-0 group-hover:opacity-100 transition-opacity duration-200 pointer-events-none whitespace-nowrap z-map-tooltip">
                  {item.range} {pollutant.unit}
                  <div className="absolute top-full left-1/2 transform -translate-x-1/2 w-0 h-0 border-l-4 border-r-4 border-t-4 border-transparent border-t-gray-800"></div>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export default Legend;
