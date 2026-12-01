/**
 * @file Cross-Origin Resource Sharing: lets browser apps on other origins call
 * the API.
 */

import type { Next, Request, RequestHandler, Response } from "restify";

/**
 * Creates the CORS middleware. Register it with server.pre, so that error
 * responses get the headers too, and preflight requests are answered before
 * routing.
 *
 * Tokens travel in the Authorization header, not in cookies, so credentials mode
 * isn't allowed.
 *
 * @param origins Allowed origins, such as "https://example.com". "*" allows any
 * @returns The middleware
 */
const cors =
  (origins: readonly string[]): RequestHandler =>
  (req: Request, res: Response, next: Next) => {
    // The response depends on the Origin header, which caches need to know
    res.header("Vary", "Origin");

    const origin = req.headers.origin;
    const allowed =
      origin !== undefined &&
      (origins.includes("*") || origins.includes(origin));
    if (!allowed) return next();

    res.header("Access-Control-Allow-Origin", origin);
    // Lets browser code read the pagination total
    res.header("Access-Control-Expose-Headers", "X-Total-Count");

    // A preflight asks for permission before the real request
    if (
      req.method === "OPTIONS" &&
      req.headers["access-control-request-method"]
    ) {
      res.header("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE");
      res.header("Access-Control-Allow-Headers", "Authorization, Content-Type");
      res.header("Access-Control-Max-Age", "600");
      res.send(204);
      return next(false);
    }

    return next();
  };

export default cors;
