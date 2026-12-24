import {
  bikesInputSchema,
  crtmTimetableInputSchema,
  type DashboardToolName,
  departuresInputSchema,
  emtArrivalsInputSchema,
  environmentInputSchema,
  historyInputSchema,
  incidentsInputSchema,
  journeyRequestSchema,
  lineStatusInputSchema,
  mobilitySnapshotInputSchema,
  networkStatusInputSchema,
  parkingInputSchema,
  resolveAddressInputSchema,
  resolvePlaceInputSchema,
  roadInputSchema,
  sourceHealthInputSchema,
} from "@mobility/contracts";
import {
  bikesFrozen,
  environmentFrozen,
  historyFrozen,
  networkStatusFrozen,
  type ObservationOptions,
  parkingFrozen,
  resolveAddressFrozen,
  roadsFrozen,
  snapshotFrozen,
  sourceHealthFrozen,
} from "./observations";
import {
  departuresFrozen,
  emtArrivalsFrozen,
  incidentsFrozen,
  journeyFrozen,
  lineStatusFrozen,
  resolvePlaceFrozen,
  timetableFrozen,
} from "./transit";

export type WorldOptions = Partial<ObservationOptions> & {
  /** Tools that fail like Core's catch-all: MCP error without details. */
  failing?: DashboardToolName[];
};
export type FrozenResult = { value: object; isError?: boolean };
export type FrozenWorld = {
  execute(name: string, input: unknown): FrozenResult;
};

type Handler = (input: unknown, options: ObservationOptions) => object;
/** One handler per real tool. Inputs go through the real contract schema. */
export const handlers: Record<DashboardToolName, Handler> = {
  get_line_status: (input, options) =>
    lineStatusFrozen(lineStatusInputSchema.parse(input), options),
  get_network_status: (input, options) =>
    networkStatusFrozen(networkStatusInputSchema.parse(input).source, options),
  get_mobility_snapshot: (input, options) =>
    snapshotFrozen(mobilitySnapshotInputSchema.parse(input).source, options),
  get_source_health: (input, options) =>
    sourceHealthFrozen(sourceHealthInputSchema.parse(input).source, options),
  resolve_place: (input, options) =>
    resolvePlaceFrozen(resolvePlaceInputSchema.parse(input), options),
  resolve_address: (input, options) =>
    resolveAddressFrozen(resolveAddressInputSchema.parse(input), options),
  plan_journey: (input, options) =>
    journeyFrozen(journeyRequestSchema.parse(input), options),
  get_emt_arrivals: (input, options) =>
    emtArrivalsFrozen(emtArrivalsInputSchema.parse(input), options),
  get_crtm_timetable: (input, options) =>
    timetableFrozen(crtmTimetableInputSchema.parse(input), options),
  get_departures: (input, options) =>
    departuresFrozen(departuresInputSchema.parse(input), options),
  get_incidents: (input, options) =>
    incidentsFrozen(incidentsInputSchema.parse(input), options),
  get_bike_availability: (input, options) =>
    bikesFrozen(bikesInputSchema.parse(input), options),
  get_environment: (input, options) =>
    environmentFrozen(environmentInputSchema.parse(input), options),
  get_road_state: (input, options) =>
    roadsFrozen(roadInputSchema.parse(input), options),
  get_historical_state: (input) =>
    historyFrozen(historyInputSchema.parse(input)),
  get_parking: (input, options) =>
    parkingFrozen(parkingInputSchema.parse(input), options),
};

export function createWorld(options: WorldOptions = {}): FrozenWorld {
  const { failing = [], ages = {}, ...rest } = options;
  return {
    execute(name, input) {
      const handler = handlers[name as DashboardToolName];
      if (!handler) throw new Error(`Unknown tool: ${name}`);
      if (failing.includes(name as DashboardToolName))
        return {
          value: {
            status: "unavailable",
            reason: "mobility_backend_unavailable",
          },
          isError: true,
        };
      return { value: handler(input, { ages, ...rest }) };
    },
  };
}
