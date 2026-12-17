/**
 * Entry point for the night run: load the configuration, then hand the night
 * off to the Omega workflow.
 */
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { loadConfig } from "./config.ts";
import { runNight } from "./workflow.ts";

// .env (when present) carries the NIGHTSHIFT_* overrides; loadConfig reads process.env.
const envFile = fileURLToPath(new URL("../.env", import.meta.url));
if (existsSync(envFile)) {
  process.loadEnvFile(envFile);
}

const config = loadConfig();
console.log("nightShift configuration:");
console.log(JSON.stringify(config, null, 2));

await runNight(config);

console.log("nightShift run finished.");
