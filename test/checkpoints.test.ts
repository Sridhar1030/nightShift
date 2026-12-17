import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { listCheckpoints, loadCheckpoint, saveCheckpoint } from "../src/checkpoints.ts";

async function withTempDir(run: (dir: string) => Promise<void>): Promise<void> {
  const dir = await mkdtemp(path.join(tmpdir(), "nightshift-checkpoints-"));
  try {
    await run(dir);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

test("saveCheckpoint writes <id>.json atomically and leaves no .tmp behind", async () => {
  await withTempDir(async (dir) => {
    const checkpoint = { steps: ["mutate"], completedAt: "2026-02-03T00:00:00.000Z" };
    const savedTo = await saveCheckpoint(dir, "night-1", checkpoint);
    assert.equal(savedTo, path.join(dir, "night-1.json"));
    const entries = await readdir(dir);
    assert.deepEqual(entries, ["night-1.json"]);
    const onDisk = JSON.parse(await readFile(savedTo, "utf8"));
    assert.deepEqual(onDisk, checkpoint);
  });
});

test("saveCheckpoint then loadCheckpoint round-trips the checkpoint", async () => {
  await withTempDir(async (dir) => {
    const checkpoint = { workflowId: "nightshift-night", steps: [{ id: "mutate", status: "done" }] };
    await saveCheckpoint(dir, "rt-1", checkpoint);
    const loaded = await loadCheckpoint(dir, "rt-1");
    assert.deepEqual(loaded, checkpoint);
  });
});

test("saving the same id twice overwrites cleanly", async () => {
  await withTempDir(async (dir) => {
    await saveCheckpoint(dir, "dup", { v: 1 });
    await saveCheckpoint(dir, "dup", { v: 2 });
    assert.deepEqual(await loadCheckpoint(dir, "dup"), { v: 2 });
    const entries = await readdir(dir);
    assert.deepEqual(entries, ["dup.json"]);
  });
});

test("listCheckpoints returns sorted ids and ignores stray .tmp files", async () => {
  await withTempDir(async (dir) => {
    await saveCheckpoint(dir, "b-two", { v: 1 });
    await saveCheckpoint(dir, "a-one", { v: 2 });
    await writeFile(path.join(dir, "crash.json.tmp"), "{ partial", "utf8");
    const ids = await listCheckpoints(dir);
    assert.deepEqual(ids, ["a-one", "b-two"]);
  });
});

test("listCheckpoints returns [] when the directory does not exist", async () => {
  const ids = await listCheckpoints(path.join(tmpdir(), "nightshift-definitely-missing-9274"));
  assert.deepEqual(ids, []);
});
