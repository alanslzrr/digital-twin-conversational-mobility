import { readFileSync } from "node:fs";
import type { WeatherReading } from "@mobility/contracts";
import type { parseBicimad } from "@mobility/core/src/adapters/bicimad";
import { type DgtIncident, parseDgt } from "@mobility/core/src/adapters/dgt";
import type { parseEmtIncidents } from "@mobility/core/src/adapters/emt";
import type { parseEmtArrivals } from "@mobility/core/src/adapters/emt-transit";
import type {
  parseAir,
  parseTraffic,
} from "@mobility/core/src/adapters/madrid";
import type { parseParking } from "@mobility/core/src/adapters/parking";
import { airStationIdentity } from "@mobility/core/src/catalogs/air-stations";
import { at } from "../clock";
import { places } from "./places";

/**
 * Where each frozen dataset comes from. Synthetic values imitate the shape and
 * the order of magnitude of the feeds; they are not observations of Madrid.
 */
export const origins = {
  places: "synthetic: real place names, invented UUIDs and stop numbers",
  departures: "synthetic",
  itineraries: "synthetic",
  renfeNotices: "synthetic",
  emtNotices: "synthetic",
  emtArrivals: "synthetic",
  bikes: "synthetic",
  air: "synthetic values on the station catalog in apps/mobility-core/src/catalogs/air-stations.ts",
  weather:
    "synthetic values on the station catalog in apps/mobility-core/src/catalogs/weather-stations.ts",
  forecast: "synthetic",
  traffic: "synthetic",
  parkingOccupancy: "synthetic",
  parkingTariffs:
    "repository catalog: apps/mobility-core/src/catalogs/parking-prices.ts",
  dgtIncidents: "synthetic",
  dgtPublicExcerpt:
    "repository fixture: apps/mobility-core/src/adapters/fixtures/dgt-public-excerpt.xml",
  timetables: "synthetic",
  geocodes: "synthetic",
} as const;

export const renfeRoutes = [
  { id: "10T0002C2", name: "C2" },
  { id: "10T0003C3", name: "C3" },
  { id: "10T0004C4a", name: "C4" },
  { id: "10T0005C5", name: "C5" },
  { id: "10T0010C10", name: "C10" },
];
export const emtRoutes = [
  { id: "002", name: "2" },
  { id: "005", name: "5" },
  { id: "010", name: "10" },
  { id: "014", name: "14" },
  { id: "027", name: "27" },
  { id: "150", name: "150" },
];

const seconds = (offset: number) => Math.floor(Date.parse(at(offset)) / 1000);
const hour = 3600;
const day = 86_400;

export const renfeAlerts = [
  {
    id: "renfe-synthetic-1",
    title: "Línea C5: obras de renovación de vía",
    description:
      "Del 19 al 21 de diciembre no habrá servicio entre Atocha y Embajadores. Habrá autobuses sustitutivos.",
    routeIds: ["10T0005C5"],
    activePeriods: [
      {
        start: seconds(4 * day - 10 * hour),
        end: seconds(7 * day - 10 * hour),
      },
    ],
  },
  {
    id: "renfe-synthetic-2",
    title: "Línea C4: ascensor fuera de servicio en Sol",
    description:
      "El ascensor de acceso al andén 2 de la estación de Sol está fuera de servicio por avería.",
    routeIds: ["10T0004C4a"],
    activePeriods: [{ start: seconds(-20 * hour), end: seconds(2 * day) }],
  },
];

type EmtAlert = ReturnType<typeof parseEmtIncidents>["alerts"][number];
export const emtAlerts: EmtAlert[] = [
  {
    id: "emt-synthetic-1",
    title: "Línea 27: desvío por obras en el paseo del Prado",
    description:
      "La línea 27 modifica su recorrido entre Cibeles y Atocha. La parada Neptuno queda sin servicio.",
    lines: ["27"],
    publishedAt: at(-3 * day),
    startsAt: at(-2 * day),
    endsAt: at(5 * day),
    temporalStatus: "active",
    effect: "DETOUR",
    cause: "CONSTRUCTION",
  },
  {
    id: "emt-synthetic-2",
    title: "Líneas 27 y 14: corte por carrera popular",
    description:
      "El 31 de diciembre las líneas 27 y 14 limitarán su recorrido desde las 16:00 por la carrera de fin de año.",
    lines: ["27", "14"],
    publishedAt: at(-1 * day),
    startsAt: at(16 * day + 6 * hour),
    endsAt: at(16 * day + 11 * hour),
    temporalStatus: "upcoming",
    effect: "REDUCED_SERVICE",
    cause: "OTHER_CAUSE",
  },
  {
    id: "emt-synthetic-3",
    title: "Línea 2: parada trasladada",
    description:
      "La parada provisional de la línea 2 en Moncloa se mantiene hasta nuevo aviso.",
    lines: ["2"],
    publishedAt: at(-40 * day),
    startsAt: at(-40 * day),
    endsAt: null,
    temporalStatus: "unknown",
    effect: "STOP_MOVED",
    cause: "CONSTRUCTION",
  },
];

type Arrival = ReturnType<typeof parseEmtArrivals>["arrivals"][number];
export const emtArrivals: Record<
  string,
  {
    line: string;
    destination: string | null;
    seconds: number | null;
    distance: number;
  }[]
> = {
  [places.neptuno.externalId]: [
    { line: "27", destination: "EMBAJADORES", seconds: 252, distance: 1180 },
    { line: "10", destination: "PALOMERAS", seconds: 408, distance: 2075 },
    { line: "27", destination: "EMBAJADORES", seconds: 846, distance: 4390 },
  ],
  [places.cibelesNorth.externalId]: [
    {
      line: "27",
      destination: "PLAZA DE CASTILLA",
      seconds: 186,
      distance: 860,
    },
    { line: "14", destination: null, seconds: 534, distance: 2630 },
  ],
  [places.cibelesSouth.externalId]: [
    { line: "27", destination: "EMBAJADORES", seconds: 318, distance: 1540 },
  ],
  [places.emtAtocha.externalId]: [
    { line: "10", destination: "CIBELES", seconds: 222, distance: 1010 },
    {
      line: "27",
      destination: "PLAZA DE CASTILLA",
      seconds: 474,
      distance: 2280,
    },
  ],
  [places.emtChamartin.externalId]: [
    { line: "5", destination: "PUERTA DEL SOL", seconds: 390, distance: 1720 },
  ],
  [places.emtSol.externalId]: [
    { line: "5", destination: "CHAMARTÍN", seconds: 264, distance: 980 },
    {
      line: "150",
      destination: "VIRGEN DEL CORTIJO",
      seconds: 612,
      distance: 2460,
    },
  ],
  [places.emtRetiro.externalId]: [
    { line: "2", destination: "REINA VICTORIA", seconds: 348, distance: 1390 },
  ],
};
export const arrivalAt = (
  row: (typeof emtArrivals)[string][number],
  observedAt: string,
): Arrival => ({
  line: row.line,
  destination: row.destination,
  destinationEvidence: row.destination ? "provider" : "unknown",
  estimateSecondsAtObservation: row.seconds,
  estimatedArrivalAt:
    row.seconds === null
      ? null
      : new Date(Date.parse(observedAt) + row.seconds * 1000).toISOString(),
  estimateStatus:
    row.seconds === null ? "beyond_prediction_horizon" : "estimated",
  distanceMeters: row.distance,
});

type BikeStation = ReturnType<typeof parseBicimad>["stations"][number];
/** Counts per station and the extra age of its own reading in seconds. */
const bikeCounts = [
  { place: places.bikeAtocha, bikes: 11, docks: 13, lag: 4 },
  { place: places.bikeAtochaMuseum, bikes: 3, docks: 21, lag: 9 },
  { place: places.bikeAtochaStation, bikes: 0, docks: 27, lag: 6 },
];
export const bikeStations = (
  feedAge: number,
  lags: Record<string, number> = {},
): BikeStation[] =>
  bikeCounts.map(({ place, bikes, docks, lag }) => ({
    id: place.externalId,
    name: place.name,
    latitude: place.latitude,
    longitude: place.longitude,
    bikes,
    docks,
    installed: true,
    renting: true,
    returning: true,
    observedAt: at(-feedAge - (lags[place.externalId] ?? lag)),
    feedObservedAt: at(-feedAge),
    timestampConsistency: "consistent",
  }));

type AirReading = ReturnType<typeof parseAir>["readings"][number];
const airValues: [string, "NO2" | "PM10" | "O3", number][] = [
  ["004", "NO2", 43],
  ["008", "NO2", 57],
  ["035", "NO2", 38],
  ["036", "NO2", 29],
  ["050", "NO2", 51],
  ["008", "PM10", 24],
  ["036", "PM10", 17],
  ["050", "PM10", 22],
  ["035", "O3", 31],
];
const magnitude = { NO2: 8, PM10: 10, O3: 14 } as const;
/** The municipal feed is hourly: ages are relative to the last full hour. */
export const airReadings = (age: number): AirReading[] =>
  airValues.map(([stationId, name, value]) => {
    const samplingPoint = `28079${stationId}_${magnitude[name]}_8`;
    return {
      stationId,
      samplingPoint,
      stationIdentity: airStationIdentity(stationId, samplingPoint),
      name,
      unit: "µg/m³",
      value,
      observedAt: at(-age),
      validation: "V",
    };
  });

const weatherValues = [
  {
    id: "3195",
    name: "MADRID, RETIRO",
    latitude: 40.411389,
    longitude: -3.677778,
    altitude: 667,
    temperature: 7.8,
    rain: 0.4,
    humidity: 81,
    wind: 3.1,
  },
  {
    id: "3194U",
    name: "MADRID, CIUDAD UNIVERSITARIA",
    latitude: 40.451671,
    longitude: -3.724167,
    altitude: 664,
    temperature: 7.1,
    rain: 0.6,
    humidity: 84,
    wind: 2.4,
  },
  {
    id: "3126Y",
    name: "MADRID, EL GOLOSO",
    latitude: 40.561385,
    longitude: -3.711944,
    altitude: 740,
    temperature: 6.2,
    rain: 0.8,
    humidity: 88,
    wind: 4.7,
  },
];
export const weatherReadings = (age: number): WeatherReading[] =>
  weatherValues.map((row) => ({
    stationId: row.id,
    name: row.name,
    latitude: row.latitude,
    longitude: row.longitude,
    altitudeMeters: row.altitude,
    observedAt: at(-age),
    measurements: [
      {
        name: "temperature",
        value: row.temperature,
        unit: "°C",
        periodMinutes: 0,
      },
      { name: "precipitation", value: row.rain, unit: "mm", periodMinutes: 60 },
      {
        name: "relative_humidity",
        value: row.humidity,
        unit: "%",
        periodMinutes: 0,
      },
      { name: "wind_speed", value: row.wind, unit: "m/s", periodMinutes: 10 },
    ],
  }));

type Sensor = ReturnType<typeof parseTraffic>["sensors"][number];
export const trafficSensors: Sensor[] = [
  {
    id: "3491",
    name: "Pº Castellana S-N - Pl. Lima",
    vehiclesPerHour: 2340,
    occupancyPercent: 18,
    loadPercent: 61,
    serviceLevel: 1,
  },
  {
    id: "3492",
    name: "Pº Castellana N-S - Nuevos Ministerios",
    vehiclesPerHour: 1875,
    occupancyPercent: 12,
    loadPercent: 47,
    serviceLevel: 0,
  },
  {
    id: "3498",
    name: "Pº Castellana N-S - Pl. Emilio Castelar",
    vehiclesPerHour: 2790,
    occupancyPercent: 34,
    loadPercent: 78,
    serviceLevel: 2,
  },
  {
    id: "4120",
    name: "C/ Alcalá - Pza. Independencia",
    vehiclesPerHour: 1460,
    occupancyPercent: 9,
    loadPercent: 39,
    serviceLevel: 0,
  },
];

type Parking = ReturnType<typeof parseParking>["parkings"][number];
export const parkingRecords = (age: number): Parking[] => [
  {
    id: "84",
    name: "Plaza Mayor",
    address: "Plaza Mayor s/n",
    latitude: 40.4155,
    longitude: -3.7074,
    availability: [
      {
        category: "PUB",
        name: "Público",
        freeSpaces: 137,
        observedAt: at(-age),
      },
    ],
  },
  {
    id: "22",
    name: "Orense",
    address: "Avda. General Perón",
    latitude: 40.453019,
    longitude: -3.694009,
    availability: [
      {
        category: "PUB",
        name: "Público",
        freeSpaces: 58,
        observedAt: at(-age),
      },
    ],
  },
  {
    // Listed by the feed without any occupancy category, as in scenario T12.
    id: "41",
    name: "Colón",
    address: "Plaza de Colón",
    latitude: 40.4251,
    longitude: -3.6894,
    availability: [],
  },
];

const roadPoint = (
  latitude: number,
  longitude: number,
  municipality: string,
  kilometerPoint: number,
) => ({
  latitude,
  longitude,
  province: "Madrid",
  municipality,
  kilometerPoint,
  autonomousCommunity: "Comunidad de Madrid",
});
export const dgtRecords: DgtIncident[] = [
  {
    id: "9000001:1",
    situationId: "9000001",
    recordId: "1",
    version: 1,
    type: "RoadOrCarriagewayOrLaneManagement",
    informationStatus: "real",
    createdAt: at(-2 * hour),
    updatedAt: at(-1500),
    providerValidity: "active",
    startsAt: at(-2 * hour),
    endsAt: null,
    complexValidity: false,
    cause: "accident",
    severity: "high",
    detail: "laneClosures",
    road: "A-6",
    direction: "entry",
    location: {
      type: "segment_endpoints",
      start: roadPoint(40.4998, -3.8713, "Las Rozas de Madrid", 19.4),
      end: roadPoint(40.4886, -3.8572, "Las Rozas de Madrid", 17.8),
    },
  },
  {
    id: "9000002:1",
    situationId: "9000002",
    recordId: "1",
    version: 3,
    type: "MaintenanceWorks",
    informationStatus: "real",
    createdAt: at(-9 * day),
    updatedAt: at(-1 * day),
    providerValidity: "planned",
    startsAt: at(2 * day),
    endsAt: at(4 * day),
    complexValidity: false,
    cause: "roadMaintenance",
    severity: "low",
    detail: "narrowLanes",
    road: "A-6",
    direction: "both",
    location: {
      type: "point",
      start: roadPoint(40.6347, -4.0052, "Collado Villalba", 40.1),
      end: null,
    },
  },
];
/** Verbatim public publication kept by the adapter tests: 28 September 2026. */
export const dgtExcerpt = () =>
  parseDgt(
    readFileSync(
      new URL(
        "../../../mobility-core/src/adapters/fixtures/dgt-public-excerpt.xml",
        import.meta.url,
      ),
      "utf8",
    ),
    Date.parse(at(0)),
  );

/**
 * Scheduled Renfe departures as minutes from the query, with the realtime
 * evidence that Core can or cannot match.
 */
export type FrozenDeparture = {
  line: string;
  destination: string;
  minutes: number;
  realtime:
    | { kind: "departure"; delaySeconds: number }
    | { kind: "arrival_only"; delaySeconds: number }
    | { kind: "cancelled" }
    | { kind: "none" };
};
export const renfeDepartures: Record<string, FrozenDeparture[]> = {
  [places.atocha.id]: [
    {
      line: "C4",
      destination: "Alcobendas-San Sebastián de los Reyes",
      minutes: 4,
      realtime: { kind: "departure", delaySeconds: 180 },
    },
    {
      line: "C3",
      destination: "Chamartín",
      minutes: 7,
      realtime: { kind: "arrival_only", delaySeconds: 120 },
    },
    {
      line: "C10",
      destination: "Villalba",
      minutes: 11,
      realtime: { kind: "none" },
    },
    {
      line: "C5",
      destination: "Móstoles-El Soto",
      minutes: 13,
      realtime: { kind: "cancelled" },
    },
    {
      line: "C2",
      destination: "Guadalajara",
      minutes: 16,
      realtime: { kind: "none" },
    },
    {
      line: "C4",
      destination: "Parla",
      minutes: 19,
      realtime: { kind: "none" },
    },
  ],
  [places.sol.id]: [
    {
      line: "C4",
      destination: "Colmenar Viejo",
      minutes: 6,
      realtime: { kind: "departure", delaySeconds: 0 },
    },
    {
      line: "C3",
      destination: "Aranjuez",
      minutes: 9,
      realtime: { kind: "none" },
    },
    {
      line: "C4",
      destination: "Parla",
      minutes: 14,
      realtime: { kind: "none" },
    },
  ],
};

export const itineraries = [
  { line: "C4", routeId: "10T0004C4a", wait: 4, minutes: 13, distance: 8350 },
  { line: "C3", routeId: "10T0003C3", wait: 7, minutes: 14, distance: 8350 },
  { line: "C10", routeId: "10T0010C10", wait: 11, minutes: 15, distance: 8420 },
];

export const geocodes = [
  {
    match: "alcala 50",
    id: "8e41d7ab-0c95-4f3e-b260-5d17f9ac3e14",
    externalId: "way/900000050",
    name: "Calle de Alcalá, 50, Madrid",
    latitude: 40.4189,
    longitude: -3.6951,
  },
];
