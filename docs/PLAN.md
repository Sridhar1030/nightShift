# nightShift — plan for the WeMakeDevs Night Shift hackathon

Planning only. Written Dec 16, 2026, before hacking starts. **No code, repo or
SonarQube project may exist before Thu Dec 17, 12:01 AM IST** (rule 02), and
Tirion must be the main tool the code is built with (rule 03, FAQ).

Sources: https://www.wemakedevs.org/hackathons/nightshift (overview, rules,
schedule, resources, FAQ), Omega docs and cookbook recipes 39, 41, 52, Tirion
docs "Scripts and CI" and "SonarQube checks".

## 1. Ideas discarded, and the one kept

| # | Idea | Verdict |
| --- | --- | --- |
| 1 | Tech-debt crew: fix SonarQube issues overnight | Discarded. First on the organisers' list; the default pick. |
| 2 | Dependency night watch | Discarded. On the list; Renovate and Dependabot already own it. |
| 3 | Flaky test hunter | Discarded. On the list. |
| 4 | **Mutation night crew: find the tests that lie, and fix them** | **Kept.** Not on the list. |

## 2. The idea

Coverage says a line ran. It does not say a test would notice if the line were
wrong. Mutation testing answers that: change the code slightly (a "mutant")
and see whether any test fails. A mutant that survives is a bug your tests
would let through. Teams skip mutation testing because it takes hours and
leaves a long list of survivors nobody has time to write tests for. Hours of
compute plus a boring backlog is a night-shift job.

Each night the crew:

1. Reads SonarQube for the files that matter most: covered on paper, complex, issue-prone.
2. Runs StrykerJS on them and collects surviving mutants.
3. Drops mutants that cannot change behaviour (equivalent mutants).
4. Hands each survivor to headless Tirion, which writes a test to kill it.
5. Proves the kill by execution: the test passes on the real code, fails on the mutant, and is stable over repeated runs.
6. Opens a pull request; it merges into the night branch only when SonarQube's pull-request quality gate is green.
7. Leaves a morning report and one roll-up pull request for a person.

The crew only ever adds tests. It never edits production code. If a mutant
exposes a real bug, it files an issue under "Needs you" instead of fixing it.

## 3. Who works in this space, and what we take from them

| Who | What they showed | What we add |
| --- | --- | --- |
| Meta ACH (arXiv 2501.12862) | Mutation-guided LLM test generation at scale; an LLM equivalent-mutant detector; 73% of generated tests accepted by engineers | The same pipeline as an unattended, crash-safe night job for any repo |
| LLMutantKiller (ISSTA 2026) | On 915 StrykerJS survivors from 13 JS/TS projects, LLM-written Jest tests killed up to 95.3% of non-equivalent mutants, using a pass-on-original, fail-on-mutant check with feedback | That check as the Gatekeeper, plus SonarQube as a second gate and a stability rerun |
| AdverTest (arXiv 2602.08146) | Two adversarial agents: one invents mutants, one writes tests | Stretch: a second round where an agent invents harder mutants for files already clean |
| Tembo, Gitar (now a Sonar product) | Background agents that open pull requests; proof a change passes before shipping | Proof by execution for every change, not by model say-so |

Enhancements that are ours: SonarQube chooses the targets and gates the merge;
every kill is an executed proof; the run survives a kill -9 without repeating a
mutant; tests-only changes make it safe to leave running; it can run on a local
model at zero cost.

## 4. Why this scores

| Points | Criterion | How this idea earns it |
| --- | --- | --- |
| 25 | Tirion + SonarQube (Sonar) | Tirion builds the project and writes every test at night. SonarQube picks targets and gates merges. Coverage and test quality on the dashboard move visibly. |
| 25 | Omega (Future AGI) | Five roles with handoffs, one checkpointed workflow per mutant, hundreds of small resumable jobs, a naturally long run. |
| 20 | Tools together | "Best" tier: every code change goes to Tirion; nothing merges until SonarQube passes it. Tie-break criterion. |
| 20 | Would a team leave it running? | It cannot break production: tests only, proof by execution, never touches `main`. |
| 10 | Demo | A mutant surviving, then dying, is easy to show in seconds. |

Morning-report bonus: a kill board. "41 mutants killed, 6 escaped, 3 were never
real, 1 found an actual bug."

## 5. Crew (Omega)

| Agent | Kind | Job | Hands off to |
| --- | --- | --- | --- |
| Scout | tool-only | SonarQube Cloud API: coverage, complexity, issues per file; rank targets | Mutator |
| Mutator | tool-only | Run StrykerJS per target file (incremental), emit surviving mutants | Judge |
| Judge | LLM, no tools | Mark each survivor equivalent or killable, with a reason; write a test brief | Fixer |
| Fixer | Tirion CLI subagent | `tirion --prompt` in a git worktree, Vortex on; write one test for one mutant | Gatekeeper |
| Gatekeeper | tool-only | Prove the kill, check stability, open PR, wait for SonarQube PR gate, merge or reject | Reporter |
| Reporter | LLM, no tools | Morning report from ledger facts only | human |

Per-mutant workflow, one step per superstep:

1. `claim` (ledger row, key = mutant id)
2. `judge` (equivalent → record and stop)
3. `worktree` on branch `nightshift/<file>-<mutantId>`
4. `write-test` (Tirion, supervised session)
5. `prove` (test passes on original, fails with the mutant applied, 5 stable runs)
6. `pr` (push, open PR; reuse an existing PR for the branch)
7. `gate` (SonarQube PR quality gate)
8. `merge` into `night/<date>` or `reject` with the reason
9. `record`

Night workflow: `scout` → `mutate` per file → queue one durable run per
survivor → worker drains → `report`. Tick every 15 minutes (recipe 41).

## 6. Durability (the pull-the-plug test)

Facts from Omega's docs that drive the design:

- A checkpoint is taken after every superstep and `onEvent` is awaited, so a synchronous temp-file-then-rename saver has each checkpoint on disk before the next step starts (recipe 39).
- The step in flight when the process dies runs again on resume, so every step with an outside effect needs an idempotency key.
- `omega workflow run` saves only when a run returns. A killed run is resumable only through our own saver.
- `runner.resume(workflow, input, { checkpoint })` needs the same step ids, tools and agents.
- A `SubagentSupervisor` with a fixed `supervisorId` can `sweepStaleSessions()` after a restart.
- A durable-run worker takes back a `running` run only with `recoverStaleAfterMs`.

| Step | Key | On re-run |
| --- | --- | --- |
| claim | mutant id | row exists → no-op |
| mutate | file + commit hash | Stryker incremental file exists → reuse results |
| worktree | branch name | exists → reuse |
| write-test | branch | Tirion's commit already on branch → skip; else reset and rerun |
| pr | branch name | PR exists → reuse |
| merge | PR number | already merged → no-op |

On start: sweep stale Tirion sessions, resume each unfinished mutant from its
checkpoint, log `picked up again from step N of 9`. Finished mutants are never
queued again.

## 7. Local model (Qwen through Ollama)

Allowed: the FAQ says "you can run a free local model with Ollama or LM
Studio". Omega accepts `ollama:<model>`; Tirion supports local models.

It fits this idea well. Each task is small and self-contained (one mutant, one
test), and a wrong answer cannot slip through, because the `prove` step runs
the test. A weaker model costs retries, not trust. It also gives the pitch
"the whole night cost nothing and no code left the machine".

Plan: Judge and Reporter on local Qwen from day one. Fixer (Tirion) on local
Qwen too, measured on day one against 10 survivors. If its kill rate is under
half, move only the Fixer to a hosted model and say so in the README.

Risks to check: tool-calling reliability of the local model inside Tirion,
speed per test, and the laptop staying awake for 6 hours (`caffeinate -i`,
plugged in).

## 8. MVP, then layers

MVP (target: end of Dec 17):

- One target repo, one file, StrykerJS run, survivors parsed.
- Per-mutant workflow with `claim`, `write-test` (Tirion), `prove`, `record`, committing to a local branch.
- Checkpoint saver and resume; timestamped log in `runs/`.
- Kill -9 mid-run, restart, no mutant repeated.

Layer 2 (Dec 18): Scout from SonarQube, Judge, PR + SonarQube gate + merge to night branch.
Layer 3 (Dec 19): night tick loop, report, kill test at every step, first official 6-hour run.
Stretch: adversarial mutants round, Discord delivery, voice note.

## 9. Requirements checklist

Every item the organisers list. Status as of Dec 16.

| # | Requirement (source) | How we meet it | Status |
| --- | --- | --- | --- |
| R1 | Every team member registered (FAQ) | Register on the event page | todo, before Dec 17 |
| R2 | Solo or team of up to 4, one team each (rule 01) | Confirm team list | todo |
| R3 | Code, agents, SonarQube project created in the window (rule 02) | Repo created after Dec 17 12:01 AM IST; first commit then | blocked until start |
| R4 | Built with Tirion, main tool (rule 03, FAQ) | All code through the prompts in TIRION_PROMPTS.md | todo |
| R5 | Other AI tools listed in README (FAQ) | README section; Claude Code used for planning | todo |
| R6 | Agents run on Omega (rule 03) | `@future-agi/omega-core` workflows, agents, supervisor | todo |
| R7 | Public repo (rule 04) | Public from creation; needed for free SonarQube Cloud too | todo |
| R8 | Open-source license (rule 04) | Apache-2.0 in prompt 0 | todo |
| R9 | README: what it does, how to run (rule 04, submit list) | Prompt 0, finished Dec 21 | todo |
| R10 | No secrets committed (rule 04) | `.env` ignored, `.env.example`, Tirion secrets check | todo |
| R11 | SonarQube Cloud project, event quality gate passing on `main`, not weakened (rule 05) | Import repo on Dec 17, Vortex on, never edit the gate | todo |
| R12 | Gate passes on real code, not a nearly empty repo (scorecard) | Full crew code plus tests in the repo | todo |
| R13 | 6+ hours unattended in a row, in the window (rule 06, FAQ) | Official run night of Dec 19, backup Dec 20; no input needed | todo |
| R14 | Timestamped run log in `runs/` (submit list) | JSON-lines log plus readable log, committed | todo |
| R15 | Pull-the-plug: resume from last saved step, repeat nothing; judges rerun it (FAQ) | Section 6; documented one-command repro in README | todo |
| R16 | Demo video 3:00 or less: Tirion building with SonarQube checks, agents at work, pull-the-plug (rule 07) | Section 11 script; record Tirion sessions as we build | todo |
| R17 | Feedback form on Tirion and Omega (rule 07) | Keep a running notes file of what worked and broke | todo |
| R18 | No employer code, data or secrets (rule 08) | Target is an open-source fork | todo |
| R19 | No faked logs, staged demos or recycled projects (rule 09) | Real runs only; logs committed as produced | standing |
| R20 | Works on a real repo we may use (FAQ) | `unjs/ufo`, MIT, Vitest | chosen |
| R21 | Submit: repo, SonarQube link, video, form by Dec 23 11:59 PM IST | Submit Dec 22 | todo |
| B1 | Morning report shown in demo (bonus) | Kill board, honest failures section | todo |
| B2 | X and LinkedIn posts tagging Sonar, Future AGI, WeMakeDevs, links in submission (bonus) | Post Dec 22 | todo |
| B3 | Star Omega on GitHub (draw) | Each member stars | todo |

## 10. Schedule (IST)

| Day | Goal |
| --- | --- |
| Wed Dec 16 | R1, R2, B3. Install Omega CLI, pull Qwen in Ollama. Shortlist two target repos. No code. |
| Thu Dec 17 | Create public repo, SonarQube project, `/config vortex`. Prompts 0–2. MVP working. Measure local Qwen on 10 survivors. |
| Fri Dec 18 | Prompts 3–4: Scout, Judge, Gatekeeper with SonarQube PR gate. Short overnight trial. |
| Sat Dec 19 | Prompts 5–6: tick loop, kill tests, report. Official 6-hour run tonight. |
| Sun Dec 20 | Fix what the night broke. Backup official run. |
| Mon Dec 21 | Record demo. Finish README. |
| Tue Dec 22 | Feedback form, posts, submit. |
| Wed Dec 23 | Buffer. Deadline 11:59 PM. |

## 11. Demo script (3:00)

- 0:00–0:20 "Your coverage is 90%. Change `>` to `>=` and every test still passes." Show one surviving mutant.
- 0:20–0:55 Tirion building nightShift, a Vortex row catching and fixing an issue; SonarQube gate green on `main`.
- 0:55–1:40 The crew: Scout picks files from SonarQube, Stryker finds survivors, Judge drops an equivalent one, Tirion writes a test, the proof runs, SonarQube gate goes green, merge. One PR rejected.
- 1:40–2:25 Pull the plug: `kill -9` while Tirion is writing a test. Restart. Log shows `picked up again from step 4 of 9`; no duplicate PR; finished mutants untouched.
- 2:25–3:00 Morning report kill board with what went wrong, and the 6-hour log timestamps.

## 12. Verified on Dec 16 (prep only, in a temp folder, no project code)

- `@future-agi/omega-core` 1.4.0 exports every API the plan uses (`AgentWorkflowRunner`, `defineWorkflow`, `SubagentSupervisor`, `createShellSubagentProfile`, `LocalSandbox`, `SqliteDurableRunStore`, and the rest). `harness` is not exported; not needed.
- Omega reaches local Qwen: `runAgent` with model `ollama:qwen4:35b-a3b` answered.
- Tirion 0.4.0 runs headless on local Qwen: `tirion --prompt ... --mode ask --format result-json` exited 0 in 28 s, one tool call, $0.00.
- Tirion appends piped stdin to the prompt, but `--prompt` is still required. The Fixer profile passes a fixed `--prompt` and lets Omega write the task to stdin.
- Target repo: `unjs/ufo` (MIT, TypeScript, Vitest, 7 source files, active). Backup: `vercel/ms`.

- StrykerJS 10.1.1 runs on the target (Vitest 4, TypeScript 6). Under pnpm it needs `"plugins": ["@stryker-mutator/vitest-runner"]` in its config, or it fails with `Cannot find TestRunner plugin "vitest"`.
- Target numbers, all of `src/*.ts`: 1,011 mutants, 823 killed, 112 survived, 64 with no coverage, mutation score 82.59%, 22 seconds. So 176 jobs for the crew. Stryker is quick here; the night's hours go to writing tests.
- Demo material: the guard in `src/query.ts` line 62 that skips `__proto__` and `constructor` keys has no test. Five mutants survive on that one line.
- Throwaway trial of Tirion on local Qwen, two mutants (output discarded):
  - Killable mutant (line 62 → `if (false)`): test written in 55 s; passes on original, fails on mutant. Proven kill.
  - Line 58 `< 2` → `<= 2`: after 5 min 14 s Tirion wrote no test and showed the mutant is equivalent (the regex match has length 0 or 3, never 2). Correct.
- Consequences: budget up to 5 minutes per mutant, about 70 mutants in a 6-hour night. Tirion can itself answer "EQUIVALENT"; accept that as a third outcome of `write-test` and record its reason. Put the cheap Judge first to save those 5 minutes.

## 13. Still open

1. Is Vortex offered on a free SonarQube Cloud organisation? If not, the PR gate remains the hard check.
2. How is the event's quality gate assigned to a project? Ask in Discord.
3. Does the event gate's coverage condition need coverage reports uploaded from CI rather than automatic analysis?
4. Kill rate of local Qwen through Tirion on a larger sample (2 of 2 handled correctly so far).
