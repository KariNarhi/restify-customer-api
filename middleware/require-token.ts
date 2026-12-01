/**
 * @file Token check for the protected routes.
 */

import rjwt from "restify-jwt-community";
import config from "../config/config.ts";
import RevokedToken from "../models/RevokedToken.ts";
import { internalError } from "../lib/internal-error.ts";

/**
 * Middleware that requires a valid, not revoked Bearer token. The verified
 * payload is put in req.user. Responds 401 otherwise, or 500 if the revocation
 * list can't be read.
 */
const requireToken = rjwt({
  secret: config.JWT_SECRET,
  isRevoked: (req, payload, done) => {
    // Called before the signature is verified, so trust nothing in the payload.
    // Without a payload the token is garbage, and verification rejects it
    if (!payload) return done(null, false);

    // A token without an id couldn't be revoked, so don't accept it. The type
    // check also keeps query operators out of the lookup
    const { jti } = payload;
    if (typeof jti !== "string") return done(null, true);

    RevokedToken.exists({ jti }).then(
      (found) => done(null, found !== null),
      // Fail closed: if the list can't be read, the request doesn't pass
      (err) => done(internalError(err))
    );
  },
});

export default requireToken;
