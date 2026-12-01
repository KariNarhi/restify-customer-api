/**
 * @file Builds the HTTP server.
 *
 * Request flow: bodyParser -> route middleware (token check on protected
 * routes) -> route handler -> Mongoose model -> MongoDB.
 */

import restify from "restify";
import type { Server } from "restify";
import customerRoutes from "./routes/customers.ts";
import userRoutes from "./routes/users.ts";

/**
 * Creates the Restify server with its middleware and routes.
 *
 * It neither connects to the database nor starts listening, so that the entry
 * point and the tests can each do that in their own way.
 *
 * @returns A server that is ready to listen
 */
const createServer = (): Server => {
  const server = restify.createServer();

  // Middleware: parses the request body into req.body before any route runs
  server.use(restify.plugins.bodyParser());

  // Register the endpoints
  customerRoutes(server);
  userRoutes(server);

  return server;
};

export default createServer;
