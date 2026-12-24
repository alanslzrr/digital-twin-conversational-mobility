import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { frozenNow } from "./clock";
import { evaluationToken, type StubState, startCoreStub } from "./core-stub";
import type { ChatRequest } from "./model-endpoint";
import { createWorld } from "./world";

const clock = (instant: string) => ({
  role: "system" as const,
  content: `Reloj del servidor al inicio de este turno: ${instant}. Usa la hora local.`,
});
const tools = [{ type: "function", function: { name: "connection_search" } }];

describe("loopback Core", () => {
  const forwarded: ChatRequest[] = [];
  const state: StubState = {
    world: createWorld(),
    exchanges: [],
    endpoint: {
      model: "stub",
      contextTokens: 16_384,
      maxOutputTokens: 256,
      async complete(request, record) {
        forwarded.push(request);
        record({
          inputTokens: 1,
          outputTokens: 1,
          finishReason: "stop",
          durationMs: 1,
          status: 200,
        });
        return Response.json({ choices: [] });
      },
    },
  };
  let core: Awaited<ReturnType<typeof startCoreStub>>;
  beforeEach(async () => {
    forwarded.length = 0;
    state.exchanges = [];
    core = await startCoreStub(state);
  });
  afterEach(() => core.close());

  const complete = (body: object, token = evaluationToken) =>
    fetch(`http://127.0.0.1:${core.port}/internal/llm/v1/chat/completions`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    });

  it("replaces the live clock of an agent step", async () => {
    const response = await complete({
      messages: [clock("2027-03-04T05:06:07.890Z")],
      tools,
    });
    expect(response.status).toBe(200);
    expect(forwarded[0]?.messages[0]?.content).toContain(
      frozenNow.toISOString(),
    );
    expect(JSON.stringify(forwarded)).not.toContain("2027-03-04");
    expect(state.exchanges[0]).toMatchObject({ purpose: "step" });
  });

  it("rejects an agent step without the clock line", async () => {
    const response = await complete({
      messages: [{ role: "user", content: "Hola" }],
      tools,
    });
    expect(response.status).toBe(400);
    expect(forwarded).toHaveLength(0);
  });

  it("forwards the compaction that EVE requests near the context limit", async () => {
    const messages = [{ role: "user", content: "Resume la conversación" }];
    const response = await complete({ messages });
    expect(response.status).toBe(200);
    expect(state.exchanges[0]).toMatchObject({
      purpose: "compaction",
      contentBytes: Buffer.byteLength(JSON.stringify({ messages })),
    });
  });

  it("requires the evaluation token", async () => {
    const response = await complete({ messages: [], tools }, "other");
    expect(response.status).toBe(401);
  });
});
