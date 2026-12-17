import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { parseSurvivedMutants } from "../src/stryker.ts";

const fixtureUrl = new URL("./fixtures/mutation.json", import.meta.url);

test("parseSurvivedMutants keeps only Survived mutants from the fixture", async () => {
  const report = JSON.parse(await readFile(fixtureUrl, "utf8"));
  const mutants = parseSurvivedMutants(report, "src/query.ts");
  assert.equal(mutants.length, 1);
  assert.deepEqual(mutants[0], {
    id: "0",
    file: "src/query.ts",
    line: 12,
    column: 5,
    mutatorName: "StringLiteral",
    original: "",
    replacement: '""',
  });
});

test("parseSurvivedMutants prefers a per-mutant file and original when present", async () => {
  const report = {
    schemaVersion: "0.6.0",
    mutants: [
      {
        id: 7,
        file: "src/other.ts",
        original: "return a == b;",
        mutatorName: "EqualityOperator",
        replacement: "return a === b;",
        status: "Survived",
        origin: { location: { start: { line: 3, column: 10 } } },
      },
      { id: 8, status: "Killed" },
      { id: 9, status: "Survived" },
    ],
  };
  const mutants = parseSurvivedMutants(report, "src/query.ts");
  assert.equal(mutants.length, 2);
  assert.deepEqual(mutants[0], {
    id: "7",
    file: "src/other.ts",
    line: 3,
    column: 10,
    mutatorName: "EqualityOperator",
    original: "return a == b;",
    replacement: "return a === b;",
  });
  assert.equal(mutants[1].id, "9");
  assert.equal(mutants[1].file, "src/query.ts");
  assert.equal(mutants[1].line, 0);
  assert.equal(mutants[1].column, 0);
  assert.equal(mutants[1].mutatorName, "");
});

test("parseSurvivedMutants returns [] for reports without a mutants array", () => {
  assert.deepEqual(parseSurvivedMutants({}), []);
  assert.deepEqual(parseSurvivedMutants(null), []);
  assert.deepEqual(parseSurvivedMutants({ mutants: "nope" }), []);
});
