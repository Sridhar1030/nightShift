/**
 * The Omega tools the night crew can call: run_stryker (real) and write_test
 * (a stub that records the mutant for a later increment).
 */
import { ToolRegistry, defineTool } from "@future-agi/omega-core";
import { loadConfig } from "./config.ts";
import type { NightShiftConfig } from "./config.ts";
import { runStryker } from "./stryker.ts";
import type { Mutant } from "./stryker.ts";

let configured: NightShiftConfig | null = null;

/** Point the tools at a night configuration; falls back to loadConfig() when unset. */
export function configureTools(config: NightShiftConfig): void {
  configured = config;
}

function activeConfig(): NightShiftConfig {
  return configured ?? loadConfig();
}

/** Run Stryker on the configured target file and report the surviving mutants. */
export const runStrykerTool = defineTool({
  name: "run_stryker",
  description:
    "Run Stryker mutation testing on the configured target file and report the mutants that survived the test suite.",
  inputSchema: {
    type: "object",
    properties: {
      targetDir: {
        type: "string",
        description: "Target repository directory. Defaults to the configured targetDir.",
      },
      targetFile: {
        type: "string",
        description: "Source file to mutate, relative to the target repo. Defaults to the configured targetFile.",
      },
      incremental: {
        type: "boolean",
        description: "Use Stryker's incremental mode (cache keyed on file and git commit hash).",
      },
    },
    required: [],
  },
  async execute(input) {
    const config = activeConfig();
    const args = (input ?? {}) as { targetDir?: unknown; targetFile?: unknown; incremental?: unknown };
    const targetDir =
      typeof args.targetDir === "string" && args.targetDir.length > 0 ? args.targetDir : config.targetDir;
    const targetFile =
      typeof args.targetFile === "string" && args.targetFile.length > 0 ? args.targetFile : config.targetFile;
    const incremental = args.incremental === true;
    const mutants = await runStryker(targetDir, targetFile, { incremental });
    return { targetDir, targetFile, incremental, survivedCount: mutants.length, mutants };
  },
});

const recordedMutants: Mutant[] = [];

/** Mutants recorded by the write_test stub so far. */
export function getRecordedMutants(): readonly Mutant[] {
  return recordedMutants;
}

/** Stub: records a surviving mutant and reports that no test file was written. */
export const writeTestTool = defineTool({
  name: "write_test",
  description:
    "Record a surviving mutant so a test can be written to kill it. Stub: records the mutant and reports that nothing was written yet.",
  inputSchema: {
    type: "object",
    properties: {
      id: { type: "string", description: "Mutant id from run_stryker." },
      file: { type: "string", description: "File the mutant lives in." },
      line: { type: "integer", description: "Line of the mutant." },
      column: { type: "integer", description: "Column of the mutant." },
      mutatorName: { type: "string", description: "Mutator that produced the mutant." },
      original: { type: "string", description: "Original code the mutant replaced." },
      replacement: { type: "string", description: "Code the mutant replaced it with." },
    },
    required: ["id"],
  },
  async execute(input) {
    const args = (input ?? {}) as Record<string, unknown>;
    const mutant: Mutant = {
      id: typeof args.id === "string" ? args.id : "",
      file: typeof args.file === "string" && args.file.length > 0 ? args.file : activeConfig().targetFile,
      line: typeof args.line === "number" ? args.line : 0,
      column: typeof args.column === "number" ? args.column : 0,
      mutatorName: typeof args.mutatorName === "string" ? args.mutatorName : "",
      original: typeof args.original === "string" ? args.original : "",
      replacement: typeof args.replacement === "string" ? args.replacement : "",
    };
    recordedMutants.push(mutant);
    return { written: false, reason: "stub" };
  },
});

/** Registry holding both crew tools. */
export const toolRegistry = new ToolRegistry().register(runStrykerTool).register(writeTestTool);
