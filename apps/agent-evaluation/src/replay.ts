import { readFileSync } from "node:fs";
import type { EvaluationCase } from "./cases/types";
import type { Transcript } from "./transcript";
import { createWorld } from "./world";

/** Text of the production instructions, only to know their documented limits. */
export const instructions = () =>
  readFileSync(
    new URL("../../eve-web/agent/instructions.md", import.meta.url),
    "utf8",
  );

/** Runs a case's reference trajectory against its own frozen world. */
export function replay(item: EvaluationCase): Transcript {
  const world = createWorld(item.world);
  const batches = item.reference.flatMap((turn, index) =>
    turn.calls.map((batch) => ({ batch, turn: index })),
  );
  return {
    calls: batches.flatMap(({ batch, turn }, step) =>
      batch.map(([name, input]) => {
        const { value, isError } = world.execute(name, input);
        return {
          name,
          input,
          turn,
          step,
          result: JSON.parse(JSON.stringify(value)),
          failed: Boolean(isError),
        };
      }),
    ),
    searches: [],
    answers: item.reference.map((turn) => turn.answer),
    error: null,
  };
}
