/**
 * Entry point for the night run. Configuration loading is in place; the Mutator and
 * Fixer agents, the checkpoint saver and the runs/ logger are the next increments.
 */
import { loadConfig } from "./config.ts";

const config = loadConfig();
console.log("nightShift configuration:");
console.log(JSON.stringify(config, null, 2));
