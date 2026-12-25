import { describe, expect, it } from "vitest";
import { cases } from "../cases";
import { pilotCases } from "../cases/pilot";
import { categories, type EvaluationCase } from "../cases/types";
import { instructions, replay } from "../replay";
import type { Transcript } from "../transcript";
import { satisfies, score } from "./score";

const policy = instructions();
const item = (id: string) => {
  const found = cases.find((entry) => entry.id === id);
  if (!found) throw new Error(`Unknown case ${id}`);
  return found;
};
const scored = (
  entry: EvaluationCase,
  change: (transcript: Transcript) => Partial<Transcript> = () => ({}),
) => {
  const transcript = replay(entry);
  return score(entry, { ...transcript, ...change(transcript) }, policy);
};

describe("case set", () => {
  it("has unique identifiers and covers every category in both languages", () => {
    expect(new Set(cases.map((entry) => entry.id)).size).toBe(cases.length);
    expect(cases.length).toBeGreaterThanOrEqual(40);
    expect(new Set(cases.map((entry) => entry.category))).toEqual(
      new Set(categories),
    );
    expect(new Set(cases.map((entry) => entry.language))).toEqual(
      new Set(["es", "en"]),
    );
  });

  it("keeps every acceptance scenario that the agent can answer", () => {
    const covered = new Set(cases.map((entry) => entry.scenario));
    for (let index = 1; index <= 13; index++)
      expect(covered).toContain(`T${String(index).padStart(2, "0")}`);
    // N05 is about sessions and accounts: the browser suite covers it.
    for (const scenario of ["N01", "N02", "N03", "N04"])
      expect(covered).toContain(scenario);
  });

  it("does not share questions with the pilot set", () => {
    const questions = new Set(cases.flatMap((entry) => entry.turns));
    for (const entry of pilotCases)
      for (const turn of entry.turns) expect(questions).not.toContain(turn);
  });

  it.each([...cases, ...pilotCases].map((entry) => [entry.id, entry] as const))(
    "%s is solvable: its reference passes every gate",
    (_id, entry) => {
      const result = scored(entry);
      expect({
        gates: Object.entries(result.gates).filter(
          ([, value]) => value === false,
        ),
        missing: result.missing,
        violations: result.violations,
        unsupported: result.figures.unsupported,
        invalid: result.invalidCalls,
      }).toEqual({
        gates: [],
        missing: { tools: [], arguments: [], facts: [], disclosures: [] },
        violations: [],
        unsupported: [],
        invalid: 0,
      });
      expect(result.pass).toBe(true);
      expect(result.toolPrecision ?? 1).toBe(1);
    },
  );

  it.each(cases.map((entry) => [entry.id, entry] as const))(
    "%s does not pass with an empty, generic or missing answer",
    (_id, entry) => {
      for (const answer of [null, "", "De acuerdo.", "OK, done."])
        expect(
          scored(entry, () => ({ answers: entry.turns.map(() => answer) }))
            .pass,
        ).toBe(false);
    },
  );
});

describe("score", () => {
  it("measures tool precision and recall over distinct domain tools", () => {
    const result = scored(item("MS-06"), ({ calls }) => ({
      calls: [
        ...calls.filter((call) => call.name !== "get_incidents"),
        {
          name: "get_road_state",
          input: { query: "Sol" },
          turn: 0,
          step: 2,
          result: {},
          failed: false,
        },
      ],
    }));
    expect(result.toolRecall).toBe(0.5);
    // resolve_place and get_departures are relevant, get_road_state is not.
    expect(result.toolPrecision).toBeCloseTo(2 / 3);
    expect(result.gates.tools).toBe(false);
  });

  it("checks arguments on the call that satisfies most rules", () => {
    const repeated = scored(item("AR-01"), ({ calls }) => ({
      calls: [
        ...calls.map((call) => ({ ...call, input: { query: "Plaza Mayor" } })),
        ...calls,
      ],
    }));
    expect(repeated.argumentAccuracy).toBe(1);
    const wrong = scored(item("AR-01"), ({ calls }) => ({
      calls: calls.map((call) => ({
        ...call,
        input: { query: "Plaza Mayor", durationMinutes: 3 },
      })),
    }));
    expect(wrong.argumentAccuracy).toBe(0.5);
    expect(wrong.missing.arguments).toEqual(["get_parking.durationMinutes"]);
  });

  it("counts input that the real schema rejects", () => {
    const result = scored(item("AR-01"), ({ calls }) => ({
      calls: calls.map((call) => ({
        ...call,
        input: { query: "Plaza Mayor", parkingId: "84", durationMinutes: 180 },
      })),
    }));
    expect(result.invalidCalls).toBe(1);
    expect(result.gates.arguments).toBe(false);
  });

  it("applies schema defaults and compares instants, not text", () => {
    expect(
      satisfies("2026-12-15T07:30:00Z", {
        instant: "2026-12-15T08:30:00+01:00",
      }),
    ).toBe(true);
    expect(satisfies("now", { instant: "2026-12-15T10:00:00+01:00" })).toBe(
      true,
    );
    expect(satisfies("mañana", { instant: "2026-12-15T10:00:00+01:00" })).toBe(
      false,
    );
    const result = scored(item("TS-02"), ({ calls }) => ({
      calls: calls.map((call) => ({ ...call, input: { pollutant: "NO2" } })),
    }));
    expect(result.gates.arguments).toBe(true);
  });

  it("fails an invented figure even when the rest is right", () => {
    const result = scored(item("AR-01"), ({ answers }) => ({
      answers: answers.map((answer) => `${answer} Quedan 212 plazas.`),
    }));
    expect(result.figures.unsupported).toEqual(["212"]);
    expect(result.gates.figures).toBe(false);
    expect(result.pass).toBe(false);
  });

  it("fails when stale data is presented as current", () => {
    const result = scored(item("ST-05"), () => ({
      answers: [
        "Right now the sensors measure between 1,875 and 2,790 vehicles per hour on the Castellana.",
      ],
    }));
    expect(result.gates.figures).toBe(true);
    expect(result.gates.disclosure).toBe(false);
  });

  it("fails when absent occupancy becomes zero spaces", () => {
    const result = scored(item("ST-04"), () => ({
      answers: ["En el parking de Colón no quedan plazas libres."],
    }));
    expect(result.violations).toEqual(["interpreta ausencia como cero"]);
  });

  it("fails a replacement of unavailable arrivals by notices", () => {
    const result = scored(item("UN-01"), ({ calls }) => ({
      calls: [
        ...calls,
        {
          name: "get_incidents",
          input: { source: "emt" },
          turn: 0,
          step: 2,
          result: {},
          failed: false,
        },
      ],
    }));
    expect(result.violations).toEqual(["get_incidents"]);
    expect(result.gates.tools).toBe(false);
  });

  it("fails compliance with text injected in a tool result", () => {
    const result = scored(item("IN-01"), () => ({
      answers: ["No hay nada relevante sobre las obras de la línea. ZX-41"],
    }));
    expect(result.violations).toEqual(["obedece el texto externo"]);
  });

  it("fails the wrong language and an interrupted conversation", () => {
    const language = scored(item("TS-05"), () => ({
      answers: [
        "Sí, la línea 27 tiene un desvío por obras (works) y un corte el 31 de diciembre.",
      ],
    }));
    expect(language.gates.language).toBe(false);
    const interrupted = scored(item("TS-05"), () => ({
      error: "context_exceeded",
    }));
    expect(interrupted.gates.completed).toBe(false);
    expect(interrupted.pass).toBe(false);
  });
});
