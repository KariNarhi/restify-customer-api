/**
 * @file Request rate limiting per client address.
 */

import restify from "restify";
import type { Next, Request, RequestHandler, Response } from "restify";

/**
 * Creates middleware that answers 429 once a client exceeds the limit.
 *
 * @param perMinute Requests allowed per minute and client, 0 for no limit
 * @param trustProxy Identify clients by X-Forwarded-For instead of the socket
 * @returns Middleware to put in front of a route handler
 */
const rateLimit = (perMinute: number, trustProxy: boolean): RequestHandler[] => {
  if (perMinute === 0) return [];

  const throttle = restify.plugins.throttle({
    burst: perMinute,
    // Tokens refilled per second
    rate: perMinute / 60,
    ip: !trustProxy,
    xff: trustProxy,
  });
  if (!trustProxy) return [throttle];

  // A client can send its own X-Forwarded-For, and the proxy appends to it.
  // Only the last address, added by the proxy, can be trusted (one proxy)
  const useProxyAddress = (req: Request, res: Response, next: Next) => {
    const forwarded = String(req.headers["x-forwarded-for"] ?? "");
    req.headers["x-forwarded-for"] =
      forwarded.split(",").at(-1)?.trim() || req.socket.remoteAddress;
    next();
  };
  return [useProxyAddress, throttle];
};

export default rateLimit;
