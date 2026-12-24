import type { EvaluationCase } from "./cases/types";
import {
  type RecordedExchange,
  type StubState,
  startCoreStub,
} from "./core-stub";
import { startEve } from "./eve-runtime";
import type { ModelEndpoint } from "./model-endpoint";
import { instructions } from "./replay";
import { type Score, score } from "./scoring/score";
import { type Transcript, transcriptOf } from "./transcript";
import { createWorld } from "./world";

export type CaseResult = {
  id: string;
  run: number;
  casesVersion: string;
  startedAt: string;
  durationMs: number;
  score: Score;
  transcript: Transcript;
  exchanges: RecordedExchange[];
};

/** Room for the runtime's own 65 s limit on each of several model calls. */
const caseTimeoutMs = 10 * 60_000;

/**
 * Starts the production agent bundle against the loopback Core. The endpoint
 * factory receives the case in progress, which only the scripted model uses.
 */
export async function startEvaluation(
  endpoint: (current: () => EvaluationCase) => ModelEndpoint,
  ports: { eve: number; core: number },
) {
  let active: EvaluationCase | null = null;
  const current = () => {
    if (!active) throw new Error("No case in progress");
    return active;
  };
  const state: StubState = {
    world: createWorld(),
    endpoint: endpoint(current),
    exchanges: [],
  };
  const policy = instructions();
  const core = await startCoreStub(state, ports.core);
  const eve = await startEve({ port: ports.eve, corePort: core.port }).catch(
    async (error: unknown) => {
      await core.close();
      throw error;
    },
  );
  return {
    async run(
      item: EvaluationCase,
      run: number,
      casesVersion: string,
    ): Promise<CaseResult> {
      active = item;
      state.world = createWorld(item.world);
      state.exchanges = [];
      const startedAt = new Date().toISOString();
      const started = performance.now();
      const transcript = await eve
        .converse(item.turns, caseTimeoutMs)
        .then(({ events }) => transcriptOf(events, item.turns.length))
        .catch(
          (error: unknown): Transcript => ({
            calls: [],
            searches: [],
            answers: [],
            error: error instanceof Error ? error.name : "conversation_failed",
          }),
        );
      return {
        id: item.id,
        run,
        casesVersion,
        startedAt,
        durationMs: Math.round(performance.now() - started),
        score: score(item, transcript, policy),
        transcript,
        exchanges: state.exchanges,
      };
    },
    async stop() {
      await eve.stop();
      await core.close();
    },
  };
}
