/**
 * Type declarations for the parts of restify-jwt-community that this app uses.
 */
declare module "restify-jwt-community" {
  import type { Request, RequestHandler } from "restify";

  /** Creates middleware that rejects requests without a valid Bearer token. */
  function rjwt(options: {
    secret: string;
    /** Called with the unverified payload. Passing true rejects the token */
    isRevoked?: (
      req: Request,
      payload: Record<string, unknown> | undefined,
      done: (err: Error | null, revoked?: boolean) => void
    ) => void;
  }): RequestHandler;

  export = rjwt;
}
