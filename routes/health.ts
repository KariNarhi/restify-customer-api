/**
 * @file Health check endpoint.
 */

import mongoose from "mongoose";
import type { Request, Response, Server } from "restify";

/**
 * Registers the health check.
 *
 * @param server Server to add the route to
 */
const healthRoutes = (server: Server): void => {
  /**
   * GET /health - tells whether the app can serve requests. No token required.
   *
   * Success: 200 { status: "ok" }
   * Failure: 503 { status: "unavailable" } while the database is disconnected
   */
  server.get("/health", async (req: Request, res: Response) => {
    const connected =
      mongoose.connection.readyState === mongoose.ConnectionStates.connected;
    res.send(connected ? 200 : 503, {
      status: connected ? "ok" : "unavailable",
    });
  });
};

export default healthRoutes;
