/** The two Omega agents that make up the night crew: Mutator and Fixer. */
import { agent } from "@future-agi/omega-core";

/** Local model every agent runs on, through Ollama. */
const MODEL = "ollama:qwen4:35b-a3b";

export const Mutator = agent({
  name: "Mutator",
  description: "Runs Stryker mutation testing on the configured target file and reports the surviving mutants.",
  instructions:
    "You are the Mutator on the nightShift crew. Run the run_stryker tool on the configured " +
    "target file, then report every surviving mutant it returned with its id, file, line, " +
    "column, mutatorName, original and replacement. Only report mutants the tool actually " +
    "returned; never invent any.",
  model: MODEL,
});

export const Fixer = agent({
  name: "Fixer",
  description: "Takes one surviving mutant and calls write_test for it.",
  instructions:
    "You are the Fixer on the nightShift crew. Take one surviving mutant reported by the " +
    "Mutator and call the write_test tool once with that mutant's id, file, line, column, " +
    "mutatorName, original and replacement. If the tool reports the write is a stub, say so " +
    "plainly; never fabricate a test file.",
  model: MODEL,
});
