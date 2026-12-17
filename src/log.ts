/**
 * Step logging for a night run: one JSON line per step in
 * runs/<ISO date>/steps.jsonl plus a readable runs/<ISO date>/run.log.
 */
import { appendFile, mkdir } from "node:fs/promises";
import path from "node:path";

export interface StepLogger {
  /** Log directory for this run: <runsDir>/<ISO date>. */
  readonly dir: string;
  /** JSONL file with one record per step. */
  readonly stepsFile: string;
  /** Human-readable companion log. */
  readonly logFile: string;
  /** Append one step record to both files. */
  log(step: string, detail?: Record<string, unknown>): Promise<void>;
}

const DETAIL_LIMIT = 500;

function summarize(detail: Record<string, unknown> | undefined): string {
  if (!detail) {
    return "";
  }
  const json = JSON.stringify(detail);
  return json.length > DETAIL_LIMIT ? `${json.slice(0, DETAIL_LIMIT - 3)}...` : json;
}

/** Build a logger that appends to runs/<ISO date>/ under runsDir. */
export function stepLogger(runsDir: string): StepLogger {
  const day = new Date().toISOString().slice(0, 10);
  const dir = path.join(runsDir, day);
  const stepsFile = path.join(dir, "steps.jsonl");
  const logFile = path.join(dir, "run.log");

  return {
    dir,
    stepsFile,
    logFile,
    async log(step, detail) {
      const timestamp = new Date().toISOString();
      const record: Record<string, unknown> = { timestamp, step };
      if (detail) {
        record.detail = detail;
      }
      await mkdir(dir, { recursive: true });
      await appendFile(stepsFile, `${JSON.stringify(record)}\n`, "utf8");
      const suffix = summarize(detail);
      await appendFile(logFile, `${timestamp}  ${step}${suffix ? `  ${suffix}` : ""}\n`, "utf8");
    },
  };
}
