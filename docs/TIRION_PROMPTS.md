# Prompts to paste into Tirion

Use from Thu Dec 17, 12:01 AM IST, in order, in an empty public repo with
`/config vortex` connected. One prompt per session, commit after each. Let
Tirion plan first, read the plan, then let it build. Screen-record the
sessions: the demo must show Tirion building with the Vortex rows visible.

Prompt 0 is the organisers' starter prompt with the chore filled in.

## 0. Scaffold (MVP part 1)

```text
Create a new Node.js project for an Omega agent team. Install @future-agi/omega-core,
@future-agi/omega-sdk and @future-agi/omega-memory from npm (never install anything from the @omega
scope). Use github.com/future-agi/omega as the reference, especially
examples/cookbook/39-crash-safe-workflow and examples/cookbook/41-nightly-scheduled-agent.

Build two agents that work together on this chore: overnight mutation testing. The first agent runs
StrykerJS on one file of a target repository (path from config) and lists the mutants that survived.
The second takes one surviving mutant at a time and gets a test written that kills it. The target uses
pnpm and Vitest: Stryker's config needs "plugins": ["@stryker-mutator/vitest-runner"] listed explicitly. For now the
second agent calls a stub that writes nothing.

Save their progress to disk so a restarted process picks up from its last saved step, and write a
timestamped log of every step to a runs/ folder. Add a README with setup steps, a .env.example
file, an Apache-2.0 LICENSE and tests with node:test. Use TypeScript, ESM, Node 22.18 or later.
Plan first, then build, and keep the SonarQube checks passing.
```

## 1. Per-mutant checkpointed workflow (MVP part 2)

```text
Turn the second agent's work into an Omega workflow, one run per surviving mutant, with these steps
in order, one per superstep: claim, judge, worktree, write-test, prove, pr, gate, merge, record.
Leave judge, pr, gate and merge as pass-through stubs for now.

Save every workflow.checkpointed event to .nightshift/checkpoints/<mutantId>.json with a temp file
and rename, as cookbook recipe 39 does. On start, resume every unfinished mutant from its saved
checkpoint with runner.resume and log "picked up again from step N of 9".

The step in flight at a crash runs again, so make every step idempotent: claim keyed by mutant id,
worktree keyed by branch name nightshift/<file>-<mutantId>, the Stryker run keyed by file and commit
hash using Stryker's incremental mode. Keep a ledger file; a finished mutant is never queued again.

Add a test that SIGKILLs a child process mid-step and proves no finished step repeats.
Plan first, then build, and keep the SonarQube checks passing.
```

## 2. Tirion writes the test, and the kill is proven (MVP part 3)

```text
Implement write-test and prove.

write-test: run a coding agent as a supervised CLI subagent, following cookbook recipe 52 and the
how-to "Supervise CLI coding agents". Profile: command tirion, headless (--prompt), with
--prompt-permission-mode fail-on-ask and a --timeout. Run it in a LocalSandbox rooted at the
mutant's worktree with inheritEnv false; pass only the variables it needs through secretEnv (model
settings and TIRION_VORTEX_TOKEN, TIRION_VORTEX_CLOUD, TIRION_VORTEX_ORGANIZATION,
TIRION_VORTEX_PROJECT). Use a FileSubagentSessionStore and a fixed supervisorId, and call
sweepStaleSessions on start. Treat exit code 75 as retryable. The task text gives the file, the
original and mutated code fragment, and says: add one test that fails if this change were made;
edit test files only; commit with the mutant id in the message; if no such test can exist, reply
EQUIVALENT with a one-sentence reason and change nothing. Record EQUIVALENT as its own outcome.

prove: reject the change if it touches any non-test file. Run the new test on the original code
(must pass), apply the mutant and run it again (must fail), restore, then run it five more times
(must pass every time). On failure send the output back to write-test once; after a second failure
record the mutant as escaped.

Plan first, then build, and keep the SonarQube checks passing.
```

## 3. Scout and Judge

```text
Add two Omega agents.

Scout: tool-only. Tools call the SonarQube Cloud Web API for the target project (token from env)
for per-file coverage, complexity and open issues. It ranks files: covered on paper, complex and
issue-prone first. The Stryker agent now takes its files from Scout.

Judge: an LLM agent with no tools. For each surviving mutant it decides equivalent (cannot change
observable behaviour) or killable, with a one-sentence reason, and writes a short test brief for
killable ones. Strip comments and whitespace-only differences before asking the model. Equivalent
mutants are recorded and stop there.

Agents hand off Scout → Stryker → Judge → write-test. Tests use recorded fixtures, no network.
Plan first, then build, and keep the SonarQube checks passing.
```

## 4. Gatekeeper

```text
Implement pr, gate and merge.
pr: push the branch and open a pull request against the branch night/<date> with gh; reuse an
existing pull request for that branch.
gate: poll the SonarQube Cloud pull-request quality gate until it reports, with a timeout.
merge: merge only when prove passed and the gate is OK. Otherwise close the pull request with
SonarQube's reason and record a rejection.
Never push to main. At the end of the night open or update one roll-up pull request from
night/<date> to main. If a mutant looks like a real bug in the code, open a GitHub issue instead of
changing production code. Enforce a nightly cap on mutants and on spend from config.
Plan first, then build, and keep the SonarQube checks passing.
```

## 5. Night schedule and hardening

```text
Add the night runner: a tick, as in cookbook recipe 41, that queues one durable run per killable
mutant in a SqliteDurableRunStore keyed by mutant id, then drains with a worker that sets
recoverStaleAfterMs. Add `npm run night` (ticks for a configured number of hours) and `npm run tick`
for cron. Extend the kill test to SIGKILL at each of the nine steps and assert: no duplicate branch,
pull request or merge, and finished mutants untouched. Add a README section with one command that
reproduces the pull-the-plug test. Review the whole repo for SonarQube issues and fix them.
Plan first, then build, and keep the SonarQube checks passing.
```

## 6. Morning report

```text
Add the Reporter agent: an LLM with no tools that writes the morning report only from ledger and
log facts passed in. Sections: the kill board (killed, escaped, equivalent, real bugs found); what
went wrong, quoting the test output or SonarQube's reason for each rejection; every crash time and
the step resumed from; mutation score and SonarQube coverage before and after; cost; "Needs you"
with the roll-up pull request and any bug issues. Voice: a tired night-shift worker's short, honest
handover note. Write runs/<date>/report.md and a single-file report.html, and post a summary to a
Discord webhook when one is configured. Test that a number not in the ledger cannot appear in the
report.
Plan first, then build, and keep the SonarQube checks passing.
```
