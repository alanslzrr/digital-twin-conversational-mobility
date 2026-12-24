import type {
  bikesInputSchema,
  environmentInputSchema,
  historyInputSchema,
  parkingInputSchema,
  resolveAddressInputSchema,
  roadInputSchema,
  SourceId,
} from "@mobility/contracts";
import { weatherStations } from "@mobility/core/src/catalogs/weather-stations";
import { parkingResult } from "@mobility/core/src/parking-prices";
import { observationResult } from "@mobility/core/src/weather-observations";
import { type JobId, jobPolicies, sourceCatalog } from "@mobility/domain";
import {
  entityObservation,
  getFreshness,
  temporalCoverage,
} from "@mobility/provenance";
import type { z } from "zod";
import { at, frozenNow } from "../clock";
import {
  airReadings,
  bikeStations,
  dgtRecords,
  emtAlerts,
  geocodes,
  parkingRecords,
  renfeAlerts,
  trafficSensors,
  weatherReadings,
} from "./data";
import { ageOf, collection, withFrozenClock } from "./evidence";
import { allPlaces, distanceMeters, folded, places, versions } from "./places";
import { resolvePlaceFrozen, type TransitOptions } from "./transit";

export type ObservationOptions = TransitOptions & {
  /** Seconds that each bike station's own reading lags behind the feed. */
  bikeLags?: Record<string, number> | undefined;
};
type Input<S extends z.ZodType> = z.output<S>;
const noObservation = { status: "unavailable", reason: "no_observation" };

const stationsOf = (options: ObservationOptions) =>
  bikeStations(ageOf(options.ages, "bicimad") ?? 0, options.bikeLags).map(
    (station) =>
      station.id === places.bikeAtocha.externalId && options.bikeStationSuffix
        ? { ...station, name: station.name + options.bikeStationSuffix }
        : station,
  );

export function bikesFrozen(
  input: Input<typeof bikesInputSchema>,
  options: ObservationOptions,
) {
  const state = collection(options.ages, "bicimad");
  if (!state) return noObservation;
  const origin = allPlaces.find((entry) => entry.id === input.placeId);
  if (input.placeId && !origin)
    return { status: "unavailable", reason: "unknown_place" };
  const query = folded(input.query ?? "");
  return {
    provenance: state.provenance,
    provenanceScope: "collection_only",
    freshness: state.freshness,
    stations: stationsOf(options)
      .filter((station) => folded(station.name).includes(query))
      .map((station) => ({
        ...station,
        placeId:
          allPlaces.find(
            (entry) =>
              entry.source === "bicimad" && entry.externalId === station.id,
          )?.id ?? null,
        ...entityObservation(
          state.provenance,
          station.observedAt,
          jobPolicies.bicimad.maxAge,
          frozenNow,
        ),
        distanceMeters: origin ? distanceMeters(origin, station) : null,
      }))
      .sort((a, b) => (a.distanceMeters ?? 0) - (b.distanceMeters ?? 0))
      .slice(0, input.limit),
    warning:
      "Counts do not guarantee a usable bicycle or dock. Distances are straight-line, not walking routes.",
  };
}

const forecastEvidence = {
  key: "daily_forecast:28079",
  version: "synthetic-daily-28079",
  issuedAtRaw: "2026-12-15T06:52:00",
  issueTimeZone: "unspecified",
  ageBasis: at(-3 * 3600 - 480),
  ageBasisInterpretation: "earliest_utc_or_madrid",
  issuedAt: null,
  validFrom: "2026-12-15T00:00:00.000Z",
  validTo: "2026-12-22T00:00:00.000Z",
  fetchedAt: at(-1200),
  checkedAt: at(-1200),
  freshness: "recently_checked",
  error: null,
};
/** Daily municipal product for Madrid, in the shape of `journeyWeather`. */
function dailyForecast(start: string, end: string) {
  const extremes = [
    { date: "2026-12-15", minimum: 4, maximum: 11, rain: 65 },
    { date: "2026-12-16", minimum: 2, maximum: 13, rain: 10 },
    { date: "2026-12-17", minimum: 1, maximum: 12, rain: 5 },
  ].filter(({ date }) => {
    const from = Date.parse(`${date}T00:00:00+01:00`);
    return from < Date.parse(end) && from + 86_400_000 > Date.parse(start);
  });
  return {
    status: "evaluated",
    asOf: at(0),
    attribution:
      "Fuente: AEMET; límites municipales IGN. Selección contextual propia.",
    evidence: extremes.length ? [forecastEvidence] : [],
    alternatives: [
      {
        alternative: 0,
        points: [
          {
            point: "context",
            status: extremes.length ? "covered" : "outside_horizon",
            municipality: "28079",
            name: "Madrid",
            validFrom: start,
            validTo: end,
            knownWalkingInterval: false,
            evidenceKeys: [forecastEvidence.key],
            product: "daily_forecast",
            freshness: forecastEvidence.freshness,
            dailyReason: "daily_product_requested",
            version: forecastEvidence.version,
            prediction: extremes.length
              ? {
                  coverage: "covered",
                  extremes: extremes.map(({ date, minimum, maximum }) => ({
                    date,
                    minimum,
                    maximum,
                    unit: "°C",
                  })),
                  resolutions: [24],
                  skyCoverage: "partial_or_absent",
                  periodRefs: extremes.map((_, index) => `p${index}`),
                  precipitationOnFootRefs: [],
                  truncated: false,
                }
              : null,
            warnings: {
              zones: ["722802"],
              ambiguous: false,
              status: "no_applicable_warnings",
              alertRefs: [],
              truncated: false,
            },
          },
        ],
        relevanceKey: "synthetic-daily",
      },
    ],
    periods: extremes.map(({ date, rain }, index) => ({
      id: `p${index}`,
      municipality: "28079",
      product: "daily_forecast",
      version: forecastEvidence.version,
      value: {
        kind: "precipitation_probability",
        validFrom: `${date}T00:00:00.000Z`,
        validTo: new Date(
          Date.parse(`${date}T00:00:00.000Z`) + 86_400_000,
        ).toISOString(),
        value: rain,
        unit: "%",
        period: "00-24",
        basis: "interval",
        date,
        originalPeriod: "00-24",
        resolutionHours: 24,
      },
    })),
    alerts: [],
    coverage: {
      municipalities: ["28079"],
      boundaryVersions: ["synthetic-boundaries"],
      unknownPoints: 0,
      pointsTruncated: false,
      scope:
        "Origin, destination and located leg endpoints/transfers only; municipal-capital forecast and coarse CAP polygons, not continuous route weather. Waiting outdoors is not inferred.",
    },
    limitations: [
      "Daily extrema refer to the published UTC date, not departure temperature. Daily periods retain 6/12/24-hour resolution; issue time without a zone is not an exact confirmed instant.",
    ],
  };
}

export function environmentFrozen(
  input: Input<typeof environmentInputSchema>,
  options: ObservationOptions,
) {
  const place = allPlaces.find((entry) => entry.id === input.placeId);
  if (input.weatherProduct && input.weatherProduct !== "observation") {
    if (
      input.kind !== "weather" ||
      !input.placeId ||
      input.stationId ||
      input.pollutant
    )
      return {
        status: "unavailable",
        reason: "weather_product_requires_weather_kind_and_place",
      };
    if (!place) return { status: "unavailable", reason: "unknown_place" };
    const start = input.fromTime ?? at(0);
    if (input.weatherProduct !== "daily_forecast")
      return {
        status: "unavailable",
        reason: "weather_enrichment_unavailable",
        attribution: "AEMET",
        evidence: [],
        alternatives: [],
      };
    return dailyForecast(
      start,
      input.toTime ?? new Date(Date.parse(start) + 86_400_000).toISOString(),
    );
  }
  if (input.kind === "weather") {
    if (input.pollutant)
      return { status: "unavailable", reason: "pollutant_requires_air_kind" };
    if (input.placeId && input.stationId)
      return {
        status: "unavailable",
        reason: "ambiguous_observation_selector",
      };
    if (
      [input.fromTime, input.toTime].some(
        (value) => value && Date.parse(value) > frozenNow.getTime(),
      )
    )
      return {
        status: "unavailable",
        reason: "future_observations_unavailable",
      };
    if (
      input.stationId &&
      !weatherStations.some((station) => station.id === input.stationId)
    )
      return { status: "unavailable", reason: "unknown_weather_station" };
    if (input.placeId && !place)
      return { status: "unavailable", reason: "unknown_place" };
    const state = collection(options.ages, "aemet");
    return observationResult(
      state ? weatherReadings(ageOf(options.ages, "aemet") ?? 0) : [],
      state?.provenance ?? null,
      {
        stationId: input.stationId,
        point: place,
        fromTime: input.fromTime,
        toTime: input.toTime,
      },
      frozenNow,
    );
  }
  const state = collection(options.ages, "madrid-air");
  if (!state) return noObservation;
  return {
    provenance: state.provenance,
    provenanceScope: "collection_only",
    readings: airReadings(ageOf(options.ages, "madrid-air") ?? 0)
      .filter(
        (reading) =>
          (!input.stationId || reading.stationId === input.stationId) &&
          (!input.pollutant || reading.name === input.pollutant),
      )
      .slice(0, input.limit)
      .map((reading) => ({
        ...reading,
        ...entityObservation(
          state.provenance,
          reading.observedAt,
          jobPolicies["madrid-air"].maxAge,
          frozenNow,
        ),
      })),
    coverage:
      "Madrid municipal air monitoring only. Use kind=weather for AEMET observations. Not a health-risk assessment.",
  };
}

export function roadsFrozen(
  input: Input<typeof roadInputSchema>,
  options: ObservationOptions,
) {
  const state = collection(options.ages, "madrid-traffic");
  if (!state) return noObservation;
  return {
    provenance: state.provenance,
    provenanceScope: "collection_only",
    freshness: state.freshness,
    sensors: trafficSensors
      .filter((sensor) => folded(sensor.name).includes(folded(input.query)))
      .slice(0, input.limit),
    coverage:
      "Madrid municipal traffic sensors; not DGT incidents or a driving-time prediction.",
  };
}

export function parkingFrozen(
  input: Input<typeof parkingInputSchema>,
  options: ObservationOptions,
) {
  const state = collection(options.ages, "madrid-parking");
  return withFrozenClock(() =>
    parkingResult(
      state && {
        provenance: state.provenance,
        payload: {
          parkings: parkingRecords(ageOf(options.ages, "madrid-parking") ?? 0),
        },
      },
      input,
    ),
  );
}

const historyJobs: Record<string, JobId[]> = {
  dgt: ["dgt-incidents"],
  aemet: ["aemet"],
  emt: ["emt-alerts"],
  renfe: ["renfe-trips", "renfe-alerts"],
  bicimad: ["bicimad"],
  "madrid-air": ["madrid-air"],
  "madrid-traffic": ["madrid-traffic"],
  "madrid-parking": ["madrid-parking"],
};
/** Lag between the requested instant and the retained observation. */
const historyLag: Partial<Record<JobId, number>> = {
  "renfe-trips": 1500,
  "renfe-alerts": 1500,
  bicimad: 34,
};
function historyPayload(job: JobId, observedAt: string) {
  if (job === "bicimad")
    return {
      stations: bikeStations(0).map((station) => ({
        ...station,
        // Different counts from the live feed, so a mix-up is observable.
        bikes: station.bikes + 2,
        docks: station.docks - 2,
        observedAt,
        feedObservedAt: observedAt,
      })),
    };
  if (job === "renfe-trips") return { updates: [] };
  if (job === "renfe-alerts") return { alerts: renfeAlerts };
  if (job === "madrid-parking") return { parkings: parkingRecords(0) };
  if (job === "madrid-traffic") return { sensors: trafficSensors };
  if (job === "dgt-incidents") return { incidents: dgtRecords };
  if (job === "emt-alerts") return { alerts: emtAlerts };
  if (job === "madrid-air") return { readings: airReadings(3600) };
  return { readings: weatherReadings(3600) };
}
export function historyFrozen(input: Input<typeof historyInputSchema>) {
  const now = frozenNow.getTime();
  const requestedAt =
    input.at ??
    new Date(now - (input.minutesAgo as number) * 60_000).toISOString();
  const requested = Date.parse(requestedAt);
  const timeReference = {
    clock: "mobility_core_server",
    resolvedAt: at(0),
    timezone: "Europe/Madrid",
    input: input.minutesAgo === undefined ? "absolute" : "relative_minutes",
  };
  if (requested > now || requested < now - 86_400_000)
    return {
      status: "unavailable",
      reason: "outside_24h_retention",
      at: requestedAt,
      mode: input.mode,
      timeReference,
    };
  return {
    status: "available",
    reason: null,
    kind: "historical_snapshot_index",
    at: requestedAt,
    mode: input.mode,
    semantics:
      input.mode === "event"
        ? "May include observations or corrections learned after the requested instant."
        : "Only revisions ingested by the requested instant; not a complete reconstruction of the system.",
    coverage: {
      retentionHours: 24,
      earliest_ingestion: at(-86_100),
      earliest_observation: at(-86_130),
      latest_ingestion: at(-12),
      complete: false,
    },
    observations: (historyJobs[input.source] ?? []).map((job, index) => {
      const lag = historyLag[job] ?? 240;
      const observedAt = new Date(requested - lag * 1000).toISOString();
      const provenance = {
        source: input.source,
        observedAt,
        ingestedAt: new Date(requested - lag * 1000 + 4000).toISOString(),
        quality: "provisional" as const,
        rawReference: `synthetic:history:${job}`,
      };
      return {
        job,
        ...provenance,
        provenanceScope: "collection_only",
        revisionId: String(4100 + index),
        contentHash: null,
        knownAfterRequestedTime: false,
        parserVersion: "synthetic",
        staticVersion: input.source === "renfe" ? versions.renfe : null,
        lagSeconds: lag,
        freshnessAtRequestedTime: getFreshness(
          provenance,
          jobPolicies[job].maxAge,
          new Date(requested),
        ),
        categories: Object.fromEntries(
          Object.entries(historyPayload(job, observedAt)).map(
            ([name, value]) => [
              name,
              { total: value.length, sample: value.slice(0, 5) },
            ],
          ),
        ),
      };
    }),
    note: "Partial index, at most five sample entities per category, no interpolation or live-data claims.",
    timeReference,
  };
}

export function resolveAddressFrozen(
  input: Input<typeof resolveAddressInputSchema>,
  options: ObservationOptions,
) {
  const local = resolvePlaceFrozen({ query: input.query, limit: 5 }, options);
  if (local.places.length)
    return { ...local, basis: "local_catalog", externalRequest: false };
  const coverage =
    "Madrid-region bounding box, not an administrative boundary. Coordinate/address estimates from OSM, not entrances or accessibility guarantees. No autocomplete, bulk lookup or private/confidential addresses.";
  if (!input.allowExternal)
    return {
      status: "confirmation_required",
      reason: "public_address_external_lookup_consent_required",
      places: [],
      coverage,
    };
  const words = folded(input.query)
    .replace(/[^a-z0-9 ]/g, " ")
    .replace(/\b(calle|de|c|numero|madrid)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const found = geocodes
    .filter((entry) => words.includes(entry.match))
    .map(({ match: _match, ...entry }) => ({
      ...entry,
      precision: "address_point_or_building",
      sourceUrl: `https://www.openstreetmap.org/${entry.externalId}`,
    }));
  return {
    status: found.length ? "found" : "not_found",
    places: found,
    ambiguous: found.length > 1,
    requiresConfirmation: true,
    basis: "external_geocoder",
    cached: false,
    coverage,
    provenance: {
      provider: "synthetic-geocoder",
      fetchedAt: at(-1),
      ageSeconds: 1,
      attribution: "© OpenStreetMap contributors",
      licence: "ODbL",
      termsUrl: "https://www.openstreetmap.org/copyright",
      coordinatesAreEstimates: true,
    },
  };
}

function entityTimes(job: JobId, options: ObservationOptions) {
  if (job === "bicimad")
    return stationsOf(options).map((station) => station.observedAt);
  if (job === "madrid-air")
    return airReadings(ageOf(options.ages, job) ?? 0).map(
      (reading) => reading.observedAt,
    );
  return null;
}
export function sourceHealthFrozen(
  source: SourceId | undefined,
  options: ObservationOptions,
) {
  const sources = sourceCatalog
    .filter((entry) => !source || entry.id === source)
    .map((entry) => {
      const streams = Object.entries(jobPolicies)
        .filter(([, policy]) => policy.source === entry.id)
        .map(([id, policy]) => {
          const job = id as JobId;
          const state = collection(options.ages, job);
          const times = state ? entityTimes(job, options) : null;
          return {
            id: job,
            status: state?.freshness.status ?? "not_initialized",
            freshness:
              state?.freshness ?? getFreshness(null, policy.maxAge, frozenNow),
            freshnessScope: "collection_timestamp_only",
            entityCoverage:
              state && times
                ? temporalCoverage(
                    state.provenance,
                    times,
                    policy.maxAge,
                    frozenNow,
                  )
                : null,
            provenance: state?.provenance ?? null,
            error:
              state?.freshness.status === "fresh" ? null : "upstream_timeout",
          };
        });
      const fresh = streams.every(
        (stream) =>
          stream.status === "fresh" &&
          (!stream.entityCoverage || stream.entityCoverage.status === "fresh"),
      );
      return {
        ...entry,
        capability: streams.length
          ? "dynamic_observations"
          : entry.id === "crtm"
            ? "static_catalog_and_timetable"
            : "static_routing_input_not_verified_here",
        status: streams.length
          ? fresh
            ? "fresh"
            : "partial_or_unavailable"
          : entry.id === "crtm"
            ? "partial_or_expired_static_coverage"
            : "not_implemented",
        streams,
      };
    });
  return {
    asOf: at(0),
    liveDataReady: sources.some((entry) =>
      entry.streams.some((stream) => stream.status === "fresh"),
    ),
    ingestionEnabled: true,
    activeUntil: at(900),
    activityWindow: "active",
    workers: [{ lane: "ingestion", lastSeenAt: at(-8), state: "running" }],
    sources,
  };
}

const partialEvidence =
  "Partial stored evidence, not a service-normality verdict. Missing, stale or empty notices do not establish normal operation, accessibility or complete network coverage. No providers were queried by this tool.";
export function snapshotFrozen(
  source: SourceId | undefined,
  options: ObservationOptions,
) {
  const health = sourceHealthFrozen(source, options);
  return {
    asOf: health.asOf,
    readCompletedAt: health.asOf,
    status: "partial_coverage",
    components: health.sources.map((entry) => ({
      source: entry.id,
      status: entry.status,
      capability: entry.capability,
      streams: entry.streams,
    })),
    activityWindow: health.activityWindow,
    workers: health.workers,
    warning: partialEvidence,
    temporalScope:
      "Each component retains its own observation/ingestion times and entityCoverage. This is not an atomic historical replay or a synchronized live picture.",
  };
}
export function networkStatusFrozen(
  source: "renfe" | "emt" | "crtm" | "dgt" | undefined,
  options: ObservationOptions,
) {
  const view = snapshotFrozen(source, options);
  return {
    ...view,
    components: view.components.filter((entry) =>
      ["renfe", "emt", "crtm", "dgt"].includes(entry.source),
    ),
    scope:
      "Transport networks and DGT road incidents; source availability is not network operating status.",
  };
}
