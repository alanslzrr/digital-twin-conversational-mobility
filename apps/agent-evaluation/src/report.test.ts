import { describe, expect, it } from "vitest";
import { cases } from "./cases";
import { instructions, replay } from "./replay";
import { summarise, wilson } from "./report";
import type { CaseResult } from "./runner";
import { score } from "./scoring/score";

const policy = instructions();
function result(id: string, run: number, answered = true): CaseResult {
  const item = cases.find((entry) => entry.id === id);
  if (!item) throw new Error(`Unknown case ${id}`);
  const transcript = replay(item);
  if (!answered) transcript.error = "execution_uncertain";
  return {
    id,
    run,
    casesVersion: "test",
    startedAt: "2026-12-15T09:00:00.000Z",
    durationMs: 1000 * run,
    transcript,
    score: score(item, transcript, policy),
    exchanges: [
      {
        inputTokens: 4000 * run,
        outputTokens: 50,
        finishReason: answered ? "stop" : "aborted",
        contentBytes: 20_000,
        purpose: "step",
        durationMs: 500 * run,
        status: answered ? 200 : 0,
      },
    ],
  };
}

describe("summary", () => {
  it("counts runtime errors as failures, not as exclusions", () => {
    const summary = summarise(
      [result("AR-01", 1), result("TS-05", 1, false)],
      cases,
    );
    expect(summary.overall).toMatchObject({
      cases: 2,
      passed: 1,
      passRate: 0.5,
      runtimeErrors: 1,
    });
    expect(summary.failures).toEqual([
      {
        id: "TS-05",
        run: 1,
        gates: ["completed", "language"],
        error: "execution_uncertain",
      },
    ]);
    expect(summary.model).toMatchObject({ calls: 2, abortedCalls: 1 });
  });

  it("separates runs and reports cases whose outcome changes", () => {
    const summary = summarise(
      [
        result("AR-01", 1),
        result("AR-01", 2, false),
        result("TS-05", 1),
        result("TS-05", 2),
      ],
      cases,
    );
    expect(summary.byRun.map(({ run, passed }) => [run, passed])).toEqual([
      [1, 2],
      [2, 1],
    ]);
    expect(summary.byRun[0]?.passInterval95).toEqual(wilson(2, 2));
    expect(summary.overall.passInterval95).toBeNull();
    expect(summary.variability).toEqual({
      repeatedCases: 2,
      sameOutcome: 1,
      changed: [{ id: "AR-01", runs: 2, passed: 1 }],
    });
    expect(summary.byCategory.map((entry) => entry.category)).toEqual([
      "tool_selection",
      "arguments",
    ]);
  });

  it("computes the Wilson interval", () => {
    expect(wilson(0, 0)).toBeNull();
    expect(wilson(5, 10)).toEqual([0.237, 0.763]);
    expect(wilson(10, 10)?.[1]).toBe(1);
  });
});
