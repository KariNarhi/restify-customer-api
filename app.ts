/**
 * @file Builds the HTTP server.
 *
 * Request flow: CORS -> bodyParser -> route middleware (rate limit or token
 * check) -> route handler -> Mongoose model -> MongoDB, then the request log.
 */

import restify from "restify";
import type {
  Request,
  Response,
  Server,
  ServerOptions as RestifyOptions,
} from "restify";
import customerRoutes from "./routes/customers.ts";
import userRoutes from "./routes/users.ts";
import healthRoutes from "./routes/health.ts";
import type { InternalError } from "./lib/internal-error.ts";
import config from "./config/config.ts";
import logger from "./lib/logger.ts";
import cors from "./middleware/cors.ts";

/** Settings that can be overridden when creating a server. */
export interface ServerOptions {
  /** Replaces AUTH_RATE_LIMIT */
  authRateLimit?: number;
  /** Replaces CORS_ORIGINS */
  corsOrigins?: readonly string[];
}

/**
 * Creates the Restify server with its middleware and routes.
 *
 * It neither connects to the database nor starts listening, so that the entry
 * point and the tests can each do that in their own way.
 *
 * @param options Overrides for the configured settings
 * @returns A server that is ready to listen
 */
const createServer = ({
  authRateLimit = config.AUTH_RATE_LIMIT,
  corsOrigins = config.CORS_ORIGINS,
}: ServerOptions = {}): Server => {
  const server = restify.createServer({
    // Restify logs with Pino, but @types/restify still describes a Bunyan logger
    log: logger as unknown as RestifyOptions["log"],
  });

  // Runs before routing, for every request
  if (corsOrigins.length > 0) server.pre(cors(corsOrigins));

  // Middleware: parses the request body into req.body before any route runs
  server.use(restify.plugins.bodyParser());

  // Log server errors. The client only gets a generic message
  server.on(
    "restifyError",
    (
      req: Request,
      res: Response,
      err: InternalError & Error,
      done: () => void
    ) => {
      if ((err.statusCode ?? 500) >= 500) {
        logger.error({ err: err.original ?? err }, "Request failed");
      }
      done();
    }
  );

  // Log every request. Headers, bodies and query strings are left out, so that
  // passwords and tokens never reach the log
  server.on("after", (req: Request, res: Response) => {
    logger.info(
      {
        method: req.method,
        path: req.getPath(),
        status: res.statusCode,
        durationMs: Date.now() - req.time(),
      },
      "Request completed"
    );
  });

  // Register the endpoints
  healthRoutes(server);
  customerRoutes(server);
  userRoutes(server, authRateLimit);

  return server;
};

export default createServer;
