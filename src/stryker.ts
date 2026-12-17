/**
 * StrykerJS driver: writes a minimal stryker.config.json into the target repo,
 * runs `npx stryker run` there with child_process, and returns the mutants that
 * survived the test suite.
 */
import { spawn } from "node:child_process";
import { readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";

/** A mutant reported by Stryker's JSON reporter. */
export type Mutant = {
  readonly id: string;
  readonly file: string;
  readonly line: number;
  readonly column: number;
  readonly mutatorName: string;
  readonly original: string;
  readonly replacement: string;
}

export interface RunStrykerOptions {
  /** Use Stryker's incremental mode, keyed on file and git commit hash. */
  incremental?: boolean;
}

const CONFIG_FILE = "stryker.config.json";
const REPORT_FILE = path.join("reports", "mutation", "mutation.json");

interface RawMutant {
  id?: unknown;
  mutatorName?: unknown;
  replacement?: unknown;
  original?: unknown;
  status?: unknown;
  file?: unknown;
  fileName?: unknown;
  origin?: { location?: { start?: { line?: unknown; column?: unknown } } };
}

/** Extract the Survived mutants from a parsed Stryker mutation report. */
export function parseSurvivedMutants(report: unknown, fallbackFile = ""): Mutant[] {
  const root = report as { mutants?: unknown };
  if (!root || typeof root !== "object" || !Array.isArray(root.mutants)) {
    return [];
  }
  const survived: Mutant[] = [];
  for (const entry of root.mutants) {
    if (!entry || typeof entry !== "object") {
      continue;
    }
    const mutant = entry as RawMutant;
    if (mutant.status !== "Survived") {
      continue;
    }
    const start = mutant.origin?.location?.start;
    survived.push({
      id: mutant.id === undefined || mutant.id === null ? "" : String(mutant.id),
      file:
        typeof mutant.file === "string"
          ? mutant.file
          : typeof mutant.fileName === "string"
            ? mutant.fileName
            : fallbackFile,
      line: typeof start?.line === "number" ? start.line : 0,
      column: typeof start?.column === "number" ? start.column : 0,
      mutatorName: typeof mutant.mutatorName === "string" ? mutant.mutatorName : "",
      original: typeof mutant.original === "string" ? mutant.original : "",
      replacement: typeof mutant.replacement === "string" ? mutant.replacement : "",
    });
  }
  return survived;
}

async function writeStrykerConfig(targetDir: string, file: string, incremental: boolean): Promise<void> {
  const config: Record<string, unknown> = {
    testRunner: "vitest",
    plugins: ["@stryker-mutator/vitest-runner"],
    mutate: [file],
    reporters: ["json"],
  };
  if (incremental) {
    // Stryker caches mutation results per file, keyed on the file and the git
    // commit hash, so a rerun only re-mutates what changed since last night.
    config.incremental = "file";
  }
  await writeFile(path.join(targetDir, CONFIG_FILE), `${JSON.stringify(config, null, 2)}\n`, "utf8");
}

/** Run `npx stryker run` in the target repo and resolve with its exit code. */
function runStrykerCli(cwd: string): Promise<number> {
  return new Promise((resolve, reject) => {
    const child = spawn("npx", ["stryker", "run"], {
      cwd,
      stdio: "inherit",
      shell: process.platform === "win32",
    });
    child.on("error", reject);
    child.on("close", (code) => resolve(code ?? 1));
  });
}

/**
 * Mutate `file` in the target repo with Stryker and return the surviving mutants.
 * Writes stryker.config.json into the target repo first, then runs
 * `npx stryker run` there and parses reports/mutation/mutation.json.
 */
export async function runStryker(
  targetDir: string,
  file: string,
  options: RunStrykerOptions = {},
): Promise<Mutant[]> {
  await writeStrykerConfig(targetDir, file, options.incremental === true);
  const reportPath = path.join(targetDir, REPORT_FILE);
  // Drop any stale report so a failed run can never return last night's mutants.
  await rm(reportPath, { force: true });
  const exitCode = await runStrykerCli(targetDir);
  let report: string;
  try {
    report = await readFile(reportPath, "utf8");
  } catch {
    throw new Error(`Stryker produced no report at ${reportPath} (exit code ${exitCode})`);
  }
  return parseSurvivedMutants(JSON.parse(report), file);
}
