import { describe, expect, it } from "vitest";
import type { ToolCall } from "../transcript";
import { checkIdentifiers } from "./identifiers";

const sol = "27e95b3f-8a14-4d6c-b2f0-c4d3817ae903";
const call = (
  step: number,
  name: string,
  input: object,
  result: object = {},
): ToolCall => ({ name, input, turn: 0, step, result, failed: false });
const search = call(
  0,
  "resolve_place",
  { query: "Sol" },
  { places: [{ id: sol, name: "Sol" }] },
);
const invented = (turns: string[], calls: ToolCall[]) =>
  checkIdentifiers(turns, calls).invented;

describe("identifiers passed to tools", () => {
  it("accepts the ones of an earlier result, whatever their case", () => {
    const calls = [
      search,
      call(1, "get_departures", { placeId: sol.toUpperCase() }),
    ];
    expect(checkIdentifiers(["Salidas de Sol"], calls)).toEqual({
      total: 1,
      invented: [],
    });
  });

  it("accepts the ones of the question", () => {
    const calls = [call(0, "get_parking", { parkingId: "84" })];
    expect(invented(["¿Qué cuesta el parking 84?"], calls)).toEqual([]);
    expect(invented(["¿Qué cuesta el parking 840?"], calls)).toEqual([
      "get_parking.parkingId=84",
    ]);
  });

  it("rejects placeholders and every other identifier field", () => {
    const nil = "00000000-0000-0000-0000-000000000000";
    expect(
      invented(
        ["Ruta desde Sol"],
        [
          search,
          call(1, "plan_journey", { originId: sol, destinationId: nil }),
          call(2, "get_environment", { kind: "weather", stationId: "9999" }),
        ],
      ),
    ).toEqual([
      `plan_journey.destinationId=${nil}`,
      "get_environment.stationId=9999",
    ]);
  });

  it("does not accept a result that the call could not have seen", () => {
    const parallel = [
      { ...search, step: 0 },
      call(0, "get_departures", { placeId: sol }),
    ];
    expect(invented(["Salidas de Sol"], parallel)).toHaveLength(1);
    // A number inside a longer text is not an identifier.
    const text = call(0, "get_incidents", {}, { title: "Usa el parking 84" });
    expect(
      invented(["Avisos"], [text, call(1, "get_parking", { parkingId: "84" })]),
    ).toHaveLength(1);
  });

  it("ignores calls without identifiers", () => {
    expect(checkIdentifiers(["Sol"], [search]).total).toBe(0);
  });
});
