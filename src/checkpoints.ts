/**
 * Checkpoint persistence for interrupted night runs: atomic save (write an
 * <id>.json.tmp, then rename it over <id>.json), load and list.
 */
import { mkdir, readFile, readdir, rename, writeFile } from "node:fs/promises";
import path from "node:path";

const SUFFIX = ".json";

/** Atomically save a checkpoint: write <id>.json.tmp, then rename over <id>.json. */
export async function saveCheckpoint(dir: string, id: string, checkpoint: unknown): Promise<string> {
  await mkdir(dir, { recursive: true });
  const finalPath = path.join(dir, `${id}${SUFFIX}`);
  const tmpPath = `${finalPath}.tmp`;
  await writeFile(tmpPath, JSON.stringify(checkpoint, null, 2), "utf8");
  await rename(tmpPath, finalPath);
  return finalPath;
}

/** Load and parse a saved checkpoint; throws if it is missing or unreadable. */
export async function loadCheckpoint(dir: string, id: string): Promise<unknown> {
  const raw = await readFile(path.join(dir, `${id}${SUFFIX}`), "utf8");
  return JSON.parse(raw);
}

/** List saved checkpoint ids in a directory, sorted; [] when the directory is missing. */
export async function listCheckpoints(dir: string): Promise<string[]> {
  let entries: string[];
  try {
    entries = await readdir(dir);
  } catch {
    return [];
  }
  return entries
    .filter((entry) => entry.endsWith(SUFFIX))
    .map((entry) => entry.slice(0, -SUFFIX.length))
    .sort();
}
