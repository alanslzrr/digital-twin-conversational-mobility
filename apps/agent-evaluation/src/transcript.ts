import type { EveEvent } from "./eve-runtime";

/** What the evaluation keeps from one conversation. */
export type ToolCall = {
  /** Domain name without the connection prefix. */
  name: string;
  input: unknown;
  turn: number;
  /** Calls of the same step are parallel: none sees the results of the others. */
  step: number;
  /** Parsed JSON of the tool result, or its raw text when it is not JSON. */
  result: unknown;
  failed: boolean;
};
export type Transcript = {
  calls: ToolCall[];
  /** Keywords of every `connection_search`, in order. */
  searches: string[];
  /** Final assistant message of each turn; null when the turn did not end. */
  answers: (string | null)[];
  /** Runtime error that ended the conversation, if any. */
  error: string | null;
};

type Action = {
  callId: string;
  toolName?: string;
  input?: unknown;
};
const prefix = "mobility__";

/** Text of an MCP result as the model received it, parsed when it is JSON. */
function resultOf(output: unknown) {
  const text = (output as { content?: { text?: string }[] } | null)
    ?.content?.[0]?.text;
  if (typeof text !== "string") return output;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return text;
  }
}

/** Reads calls, results and answers from the public session event stream. */
export function transcriptOf(events: EveEvent[], turns: number): Transcript {
  const calls = new Map<string, ToolCall>();
  const searches: string[] = [];
  const answers: (string | null)[] = Array.from({ length: turns }, () => null);
  let turn = -1;
  let step = -1;
  let current = "";
  let error: string | null = null;
  for (const { type, data = {} } of events) {
    if (type === "turn.started") turn++;
    else if (type === "actions.requested") {
      // Parallel calls may arrive in several events of the same model step.
      const position = `${turn}:${data.stepIndex}`;
      if (position !== current) step++;
      current = position;
      for (const action of data.actions as Action[]) {
        const name = action.toolName ?? "";
        if (name.startsWith(prefix))
          calls.set(action.callId, {
            name: name.slice(prefix.length),
            input: action.input,
            turn,
            step,
            result: null,
            failed: true,
          });
        else
          searches.push(
            String(
              (action.input as { keywords?: unknown } | null)?.keywords ?? name,
            ),
          );
      }
    } else if (type === "action.result") {
      const result = data.result as {
        callId: string;
        output?: unknown;
        isError?: boolean;
      };
      const call = calls.get(result.callId);
      if (call) {
        call.result = resultOf(result.output ?? data.error ?? null);
        call.failed =
          data.status !== "completed" ||
          Boolean(result.isError) ||
          Boolean((result.output as { isError?: boolean } | null)?.isError);
      }
    } else if (
      type === "message.completed" &&
      data.finishReason !== "tool-calls" &&
      typeof data.message === "string"
    )
      answers[turn] = data.message;
    else if (/^(?:step|turn|session)\.failed$/.test(type))
      error ??= String(data.message ?? data.code ?? type);
    else if (type === "input.requested") error ??= "input_requested";
  }
  return { calls: [...calls.values()], searches, answers, error };
}
