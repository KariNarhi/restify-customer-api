/**
 * @file Database connection.
 */

import mongoose from "mongoose";
import config from "./config.ts";

/**
 * Opens the shared Mongoose connection that all models use.
 *
 * @returns Resolves once connected, rejects if the database can't be reached
 */
const connectDb = (): Promise<typeof mongoose> => {
  // Log errors that happen on the connection
  mongoose.connection.on("error", (err) => console.log(err));

  return mongoose.connect(config.MONGODB_URI);
};

export default connectDb;
