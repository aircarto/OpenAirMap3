import "leaflet";
import "@maplibre/maplibre-gl-leaflet";

// Le d.ts de @maplibre/maplibre-gl-leaflet déclare `class MaplibreGL extends L.Layer`,
// mais l'héritage n'est pas résolu par TypeScript (once, addTo… absents).
// La fusion d'interface rétablit les membres de Layer.
declare module "leaflet" {
  interface MaplibreGL extends Layer {}
}
