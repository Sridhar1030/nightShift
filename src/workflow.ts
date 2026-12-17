/**
 * The night workflow: the Mutator finds surviving mutants, the Fixer writes
 * tests for them. Every step is checkpointed and logged; an interrupted night
 * resumes from the last checkpoint.
 */
import path from "node:path";
import { AgentWorkflowRunner, OmegaRuntime, agentStep, defineWorkflow } from "@future-agi/omega-core";
import { Fixer, Mutator } from "./agents.ts";
import { configureTools, toolRegistry } from "./tools.ts";
import { stepLogger } from "./log.ts";
import type { StepLogger } from "./log.ts";
import { listCheckpoints, loadCheckpoint, saveCheckpoint } from "./checkpoints.ts";
import type { NightShiftConfig } from "./config.ts";

/** Total steps in the full night plan; the resume message counts against it. */
const TOTAL_STEPS = 9;

/** The Mutator -> Fixer workflow. */
export function buildWorkflow() {
  return defineWorkflow({
    name: "nightshift-night",
    description: "Mutator finds surviving mutants; Fixer calls write_test for each one.",
    steps: [agentStep("mutate", Mutator), agentStep("fix", Fixer)],
    edges: [{ id: "mutate-to-fix", source: "mutate", target: "fix", kind: "next" }],
    entryNodeIds: ["mutate"],
    outputNodeId: "fix",
  });
}

export interface RunnerOptions {
  /** Step logger for this run. */
  logger: StepLogger;
  /** Directory checkpoints are saved to. */
  checkpointDir: string;
}

/** Build a runner whose checkpoints are saved atomically and whose events are logged. */
export function makeRunner(options: RunnerOptions): AgentWorkflowRunner {
  const runtime = new OmegaRuntime({ tools: toolRegistry });
  return new AgentWorkflowRunner({
    runtime,
    agents: [Mutator.spec, Fixer.spec],
    maxSupersteps: 10,
    onEvent: async (event) => {
      await options.logger.log(eventLabel(event));
    },
    onCheckpoint: async (checkpoint, context) => {
      const id = checkpointId(context);
      const savedTo = await saveCheckpoint(options.checkpointDir, id, checkpoint);
      await options.logger.log("checkpoint-saved", { checkpoint: id, savedTo });
    },
  });
}

/** Best-effort event name from a stream event. */
function eventLabel(event: unknown): string {
  if (event && typeof event === "object") {
    const record = event as Record<string, unknown>;
    for (const key of ["type", "kind", "name", "event"]) {
      const value = record[key];
      if (typeof value === "string" && value.length > 0) {
        return value;
      }
    }
  }
  return "event";
}

function contextValue(context: unknown, key: string): string | undefined {
  if (!context || typeof context !== "object") {
    return undefined;
  }
  const value = (context as Record<string, unknown>)[key];
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

/** Best-effort checkpoint id: a sortable timestamp, plus the run id when known. */
function checkpointId(context: unknown): string {
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const runId =
    contextValue(context, "workflowRunId") ??
    contextValue(context, "traceId") ??
    contextValue(context, "workflowId");
  return runId ? `${stamp}--${runId}` : stamp;
}

/** Best-effort count of completed steps in a checkpoint. */
function stepProgress(checkpoint: unknown): number {
  if (!checkpoint || typeof checkpoint !== "object") {
    return 0;
  }
  const record = checkpoint as Record<string, unknown>;
  for (const key of ["steps", "completedSteps", "stepResults", "completed", "results"]) {
    const value = record[key];
    if (Array.isArray(value)) {
      return value.length;
    }
  }
  return 0;
}

/** The newest saved checkpoint in a directory, or null when there is none. */
async function latestCheckpoint(dir: string): Promise<{ id: string; checkpoint: unknown } | null> {
  const ids = await listCheckpoints(dir);
  const id = ids.at(-1);
  if (!id) {
    return null;
  }
  try {
    return { id, checkpoint: await loadCheckpoint(dir, id) };
  } catch {
    return null;
  }
}

/**
 * Run a night: configure the tools, resume from any saved checkpoint when one
 * exists, and otherwise start fresh.
 */
export async function runNight(config: NightShiftConfig): Promise<unknown> {
  configureTools(config);
  const workspaceRoot = process.cwd();
  const runsDir = path.resolve(workspaceRoot, "runs");
  const checkpointDir = path.resolve(workspaceRoot, "checkpoints");
  const logger = stepLogger(runsDir);
  await logger.log("night-start", {
    config: {
      targetDir: config.targetDir,
      targetFile: config.targetFile,
      model: config.model,
      mutantLimit: config.mutantLimit,
    },
  });

  const runner = makeRunner({ logger, checkpointDir });
  const defined = buildWorkflow();
  const input = {
    targetDir: config.targetDir,
    targetFile: config.targetFile,
    mutantLimit: config.mutantLimit,
  };

  const existing = await latestCheckpoint(checkpointDir);
  if (existing) {
    const completed = stepProgress(existing.checkpoint);
    await logger.log("resume", {
      checkpoint: existing.id,
      message: `picked up again from step ${completed} of ${TOTAL_STEPS}`,
    });
    try {
      return await runner.resume(
        defined.workflow,
        { input },
        {
          checkpoint: existing.checkpoint as never,
          allowGraphChange: true,
          allowUnfingerprintedCheckpoint: true,
        },
      );
    } catch (error) {
      await logger.log("resume-failed", {
        error: error instanceof Error ? error.message : String(error),
        message: "checkpoint could not be resumed; starting a fresh run instead",
      });
    }
  }

  await logger.log("run-start", { message: "starting a fresh night run" });
  return await runner.run(defined.workflow, { input });
}
