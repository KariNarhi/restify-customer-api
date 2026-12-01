/**
 * @file Customer CRUD endpoints.
 */

import errors from "restify-errors";
import rjwt from "restify-jwt-community";
import mongoose from "mongoose";
import type { Request, Response, Server } from "restify";
import Customer from "../models/Customer.ts";
import config from "../config/config.ts";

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
  return new errors.InternalError(String(err));
};

/**
 * Registers the customer endpoints. Reading is public. Writing requires a token:
 * the rjwt middleware verifies it before the handler runs.
 *
 * @param server Server to add the routes to
 */
const customerRoutes = (server: Server): void => {
  /**
   * GET /customers - lists all customers. No token required.
   *
   * Success: 200 with an array of {@link Customer}
   *
   * @throws {errors.InternalError} 500, database failure
   */
  server.get("/customers", async (req: Request, res: Response) => {
    try {
      const customers = await Customer.find({});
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
    rjwt({ secret: config.JWT_SECRET }),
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
    rjwt({ secret: config.JWT_SECRET }),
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
    rjwt({ secret: config.JWT_SECRET }),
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
