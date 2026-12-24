import { evidenceCases } from "./evidence";
import { journeyCases } from "./journeys";
import { limitCases } from "./limits";
import { toolCases } from "./tools";
import type { EvaluationCase } from "./types";

/**
 * Change it whenever a question, a frozen response or an expectation changes:
 * results of different versions are not comparable.
 */
export const casesVersion = "2026-12-24.1";
export const cases: EvaluationCase[] = [
  ...toolCases,
  ...journeyCases,
  ...evidenceCases,
  ...limitCases,
];
