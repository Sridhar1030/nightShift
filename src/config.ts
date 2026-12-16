/** nightShift configuration, read from the environment (.env is loaded by the caller). */

export interface NightShiftConfig {
  /** Path to the target repository clone the crew mutates. */
  readonly targetDir: string;
  /** Source file to mutate, relative to the target repo root. */
  readonly targetFile: string;
  /** Omega model id for the agents, e.g. "ollama:qwen4:35b-a3b". */
  readonly model: string;
  /** How many surviving mutants the Fixer takes per run; 0 means all of them. */
  readonly mutantLimit: number;
}

const DEFAULTS = {
  targetDir: "../nightShift-target-ufo",
  targetFile: "src/query.ts",
  model: "ollama:qwen4:35b-a3b",
  mutantLimit: 3,
} as const;

/** Resolve the crew configuration from an env record; throws on an invalid mutant limit. */
export function loadConfig(env: Record<string, string | undefined> = process.env): NightShiftConfig {
  const targetDir = env.NIGHTSHIFT_TARGET_DIR?.trim() || DEFAULTS.targetDir;
  const targetFile = env.NIGHTSHIFT_TARGET_FILE?.trim() || DEFAULTS.targetFile;
  const model = env.NIGHTSHIFT_MODEL?.trim() || DEFAULTS.model;
  const rawLimit = env.NIGHTSHIFT_MUTANT_LIMIT?.trim() || String(DEFAULTS.mutantLimit);
  const mutantLimit = Number.parseInt(rawLimit, 10);
  if (!Number.isInteger(mutantLimit) || mutantLimit < 0) {
    throw new Error(
      `NIGHTSHIFT_MUTANT_LIMIT must be a non-negative integer, got ${JSON.stringify(rawLimit)}`,
    );
  }
  return { targetDir, targetFile, model, mutantLimit };
}
