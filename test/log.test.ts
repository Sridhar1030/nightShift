import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { stepLogger } from "../src/log.ts";

async function withTempDir(run: (dir: string) => Promise<void>): Promise<void> {
  const dir = await mkdtemp(path.join(tmpdir(), "nightshift-runs-"));
  try {
    await run(dir);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

test("stepLogger appends one JSON line per step to steps.jsonl", async () => {
  await withTempDir(async (runsDir) => {
    const logger = stepLogger(runsDir);
    await logger.log("night-start", { targetFile: "src/query.ts" });
    await logger.log("mutate");
    await logger.log("fix", { written: false });

    const days = await readdir(runsDir);
    assert.equal(days.length, 1);
    assert.match(days[0], /^\d{4}-\d{2}-\d{2}$/);

    const lines = (await readFile(logger.stepsFile, "utf8")).trim().split("\n");
    assert.equal(lines.length, 3);
    const records = lines.map(
      (line) =>
        JSON.parse(line) as { timestamp: string; step: string; detail?: { targetFile?: string } },
    );
    assert.deepEqual(
      records.map((record) => record.step),
      ["night-start", "mutate", "fix"],
    );
    for (const record of records) {
      assert.match(record.timestamp, /^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/);
      assert.ok(!Number.isNaN(Date.parse(record.timestamp)));
    }
    assert.equal(records[0].detail?.targetFile, "src/query.ts");
    assert.equal(records[1].detail, undefined);
  });
});

test("a second logger on the same day appends instead of truncating", async () => {
  await withTempDir(async (runsDir) => {
    const first = stepLogger(runsDir);
    await first.log("night-start");
    const second = stepLogger(runsDir);
    await second.log("mutate");
    const lines = (await readFile(first.stepsFile, "utf8")).trim().split("\n");
    assert.equal(lines.length, 2);
  });
});

test("stepLogger also writes a readable run.log", async () => {
  await withTempDir(async (runsDir) => {
    const logger = stepLogger(runsDir);
    await logger.log("night-start", { model: "ollama:qwen4:35b-a3b" });
    await logger.log("mutate");
    const logLines = (await readFile(logger.logFile, "utf8")).trim().split("\n");
    assert.equal(logLines.length, 2);
    assert.match(logLines[0], /night-start/);
    assert.match(logLines[0], /ollama:qwen4:35b-a3b/);
    assert.match(logLines[1], /mutate/);
  });
});
