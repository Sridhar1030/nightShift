# nightShift

nightShift is an overnight mutation-testing crew. It runs
[StrykerJS](https://stryker-mutator.io) mutation testing against a target
repository, collects the mutants that survived the test suite, and has an
Omega agent team write the tests that kill them — while you sleep.

## How it works

1. The **Mutator** agent runs the `run_stryker` tool, which mutates one
   configured file with Stryker (Vitest runner) and returns the surviving
   mutants.
2. The **Fixer** agent takes one surviving mutant and calls the `write_test`
   tool for it (currently a stub that records the mutant).
3. The two agents are wired Mutator -> Fixer with `defineWorkflow`. Every
   checkpoint is saved atomically under `checkpoints/`, so an interrupted
   night resumes from the last checkpoint ("picked up again from step N of
   9").
4. Every step is logged to `runs/<ISO date>/steps.jsonl` (one JSON line per
   step) and a readable `runs/<ISO date>/run.log`.

## Setup

- Node.js >= 22.18 and npm.
- `npm install`
- A target repository to mutate. The default is `../nightShift-target-ufo`,
  a clone of [unjs/ufo](https://github.com/unjs/ufo) (TypeScript + Vitest);
  the target needs its dependencies installed and Stryker available. Point
  `NIGHTSHIFT_TARGET_DIR` elsewhere to use your own repo.
- Copy `.env.example` to `.env` and adjust:
  - `NIGHTSHIFT_TARGET_DIR` — target repo path (default `../nightShift-target-ufo`)
  - `NIGHTSHIFT_TARGET_FILE` — file to mutate (default `src/query.ts`)
  - `NIGHTSHIFT_MODEL` — Omega model id (default `ollama:qwen4:35b-a3b`)
  - `NIGHTSHIFT_MUTANT_LIMIT` — surviving mutants the Fixer takes per run;
    0 means all (default 3)
- Ollama running locally with the Qwen model named by `NIGHTSHIFT_MODEL`
  pulled, so the whole night stays on local compute.

## Run

```
npm run night
```

or directly: `node src/index.ts`.

Offline checks that need no model or target repo: `npm test` and
`npm run typecheck`.

## Notes

- Built with Tirion.
- Claude Code was used for planning and for orchestrating Tirion.
- The crew runs entirely on the local model Qwen through Ollama — no cloud
  model calls.