import { describe, expect, it } from "vitest";
import { transcriptOf } from "./transcript";

const requested = (stepIndex: number, ...names: string[]) => ({
  type: "actions.requested",
  data: {
    stepIndex,
    actions: names.map((name) => ({
      callId: `${stepIndex}-${name}`,
      toolName: `mobility__${name}`,
      input: {},
    })),
  },
});

describe("transcript", () => {
  it("gives one step to parallel calls, also across events and turns", () => {
    const { calls } = transcriptOf(
      [
        { type: "turn.started" },
        requested(0, "resolve_place"),
        requested(0, "get_incidents"),
        requested(1, "plan_journey"),
        { type: "turn.started" },
        requested(0, "get_parking", "get_departures"),
      ],
      2,
    );
    expect(calls.map(({ name, turn, step }) => [name, turn, step])).toEqual([
      ["resolve_place", 0, 0],
      ["get_incidents", 0, 0],
      ["plan_journey", 0, 1],
      ["get_parking", 1, 2],
      ["get_departures", 1, 2],
    ]);
  });
});
