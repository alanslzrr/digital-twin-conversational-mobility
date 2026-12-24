import type { Provenance, SourceId } from "@mobility/contracts";
import { type JobId, jobPolicies } from "@mobility/domain";
import { getFreshness } from "@mobility/provenance";
import { at, frozenNow } from "../clock";

export type Dataset = JobId | "emt-arrivals";
/** Collection age in seconds, or null when nothing was ever observed. */
export type Ages = Partial<Record<Dataset, number | null>>;

const defaultAges: Record<Dataset, number> = {
  "dgt-incidents": 45,
  "emt-alerts": 95,
  "emt-arrivals": 6,
  "renfe-trips": 12,
  "renfe-alerts": 22,
  bicimad: 15,
  "madrid-air": 3600,
  "madrid-traffic": 240,
  "madrid-parking": 70,
  aemet: 3600,
};
const maxAges: Record<Dataset, number> = {
  ...(Object.fromEntries(
    Object.entries(jobPolicies).map(([id, policy]) => [id, policy.maxAge]),
  ) as Record<JobId, number>),
  "emt-arrivals": 30,
};
const sourceOf = (dataset: Dataset): SourceId =>
  dataset === "emt-arrivals" ? "emt" : jobPolicies[dataset].source;

export const ageOf = (ages: Ages, dataset: Dataset) =>
  ages[dataset] === undefined ? defaultAges[dataset] : ages[dataset];

/** Collection provenance and freshness with Core's own policies. */
export function collection(ages: Ages, dataset: Dataset, observedAt?: string) {
  const age = ageOf(ages, dataset);
  if (age === null) return null;
  const observed = observedAt ?? at(-age);
  const provenance = {
    source: sourceOf(dataset),
    observedAt: observed,
    ingestedAt: new Date(
      Math.min(Date.parse(observed) + 3000, frozenNow.getTime()),
    ).toISOString(),
    quality: "provisional",
    rawReference: `synthetic:${dataset}`,
  } satisfies Provenance;
  return {
    provenance,
    freshness: getFreshness(provenance, maxAges[dataset], frozenNow),
  };
}

/**
 * `parkingResult` reads the machine clock. It is synchronous, so the frozen
 * clock can stand in for the duration of the call.
 */
export function withFrozenClock<T>(action: () => T): T {
  const RealDate = globalThis.Date;
  class FrozenDate extends RealDate {
    constructor(...args: unknown[]) {
      if (args.length) super(...(args as [number]));
      else super(frozenNow.getTime());
    }
    static override now() {
      return frozenNow.getTime();
    }
  }
  globalThis.Date = FrozenDate as DateConstructor;
  try {
    return action();
  } finally {
    globalThis.Date = RealDate;
  }
}
