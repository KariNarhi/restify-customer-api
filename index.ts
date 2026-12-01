/**
 * @file Entry point.
 *
 * Startup flow: load .env, read the config, connect to MongoDB, build the
 * indexes and start the HTTP server.
 */

// Must stay the first import: the config reads the environment when it's loaded
import "./config/load-env.ts";
import mongoose from "mongoose";
import type { Server } from "restify";
import config from "./config/config.ts";
import connectDb from "./config/db_setup.ts";
import createServer from "./app.ts";
import User from "./models/User.ts";
import RevokedToken from "./models/RevokedToken.ts";
import logger from "./lib/logger.ts";

/** How long a shutdown may take before the process is forced to exit. */
const SHUTDOWN_TIMEOUT_MS = 10_000;

/**
 * Stops accepting requests, lets the running ones finish, closes the database
 * connection and exits.
 *
 * @param server The listening server
 * @param signal The signal that asked the app to stop
 */
const shutdown = (server: Server, signal: string): void => {
  logger.info(`${signal} received, shutting down`);
  // unref: this timer alone doesn't keep the process running
  setTimeout(() => process.exit(1), SHUTDOWN_TIMEOUT_MS).unref();

  server.close(async () => {
    try {
      await mongoose.disconnect();
      logger.info("Shutdown complete");
      process.exit(0);
    } catch (err) {
      logger.error({ err }, "Shutdown failed");
      process.exit(1);
    }
  });
};

/**
 * Starts the application. If the connection or server setup fails, the error is
 * logged and the process exits with code 1.
 */
const start = async (): Promise<void> => {
  try {
    // 1. Connect to the database before accepting any requests
    await connectDb();
    logger.info("Connected to MongoDB");

    // 2. Build the indexes in the background, without delaying startup. The
    // unique email index can't be built if duplicates already exist
    for (const model of [User, RevokedToken]) {
      model.init().catch((err: Error) =>
        logger.error({ err }, `Could not build ${model.modelName} indexes`)
      );
    }

    // 3. Create the server with its routes and start listening
    const server = createServer();
    server.listen(config.PORT, () => {
      logger.info(`Server started on port ${config.PORT}`);
    });

    // 4. Shut down cleanly when asked to stop (docker stop, Ctrl+C)
    for (const signal of ["SIGTERM", "SIGINT"] as const) {
      process.once(signal, () => shutdown(server, signal));
    }
  } catch (err) {
    logger.fatal({ err }, "Startup failed");
    process.exit(1);
  }
};

start();
