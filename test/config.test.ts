import { test } from "node:test";
import assert from "node:assert/strict";

import { loadConfig } from "../src/config.ts";

test("loadConfig applies defaults when the environment is empty", () => {
  const config = loadConfig({});
  assert.equal(config.targetDir, "../nightShift-target-ufo");
  assert.equal(config.targetFile, "src/query.ts");
  assert.equal(config.model, "ollama:qwen4:35b-a3b");
  assert.equal(config.mutantLimit, 3);
});

test("loadConfig reads overrides and allows mutantLimit 0", () => {
  const config = loadConfig({
    NIGHTSHIFT_TARGET_DIR: "/tmp/target",
    NIGHTSHIFT_TARGET_FILE: "src/other.ts",
    NIGHTSHIFT_MODEL: "ollama:llama3",
    NIGHTSHIFT_MUTANT_LIMIT: "0",
  });
  assert.equal(config.targetDir, "/tmp/target");
  assert.equal(config.targetFile, "src/other.ts");
  assert.equal(config.model, "ollama:llama3");
  assert.equal(config.mutantLimit, 0);
});

test("loadConfig rejects a non-integer mutant limit", () => {
  assert.throws(
    () => loadConfig({ NIGHTSHIFT_MUTANT_LIMIT: "many" }),
    /non-negative integer/,
  );
});
