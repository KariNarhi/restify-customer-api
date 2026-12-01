/**
 * @file Customer CRUD endpoints.
 */

import errors from "restify-errors";
import mongoose from "mongoose";
import type { Request, Response, Server } from "restify";
import Customer from "../models/Customer.ts";
import { internalError } from "../lib/internal-error.ts";
import requireToken from "../middleware/require-token.ts";

/** Body of POST /customers. PUT /customers/:id takes any part of it. */
export interface CustomerInput {
  name: string;
  email: string;
  /** Defaults to 0 */
  balance?: number;
}

/**
 * Fields a client may change with PUT. Add new customer fields here too.
 */
const UPDATABLE_FIELDS: readonly (keyof CustomerInput)[] = [
  "name",
  "email",
  "balance",
];

/** Customers per page, unless the request asks for another number. */
const DEFAULT_LIMIT = 20;
/** Most customers a request can ask for. */
const MAX_LIMIT = 100;
/** Highest page number, which keeps the number of skipped records sensible. */
const MAX_PAGE = 1_000_000_000;

/**
 * Reads a positive whole number from the query string.
 *
 * @param query Parsed query string
 * @param name Parameter name
 * @param fallback Value when the parameter is absent
 * @param max Largest accepted value
 * @throws {errors.BadRequestError} If the value isn't between 1 and max
 */
const queryNumber = (
  query: URLSearchParams,
  name: string,
  fallback: number,
  max: number
): number => {
  const text = query.get(name);
  if (text === null) return fallback;

  const value = Number(text);
  if (!/^\d+$/.test(text) || value < 1 || value > max) {
    throw new errors.BadRequestError(
      `${name} must be a whole number from 1 to ${max}`
    );
  }
  return value;
};

/**
 * @param id Id from the request path
 * @returns 404 error for a customer that doesn't exist
 */
const notFound = (id: string): errors.HttpError =>
  new errors.ResourceNotFoundError(`There is no customer with the id of ${id}`);

/**
 * Maps an error from a handler to the HTTP error sent to the client.
 *
 * - errors.HttpError (already mapped): unchanged
 * - mongoose.Error.CastError on _id (malformed id): ResourceNotFoundError, 404
 * - Other mongoose.Error.CastError, or mongoose.Error.ValidationError:
 *   BadRequestError, 400
 * - Anything else: InternalError, 500
 *
 * @param err Error thrown by Mongoose or by the handler
 * @param id Id from the request path, for routes that have one
 * @returns Error to throw from the handler
 */
const toHttpError = (err: unknown, id?: string): errors.HttpError => {
  if (err instanceof errors.HttpError) return err;
  // A malformed id can't match any customer
  if (err instanceof mongoose.Error.CastError && err.path === "_id" && id) {
    return notFound(id);
  }
  if (
    err instanceof mongoose.Error.CastError ||
    err instanceof mongoose.Error.ValidationError
  ) {
    return new errors.BadRequestError(err.message);
  }
  return internalError(err);
};

/**
 * Registers the customer endpoints. Reading is public. Writing requires a token:
 * requireToken verifies it before the handler runs.
 *
 * @param server Server to add the routes to
 */
const customerRoutes = (server: Server): void => {
  /**
   * GET /customers - lists customers a page at a time. No token required.
   *
   * Query: page (default 1) and limit (default 20, at most 100)
   * Success: 200 with an array of {@link Customer}, oldest first. The header
   * X-Total-Count holds the number of all customers
   *
   * @throws {errors.BadRequestError} 400, invalid page or limit
   * @throws {errors.InternalError} 500, database failure
   */
  server.get("/customers", async (req: Request, res: Response) => {
    try {
      const query = new URLSearchParams(req.getQuery());
      const page = queryNumber(query, "page", 1, MAX_PAGE);
      const limit = queryNumber(query, "limit", DEFAULT_LIMIT, MAX_LIMIT);

      // Fetch the page and the total at the same time. Sorting by _id keeps the
      // pages stable
      const [customers, total] = await Promise.all([
        Customer.find({})
          .sort({ _id: 1 })
          .skip((page - 1) * limit)
          .limit(limit),
        Customer.countDocuments(),
      ]);

      res.header("X-Total-Count", String(total));
      res.send(customers);
    } catch (err) {
      throw toHttpError(err);
    }
  });

  /**
   * GET /customers/:id - returns one customer. No token required.
   *
   * Success: 200 with the {@link Customer}
   *
   * @throws {errors.ResourceNotFoundError} 404, unknown or malformed id
   * @throws {errors.InternalError} 500, database failure
   */
  server.get("/customers/:id", async (req: Request, res: Response) => {
    try {
      const customer = await Customer.findById(req.params.id);
      if (!customer) throw notFound(req.params.id);
      res.send(customer);
    } catch (err) {
      throw toHttpError(err, req.params.id);
    }
  });

  /**
   * POST /customers - adds a customer. Token required.
   *
   * Body (JSON): {@link CustomerInput}
   * Success: 201 with no data about the customer
   * A missing or invalid token gets 401 from the middleware
   *
   * @throws {errors.InvalidContentError} 400, the body isn't JSON
   * @throws {errors.BadRequestError} 400, invalid data
   * @throws {errors.InternalError} 500, database failure
   */
  server.post(
    "/customers",
    requireToken,
    async (req: Request, res: Response) => {
      // Check for JSON
      if (!req.is("application/json")) {
        throw new errors.InvalidContentError("Expects 'application/json'");
      }

      // Take only the known fields from the body
      // The values are unchecked until the schema validates them on save
      const { name, email, balance }: Partial<CustomerInput> = req.body ?? {};

      const customer = new Customer({
        name,
        email,
        balance,
      });

      try {
        // Saving runs the schema validators
        await customer.save();
        res.send(201);
      } catch (err) {
        throw toHttpError(err);
      }
    }
  );

  /**
   * PUT /customers/:id - changes the given fields of a customer. Token required.
   *
   * Body (JSON): Partial<{@link CustomerInput}>. Other keys are ignored
   * Success: 200 with no data about the customer
   * A missing or invalid token gets 401 from the middleware
   *
   * @throws {errors.InvalidContentError} 400, the body isn't JSON
   * @throws {errors.BadRequestError} 400, invalid data
   * @throws {errors.ResourceNotFoundError} 404, unknown or malformed id
   * @throws {errors.InternalError} 500, database failure
   */
  server.put(
    "/customers/:id",
    requireToken,
    async (req: Request, res: Response) => {
      // Check for JSON
      if (!req.is("application/json")) {
        throw new errors.InvalidContentError("Expects 'application/json'");
      }

      // Build the update from the allowed fields that are present in the body.
      // Passing the body as is would let operators such as $rename skip validation
      const body = req.body ?? {};
      const update = Object.fromEntries(
        UPDATABLE_FIELDS.filter((field) => field in Object(body)).map(
          (field) => [field, body[field]]
        )
      );

      try {
        // Updates skip schema validation unless runValidators is set.
        // The result is null when no customer has this id
        const customer = await Customer.findByIdAndUpdate(
          req.params.id,
          update,
          { runValidators: true }
        );
        if (!customer) throw notFound(req.params.id);
        res.send(200);
      } catch (err) {
        throw toHttpError(err, req.params.id);
      }
    }
  );

  /**
   * DELETE /customers/:id - removes a customer. Token required.
   *
   * Success: 204
   * A missing or invalid token gets 401 from the middleware
   *
   * @throws {errors.ResourceNotFoundError} 404, unknown or malformed id
   * @throws {errors.InternalError} 500, database failure
   */
  server.del(
    "/customers/:id",
    requireToken,
    async (req: Request, res: Response) => {
      try {
        // The result is null when there was nothing to delete
        const customer = await Customer.findByIdAndDelete(req.params.id);
        if (!customer) throw notFound(req.params.id);
        res.send(204);
      } catch (err) {
        throw toHttpError(err, req.params.id);
      }
    }
  );
};

export default customerRoutes;
