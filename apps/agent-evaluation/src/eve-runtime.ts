import { type ChildProcess, spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { evaluationSelection, evaluationToken } from "./core-stub";

export type EveEvent = {
  type: string;
  data?: Record<string, unknown>;
  meta?: { id?: string; at?: string };
};

const bundle = resolve(import.meta.dirname, "../../eve-web/.output");

/**
 * EVE compiles the MCP address into its manifest, so an environment variable
 * alone does not move it. The evaluation edits a private copy of the bundle and
 * leaves the installed `.output` untouched.
 */
async function isolateBundle(directory: string, mcpUrl: string) {
  if (!existsSync(join(bundle, "server/index.mjs")))
    throw new Error("Run pnpm build:agent before the agent evaluation");
  await cp(bundle, directory, { recursive: true });
  const entry = join(directory, "server/index.mjs");
  const source = await readFile(entry, "utf8");
  const compiled = /("url": )"http:\/\/127\.0\.0\.1:\d+\/mcp"/g;
  if (source.match(compiled)?.length !== 1)
    throw new Error("The agent bundle does not contain one compiled MCP URL");
  await writeFile(
    entry,
    source.replace(compiled, `$1${JSON.stringify(mcpUrl)}`),
  );
  return entry;
}

/** Runs the production agent bundle that `pnpm build:agent` writes. */
export async function startEve(options: { port: number; corePort: number }) {
  const origin = `http://127.0.0.1:${options.port}`;
  const mcpUrl = `http://127.0.0.1:${options.corePort}/mcp`;
  const workspace = await mkdtemp(join(tmpdir(), "mobai-evaluation-"));
  const workflowData = join(workspace, "workflow");
  const entry = await isolateBundle(join(workspace, "agent"), mcpUrl);
  // Explicit environment: no .env file, provider key or proxy setting is inherited.
  const child: ChildProcess = spawn(process.execPath, [entry], {
    cwd: join(workspace, "agent"),
    env: {
      PATH: process.env.PATH ?? "",
      HOME: workspace,
      TMPDIR: process.env.TMPDIR ?? tmpdir(),
      NODE_ENV: "production",
      HOST: "127.0.0.1",
      NITRO_HOST: "127.0.0.1",
      PORT: String(options.port),
      NITRO_PORT: String(options.port),
      MOBILITY_MCP_URL: mcpUrl,
      MOBILITY_MCP_TOKEN: evaluationToken,
      EVALUATION_ORIGIN: origin,
      MOBILITY_BUDGET_MODE: "interactive",
      MOBAI_OTEL_ENABLED: "false",
      WORKFLOW_LOCAL_DATA_DIR: workflowData,
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let log = "";
  const keep = (chunk: Buffer) => {
    log = (log + chunk.toString()).slice(-20_000);
    if (process.env.EVALUATION_DEBUG) process.stderr.write(chunk);
  };
  child.stdout?.on("data", keep);
  child.stderr?.on("data", keep);
  let exited = false;
  const exit = new Promise<void>((done) =>
    child.once("exit", () => {
      exited = true;
      done();
    }),
  );
  const stop = async () => {
    if (!exited) child.kill("SIGTERM");
    await Promise.race([exit, delay(5_000)]);
    if (!exited) child.kill("SIGKILL");
    await rm(workspace, { recursive: true, force: true, maxRetries: 3 });
  };
  for (let attempt = 0; ; attempt++) {
    const ready = await fetch(`${origin}/eve/v1/health`)
      .then((response) => response.ok)
      .catch(() => false);
    if (ready) break;
    if (exited || attempt === 60) {
      await stop();
      throw new Error(`EVE did not become ready\n${log}`);
    }
    await delay(500);
  }

  const headers = {
    "Content-Type": "application/json",
    Origin: origin,
    Cookie: "evaluation=frozen",
    "x-mobai-selection": evaluationSelection,
  };
  async function post(path: string, message: string) {
    for (let attempt = 0; ; attempt++) {
      const response = await fetch(`${origin}${path}`, {
        method: "POST",
        headers,
        body: JSON.stringify({ message }),
      });
      if (response.ok) return (await response.json()) as { sessionId: string };
      if (response.status !== 409 || attempt === 20)
        throw new Error(
          `EVE rejected the message (${response.status}): ${await response.text()}`,
        );
      await delay(500);
    }
  }

  return {
    stop,
    log: () => log,
    /** Sends the user turns in order through one session and returns its events. */
    async converse(turns: string[], timeoutMs: number) {
      const events: EveEvent[] = [];
      let sessionId = "";
      const deadline = AbortSignal.timeout(timeoutMs);
      for (const [index, message] of turns.entries()) {
        if (index === 0)
          sessionId = (await post("/eve/v1/session", message)).sessionId;
        else await post(`/eve/v1/session/${sessionId}`, message);
        const settled = await readTurn(sessionId, events, deadline);
        if (!settled) break;
      }
      return { sessionId, events };
    },
  };

  /** Resolves true when the session waits for another message. */
  async function readTurn(
    sessionId: string,
    events: EveEvent[],
    signal: AbortSignal,
  ) {
    const response = await fetch(
      `${origin}/eve/v1/session/${sessionId}/stream?startIndex=${events.length}`,
      { headers, signal },
    );
    if (!response.ok || !response.body)
      throw new Error(`EVE stream failed (${response.status})`);
    const decoder = new TextDecoder();
    let pending = "";
    for await (const chunk of response.body) {
      pending += decoder.decode(chunk, { stream: true });
      const lines = pending.split("\n");
      pending = lines.pop() ?? "";
      for (const line of lines) {
        if (!line.trim()) continue;
        const event = JSON.parse(line) as EveEvent;
        events.push(event);
        if (event.type === "input.requested") return false;
        if (event.type === "session.waiting") return true;
        if (
          event.type === "session.failed" ||
          event.type === "session.completed"
        )
          return false;
      }
    }
    return false;
  }
}
