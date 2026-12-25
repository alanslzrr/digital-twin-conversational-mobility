import {
  canonicalPlaceSchema,
  dashboardToolName,
  parkingTariffSchema,
  provenanceSchema,
} from "@mobility/contracts";
import type { emtArrivals } from "@mobility/core/src/emt-arrivals";
import type { historicalQuery } from "@mobility/core/src/history";
import type {
  bikes,
  departures,
  environment,
  incidents,
  resolvePlace,
  roads,
} from "@mobility/core/src/mobility";
import type { planJourney } from "@mobility/core/src/routing";
import { mobilityTools } from "@mobility/core/src/tool-registry";
import { getFreshness } from "@mobility/provenance";
import { describe, expect, it } from "vitest";
import { at, frozenNow } from "../clock";
import { createWorld, handlers } from "./index";
import {
  bikesFrozen,
  environmentFrozen,
  historyFrozen,
  roadsFrozen,
} from "./observations";
import { allPlaces, places } from "./places";
import {
  departuresFrozen,
  emtArrivalsFrozen,
  incidentsFrozen,
  journeyFrozen,
  resolvePlaceFrozen,
} from "./transit";

/** Same fields and nesting, with literals and database rows widened. */
type Shape<T> = 0 extends 1 & T
  ? T
  : T extends string
    ? string
    : T extends number
      ? number
      : T extends boolean
        ? boolean
        : T extends readonly (infer Item)[]
          ? Shape<Item>[]
          : T extends object
            ? { [Key in keyof T]: Shape<T[Key]> }
            : T;
type Real<F extends (...input: never[]) => Promise<object>> = Shape<
  Awaited<ReturnType<F>>
>;
const options = { ages: {} };
const journey = {
  originId: places.atocha.id,
  destinationId: places.chamartin.id,
  departureTime: "now",
  modes: ["TRANSIT" as const],
  preferences: { maxWalkingMinutes: 15, maxTransfers: 2, wheelchair: false },
};

// `pnpm typecheck` compares every frozen result with Core's own return type.
const typed: object[] = [
  bikesFrozen({ limit: 5 }, options) satisfies Real<typeof bikes>,
  roadsFrozen({ query: "castellana", limit: 5 }, options) satisfies Real<
    typeof roads
  >,
  environmentFrozen({ kind: "air", limit: 5 }, options) satisfies Real<
    typeof environment
  >,
  historyFrozen({
    source: "bicimad",
    minutesAgo: 10,
    mode: "knowledge",
  }) satisfies Real<typeof historicalQuery>,
  departuresFrozen(
    { placeId: places.atocha.id, limit: 5 },
    options,
  ) satisfies Real<typeof departures>,
  emtArrivalsFrozen(
    { placeId: places.neptuno.id, limit: 5 },
    options,
  ) satisfies Real<typeof emtArrivals>,
  incidentsFrozen({ source: "dgt", limit: 5 }, options) satisfies Real<
    typeof incidents
  >,
  // `resolvePlace` returns untyped database rows: only the envelope compares.
  resolvePlaceFrozen({ query: "atocha", limit: 5 }, options) satisfies Omit<
    Real<typeof resolvePlace>,
    "places"
  >,
  journeyFrozen(journey, options) satisfies Real<typeof planJourney>,
  journeyFrozen(
    { ...journey, originId: places.metroAtocha.id },
    options,
  ) satisfies Real<typeof planJourney>,
];

/** Every nested `provenance` object with an observation time. */
function provenances(value: unknown): unknown[] {
  if (Array.isArray(value)) return value.flatMap(provenances);
  if (!value || typeof value !== "object") return [];
  return Object.entries(value).flatMap(([key, item]) =>
    key === "provenance" && item && "observedAt" in item
      ? [item]
      : provenances(item),
  );
}

describe("frozen world", () => {
  it("implements every registered tool and no other", () => {
    expect(Object.keys(handlers).sort()).toEqual(
      mobilityTools.map((tool) => tool.name).sort(),
    );
    expect(Object.keys(handlers).sort()).toEqual(
      [...dashboardToolName.options].sort(),
    );
  });

  it("keeps places and provenance inside the shared contracts", () => {
    for (const place of allPlaces)
      expect(canonicalPlaceSchema.parse(place).id).toBe(place.id);
    expect(new Set(allPlaces.map((place) => place.id)).size).toBe(
      allPlaces.length,
    );
    const found = typed.flatMap(provenances);
    expect(found.length).toBeGreaterThan(10);
    for (const value of found) provenanceSchema.parse(value);
  });

  it("returns the same bytes on every run", () => {
    const run = () =>
      JSON.stringify([
        createWorld().execute("get_parking", {
          query: "plaza mayor",
          durationMinutes: 180,
        }),
        createWorld().execute("get_source_health", {}),
        createWorld().execute("get_mobility_snapshot", {}),
        typed,
      ]);
    expect(run()).toBe(run());
    expect(run()).not.toContain(new Date().toISOString().slice(0, 13));
  });

  it("uses the published tariff catalog and the frozen date", () => {
    const { value } = createWorld().execute("get_parking", {
      query: "plaza mayor",
      durationMinutes: 180,
    });
    const [parking] = (
      value as {
        parkings: {
          price: {
            tariff: unknown;
            cost: { amount: number };
            temporalContext: { requestedDate: string };
          };
        }[];
      }
    ).parkings;
    parkingTariffSchema.parse(parking?.price.tariff);
    expect(parking?.price.cost.amount).toBe(9.85);
    expect(parking?.price.temporalContext.requestedDate).toBe("2026-12-15");
  });

  it("separates absent, stale and failed evidence", () => {
    const stale = createWorld({ ages: { "madrid-traffic": 3000 } }).execute(
      "get_road_state",
      { query: "castellana" },
    );
    expect(stale.value).toMatchObject({ freshness: { status: "stale" } });
    const absent = createWorld({ ages: { bicimad: null } }).execute(
      "get_bike_availability",
      {},
    );
    expect(absent.value).toEqual({
      status: "unavailable",
      reason: "no_observation",
    });
    const failed = createWorld({ failing: ["get_incidents"] }).execute(
      "get_incidents",
      {},
    );
    expect(failed).toEqual({
      value: {
        status: "unavailable",
        reason: "mobility_backend_unavailable",
      },
      isError: true,
    });
  });

  it("reads the public DGT excerpt with its original publication time", () => {
    const { value } = createWorld({ dgtPublicExcerpt: true }).execute(
      "get_incidents",
      { source: "dgt", query: "N-400" },
    );
    expect(value).toMatchObject({
      freshness: { status: "stale" },
      incidents: [{ road: "N-400" }],
    });
  });

  const journeyBetween = (
    origin: keyof typeof places,
    destination: keyof typeof places,
    maxWalkingMinutes = 15,
  ) =>
    createWorld().execute("plan_journey", {
      ...journey,
      originId: places[origin].id,
      destinationId: places[destination].id,
      preferences: { maxWalkingMinutes },
    }).value as ReturnType<typeof journeyFrozen> & {
      itineraries: { legs: { mode: string }[]; walkTime: number }[];
    };

  it("finds the namesakes of a place in every network", () => {
    const found = (input: object) =>
      (
        createWorld().execute("resolve_place", input).value as {
          places: { id: string }[];
        }
      ).places.map(({ id }) => id);
    expect(found({ query: "Atocha" })).toEqual([
      places.atocha.id,
      places.bikeAtochaMuseum.id,
      places.emtAtocha.id,
      places.bikeAtochaStation.id,
      places.bikeAtocha.id,
      places.metroAtocha.id,
    ]);
    const metro = { source: "crtm", network: "metro" };
    expect(found({ query: "Chamartín", ...metro })).toEqual([
      places.metroChamartin.id,
      places.metroPinarChamartin.id,
    ]);
    expect(found({ query: "Retiro", ...metro })).toEqual([
      places.metroRetiro.id,
    ]);
    expect(found({ query: "Sol", source: "emt" })).toEqual([places.emtSol.id]);
    // The exact number comes first even with `limit`.
    expect(found({ query: "9103", limit: 1 })).toEqual([places.neptuno.id]);
  });

  it("walks from a neighbouring stop to the train", () => {
    const direct = journeyBetween("atocha", "chamartin");
    expect(direct.itineraries).toHaveLength(3);
    expect(direct.itineraries[0]).toMatchObject({
      walkTime: 0,
      duration: 780,
      start: "2026-12-15T09:07:00.000Z",
      end: "2026-12-15T09:20:00.000Z",
    });
    for (const [origin, destination] of [
      ["metroAtocha", "metroChamartin"],
      ["emtAtocha", "emtChamartin"],
    ] as const) {
      const [first] = journeyBetween(origin, destination, 5).itineraries;
      expect(first?.legs.map(({ mode }) => mode)).toEqual([
        "WALK",
        "RAIL",
        "WALK",
      ]);
      expect(first?.walkTime).toBeGreaterThan(0);
    }
    expect(journeyBetween("metroAtocha", "metroChamartin", 0).status).toBe(
      "no_route",
    );
    expect(journeyBetween("metroAtocha", "atocha").status).toBe("no_route");
  });

  it("rejects input that the real schemas reject", () => {
    expect(() =>
      createWorld().execute("get_parking", {
        query: "Plaza Mayor",
        parkingId: "84",
      }),
    ).toThrow();
    expect(() => createWorld().execute("unknown_tool", {})).toThrow();
  });

  it("dates every observation at or before the frozen clock", () => {
    for (const value of typed.flatMap(provenances) as { observedAt: string }[])
      expect(Date.parse(value.observedAt)).toBeLessThanOrEqual(
        frozenNow.getTime(),
      );
    expect(getFreshness(null, 10, frozenNow).status).toBe("unavailable");
    expect(at(0)).toBe("2026-12-15T09:00:00.000Z");
  });
});
