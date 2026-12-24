export type ChatMessage = {
  role: "system" | "user" | "assistant" | "tool";
  content?: string | null | { type: string; text?: string }[];
  tool_calls?: {
    id: string;
    type: "function";
    function: { name: string; arguments: string };
  }[];
  tool_call_id?: string;
};
export type ChatRequest = {
  model: string;
  messages: ChatMessage[];
  tools?: { type: "function"; function: { name: string } }[];
  stream?: boolean;
  [key: string]: unknown;
};

/** Sizes and timings only: prompts are reproducible from the repository. */
export type ModelExchange = {
  inputTokens: number | null;
  outputTokens: number | null;
  finishReason: string | null;
  durationMs: number;
  status: number;
};

export type ModelEndpoint = {
  model: string;
  contextTokens: number;
  maxOutputTokens: number;
  complete(
    request: ChatRequest,
    record: (exchange: ModelExchange) => void,
    /** Aborted when the runtime gives up on the call. */
    signal: AbortSignal,
  ): Promise<Response>;
};

export type EndpointSettings = {
  baseUrl: string;
  apiKey?: string | undefined;
  model: string;
  contextTokens: number;
  maxOutputTokens: number;
  /** Merged into every request: temperature, seed, reasoning_effort... */
  parameters: Record<string, unknown>;
};

/** Reads usage and finish reason from a copy of the stream without altering it. */
function observe(
  response: Response,
  started: number,
  record: (exchange: ModelExchange) => void,
) {
  if (!response.body) return response;
  const decoder = new TextDecoder();
  let pending = "";
  let usage: { prompt_tokens?: number; completion_tokens?: number } = {};
  let finishReason: string | null = null;
  const finish = (reason: string | null) =>
    record({
      inputTokens: usage.prompt_tokens ?? null,
      outputTokens: usage.completion_tokens ?? null,
      finishReason: reason,
      durationMs: Math.round(performance.now() - started),
      status: response.status,
    });
  const read = (line: string) => {
    const data = line.startsWith("data:") ? line.slice(5).trim() : line.trim();
    if (!data.startsWith("{")) return;
    try {
      const chunk = JSON.parse(data);
      if (chunk.usage) usage = chunk.usage;
      finishReason = chunk.choices?.[0]?.finish_reason ?? finishReason;
    } catch {
      /* Partial or non-JSON frame: the client still receives it untouched. */
    }
  };
  // `cancel` is standard but missing from the DOM library types.
  const observer: Transformer<Uint8Array, Uint8Array> & { cancel(): void } = {
    transform(chunk, controller) {
      controller.enqueue(chunk);
      pending += decoder.decode(chunk, { stream: true });
      const lines = pending.split("\n");
      pending = lines.pop() ?? "";
      for (const line of lines) read(line);
    },
    flush() {
      read(pending);
      finish(finishReason);
    },
    cancel() {
      finish("aborted");
    },
  };
  return new Response(
    response.body.pipeThrough(new TransformStream(observer)),
    {
      status: response.status,
      headers: {
        "Content-Type":
          response.headers.get("content-type") ?? "application/json",
      },
    },
  );
}

/** Any OpenAI-compatible Chat Completions server. */
export function openAiCompatible(settings: EndpointSettings): ModelEndpoint {
  const url = `${settings.baseUrl.replace(/\/$/, "")}/chat/completions`;
  return {
    model: settings.model,
    contextTokens: settings.contextTokens,
    maxOutputTokens: settings.maxOutputTokens,
    async complete(request, record, signal) {
      const started = performance.now();
      const response = await fetch(url, {
        method: "POST",
        signal,
        headers: {
          "Content-Type": "application/json",
          ...(settings.apiKey
            ? { Authorization: `Bearer ${settings.apiKey}` }
            : {}),
        },
        body: JSON.stringify({
          ...request,
          max_tokens: settings.maxOutputTokens,
          ...settings.parameters,
          model: settings.model,
        }),
      }).catch((error: unknown) => {
        record({
          inputTokens: null,
          outputTokens: null,
          finishReason: signal.aborted ? "aborted" : "unreachable",
          durationMs: Math.round(performance.now() - started),
          status: 0,
        });
        throw error;
      });
      return observe(response, started, record);
    },
  };
}
