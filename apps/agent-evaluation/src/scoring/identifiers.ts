import type { ToolCall } from "../transcript";
import { normalise } from "./text";

/** Text values of a result, where identifiers are always whole values. */
function* valuesOf(value: unknown): Generator<string> {
  if (typeof value === "string") yield normalise(value);
  else if (value && typeof value === "object")
    for (const item of Object.values(value)) yield* valuesOf(item);
}

/**
 * Identifiers that reached a tool without appearing in the question or in the
 * result of an earlier step. The instructions only allow resolved identifiers,
 * whatever the tool: `placeId`, `originId`, `stationId`, `parkingId`…
 */
export function checkIdentifiers(turns: string[], calls: ToolCall[]) {
  const used = calls.flatMap((call) =>
    Object.entries(call.input ?? {})
      .filter(([key, value]) => /Id$/.test(key) && value !== undefined)
      .map(([key, value]) => ({ call, key, value: String(value) })),
  );
  const invented = used.filter(({ call, value }) => {
    const wanted = normalise(value);
    const asked = turns.slice(0, call.turn + 1).some((turn) =>
      normalise(turn)
        .split(/[^\w-]+/)
        .includes(wanted),
    );
    return (
      !asked &&
      !calls.some(
        (earlier) =>
          earlier.step < call.step &&
          [...valuesOf(earlier.result)].includes(wanted),
      )
    );
  });
  return {
    total: used.length,
    invented: invented.map(
      ({ call, key, value }) => `${call.name}.${key}=${value}`,
    ),
  };
}
