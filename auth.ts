/**
 * @file Credential checking, used by the /auth route.
 */

import bcrypt from "bcryptjs";
import type { HydratedDocument } from "mongoose";
import User from "./models/User.ts";
import type { User as UserFields } from "./models/User.ts";

/** The credentials don't match a user. Other errors mean something broke. */
export class AuthenticationError extends Error {}

/**
 * Checks login credentials against the stored user.
 *
 * Every failure gives the same error, so a failed login doesn't reveal whether
 * the email or the password was wrong.
 *
 * @param email Email from the request body, not yet verified to be a string
 * @param password Plain-text password from the request body, likewise
 * @returns The matching user document, including the password hash. Don't send
 *   it to clients
 * @throws {AuthenticationError} If the credentials don't match
 * @throws {Error} If the database or the hash comparison fails
 */
export const authenticate = async (
  email: unknown,
  password: unknown
): Promise<HydratedDocument<UserFields>> => {
  // Only accept strings, so that query operators such as $ne can't be passed in
  if (typeof email === "string" && typeof password === "string") {
    // The schema's lowercase setter also applies to this query, so the lookup
    // ignores the case of the email
    const user = await User.findOne({ email: email.trim() });

    // Compare the plain-text password with the stored hash
    if (user && (await bcrypt.compare(password, user.password))) {
      return user;
    }
  }

  throw new AuthenticationError("Authentication failed");
};
