/**
 * Type declarations for the parts of restify-jwt-community that this app uses.
 */
declare module "restify-jwt-community" {
  import type { RequestHandler } from "restify";

  /** Creates middleware that rejects requests without a valid Bearer token. */
  function rjwt(options: { secret: string }): RequestHandler;

  export = rjwt;
}
