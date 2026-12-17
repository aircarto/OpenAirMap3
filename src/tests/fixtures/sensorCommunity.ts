import { SensorCommunityDataPoint } from "../../types";

type SensorCommunitySensor = SensorCommunityDataPoint["sensor"];

/** Surcharges partielles, y compris dans les objets imbriqués. */
export type SensorCommunityDataPointOverrides = Partial<
  Omit<SensorCommunityDataPoint, "location" | "sensor">
> & {
  location?: Partial<SensorCommunityDataPoint["location"]>;
  sensor?: Partial<Omit<SensorCommunitySensor, "sensor_type">> & {
    sensor_type?: Partial<SensorCommunitySensor["sensor_type"]>;
  };
};

export const buildSensorCommunityDataPoint = (
  overrides: SensorCommunityDataPointOverrides = {},
): SensorCommunityDataPoint => {
  const { location, sensor, ...rest } = overrides;
  const { sensor_type, ...sensorRest } = sensor ?? {};
  return {
    id: 1,
    sampling_rate: null,
    timestamp: new Date().toISOString(),
    sensordatavalues: [
      {
        id: 1,
        value: "12.3",
        value_type: "P1",
      },
    ],
    ...rest,
    location: {
      id: 1234,
      latitude: "43.610769",
      longitude: "3.876716",
      altitude: "150",
      country: "FR",
      exact_location: 0,
      indoor: 0,
      ...location,
    },
    sensor: {
      id: 5678,
      pin: "1",
      ...sensorRest,
      sensor_type: {
        id: 12,
        manufacturer: "Luftdaten",
        name: "Nova SDS011",
        ...sensor_type,
      },
    },
  };
};
