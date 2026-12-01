/**
 * @file Entry point.
 *
 * Startup flow: load .env, read the config, connect to MongoDB, build the User
 * indexes and start the HTTP server.
 */

// Must stay the first import: the config reads the environment when it's loaded
import "./config/load-env.ts";
import config from "./config/config.ts";
import connectDb from "./config/db_setup.ts";
import createServer from "./app.ts";
import User from "./models/User.ts";

/**
 * Starts the application. If the connection or server setup fails, the error is
 * logged and the process exits with code 1.
 */
const start = async (): Promise<void> => {
  try {
    // 1. Connect to the database before accepting any requests
    await connectDb();
    console.log("Connected to MongoDB");

    // 2. Build the User indexes in the background, without delaying startup.
    // The unique email index can't be built if duplicates already exist
    User.init().catch((err: Error) =>
      console.error(`Could not build User indexes: ${err.message}`)
    );

    // 3. Create the server with its routes and start listening
    createServer().listen(config.PORT, () => {
      console.log(`Server started on port ${config.PORT}`);
    });
  } catch (err) {
    console.error(err);
    process.exit(1);
  }
};

start();
