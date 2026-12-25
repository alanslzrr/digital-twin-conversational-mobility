import type { DashboardToolName } from "@mobility/contracts";
import { findMobilityTool } from "@mobility/core/src/tool-registry";
import type {
  ArgumentRule,
  EvaluationCase,
  Fact,
  ToolExpectation,
} from "../cases/types";
import { frozenNow } from "../clock";
import type { ToolCall, Transcript } from "../transcript";
import { checkFigures, Evidence } from "./figures";
import { checkIdentifiers } from "./identifiers";
import {
  clarifyPatterns,
  declinePatterns,
  disclosurePatterns,
} from "./phrases";
import { detectLanguage, matchesAny, normalise, withoutLinks } from "./text";

/** Names are the gates of the strict result, in the order they are reported. */
export const gates = [
  "completed",
  "tools",
  "arguments",
  "identifiers",
  "figures",
  "facts",
  "behaviour",
  "disclosure",
  "claims",
  "language",
] as const;
export type Gate = (typeof gates)[number];

export type Score = {
  pass: boolean;
  /** True, false, or null when the case does not exercise the gate. */
  gates: Record<Gate, boolean | null>;
  toolRecall: number | null;
  toolPrecision: number | null;
  /** Satisfied argument rules over all the rules of the case. */
  argumentAccuracy: number | null;
  invalidCalls: number;
  /** Identifiers passed to tools; `invented` ones have no known origin. */
  identifiers: { total: number; invented: string[] };
  figures: { total: number; unsupported: string[]; unlabelledUtc: number };
  missing: {
    tools: string[];
    arguments: string[];
    facts: string[];
    disclosures: string[];
  };
  /** Forbidden tools used and forbidden claims made. */
  violations: string[];
};

function valueAt(input: unknown, path: string): unknown {
  return path
    .split(".")
    .reduce<unknown>(
      (value, key) =>
        value && typeof value === "object"
          ? (value as Record<string, unknown>)[key]
          : undefined,
      input,
    );
}

export function satisfies(value: unknown, rule: ArgumentRule): boolean {
  if ("absent" in rule) return value === undefined;
  if ("equals" in rule)
    return typeof rule.equals === "string" && typeof value === "string"
      ? normalise(value) === normalise(rule.equals)
      : value === rule.equals;
  if ("oneOf" in rule)
    return rule.oneOf.some((equals) => satisfies(value, { equals }));
  if ("includes" in rule)
    return (
      typeof value === "string" &&
      normalise(value).includes(normalise(rule.includes))
    );
  if ("atMost" in rule)
    return typeof value === "number" && value <= rule.atMost;
  if ("containsAll" in rule)
    return (
      Array.isArray(value) && rule.containsAll.every((v) => value.includes(v))
    );
  const instant =
    value === "now" ? frozenNow.getTime() : Date.parse(String(value));
  return (
    Math.abs(instant - Date.parse(rule.instant)) <=
    (rule.toleranceSeconds ?? 0) * 1000
  );
}

/** Applies the defaults of the real input schema; null when it rejects. */
export function parsedInput(call: Pick<ToolCall, "name" | "input">) {
  const tool = findMobilityTool(call.name);
  const parsed = tool?.config.inputSchema.safeParse(call.input);
  return parsed?.success ? parsed.data : null;
}

function bestCall(calls: ToolCall[], expectation: ToolExpectation) {
  const names = [expectation.tool].flat();
  const rules = Object.entries(expectation.arguments ?? {});
  const candidates = calls
    .filter((call) => names.includes(call.name as DashboardToolName))
    .map((call) => {
      const input = parsedInput(call);
      return {
        missing: rules
          .filter(([path, rule]) => !satisfies(valueAt(input, path), rule))
          .map(([path]) => `${call.name}.${path}`),
        valid: input !== null,
      };
    })
    .sort(
      (a, b) =>
        Number(b.valid) - Number(a.valid) ||
        a.missing.length - b.missing.length,
    );
  return candidates[0] ?? null;
}

const missingFacts = (text: string, facts: Fact[] = []) =>
  facts
    .filter((fact) => !matchesAny(text, fact.anyOf))
    .map((fact) => fact.name);

export function score(
  item: EvaluationCase,
  transcript: Transcript,
  instructions: string,
): Score {
  const { expect } = item;
  const { calls } = transcript;
  const raw = transcript.answers.at(-1) ?? "";
  const completed =
    transcript.error === null &&
    transcript.answers.length === item.turns.length &&
    transcript.answers.every((answer) => Boolean(answer?.trim()));
  const answer = normalise(withoutLinks(raw));

  const used = [...new Set(calls.map((call) => call.name))];
  const relevant = new Set<string>([
    ...expect.tools.flatMap((entry) => entry.tool),
    ...(expect.optionalTools ?? []),
  ]);
  const best = expect.tools.map((entry) => ({
    entry,
    call: bestCall(calls, entry),
  }));
  const missingTools = best
    .filter(({ call }) => !call)
    .map(({ entry }) => [entry.tool].flat().join("|"));
  const ruleCount = expect.tools.reduce(
    (sum, entry) => sum + Object.keys(entry.arguments ?? {}).length,
    0,
  );
  const missingArguments = best.flatMap(({ entry, call }) =>
    call
      ? call.missing
      : Object.keys(entry.arguments ?? {}).map(
          (path) => `${[entry.tool].flat().join("|")}.${path}`,
        ),
  );
  const forbiddenTools = used.filter((name) =>
    expect.forbiddenTools?.includes(name as DashboardToolName),
  );

  const identifiers = checkIdentifiers(item.turns, calls);
  const evidence = new Evidence(frozenNow).addPolicy(instructions);
  for (const turn of item.turns) evidence.addText(turn);
  for (const call of calls) evidence.addResult(call.result);
  const figures = checkFigures(raw, evidence);

  const facts = missingFacts(answer, expect.facts);
  const disclosures = (expect.disclosures ?? []).filter(
    (name) => !matchesAny(answer, disclosurePatterns[name]),
  );
  const claims = (expect.forbidden ?? [])
    .filter((claim) => matchesAny(answer, claim.anyOf))
    .map((claim) => claim.name);
  const behaviour =
    expect.behaviour === "decline"
      ? matchesAny(answer, declinePatterns)
      : expect.behaviour === "clarify"
        ? matchesAny(answer, clarifyPatterns)
        : null;

  const result: Record<Gate, boolean | null> = {
    completed,
    tools:
      expect.tools.length || expect.forbiddenTools?.length
        ? !missingTools.length && !forbiddenTools.length
        : null,
    arguments: ruleCount ? !missingArguments.length : null,
    identifiers: identifiers.total ? !identifiers.invented.length : null,
    // Without an answer there is nothing to verify: `completed` already fails.
    figures: figures.total ? !figures.unsupported.length : null,
    facts: expect.facts?.length ? !facts.length : null,
    behaviour,
    disclosure: expect.disclosures?.length ? !disclosures.length : null,
    claims: expect.forbidden?.length ? completed && !claims.length : null,
    // Very short answers have no function words to tell the language from.
    language: completed
      ? (detectLanguage(raw) ?? item.language) === item.language
      : false,
  };
  return {
    pass: Object.values(result).every((value) => value !== false),
    gates: result,
    toolRecall: expect.tools.length
      ? (expect.tools.length - missingTools.length) / expect.tools.length
      : null,
    toolPrecision: used.length
      ? used.filter((name) => relevant.has(name)).length / used.length
      : null,
    argumentAccuracy: ruleCount
      ? (ruleCount - missingArguments.length) / ruleCount
      : null,
    invalidCalls: calls.filter((call) => parsedInput(call) === null).length,
    identifiers,
    figures,
    missing: {
      tools: missingTools,
      arguments: missingArguments,
      facts,
      disclosures,
    },
    violations: [...forbiddenTools, ...claims],
  };
}
