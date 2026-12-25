import type { CanonicalPlace } from "@mobility/contracts";
import { interpretAccessibility, unknownAccessibility } from "@mobility/domain";
import { at } from "../clock";

/** Versions are synthetic labels, never the hash of a published feed. */
export const versions = {
  renfe: "synthetic-renfe-2026-12-01",
  emt: "synthetic-emt-2026-12-15",
  "light-rail": "synthetic-light-rail-2026-11-20",
  interurban: "synthetic-interurban-2026-11-20",
  metro: "synthetic-metro-2025-06-01",
} as const;

export type Network = "metro" | "light-rail" | "interurban";
export type Place = CanonicalPlace & {
  source: "renfe" | "emt" | "bicimad" | "crtm";
  externalId: string;
  network?: Network;
  /** GTFS code: 1 declared accessible, 2 declared not accessible, 0 unknown. */
  wheelchair?: 0 | 1 | 2;
  emtLines?: {
    lineId: string;
    label: string;
    direction: string;
    headers: string;
  }[];
};

const place = (
  source: Place["source"],
  id: string,
  externalId: string,
  name: string,
  kind: Place["kind"],
  latitude: number,
  longitude: number,
  extra: Partial<Place> = {},
): Place => ({
  source,
  id,
  externalId,
  name,
  kind,
  latitude,
  longitude,
  ...extra,
});

/**
 * Real place names with synthetic UUIDs. Coordinates are approximate and only
 * order candidates by distance.
 */
export const places = {
  atocha: place(
    "renfe",
    "6f1c2a54-0d3b-4c8e-9a17-5b2e81d4c301",
    "18000",
    "Madrid-Atocha Cercanías",
    "station",
    40.4066,
    -3.6896,
    { wheelchair: 1 },
  ),
  chamartin: place(
    "renfe",
    "b84d7e19-62af-4f05-8c3d-19e7a0f5d602",
    "17000",
    "Madrid-Chamartín-Clara Campoamor",
    "station",
    40.4722,
    -3.6825,
    { wheelchair: 1 },
  ),
  sol: place(
    "renfe",
    "27e95b3f-8a14-4d6c-b2f0-c4d3817ae903",
    "18101",
    "Sol",
    "station",
    40.4169,
    -3.7033,
    { wheelchair: 0 },
  ),
  bikeAtocha: place(
    "bicimad",
    "93a0d6c8-1f72-4be5-a649-07b5e2c8fa04",
    "1901",
    "Glorieta de Atocha",
    "bike_station",
    40.4081,
    -3.6921,
  ),
  bikeAtochaMuseum: place(
    "bicimad",
    "e5b71f02-94cd-4a38-8e6b-3d90c7a1f405",
    "1902",
    "Atocha - Museo Reina Sofía",
    "bike_station",
    40.4085,
    -3.6938,
  ),
  bikeAtochaStation: place(
    "bicimad",
    "0c48e7b6-d953-42f1-9ba2-68f1d5e30706",
    "1903",
    "Estación de Atocha",
    "bike_station",
    40.4072,
    -3.6908,
  ),
  cibelesNorth: place(
    "emt",
    "4d2f9a81-7c06-4e5b-8d13-a2b6f07c9e07",
    "9101",
    "Cibeles - Casa de América",
    "stop",
    40.4197,
    -3.6924,
    {
      emtLines: [
        {
          lineId: "027",
          label: "27",
          direction: "1",
          headers: "EMBAJADORES - PLAZA DE CASTILLA",
        },
        {
          lineId: "014",
          label: "14",
          direction: "1",
          headers: "CONDE DE CASAL - PLAZA DEL PERÚ",
        },
      ],
    },
  ),
  cibelesSouth: place(
    "emt",
    "a17b3e5c-50f9-4286-b7ed-91c4d8026f08",
    "9102",
    "Cibeles - Banco de España",
    "stop",
    40.4188,
    -3.6931,
    {
      emtLines: [
        {
          lineId: "027",
          label: "27",
          direction: "2",
          headers: "PLAZA DE CASTILLA - EMBAJADORES",
        },
      ],
    },
  ),
  neptuno: place(
    "emt",
    "58c6d4f0-b3e7-4912-a05c-7fe2196bd309",
    "9103",
    "Neptuno",
    "stop",
    40.4152,
    -3.6941,
    {
      emtLines: [
        {
          lineId: "027",
          label: "27",
          direction: "2",
          headers: "PLAZA DE CASTILLA - EMBAJADORES",
        },
        {
          lineId: "010",
          label: "10",
          direction: "1",
          headers: "CIBELES - PALOMERAS",
        },
      ],
    },
  ),
  coloniaJardin: place(
    "crtm",
    "cb905e27-3a6d-4f84-91b8-e0d74c5a2f10",
    "10_10",
    "COLONIA JARDÍN",
    "station",
    40.3969,
    -3.7746,
    { network: "light-rail", wheelchair: 1 },
  ),
  moncloa: place(
    "crtm",
    "71fd08a3-e64c-4b97-8f25-6c3ab9d0e411",
    "8_moncloa",
    "INTERCAMBIADOR DE MONCLOA",
    "station",
    40.4351,
    -3.7195,
    { network: "interurban", wheelchair: 0 },
  ),
  metroSol: place(
    "crtm",
    "3b6ea9d5-2c81-4707-9e4f-d85f10b7c612",
    "4_12",
    "SOL",
    "station",
    40.4168,
    -3.7031,
    { network: "metro", wheelchair: 1 },
  ),
  metroMoncloa: place(
    "crtm",
    "f20c74be-9d5a-4163-a8e0-4b7e36f9d113",
    "4_44",
    "MONCLOA",
    "station",
    40.4349,
    -3.7192,
    { network: "metro", wheelchair: 1 },
  ),
  // Namesakes of the places in the questions. Without them, a search in the
  // wrong network would find nothing, which does not happen in production.
  metroAtocha: place(
    "crtm",
    "5a92e1c7-4f38-4b06-9d71-c8e350ba7f14",
    "4_16",
    "ATOCHA",
    "station",
    40.4074,
    -3.6893,
    { network: "metro", wheelchair: 1 },
  ),
  metroChamartin: place(
    "crtm",
    "d6037fb8-a15e-4c92-8b4a-12f7e69c0d15",
    "4_91",
    "CHAMARTÍN",
    "station",
    40.4716,
    -3.6826,
    { network: "metro", wheelchair: 1 },
  ),
  metroPinarChamartin: place(
    "crtm",
    "8c1fb4a6-37d2-4e59-b083-f95a60d2ce16",
    "4_92",
    "PINAR DE CHAMARTÍN",
    "station",
    40.4801,
    -3.6668,
    { network: "metro", wheelchair: 1 },
  ),
  lightRailPinarChamartin: place(
    "crtm",
    "1e74c0d9-b86f-4a23-95ce-7a03d8f1b617",
    "10_92",
    "PINAR DE CHAMARTÍN",
    "station",
    40.4803,
    -3.6671,
    { network: "light-rail", wheelchair: 1 },
  ),
  metroRetiro: place(
    "crtm",
    "a90d25e3-6cb7-4f18-82f4-e1b7c4590a18",
    "4_93",
    "RETIRO",
    "station",
    40.4203,
    -3.6866,
    { network: "metro", wheelchair: 0 },
  ),
  emtAtocha: place(
    "emt",
    "6e38f7b1-0da4-4c65-b92e-53c81fa6d719",
    "9104",
    "Atocha - Paseo de la Infanta Isabel",
    "stop",
    40.4078,
    -3.6901,
    {
      emtLines: [
        {
          lineId: "010",
          label: "10",
          direction: "2",
          headers: "PALOMERAS - CIBELES",
        },
        {
          lineId: "027",
          label: "27",
          direction: "1",
          headers: "EMBAJADORES - PLAZA DE CASTILLA",
        },
      ],
    },
  ),
  emtChamartin: place(
    "emt",
    "f2b5096d-e847-4d3a-a61c-0c9d7be4381a",
    "9105",
    "Estación de Chamartín",
    "stop",
    40.471,
    -3.6835,
    {
      emtLines: [
        {
          lineId: "005",
          label: "5",
          direction: "2",
          headers: "CHAMARTÍN - PUERTA DEL SOL",
        },
      ],
    },
  ),
  emtSol: place(
    "emt",
    "37ca84e0-5f19-4b7d-8e02-9ad6f13c5b1b",
    "9106",
    "Puerta del Sol - Carretas",
    "stop",
    40.416,
    -3.704,
    {
      emtLines: [
        {
          lineId: "005",
          label: "5",
          direction: "1",
          headers: "PUERTA DEL SOL - CHAMARTÍN",
        },
        {
          lineId: "150",
          label: "150",
          direction: "1",
          headers: "SOL - VIRGEN DEL CORTIJO",
        },
      ],
    },
  ),
  emtRetiro: place(
    "emt",
    "b41e6a92-8d70-4f5c-9b36-24e0c7fd891c",
    "9107",
    "Retiro - Puerta de Alcalá",
    "stop",
    40.4199,
    -3.6889,
    {
      emtLines: [
        {
          lineId: "002",
          label: "2",
          direction: "1",
          headers: "MANUEL BECERRA - REINA VICTORIA",
        },
      ],
    },
  ),
} satisfies Record<string, Place>;

/**
 * Places next to each other in different networks. Production instructions
 * allow any of them as the end of a journey or the centre of a weather query.
 */
export const interchanges = {
  atocha: [places.atocha.id, places.metroAtocha.id, places.emtAtocha.id],
  chamartin: [
    places.chamartin.id,
    places.metroChamartin.id,
    places.emtChamartin.id,
  ],
};

export const allPlaces: Place[] = Object.values(places);

export const folded = (value: string) =>
  value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();

const importedAt = at(-14 * 86_400);
const feedOf = (entry: Place) =>
  entry.source === "crtm" ? (entry.network ?? "crtm") : entry.source;

export function accessibilityOf(entry: Place) {
  const feed = feedOf(entry);
  if (entry.wheelchair === undefined)
    return unknownAccessibility({
      feed: "unknown",
      version: null,
      entity: "stop",
      externalId: entry.id,
    });
  return declaration(feed, "stop", entry.externalId, entry.wheelchair);
}

/** Static declaration interpreted by the same domain function that Core uses. */
export function declaration(
  feed: string,
  entity: "stop" | "trip",
  externalId: string,
  code: 0 | 1 | 2,
) {
  const version =
    feed in versions ? versions[feed as keyof typeof versions] : null;
  const ref = { feed, version, entity, externalId };
  return interpretAccessibility(ref, {
    ...ref,
    code,
    locationType: entity === "stop" ? 1 : null,
    provenance: {
      source: feed === "renfe" ? "renfe" : "crtm",
      feed,
      version: version ?? "unknown",
      sourceUrl: null,
      ingestedAt: importedAt,
      catalogImportedAt: importedAt,
      publishedAt: null,
      fetchedAt: null,
      preparedAt: null,
      serviceStart: "2026-12-01",
      serviceEnd: "2027-02-28",
      currentServiceEnvelope: true,
      temporalWarning: null,
      inspectionAt: null,
      realtime: false,
    },
  });
}

export function distanceMeters(
  a: { latitude: number; longitude: number },
  b: { latitude: number; longitude: number },
) {
  const rad = Math.PI / 180;
  const h =
    Math.sin(((b.latitude - a.latitude) * rad) / 2) ** 2 +
    Math.cos(a.latitude * rad) *
      Math.cos(b.latitude * rad) *
      Math.sin(((b.longitude - a.longitude) * rad) / 2) ** 2;
  return Math.round(6_371_000 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h)));
}
