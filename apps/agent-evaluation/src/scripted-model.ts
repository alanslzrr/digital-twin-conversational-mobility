import type { EvaluationCase } from "./cases/types";
import type { ChatRequest, ModelEndpoint } from "./model-endpoint";

type Delta = {
  content?: string;
  tool_calls?: {
    index: number;
    id: string;
    type: "function";
    function: { name: string; arguments: string };
  }[];
};

function stream(model: string, delta: Delta, finishReason: string) {
  const frame = (choices: object[], usage?: object) =>
    `data: ${JSON.stringify({
      id: "chatcmpl-scripted",
      object: "chat.completion.chunk",
      created: 0,
      model,
      choices,
      ...(usage ? { usage } : {}),
    })}\n\n`;
  const body = [
    frame([{ index: 0, delta: { role: "assistant", ...delta } }]),
    frame([{ index: 0, delta: {}, finish_reason: finishReason }]),
    frame([], { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 }),
    "data: [DONE]\n\n",
  ].join("");
  return new Response(body, {
    headers: { "Content-Type": "text/event-stream" },
  });
}

/** Next step of the reference: discover missing tools, call them, answer. */
export function scriptedStep(item: EvaluationCase, request: ChatRequest) {
  const lastUser = request.messages.findLastIndex(
    (message) => message.role === "user",
  );
  const turn =
    request.messages.filter((message) => message.role === "user").length - 1;
  const reference = item.reference[turn];
  if (!reference) throw new Error(`${item.id} has no reference turn ${turn}`);
  const known = new Set(request.tools?.map((tool) => tool.function.name));
  const pending = [
    ...new Set(reference.calls.flat().map(([name]) => `mobility__${name}`)),
  ].filter((name) => !known.has(name));
  if (pending.length)
    return {
      search: pending.map((name) => name.replace("mobility__", "")),
    };
  // Every batch already answered since the last user message is one step.
  const done = request.messages
    .slice(lastUser + 1)
    .filter(
      (message) =>
        message.role === "assistant" &&
        message.tool_calls?.some((call) =>
          call.function.name.startsWith("mobility__"),
        ),
    ).length;
  const batch = reference.calls[done];
  return batch ? { batch } : { answer: reference.answer };
}

/** Deterministic stand-in that follows the reference of the current case. */
export function scriptedModel(current: () => EvaluationCase): ModelEndpoint {
  const model = "scripted-reference";
  let calls = 0;
  return {
    model,
    contextTokens: 200_000,
    maxOutputTokens: 2048,
    async complete(request, record) {
      record({
        inputTokens: 1,
        outputTokens: 1,
        finishReason: "scripted",
        durationMs: 0,
        status: 200,
      });
      const step = scriptedStep(current(), request);
      if (step.answer) return stream(model, { content: step.answer }, "stop");
      const actions: [string, object][] = step.search
        ? [
            [
              "connection_search",
              {
                connection: "mobility",
                keywords: step.search.join(" "),
                limit: step.search.length,
              },
            ],
          ]
        : (step.batch ?? []).map(([name, input]) => [
            `mobility__${name}`,
            input,
          ]);
      return stream(
        model,
        {
          tool_calls: actions.map(([name, input], index) => ({
            index,
            id: `call_${++calls}`,
            type: "function",
            function: { name, arguments: JSON.stringify(input) },
          })),
        },
        "tool_calls",
      );
    },
  };
}
