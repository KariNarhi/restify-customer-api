/**
 * @file Registration and login endpoints.
 *
 * Flow: register (stores a password hash) -> auth (returns a token) -> the token
 * is sent as "Authorization: Bearer <token>" to the protected routes -> logout
 * (revokes the token).
 */

import { randomUUID } from "node:crypto";
import errors from "restify-errors";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import type { Request, Response, Server } from "restify";
import User from "../models/User.ts";
import RevokedToken from "../models/RevokedToken.ts";
import { authenticate, AuthenticationError } from "../auth.ts";
import config from "../config/config.ts";
import { internalError } from "../lib/internal-error.ts";
import rateLimit from "../middleware/rate-limit.ts";
import requireToken from "../middleware/require-token.ts";

/** Body of POST /register and POST /auth. */
export interface Credentials {
  email: string;
  password: string;
}

/** Response of POST /auth. */
export interface AuthResponse {
  /** When the token was issued, as Unix time in seconds */
  iat: number;
  /** When the token expires, as Unix time in seconds */
  exp: number;
  /** Signed JWT, sent back as a Bearer token */
  token: string;
}

/** The claims of a verified token that logout needs. */
interface TokenClaims {
  jti: string;
  exp: number;
}

/** A request body before its values have been checked. */
type Unchecked<T> = Partial<Record<keyof T, unknown>>;

/** Shortest accepted password, in characters. */
const MIN_PASSWORD_LENGTH = 8;
/** Longest accepted password, in bytes. bcrypt ignores everything after this. */
const MAX_PASSWORD_BYTES = 72;

/**
 * @returns 409 error for an email that is already registered
 */
const emailTaken = (): errors.HttpError =>
  new errors.ConflictError("Email is already registered");

/**
 * Registers the user endpoints.
 *
 * @param server Server to add the routes to
 * @param limit Requests per minute per client on each route, 0 for no limit
 */
const userRoutes = (server: Server, limit: number): void => {
  /**
   * POST /register - creates a user. No token required.
   *
   * Body (JSON): {@link Credentials}
   * Success: 201 with no data about the user
   *
   * @throws {errors.InvalidContentError} 400, the body isn't JSON
   * @throws {errors.BadRequestError} 400, invalid email or password
   * @throws {errors.ConflictError} 409, email already registered
   * @throws {errors.InternalError} 500, unexpected failure
   * Too many requests get 429 from the rate limit
   */
  server.post("/register", ...rateLimit(limit, config.TRUST_PROXY), async (req: Request, res: Response) => {
    // Check for JSON
    if (!req.is("application/json")) {
      throw new errors.InvalidContentError("Expects 'application/json'");
    }

    // req.body is empty or null when no data was sent
    const { email, password }: Unchecked<Credentials> = req.body ?? {};

    // Check the password here, because the schema only ever sees the hash.
    // The minimum counts characters ([...] splits by code point), while the
    // maximum counts bytes
    if (
      typeof password !== "string" ||
      [...password].length < MIN_PASSWORD_LENGTH ||
      Buffer.byteLength(password) > MAX_PASSWORD_BYTES
    ) {
      throw new errors.BadRequestError(
        `Password must be at least ${MIN_PASSWORD_LENGTH} characters and at most ${MAX_PASSWORD_BYTES} bytes`
      );
    }

    // Applies the schema setters (trim, lowercase) to the email
    const user = new User({
      email,
      password,
    } as Credentials); // The email is verified by the schema below

    try {
      // Validate first, so that invalid input is rejected before any other work
      await user.validate();

      // Reject an email that is already in use
      if (await User.exists({ email: user.email })) {
        throw emailTaken();
      }

      // Hash password
      user.password = await bcrypt.hash(password, 10);
      // Save user
      await user.save();
      res.send(201);
    } catch (err) {
      // Errors thrown above already carry the right status
      if (err instanceof errors.HttpError) throw err;
      // Unique index violation (code 11000): the same email was registered by
      // another request after the check above
      if (err instanceof mongoose.mongo.MongoServerError && err.code === 11000) {
        throw emailTaken();
      }
      // Schema validation failed, for example on the email format
      if (err instanceof mongoose.Error.ValidationError) {
        throw new errors.BadRequestError(err.message);
      }
      throw internalError(err);
    }
  });

  /**
   * POST /auth - logs a user in and issues a token. No token required.
   *
   * Body: {@link Credentials}
   * Success: 200 {@link AuthResponse}
   *
   * @throws {errors.UnauthorizedError} 401, wrong email or password
   * @throws {errors.InternalError} 500, unexpected failure
   * Too many requests get 429 from the rate limit
   */
  server.post("/auth", ...rateLimit(limit, config.TRUST_PROXY), async (req: Request, res: Response) => {
    const { email, password }: Unchecked<Credentials> = req.body ?? {};

    try {
      // Authenticate user
      const user = await authenticate(email, password);

      // Create the JWT. It holds only the user's id (sub), email and a unique
      // token id (jti) for revoking it. The payload is readable by anyone, so
      // never put the password hash in it
      const token = jwt.sign({ email: user.email }, config.JWT_SECRET, {
        subject: user._id.toString(),
        expiresIn: "15min",
        jwtid: randomUUID(),
      });

      // Read the issue and expiry times back from the token for the response
      const { iat, exp } = jwt.decode(token) as AuthResponse;
      const response: AuthResponse = { iat, exp, token };
      res.send(response);
    } catch (err) {
      // Same response for any wrong credentials, with no details
      if (err instanceof AuthenticationError) {
        throw new errors.UnauthorizedError("Authentication failed");
      }
      throw internalError(err);
    }
  });

  /**
   * POST /logout - revokes the token used for this request. Token required.
   * Other tokens of the same user stay valid.
   *
   * Success: 204
   * A missing, invalid or revoked token gets 401 from the middleware
   *
   * @throws {errors.InternalError} 500, database failure
   */
  server.post("/logout", requireToken, async (req: Request, res: Response) => {
    // Set by requireToken after verifying the token
    const { jti, exp } = (req as Request & { user: TokenClaims }).user;

    try {
      // Upsert, so that two logouts at the same time both succeed
      await RevokedToken.updateOne(
        { jti },
        // exp is in seconds, Date takes milliseconds
        { jti, expiresAt: new Date(exp * 1000) },
        { upsert: true }
      );
      res.send(204);
    } catch (err) {
      throw internalError(err);
    }
  });
};

export default userRoutes;
