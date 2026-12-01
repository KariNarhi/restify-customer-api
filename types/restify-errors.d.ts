/**
 * Type declarations for the parts of restify-errors that this app uses.
 */
declare module "restify-errors" {
  namespace errors {
    /** Base class of the errors that Restify turns into HTTP responses. */
    class HttpError extends Error {
      constructor(message?: string);
      statusCode: number;
    }
    /** 400 */
    const BadRequestError: typeof HttpError;
    /** 400, for a body of the wrong content type */
    const InvalidContentError: typeof HttpError;
    /** 401 */
    const UnauthorizedError: typeof HttpError;
    /** 404 */
    const ResourceNotFoundError: typeof HttpError;
    /** 409 */
    const ConflictError: typeof HttpError;
    /** 500 */
    const InternalError: typeof HttpError;
  }

  export = errors;
}
