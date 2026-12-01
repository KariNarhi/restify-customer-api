/**
 * @file Registration and login endpoints.
 *
 * Flow: register (stores a password hash) -> auth (returns a token) -> the token
 * is sent as "Authorization: Bearer <token>" to the protected customer routes.
 */

import errors from "restify-errors";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import type { Request, Response, Server } from "restify";
import User from "../models/User.ts";
import { authenticate } from "../auth.ts";
import config from "../config/config.ts";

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
 */
const userRoutes = (server: Server): void => {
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
   */
  server.post("/register", async (req: Request, res: Response) => {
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
      throw new errors.InternalError(String(err));
    }
  });

  /**
   * POST /auth - logs a user in and issues a token. No token required.
   *
   * Body: {@link Credentials}
   * Success: 200 {@link AuthResponse}
   *
   * @throws {errors.UnauthorizedError} 401, for any failure
   */
  server.post("/auth", async (req: Request, res: Response) => {
    const { email, password }: Unchecked<Credentials> = req.body ?? {};

    try {
      // Authenticate user
      const user = await authenticate(email, password);

      // Create the JWT. It holds only the user's id (sub) and email. The payload is
      // readable by anyone, so never put the password hash in it
      const token = jwt.sign({ email: user.email }, config.JWT_SECRET, {
        subject: user._id.toString(),
        expiresIn: "15min",
      });

      // Read the issue and expiry times back from the token for the response
      const { iat, exp } = jwt.decode(token) as AuthResponse;
      const response: AuthResponse = { iat, exp, token };
      res.send(response);
    } catch (err) {
      // Same response for every failure, with no details
      throw new errors.UnauthorizedError("Authentication failed");
    }
  });
};

export default userRoutes;
