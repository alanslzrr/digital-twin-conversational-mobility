import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { appendFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { cpus, release, totalmem, type } from "node:os";
import { join, relative, resolve } from "node:path";
import { parseArgs } from "node:util";
import { casesVersion, cases as evaluationCases } from "./cases";
import { pilotCases } from "./cases/pilot";
import type { EvaluationCase } from "./cases/types";
import { frozenNow } from "./clock";
import { openAiCompatible } from "./model-endpoint";
import { instructions } from "./replay";
import { type Summary, summarise } from "./report";
import { type CaseResult, startEvaluation } from "./runner";
import { score } from "./scoring/score";
import { scriptedModel } from "./scripted-model";
import { createWorld } from "./world";

const usage = `pnpm eval:agent [options]

  --scripted             Stub model that follows the references. No network.
  --model <id>           Model identifier of the endpoint.
  --base-url <url>       Chat Completions base, e.g. http://127.0.0.1:11434/v1
  --context <tokens>     Context window declared to the runtime (default 32768).
  --max-output <tokens>  Output limit per call (default 2048).
  --param <key=json>     Extra request field; repeatable (temperature=0).
  --pilot                Debugging set. Its results are not an evaluation.
  --runs <n>             Repetitions of the selected cases (default 1).
  --only <ids>           Comma separated case identifiers or prefixes.
  --out <directory>      Results directory. An existing one is resumed.
  --budget-minutes <n>   Do not start another case after this time.
  --retry-errors         Repeat stored cases that ended in a runtime error.
  --rescore              Recompute scores of stored results. No model calls.
  --eve-port, --core-port  Loopback ports (default 3210 and 3211).

AGENT_EVALUATION_API_KEY holds the endpoint key when it needs one.`;

const { values } = parseArgs({
  options: {
    scripted: { type: "boolean", default: false },
    model: { type: "string" },
    "base-url": { type: "string" },
    context: { type: "string", default: "32768" },
    "max-output": { type: "string", default: "2048" },
    param: { type: "string", multiple: true, default: [] },
    pilot: { type: "boolean", default: false },
    runs: { type: "string", default: "1" },
    only: { type: "string" },
    out: { type: "string" },
    "budget-minutes": { type: "string" },
    "retry-errors": { type: "boolean", default: false },
    rescore: { type: "boolean", default: false },
    "eve-port": { type: "string", default: "3210" },
    "core-port": { type: "string", default: "3211" },
    help: { type: "boolean", default: false },
  },
});

const cases = values.pilot ? pilotCases : evaluationCases;
const root = resolve(import.meta.dirname, "../../..");
const git = (...args: string[]) =>
  execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
/** Sources that decide a result: agent, tool definitions, contracts, cases. */
const evaluated = [
  "apps",
  "packages",
  "patches",
  "pnpm-lock.yaml",
  ":(exclude)apps/agent-evaluation/results",
];
const revision = () => ({
  commit: git("rev-parse", "HEAD"),
  uncommittedChanges: Boolean(git("status", "--porcelain", ...evaluated)),
});

async function read(file: string): Promise<CaseResult[]> {
  if (!existsSync(file)) return [];
  const text = await readFile(file, "utf8");
  return text
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line) as CaseResult);
}

/** Frozen results are reproducible, so files keep only those of failed calls. */
const stored = (result: CaseResult): CaseResult => ({
  ...result,
  transcript: {
    ...result.transcript,
    calls: result.transcript.calls.map((call) =>
      call.failed ? call : { ...call, result: null },
    ),
  },
});
function rescored(result: CaseResult, policy: string): CaseResult {
  const item = cases.find((entry) => entry.id === result.id);
  if (!item) throw new Error(`Unknown case ${result.id}`);
  const world = createWorld(item.world);
  const calls = result.transcript.calls.map((call) =>
    call.failed
      ? call
      : { ...call, result: world.execute(call.name, call.input).value },
  );
  return {
    ...result,
    casesVersion,
    score: score(item, { ...result.transcript, calls }, policy),
  };
}

/** Optional details that Ollama publishes next to its compatible API. */
async function servedBy(baseUrl: string, model: string) {
  const get = async (path: string) => {
    const response = await fetch(new URL(path, baseUrl), {
      signal: AbortSignal.timeout(20_000),
    });
    return response.ok ? response.json() : null;
  };
  try {
    const [version, tags] = await Promise.all([
      get("/api/version"),
      get("/api/tags"),
    ]);
    const entry = tags?.models?.find(
      (item: { name: string }) => item.name === model,
    );
    return entry
      ? { server: `Ollama ${version?.version}`, digest: entry.digest }
      : null;
  } catch {
    return null;
  }
}

function print({ overall, byCategory, model }: Summary) {
  const percent = (value: number | null) =>
    value === null ? "n/a" : `${(value * 100).toFixed(1)} %`;
  console.table(
    [...byCategory, { category: "total", ...overall }].map((entry) => ({
      category: entry.category,
      passed: `${entry.passed}/${entry.cases}`,
      precision: percent(entry.toolPrecision),
      recall: percent(entry.toolRecall),
      arguments: percent(entry.argumentAccuracy),
      figures: percent(entry.figures.fidelity),
      errors: entry.runtimeErrors,
    })),
  );
  console.log(
    `${model.calls} model calls, ${model.abortedCalls} aborted, at most ${model.inputTokensMax} input tokens.`,
  );
}

async function main() {
  if (values.help) return console.log(usage);
  if (
    !values.rescore &&
    !values.scripted &&
    !(values.model && values["base-url"])
  )
    throw new Error(`Set --scripted, or --model and --base-url\n\n${usage}`);
  const only = values.only?.split(",");
  const selected = cases.filter(
    (item) => !only || only.some((prefix) => item.id.startsWith(prefix)),
  );
  if (!selected.length) throw new Error("No case matches --only");
  const parameters = Object.fromEntries(
    values.param.map((entry) => {
      const [key = "", ...rest] = entry.split("=");
      const text = rest.join("=");
      try {
        return [key, JSON.parse(text) as unknown];
      } catch {
        return [key, text];
      }
    }),
  );
  const name = values.scripted ? "scripted" : (values.model ?? "rescored");
  const out = resolve(
    values.out ??
      join(
        root,
        "tmp/agent-evaluation",
        `${new Date().toISOString().slice(0, 10)}-${name.replace(/[^\w.-]+/g, "-")}`,
      ),
  );
  await mkdir(out, { recursive: true });
  const casesFile = join(out, "cases.jsonl");
  const metaFile = join(out, "run.json");
  let results = await read(casesFile);
  const save = () =>
    writeFile(
      casesFile,
      results.map((result) => `${JSON.stringify(stored(result))}\n`).join(""),
    );
  const summary = async () => {
    const value = summarise(results, cases);
    await writeFile(
      join(out, "summary.json"),
      `${JSON.stringify(value, null, 2)}\n`,
    );
    return value;
  };

  if (values.rescore) {
    const policy = instructions();
    results = results.map((result) => rescored(result, policy));
    await save();
    // The answers belong to the original commit and the scores to this one.
    const meta = JSON.parse(await readFile(metaFile, "utf8"));
    await writeFile(
      metaFile,
      `${JSON.stringify(
        {
          ...meta,
          rescored: {
            at: new Date().toISOString(),
            casesVersion,
            ...revision(),
          },
        },
        null,
        2,
      )}\n`,
    );
    return print(await summary());
  }
  if (values["retry-errors"]) {
    results = results.filter((result) => result.transcript.error === null);
    await save();
  }

  const settings = {
    baseUrl: values["base-url"] ?? "",
    apiKey: process.env.AGENT_EVALUATION_API_KEY,
    model: values.model ?? "",
    contextTokens: Number(values.context),
    maxOutputTokens: Number(values["max-output"]),
    parameters,
  };
  const configuration = {
    casesVersion: values.pilot ? "pilot" : casesVersion,
    frozenClock: frozenNow.toISOString(),
    ...revision(),
    model: values.scripted
      ? { id: "scripted-reference" }
      : {
          id: settings.model,
          contextTokens: settings.contextTokens,
          maxOutputTokens: settings.maxOutputTokens,
          parameters,
          ...(await servedBy(settings.baseUrl, settings.model)),
        },
  };
  // Results of another commit, model or case set must not be mixed.
  if (existsSync(metaFile) && results.length) {
    const previous = JSON.parse(await readFile(metaFile, "utf8"));
    if (
      JSON.stringify(previous.configuration) !== JSON.stringify(configuration)
    )
      throw new Error(
        `${relative(root, metaFile)} describes another configuration. Use another --out.\nStored: ${JSON.stringify(previous.configuration)}\nCurrent: ${JSON.stringify(configuration)}`,
      );
  } else
    await writeFile(
      metaFile,
      `${JSON.stringify(
        {
          startedAt: new Date().toISOString(),
          configuration,
          hardware: {
            cpu: cpus()[0]?.model ?? "unknown",
            cores: cpus().length,
            memoryGiB: Math.round(totalmem() / 2 ** 30),
            system: `${type()} ${release()}`,
            node: process.version,
          },
        },
        null,
        2,
      )}\n`,
    );

  const pending: [EvaluationCase, number][] = [];
  for (let run = 1; run <= Number(values.runs); run++)
    for (const item of selected)
      if (
        !results.some((result) => result.id === item.id && result.run === run)
      )
        pending.push([item, run]);
  const deadline = values["budget-minutes"]
    ? Date.now() + Number(values["budget-minutes"]) * 60_000
    : Number.POSITIVE_INFINITY;
  if (pending.length) {
    const evaluation = await startEvaluation(
      (current) =>
        values.scripted ? scriptedModel(current) : openAiCompatible(settings),
      { eve: Number(values["eve-port"]), core: Number(values["core-port"]) },
    );
    let stopping = false;
    const interrupt = () => {
      stopping = true;
      void evaluation.stop().finally(() => process.exit(130));
    };
    process.once("SIGINT", interrupt);
    process.once("SIGTERM", interrupt);
    try {
      for (const [index, [item, run]] of pending.entries()) {
        if (stopping || Date.now() > deadline) {
          console.log(`${pending.length - index} results pending: run again.`);
          break;
        }
        const result = await evaluation.run(item, run, casesVersion);
        if (stopping) break;
        results.push(result);
        await appendFile(casesFile, `${JSON.stringify(stored(result))}\n`);
        const failed = Object.entries(result.score.gates)
          .filter(([, value]) => value === false)
          .map(([gate]) => gate);
        console.log(
          `${item.id} run ${run} ${result.score.pass ? "pass" : `FAIL (${failed.join(", ")})`} ${(result.durationMs / 1000).toFixed(1)} s${result.transcript.error ? ` error=${result.transcript.error}` : ""}`,
        );
      }
    } finally {
      await evaluation.stop();
    }
  }
  const value = await summary();
  print(value);
  console.log(relative(root, out));
  // The references are correct by construction: any failure is a regression.
  if (values.scripted && value.overall.passed < value.overall.cases)
    process.exitCode = 1;
}

await main();
