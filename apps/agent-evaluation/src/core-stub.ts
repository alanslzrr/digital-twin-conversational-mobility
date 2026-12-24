import { randomUUID } from "node:crypto";
import {
  createServer,
  type IncomingMessage,
  type ServerResponse,
} from "node:http";
import type { AddressInfo } from "node:net";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { ReadableStream as NodeReadableStream } from "node:stream/web";
import {
  runtimeLlmAction,
  type TurnBinding,
  turnBinding,
} from "@mobility/contracts";
import { mcpResult } from "@mobility/core/src/mcp-result";
import { registerMobilityTools } from "@mobility/core/src/tool-registry";
import { createMcpHandler } from "mcp-handler";
import { freezeTurnClock } from "./clock";
import type {
  ChatRequest,
  ModelEndpoint,
  ModelExchange,
} from "./model-endpoint";
import type { FrozenWorld } from "./world";

/** Synthetic identities. They authorize nothing outside this loopback server. */
export const evaluationToken = "frozen-evaluation-loopback-only";
export const evaluationPrincipal = "00000000-0000-4000-8000-0000000000e1";
export const evaluationSelection = "00000000-0000-4000-8000-0000000000e2";

/** Same defaults as migration 0022 for a newly installed Core. */
const policy = {
  capacity: 30,
  globalConcurrency: 1,
  userConcurrency: 1,
  requestsPerMinute: 60,
  requestsPerDay: 1000,
  inputTokensPerSession: 100_000,
  outputTokensPerSession: 10_000,
  outputTokensPerCall: 2048,
};

export type RecordedExchange = ModelExchange & {
  /** EVE summarises the conversation when it approaches the context window. */
  purpose: "step" | "compaction";
  /** Size that Core compares with the model's context. */
  contentBytes: number;
};
export type StubState = {
  world: FrozenWorld;
  endpoint: ModelEndpoint;
  exchanges: RecordedExchange[];
};

async function bodyOf(request: IncomingMessage) {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(chunk as Buffer);
  return Buffer.concat(chunks);
}

async function send(response: ServerResponse, result: Response) {
  response.writeHead(result.status, Object.fromEntries(result.headers));
  if (!result.body) return void response.end();
  // Closing the client also cancels the upstream generation.
  await pipeline(
    Readable.fromWeb(result.body as NodeReadableStream<Uint8Array>),
    response,
  );
}

/**
 * Loopback replacement for Mobility Core. The tool names, descriptions, input
 * schemas and MCP serialization are Core's own; only execution is frozen.
 */
export async function startCoreStub(state: StubState, port = 0) {
  const mcp = createMcpHandler(
    (server) => {
      const frozen = {
        registerTool(
          name: string,
          config: Parameters<typeof server.registerTool>[1],
        ) {
          return server.registerTool(name, config, async (input: unknown) => {
            const result = state.world.execute(name, input);
            return result.isError
              ? { ...mcpResult(result.value), isError: true }
              : mcpResult(result.value);
          });
        },
      };
      registerMobilityTools(
        frozen as unknown as Parameters<typeof registerMobilityTools>[0],
      );
    },
    { serverInfo: { name: "mobility-core", version: "0.2.0" } },
  );

  const binding = (sessionId: string, turnId: string): TurnBinding =>
    turnBinding.parse({
      id: randomUUID(),
      principalId: evaluationPrincipal,
      sessionId,
      turnId,
      providerId: "00000000-0000-4000-8000-0000000000e3",
      providerName: "Frozen evaluation",
      model: {
        id: "00000000-0000-4000-8000-0000000000e4",
        providerId: "00000000-0000-4000-8000-0000000000e3",
        modelId: state.endpoint.model,
        name: "Evaluated model",
        protocol: "chat-completions",
        contextTokens: state.endpoint.contextTokens,
        maxOutputTokens: state.endpoint.maxOutputTokens,
        tools: true,
        streaming: true,
        ready: true,
        version: 1,
        enabled: true,
      },
      credentialId: "00000000-0000-4000-8000-0000000000e5",
      credentialVersion: 1,
      grantId: null,
      outputLimit: state.endpoint.maxOutputTokens,
      policyVersion: 1,
      policy,
    });

  async function route(request: Request): Promise<Response> {
    const { pathname } = new URL(request.url);
    if (request.headers.get("authorization") !== `Bearer ${evaluationToken}`)
      return Response.json({ error: "access_denied" }, { status: 401 });
    if (pathname === "/mcp") return mcp(request);
    if (request.method !== "POST")
      return Response.json({ error: "not_found" }, { status: 404 });
    const text = await request.text();
    if (pathname === "/internal/evaluation") {
      const { action } = JSON.parse(text) as { action: string };
      return Response.json(
        action === "identify"
          ? { principalId: evaluationPrincipal, label: "Frozen evaluation" }
          : { ok: true },
      );
    }
    if (pathname === "/internal/llm/runtime") {
      const action = runtimeLlmAction.parse(JSON.parse(text));
      return Response.json(
        action.action === "turn.bind"
          ? binding(action.sessionId, action.turnId)
          : { ok: true },
      );
    }
    if (pathname === "/internal/telemetry")
      return Response.json({ accepted: true, acknowledged: [] });
    if (pathname === "/internal/llm/v1/chat/completions") {
      const frozen = freezeTurnClock(text);
      const chat = JSON.parse(frozen.text) as ChatRequest;
      // Compactions carry neither tools nor the instructions with the clock.
      const purpose = chat.tools?.length ? "step" : "compaction";
      if (purpose === "step" && !frozen.replaced)
        // Without the clock line the prompt would silently depend on real time.
        return Response.json({ error: "invalid_request" }, { status: 400 });
      const contentBytes = Buffer.byteLength(
        JSON.stringify({ messages: chat.messages, tools: chat.tools }),
      );
      return state.endpoint.complete(
        chat,
        (exchange) =>
          state.exchanges.push({ ...exchange, purpose, contentBytes }),
        request.signal,
      );
    }
    return Response.json({ error: "not_found" }, { status: 404 });
  }

  const server = createServer(async (incoming, outgoing) => {
    const closed = new AbortController();
    outgoing.once("close", () => {
      if (!outgoing.writableFinished) closed.abort();
    });
    try {
      const body = await bodyOf(incoming);
      const headers = new Headers();
      for (const [key, value] of Object.entries(incoming.headers))
        if (value) headers.set(key, [value].flat().join(", "));
      const request = new Request(
        `http://${incoming.headers.host}${incoming.url}`,
        {
          method: incoming.method ?? "GET",
          headers,
          signal: closed.signal,
          ...(body.length ? { body } : {}),
        },
      );
      await send(outgoing, await route(request));
    } catch (error) {
      if (!outgoing.headersSent && !outgoing.destroyed) {
        outgoing.writeHead(500, { "Content-Type": "application/json" });
        outgoing.end(JSON.stringify({ error: "service_unavailable" }));
      }
      if (process.env.EVALUATION_DEBUG) console.error(error);
    }
  });
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", resolve);
  });
  return {
    port: (server.address() as AddressInfo).port,
    close: () =>
      new Promise<void>((resolve) => {
        server.closeAllConnections();
        server.close(() => resolve());
      }),
  };
}
