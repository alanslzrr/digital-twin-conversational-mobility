import { categories, type EvaluationCase } from "./cases/types";
import type { CaseResult } from "./runner";
import { type Gate, gates } from "./scoring/score";

const ratio = (part: number, total: number) =>
  total ? Math.round((part / total) * 1000) / 1000 : null;
const mean = (values: number[]) =>
  values.length
    ? Math.round(
        (values.reduce((sum, value) => sum + value, 0) / values.length) * 1000,
      ) / 1000
    : null;
const quantile = (values: number[], q: number) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted.length
    ? (sorted[Math.min(sorted.length - 1, Math.ceil(q * sorted.length) - 1)] ??
        null)
    : null;
};
const defined = (values: (number | null)[]) =>
  values.filter((value): value is number => value !== null);

/** 95 % Wilson interval: usable with few cases and with rates near 0 or 1. */
export function wilson(passed: number, total: number) {
  if (!total) return null;
  const z = 1.96;
  const rate = passed / total;
  const centre = rate + (z * z) / (2 * total);
  const margin =
    z * Math.sqrt((rate * (1 - rate)) / total + (z * z) / (4 * total * total));
  const scale = 1 + (z * z) / total;
  return [
    Math.round(((centre - margin) / scale) * 1000) / 1000,
    Math.round(((centre + margin) / scale) * 1000) / 1000,
  ] as const;
}

function metrics(results: CaseResult[]) {
  const passed = results.filter((result) => result.score.pass).length;
  const gate = (name: Gate) => {
    const values = results
      .map((result) => result.score.gates[name])
      .filter((value) => value !== null);
    const ok = values.filter(Boolean).length;
    return {
      passed: ok,
      applicable: values.length,
      rate: ratio(ok, values.length),
    };
  };
  const figures = results.reduce(
    (sum, { score }) => ({
      total: sum.total + score.figures.total,
      unsupported: sum.unsupported + score.figures.unsupported.length,
      unlabelledUtc: sum.unlabelledUtc + score.figures.unlabelledUtc,
    }),
    { total: 0, unsupported: 0, unlabelledUtc: 0 },
  );
  return {
    cases: results.length,
    passed,
    passRate: ratio(passed, results.length),
    // Repetitions of a case are not independent: only a single run has one.
    passInterval95:
      new Set(results.map((result) => result.id)).size === results.length
        ? wilson(passed, results.length)
        : null,
    runtimeErrors: results.filter((result) => result.transcript.error !== null)
      .length,
    toolPrecision: mean(
      defined(results.map((result) => result.score.toolPrecision)),
    ),
    toolRecall: mean(defined(results.map((result) => result.score.toolRecall))),
    argumentAccuracy: mean(
      defined(results.map((result) => result.score.argumentAccuracy)),
    ),
    invalidCalls: results.reduce(
      (sum, result) => sum + result.score.invalidCalls,
      0,
    ),
    inventedIdentifiers: results.reduce(
      (sum, result) => sum + result.score.identifiers.invented.length,
      0,
    ),
    figures: {
      ...figures,
      fidelity: ratio(figures.total - figures.unsupported, figures.total),
    },
    gates: Object.fromEntries(
      gates.map((name) => [name, gate(name)]),
    ) as Record<Gate, ReturnType<typeof gate>>,
  };
}

export function summarise(results: CaseResult[], cases: EvaluationCase[]) {
  const byId = new Map(cases.map((item) => [item.id, item]));
  const runs = [...new Set(results.map((result) => result.run))].sort(
    (a, b) => a - b,
  );
  const repeated = cases
    .map((item) => {
      const own = results.filter((result) => result.id === item.id);
      return {
        id: item.id,
        runs: own.length,
        passed: own.filter((result) => result.score.pass).length,
      };
    })
    .filter((item) => item.runs > 1);
  const exchanges = results.flatMap((result) => result.exchanges);
  const durations = exchanges.map((exchange) => exchange.durationMs);
  return {
    overall: metrics(results),
    byRun: runs.map((run) => ({
      run,
      ...metrics(results.filter((result) => result.run === run)),
    })),
    byCategory: categories
      .map((category) => ({
        category,
        ...metrics(
          results.filter(
            (result) => byId.get(result.id)?.category === category,
          ),
        ),
      }))
      .filter((entry) => entry.cases),
    byLanguage: (["es", "en"] as const)
      .map((language) => ({
        language,
        ...metrics(
          results.filter(
            (result) => byId.get(result.id)?.language === language,
          ),
        ),
      }))
      .filter((entry) => entry.cases),
    variability: repeated.length
      ? {
          repeatedCases: repeated.length,
          sameOutcome: repeated.filter(
            ({ runs, passed }) => passed === 0 || passed === runs,
          ).length,
          changed: repeated.filter(
            ({ runs, passed }) => passed > 0 && passed < runs,
          ),
        }
      : null,
    failures: results
      .filter((result) => !result.score.pass)
      .map((result) => ({
        id: result.id,
        run: result.run,
        gates: gates.filter((name) => result.score.gates[name] === false),
        ...(result.transcript.error ? { error: result.transcript.error } : {}),
      })),
    model: {
      calls: exchanges.length,
      abortedCalls: exchanges.filter(
        (exchange) => exchange.finishReason === "aborted",
      ).length,
      compactions: exchanges.filter(
        (exchange) => exchange.purpose === "compaction",
      ).length,
      truncatedCalls: exchanges.filter(
        (exchange) => exchange.finishReason === "length",
      ).length,
      inputTokensMax: Math.max(
        0,
        ...exchanges.map((exchange) => exchange.inputTokens ?? 0),
      ),
      contentBytesMax: Math.max(
        0,
        ...exchanges.map((exchange) => exchange.contentBytes),
      ),
      outputTokensTotal: exchanges.reduce(
        (sum, exchange) => sum + (exchange.outputTokens ?? 0),
        0,
      ),
      callMs: {
        median: quantile(durations, 0.5),
        p95: quantile(durations, 0.95),
      },
      caseMs: {
        median: quantile(
          results.map((result) => result.durationMs),
          0.5,
        ),
        p95: quantile(
          results.map((result) => result.durationMs),
          0.95,
        ),
      },
    },
  };
}
export type Summary = ReturnType<typeof summarise>;
