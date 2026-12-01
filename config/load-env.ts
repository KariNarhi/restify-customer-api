/**
 * @file Loads the project's .env file into process.env, using Dotenvx.
 *
 * Imported for its side effect by the entry point only, so that the tests never
 * read the developer's settings. Variables that are already set are kept.
 */

import { fileURLToPath } from "node:url";
import dotenvx from "@dotenvx/dotenvx";

dotenvx.config({
  path: fileURLToPath(new URL("../.env", import.meta.url)),
  quiet: true,
  // The file is optional: the variables can come from the environment
  ignore: ["MISSING_ENV_FILE"],
});
