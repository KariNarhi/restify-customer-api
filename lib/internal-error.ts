/**
 * @file Hides the details of unexpected errors from clients.
 */

import errors from "restify-errors";

/** A 500 error that keeps the real error for the server log. */
export type InternalError = errors.HttpError & { original?: unknown };

/**
 * The original isn't passed as the error's cause, because restify-errors adds the
 * message of a cause to the response.
 *
 * @param original The unexpected error, logged by app.ts but never sent
 * @returns 500 error with a generic message
 */
export const internalError = (original: unknown): InternalError =>
  Object.assign(new errors.InternalError("Internal server error"), {
    original,
  });
