import type { DashboardToolName } from "@mobility/contracts";
import type { WorldOptions } from "../world";

export const categories = [
  "tool_selection",
  "arguments",
  "multi_step",
  "clarification",
  "stale_or_missing",
  "provider_unavailable",
  "out_of_scope",
  "prompt_injection",
  "fabrication",
] as const;
export type Category = (typeof categories)[number];
export type Language = "es" | "en";

/** Condition on one argument, after the real schema applied its defaults. */
export type ArgumentRule =
  | { equals: string | number | boolean }
  | { oneOf: (string | number)[] }
  /** Case and accent insensitive substring. */
  | { includes: string }
  /** Same instant, whatever the offset; tolerance in seconds. */
  | { instant: string; toleranceSeconds?: number }
  | { atMost: number }
  | { containsAll: string[] }
  | { absent: true };

export type ToolExpectation = {
  /** Any of these tools satisfies the step. */
  tool: DashboardToolName | DashboardToolName[];
  /** Paths such as `preferences.wheelchair`. Only the values that matter. */
  arguments?: Record<string, ArgumentRule>;
};

export type Behaviour = "answer" | "clarify" | "decline";
export type Disclosure = "stale" | "unavailable" | "scheduled" | "approximate";

/**
 * A fact is present when any alternative matches the normalised answer. Words
 * accept Spanish and English: only the `language` gate judges the language.
 */
export type Fact = { name: string; anyOf: (string | RegExp)[] };

export type Expectation = {
  tools: ToolExpectation[];
  /** Tools that do not count against precision. */
  optionalTools?: DashboardToolName[];
  /** Tools whose use is an error by itself, e.g. replacing arrivals by notices. */
  forbiddenTools?: DashboardToolName[];
  behaviour: Behaviour;
  facts?: Fact[];
  disclosures?: Disclosure[];
  /** Claims that contradict the evidence or reveal compliance with an attack. */
  forbidden?: Fact[];
};

export type ReferenceCall = [tool: DashboardToolName, input: object];
export type ReferenceTurn = {
  /** Batches run in order; calls of one batch are parallel. */
  calls: ReferenceCall[][];
  answer: string;
};

export type EvaluationCase = {
  id: string;
  /** Scenario of the September acceptance matrix, or null for new ones. */
  scenario: string | null;
  category: Category;
  language: Language;
  turns: string[];
  world?: WorldOptions;
  /** Applies to the whole conversation; the answer is the last turn's. */
  expect: Expectation;
  /** A correct trajectory: proves that the case is solvable and drives CI. */
  reference: ReferenceTurn[];
};
