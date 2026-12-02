import React, { useMemo } from "react";
import { Marker, Tooltip } from "react-leaflet";
import { useTranslation } from "react-i18next";
import type { DeviceLocationStay } from "../../types";
import { createPastLocationIcon } from "./utils/mapIconUtils";
import {
  formatLocationIntervals,
  resolveDateLocale,
} from "../../utils/deviceLocationFormat";

interface PastLocationMarkerProps {
  stay: DeviceLocationStay;
  /** Retire le repère (clic ou Entrée sur le marqueur). */
  onDismiss: () => void;
}

/**
 * Repère temporaire posé par « Voir sur la carte » sur un ancien site
 * d'un microcapteur AtmoMicro. Le site actuel a déjà son vrai marqueur.
 */
const PastLocationMarker: React.FC<PastLocationMarkerProps> = ({
  stay,
  onDismiss,
}) => {
  const { t, i18n } = useTranslation();
  const icon = useMemo(() => createPastLocationIcon(), []);
  const label = t("panels.deviceLocations.pastLocationMarker", {
    label: stay.label,
  });
  const dates = formatLocationIntervals(
    stay.intervals,
    resolveDateLocale(i18n.language),
  );

  return (
    <Marker
      position={[stay.lat, stay.lon]}
      icon={icon}
      zIndexOffset={2000}
      title={`${label} — ${dates}`}
      alt={label}
      eventHandlers={{ click: onDismiss }}
    >
      <Tooltip
        permanent
        direction="right"
        offset={[6, 0]}
        opacity={0.95}
        className="custom-leaflet-tooltip past-location-tooltip"
      >
        <div className="past-location-tooltip__title">{label}</div>
        {dates ? (
          <div className="past-location-tooltip__dates">{dates}</div>
        ) : null}
      </Tooltip>
    </Marker>
  );
};

export default PastLocationMarker;
