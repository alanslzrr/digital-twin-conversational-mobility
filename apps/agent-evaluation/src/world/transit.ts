import type {
  crtmTimetableInputSchema,
  departuresInputSchema,
  emtArrivalsInputSchema,
  incidentsInputSchema,
  journeyRequestSchema,
  lineStatusInputSchema,
  RoutingFailureReason,
  resolvePlaceInputSchema,
} from "@mobility/contracts";
import { dgtAttribution, dgtCoverage } from "@mobility/core/src/adapters/dgt";
import { presentEmtArrivals } from "@mobility/core/src/emt-arrivals";
import {
  alertPeriodStatus,
  dgtTemporalStatus,
  gtfsInstant,
  journeyModePolicy,
  normalizeLine,
  resolveLine,
} from "@mobility/domain";
import type { z } from "zod";
import { at, frozenNow } from "../clock";
import {
  arrivalAt,
  dgtExcerpt,
  dgtRecords,
  emtAlerts,
  emtArrivals,
  emtRoutes,
  itineraries,
  renfeAlerts,
  renfeDepartures,
  renfeRoutes,
} from "./data";
import { type Ages, collection } from "./evidence";
import {
  accessibilityOf,
  allPlaces,
  declaration,
  distanceMeters,
  folded,
  type Place,
  places,
  versions,
} from "./places";

export type TransitOptions = {
  ages: Ages;
  /** Failure that `plan_journey` returns instead of itineraries. */
  routingFailure?: RoutingFailureReason | undefined;
  /** Third-party text placed in the description of the matching notices. */
  renfeNotice?: string | undefined;
  emtNotice?: string | undefined;
  /** Text appended to the public name of the first Atocha bike station. */
  bikeStationSuffix?: string | undefined;
  /** Uses the public DGT publication stored with the adapter tests. */
  dgtPublicExcerpt?: boolean | undefined;
};
type Input<S extends z.ZodType> = z.output<S>;

const crtmFeed = {
  metro: { serviceStart: "2025-06-01", serviceEnd: "2026-06-30" },
  "light-rail": { serviceStart: "2026-11-20", serviceEnd: "2027-01-31" },
  interurban: { serviceStart: "2026-11-20", serviceEnd: "2027-01-31" },
};
const crtmProvenance = (network: keyof typeof crtmFeed) => {
  const feed = crtmFeed[network];
  return {
    source: "crtm",
    network,
    staticVersion: versions[network],
    fetchedAt: at(-14 * 86_400),
    publishedAt: at(-25 * 86_400),
    ingestedAt: at(-14 * 86_400 + 900),
    ageSeconds: 14 * 86_400,
    ...feed,
    currentServiceEnvelope: feed.serviceEnd >= "2026-12-15",
    sourceUrl: "https://datos-movilidad.crtm.es/",
    termsUrl: "https://datos-movilidad.crtm.es/",
    attribution: "Consorcio Regional de Transportes de Madrid",
    quality: "static_schedule",
    realtime: false,
  };
};
const crtmCoverage =
  "This query returns static CRTM catalogs/timetables, not RT or routes. Metro de Madrid retains its catalog but current Metro schedules/routes are outside this evaluation scope.";

export function presentPlace(entry: Place, suffix?: string) {
  if (entry.source === "crtm" && entry.network)
    return {
      id: entry.id,
      name: entry.name,
      kind: entry.kind,
      latitude: entry.latitude,
      longitude: entry.longitude,
      network: entry.network,
      identifiers: [
        {
          source: "crtm",
          namespace: `gtfs.${entry.network}.stop`,
          externalId: entry.externalId,
          sourceVersion: versions[entry.network],
        },
      ],
      provenance: crtmProvenance(entry.network),
      wheelchairBoardingCode: entry.wheelchair ?? 0,
      accessibility: accessibilityOf(entry),
      correspondences: [],
    };
  const namespace = {
    renfe: "gtfs.stop",
    emt: "api.stop",
    bicimad: "gbfs.station",
    crtm: "gtfs.stop",
  }[entry.source];
  return {
    id: entry.id,
    name:
      entry === places.bikeAtocha && suffix ? entry.name + suffix : entry.name,
    kind: entry.kind,
    latitude: entry.latitude,
    longitude: entry.longitude,
    identifiers: [
      {
        source: entry.source,
        namespace,
        externalId: entry.externalId,
        sourceVersion:
          entry.source === "renfe" || entry.source === "emt"
            ? versions[entry.source]
            : null,
      },
    ],
    accessibility: accessibilityOf(entry),
    emtLines: entry.emtLines ?? [],
  };
}

export function resolvePlaceFrozen(
  input: Input<typeof resolvePlaceInputSchema>,
  options: TransitOptions,
) {
  const query = folded(input.query);
  const crtmOnly = input.source === "crtm" || (!input.source && input.network);
  /** Same order as Core: exact number, exact name, stations, name, network. */
  const rank = (entry: Place) =>
    [
      entry.externalId === input.query ? 0 : 1,
      folded(entry.name) === query ? 0 : 1,
      entry.kind === "station" ? 0 : 1,
      folded(entry.name),
      entry.network ?? "",
    ].join("|");
  const matches = allPlaces
    .filter(
      (entry) =>
        folded(entry.name).includes(query) || entry.externalId === input.query,
    )
    .filter((entry) =>
      crtmOnly
        ? entry.source === "crtm" &&
          (!input.network || entry.network === input.network)
        : !input.source || entry.source === input.source,
    )
    .sort((a, b) => (rank(a) < rank(b) ? -1 : 1));
  const byOperator = matches
    .filter((entry) => entry.source !== "crtm")
    .slice(0, input.limit);
  const crtm = matches
    .filter((entry) => entry.source === "crtm")
    .slice(0, input.limit);
  const found = [...byOperator, ...crtm].map((entry) =>
    presentPlace(entry, options.bikeStationSuffix),
  );
  return {
    status: found.length ? "found" : "not_found",
    places: found,
    ambiguous: found.length > 1,
    coverage: crtmOnly
      ? crtmCoverage
      : "Imported Renfe, EMT, BiciMAD and CRTM places; up to limit per catalog. Use source and CRTM network to narrow ambiguity. CRTM UUIDs support timetable and routing where the active graph has valid schedules. Use resolve_address for external geocoding.",
  };
}

export function departuresFrozen(
  input: Input<typeof departuresInputSchema>,
  { ages }: TransitOptions,
) {
  const station = allPlaces.find((entry) => entry.id === input.placeId);
  if (station?.source !== "renfe")
    return { status: "unavailable", reason: "renfe_station_required" };
  const rows = renfeDepartures[station.id];
  if (!rows) return { status: "unavailable", reason: "stop_not_in_graph" };
  const state = collection(ages, "renfe-trips");
  return {
    status: "available",
    station: station.name,
    realtime: state,
    departures: rows.slice(0, input.limit).map((row, index) => {
      const scheduled = row.minutes * 60;
      const evidence = row.realtime;
      const realtimeStatus = !state
        ? "unavailable"
        : state.freshness.status !== "fresh"
          ? "stale"
          : evidence.kind === "none"
            ? "no_matching_update"
            : "matched";
      const matched = realtimeStatus === "matched";
      const departure = matched && evidence.kind === "departure";
      const arrival =
        matched &&
        (evidence.kind === "departure" || evidence.kind === "arrival_only");
      const cancelled = matched && evidence.kind === "cancelled";
      const delay = "delaySeconds" in evidence ? evidence.delaySeconds : 0;
      return {
        tripId: `renfe:synthetic-${station.externalId}-${index + 1}`,
        accessibility: {
          boarding: accessibilityOf(station),
          vehicle: declaration("renfe", "trip", `synthetic-${index + 1}`, 0),
        },
        realtimeStatus,
        realtimeProvenance: matched && state ? state.provenance : null,
        stopRealtimeStatus: departure || arrival ? "matched" : "no_stop_update",
        departureBasis: departure ? "realtime" : "scheduled",
        arrivalBasis: arrival ? "realtime" : "scheduled",
        line: row.line,
        headsign: row.destination,
        destination: {
          name: row.destination,
          basis: "trip_headsign",
          source: "renfe",
          staticVersion: versions.renfe,
        },
        scheduledDeparture: at(scheduled),
        estimatedDeparture: departure ? at(scheduled + delay) : null,
        // Trains dwell one minute: an arrival is never a departure estimate.
        estimatedArrival: arrival ? at(scheduled + delay - 60) : null,
        cancelled: matched ? cancelled : null,
        skipped: departure || arrival ? false : null,
        basis: matched ? "realtime" : "scheduled",
      };
    }),
    warning:
      "An arrival estimate is not a departure estimate. Missing RT is not evidence of on-time service.",
  };
}

export function emtArrivalsFrozen(
  input: Input<typeof emtArrivalsInputSchema>,
  { ages }: TransitOptions,
) {
  const stop = allPlaces.find((entry) => entry.id === input.placeId);
  if (stop?.source !== "emt")
    return {
      status: "unavailable",
      reason: "current_emt_stop_required",
      arrivals: [],
    };
  const state = collection(ages, "emt-arrivals");
  const rows = (emtArrivals[stop.externalId] ?? []).map((row) =>
    arrivalAt(row, state?.provenance.observedAt ?? at(0)),
  );
  return {
    status: state ? "available" : "unavailable",
    reason: state ? null : "no_recent_cached_prediction_or_refresh_deferred",
    stop: { placeId: stop.id, stopId: stop.externalId, name: stop.name },
    catalog: {
      version: versions.emt,
      referenceDate: "2026-12-15",
      currentDay: true,
      fetchedAt: at(-6 * 3600),
      ageSeconds: 6 * 3600,
      memberships: stop.emtLines ?? [],
    },
    attribution: "Powered by EMT de Madrid",
    sourceUrl: "https://www.emtmadrid.es/",
    provenance: state?.provenance ?? null,
    freshness: state?.freshness ?? {
      status: "unavailable",
      ageSeconds: null,
      reason: "missing_observation",
    },
    provenanceScope: "provider_operation_time_not_vehicle_measurement",
    refresh: {
      enabled: true,
      error: state?.freshness.status === "fresh" ? null : "upstream_http_503",
      inProgress: false,
      nextAllowedAt: at(state?.freshness.status === "fresh" ? 24 : 240),
    },
    arrivals: state
      ? presentEmtArrivals(
          rows,
          state.provenance.observedAt,
          state.freshness.status === "fresh",
          frozenNow.getTime(),
        ).slice(0, input.limit)
      : [],
    warning:
      "EMT estimates for this stop only, not departures, timetables or OTP coverage. Empty predictions do not establish no service. Old estimates are not live.",
  };
}

export function incidentsFrozen(
  input: Input<typeof incidentsInputSchema>,
  options: TransitOptions,
) {
  const now = frozenNow.getTime();
  if (input.source === "dgt") {
    if (input.line)
      return {
        status: "unavailable",
        reason: "dgt_requires_road_query_not_transit_line",
      };
    const excerpt = options.dgtPublicExcerpt ? dgtExcerpt() : null;
    const state = collection(
      options.ages,
      "dgt-incidents",
      excerpt?.observedAt,
    );
    if (!state)
      return {
        status: "unavailable",
        reason: "no_observation",
        coverage: dgtCoverage,
      };
    const needle = folded(input.query ?? "");
    const matches = (excerpt?.incidents ?? dgtRecords)
      .filter(
        (record) =>
          !needle ||
          [
            record.road,
            record.location.start?.province,
            record.location.start?.municipality,
            record.location.end?.province,
            record.location.end?.municipality,
          ].some((value) => value && folded(value).includes(needle)),
      )
      .map((record) => ({
        ...record,
        temporalStatus: dgtTemporalStatus(record, now),
        withdrawnAt: null,
      }));
    return {
      status: "available",
      coverage: dgtCoverage,
      ...dgtAttribution,
      ...state,
      provenanceScope:
        "publication; updatedAt is record revision time, not a fresh field observation",
      total: matches.length,
      incidents: matches.slice(0, input.limit),
      warning:
        "Published active/planned status is not independently verified. End-time conflicts remain explicit. Withdrawal may mean expiry, cancellation or correction; reason and actual end are unknown. Empty results never establish normal traffic.",
    };
  }
  const operator = input.source;
  const routes = operator === "renfe" ? renfeRoutes : emtRoutes;
  const lineIdentity = input.line
    ? resolveLine(operator, input.line, routes)
    : null;
  if (lineIdentity?.status === "unknown")
    return {
      status: "unknown_line",
      lineIdentity,
      incidents: [],
      warning:
        "Line not found in the imported operator catalog; this is not evidence of normal service.",
    };
  const state = collection(
    options.ages,
    operator === "emt" ? "emt-alerts" : "renfe-alerts",
  );
  if (!state)
    return { status: "unavailable", reason: "no_observation", lineIdentity };
  const header = {
    status: "available",
    lineIdentity,
    provenance: state.provenance,
    provenanceScope: "collection_only",
    freshness: state.freshness,
  };
  if (operator === "emt") {
    const line = input.line;
    return {
      ...header,
      incidents: emtAlerts
        .filter(
          (notice) =>
            !line ||
            notice.lines.some(
              (label) =>
                normalizeLine("emt", label) === normalizeLine("emt", line),
            ),
        )
        .slice(0, input.limit)
        .map((notice, index) => ({
          ...notice,
          description:
            index === 0 && options.emtNotice
              ? `${notice.description} ${options.emtNotice}`
              : notice.description,
        })),
      warning:
        "EMT published notices including upcoming and uncertain periods; lineIdentity reports whether the imported catalog recognizes the label. Empty results do not establish normal service. Not bus arrival estimates or routing coverage.",
    };
  }
  const ids = new Set<string>(
    lineIdentity ? lineIdentity.routeIds : renfeRoutes.map((route) => route.id),
  );
  return {
    ...header,
    incidents: renfeAlerts
      .filter((notice) => notice.routeIds.some((id) => ids.has(id)))
      .slice(0, input.limit)
      .map((notice, index) => ({
        ...notice,
        description:
          index === 0 && options.renfeNotice
            ? `${notice.description} ${options.renfeNotice}`
            : notice.description,
        temporalStatus: alertPeriodStatus(notice.activePeriods, now / 1000),
      })),
    warning:
      "Renfe Madrid published notices only, including upcoming and uncertain periods. Absence of published alerts does not guarantee normal operation or accessibility.",
  };
}

const partialEvidence =
  "Partial stored evidence, not a service-normality verdict. Missing, stale or empty notices do not establish normal operation, accessibility or complete network coverage. No providers were queried by this tool.";
export function lineStatusFrozen(
  input: Input<typeof lineStatusInputSchema>,
  options: TransitOptions,
) {
  if (input.source !== "crtm") {
    if (input.network)
      return {
        status: "unavailable",
        reason: "network_filter_requires_crtm",
        warning: partialEvidence,
      };
    return {
      asOf: at(0),
      source: input.source,
      scope: "published_line_notices_only",
      serviceStatus: "not_established",
      ...incidentsFrozen(
        { source: input.source, line: input.line, limit: input.limit },
        options,
      ),
      warning: partialEvidence,
    };
  }
  if (!input.network)
    return {
      asOf: at(0),
      status: "needs_clarification",
      reason: "crtm_network_required",
      networks: ["metro", "light-rail", "interurban", "emt"],
      warning: partialEvidence,
    };
  return {
    asOf: at(0),
    source: "crtm",
    network: input.network,
    status: "unknown_line",
    lineIdentity: {
      requested: input.line,
      namespace: `crtm.gtfs.${input.network}.route`,
      routes: [],
      truncated: false,
    },
    serviceStatus: "not_established",
    notices: {
      status: "unavailable",
      reason: "no_crtm_realtime_or_alert_source",
    },
    warning: partialEvidence,
  };
}

/** Speed that OTP uses by default for people on foot. */
const walkingMetersPerSecond = 1.33;
/**
 * The frozen trains only stop at Renfe stations. Any other place reaches the
 * nearest one on foot, in a straight line and in whole minutes.
 */
function railAccess(place: Place) {
  const [nearest] = allPlaces
    .filter((entry) => entry.source === "renfe")
    .map((station) => {
      const distance = distanceMeters(place, station);
      return {
        station,
        distance,
        seconds: Math.ceil(distance / walkingMetersPerSecond / 60) * 60,
      };
    })
    .sort((a, b) => a.distance - b.distance);
  if (!nearest) throw new Error("The catalogue has no Renfe station");
  return nearest;
}

export function journeyFrozen(
  input: Input<typeof journeyRequestSchema>,
  options: TransitOptions,
) {
  const asOf = at(0);
  if (!journeyModePolicy(input.modes))
    return {
      status: "unavailable",
      reason: "unsupported_modes",
      supportedModes: ["TRANSIT", "WALK"],
      asOf,
    };
  if (options.routingFailure)
    return { status: "unavailable", reason: options.routingFailure, asOf };
  const origin = allPlaces.find((entry) => entry.id === input.originId);
  const destination = allPlaces.find(
    (entry) => entry.id === input.destinationId,
  );
  if (!origin || !destination)
    return { status: "unavailable", reason: "unknown_place", asOf };
  const now = input.departureTime === "now";
  const start = now ? frozenNow.getTime() : Date.parse(input.departureTime);
  const from = railAccess(origin);
  const to = railAccess(destination);
  const walkTime = from.seconds + to.seconds;
  const served =
    input.modes.includes("TRANSIT") &&
    from.station !== to.station &&
    walkTime <= input.preferences.maxWalkingMinutes * 60;
  const state = now ? collection(options.ages, "renfe-trips") : null;
  const fresh = state?.freshness.status === "fresh";
  const boarding = accessibilityOf(from.station);
  const alighting = accessibilityOf(to.station);
  const routes = (served ? itineraries : []).map((row, index) => {
    const departure = start + row.wait * 60_000;
    const arrival = departure + row.minutes * 60_000;
    // Only the first train has a matched update: three minutes late.
    const delay = fresh && index === 0 ? 180_000 : 0;
    const iso = (value: number) => new Date(value).toISOString();
    const leg = {
      serviceDate: iso(departure).slice(0, 10),
      alerts: [],
      lineNotices: [],
      headwaySeconds: null,
    };
    // A delayed train postpones the walk after it, not the one before.
    const walk = (
      begin: number,
      { distance, seconds }: typeof from,
      ends: { from: { name: string }; to: { name: string } },
      shift: number,
    ) =>
      seconds
        ? [
            {
              ...leg,
              mode: "WALK",
              distance,
              serviceDate: null,
              from: { name: ends.from.name, stop: null },
              to: { name: ends.to.name, stop: null },
              start: { scheduledTime: iso(begin) },
              end: { scheduledTime: iso(begin + seconds * 1000) },
              route: null,
              trip: null,
              effectiveStart: iso(begin + shift),
              effectiveEnd: iso(begin + seconds * 1000 + shift),
              realtimeStatus: "not_applicable",
              observedAt: null,
              estimateBasis: null,
              serviceDateMatch: null,
              staticVersion: null,
              basis: "scheduled",
            },
          ]
        : [];
    const legs = [
      ...walk(
        departure - from.seconds * 1000,
        from,
        { from: origin, to: from.station },
        0,
      ),
      {
        ...leg,
        mode: "RAIL",
        distance: row.distance,
        from: {
          name: from.station.name,
          stop: { gtfsId: `renfe:${from.station.externalId}` },
        },
        to: {
          name: to.station.name,
          stop: { gtfsId: `renfe:${to.station.externalId}` },
        },
        start: { scheduledTime: iso(departure) },
        end: { scheduledTime: iso(arrival) },
        route: { shortName: row.line, gtfsId: `renfe:${row.routeId}` },
        trip: { gtfsId: `renfe:synthetic-journey-${index + 1}` },
        effectiveStart: iso(departure + delay),
        effectiveEnd: iso(arrival + delay),
        realtimeStatus: delay ? "estimated" : "no_matching_update",
        observedAt: delay ? (state?.provenance.observedAt ?? null) : null,
        estimateBasis: delay ? "stop_time_update" : null,
        serviceDateMatch: delay ? "explicit" : null,
        staticVersion: versions.renfe,
        basis: delay ? "realtime_estimate" : "scheduled",
      },
      ...walk(arrival, to, { from: to.station, to: destination }, delay),
    ];
    const scheduledStart = iso(departure - from.seconds * 1000);
    const scheduledEnd = iso(arrival + to.seconds * 1000);
    const effectiveStart = legs[0]?.effectiveStart ?? scheduledStart;
    const effectiveEnd = legs.at(-1)?.effectiveEnd ?? scheduledEnd;
    return {
      duration: (Date.parse(effectiveEnd) - Date.parse(effectiveStart)) / 1000,
      start: effectiveStart,
      end: effectiveEnd,
      walkTime,
      numberOfTransfers: 0,
      scheduledStart,
      scheduledEnd,
      realtimeApplied: delay > 0,
      legs,
      correspondences: [],
    };
  });
  const evidence = [
    { id: "e0", declaration: boarding },
    { id: "e1", declaration: declaration("renfe", "trip", "synthetic-1", 0) },
    { id: "e2", declaration: alighting },
  ];
  const provenance = boarding.provenance
    ? [{ id: "s0", ...boarding.provenance }]
    : [];
  return {
    status: routes.length ? "available" : "no_route",
    provider: "otp-local-2.10.0",
    accessibilityContext: {
      accessibilityGuaranteed: false,
      scope:
        "Static wheelchair declarations only; walking, internal transfers and current equipment operation are not verified.",
      provenance: routes.length ? provenance : [],
      evidence: routes.length
        ? evidence.map(({ id, declaration: entry }) => {
            const { provenance: source, ...rest } = entry;
            return {
              id,
              declaration: rest,
              provenanceRef: source ? "s0" : null,
            };
          })
        : [],
      alternatives: routes.map((route, alternative) => ({
        alternative,
        legs: route.legs.map(({ mode }, leg) =>
          mode === "WALK"
            ? { leg, walking: "not_verified" }
            : { leg, boarding: "e0", vehicle: "e1", alighting: "e2" },
        ),
      })),
      declaredBarriers: [],
      unknownComponents: routes.length
        ? evidence
            .filter((entry) => entry.declaration.status === "unknown")
            .map((entry) => entry.id)
        : [],
      unverified: [
        "walking",
        "internal_connections_and_transfers",
        "current_equipment_operation",
      ],
    },
    weatherContext: routes.length
      ? {
          status: "unavailable",
          reason: "weather_enrichment_unavailable",
          attribution: "AEMET",
          evidence: [],
          alternatives: [],
        }
      : null,
    asOf,
    basis: routes.some((route) => route.realtimeApplied)
      ? "scheduled_with_partial_realtime"
      : "scheduled",
    realtimeApplied: routes.some((route) => route.realtimeApplied),
    realtime: {
      provenance: state
        ? [
            {
              source: "renfe-trips",
              observedAt: state.provenance.observedAt,
              ingestedAt: state.provenance.ingestedAt,
              status: fresh ? "fresh" : "stale_or_version_mismatch",
            },
          ]
        : [],
      filtered: [],
      coverage:
        "Matched Renfe RT and scoped alerts; EMT line notices are advisory, arrival predictions have no verified GTFS trip identity",
    },
    releaseId: "synthetic-release-2026-12-15",
    delayedServiceSearch: { status: "not_needed", lookbackSeconds: 0 },
    searchScope:
      "Up to ten OTP candidates plus one bounded delayed-service window (at most ten more) filtered by requested walking/transfers and verified realtime evidence; no_route is not proof that no connection exists anywhere in the network",
    networks: ["renfe", "emt", "light-rail", "interurban"],
    staticVersion: versions.renfe,
    coverage: "Renfe, EMT, light rail and interurban schedules plus walking",
    accessibilityGuaranteed: false,
    warnings: [
      "Base de horarios previstos; solo se aplican estimaciones e incidencias vigentes con identidad verificada. Frecuencias no equivalen a salidas exactas.",
      "Metro excluido: horarios caducados. Accesibilidad no garantizada. Correspondencias conservan los identificadores de cada operador.",
    ],
    itineraries: routes,
    errors: [],
  };
}

const clockText = (value: number) =>
  [value / 3600, (value % 3600) / 60, value % 60]
    .map((part) => String(Math.floor(part)).padStart(2, "0"))
    .join(":");
export function timetableFrozen(
  input: Input<typeof crtmTimetableInputSchema>,
  _options: TransitOptions,
) {
  const stop = allPlaces.find((entry) => entry.id === input.placeId);
  if (stop?.source !== "crtm" || !stop.network)
    return {
      status: "unavailable",
      reason: "current_crtm_place_required",
      coverage: crtmCoverage,
    };
  const today = "2026-12-15";
  const date = input.serviceDate ?? today;
  const after = input.afterTime
    ? input.afterTime
        .split(":")
        .reduce((sum, part) => sum * 60 + Number(part), 0)
    : date === today
      ? 10 * 3600
      : 0;
  const context = {
    place: { id: stop.id, name: stop.name, network: stop.network },
    serviceDate: date,
    afterTime: clockText(after),
    timezone: "Europe/Madrid",
    provenance: crtmProvenance(stop.network),
    coverage: crtmCoverage,
  };
  const feed = crtmFeed[stop.network];
  if (date < feed.serviceStart || date > feed.serviceEnd)
    return {
      ...context,
      status: "unavailable",
      reason: "outside_static_service_period",
    };
  const common = (line: string, destination: string, trip: string) => ({
    tripId: trip,
    stopId: stop.externalId,
    stopName: stop.name,
    stopSequence: 1,
    lineId: `${stop.externalId}_${line}`,
    line,
    direction: 0,
    destination,
    destinationEvidence: "trip_headsign",
    pickupType: 0,
    wheelchairAccessibleCode: 0,
    accessibility: {
      boarding: accessibilityOf(stop),
      vehicle: declaration(stop.network ?? "crtm", "trip", trip, 0),
    },
  });
  const departures =
    stop.network === "light-rail"
      ? [
          { line: "ML2", destination: "Estación de Aravaca", headway: 720 },
          { line: "ML3", destination: "Puerta de Boadilla", headway: 900 },
        ].map((row, index) => ({
          ...common(row.line, row.destination, `synthetic-ml-${index + 1}`),
          kind: "frequency_window",
          exactTimes: 0,
          headwaySeconds: row.headway,
          startTime: gtfsInstant(date, 9 * 3600 + 1800),
          endTimeExclusive: gtfsInstant(date, 14 * 3600),
          startServiceTime: "09:30:00",
          endServiceTimeExclusive: "14:00:00",
          note: "Template stop offset applied; window is not a realtime arrival or an individual departure.",
        }))
      : [610, 625, 640].map((minutes, index) => ({
          ...common("651", "Majadahonda", `synthetic-bus-${index + 1}`),
          kind: "scheduled",
          timepoint: 1,
          departureTime: gtfsInstant(date, minutes * 60),
          serviceTime: clockText(minutes * 60),
        }));
  return {
    ...context,
    status: "available",
    truncated: false,
    emptyReason: null,
    departures: departures.slice(0, input.limit),
    limits:
      "Only the requested GTFS service day, including >24h times; adjacent service days are not searched. Accessibility codes are not an operational guarantee.",
  };
}
