/**
 * @file The application's logger (Pino). Writes one JSON object per line to
 * stdout. "npm run dev" makes the output readable with pino-pretty.
 */

import { pino } from "pino";
import config from "../config/config.ts";

/** Shared logger, also used by Restify. */
const logger = pino({
  level: config.LOG_LEVEL,
  // A safety net: secrets shouldn't be passed to the logger in the first place
  redact: [
    "authorization",
    "password",
    "*.authorization",
    "*.password",
    "req.headers.authorization",
  ],
});

export default logger;
