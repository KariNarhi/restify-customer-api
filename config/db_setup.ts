/**
 * @file Database connection.
 */

import mongoose from "mongoose";
import config from "./config.ts";
import logger from "../lib/logger.ts";

/**
 * Opens the shared Mongoose connection that all models use.
 *
 * @returns Resolves once connected, rejects if the database can't be reached
 */
const connectDb = (): Promise<typeof mongoose> => {
  // Log errors that happen on the connection
  mongoose.connection.on("error", (err) =>
    logger.error({ err }, "Database connection error")
  );

  return mongoose.connect(config.MONGODB_URI);
};

export default connectDb;
