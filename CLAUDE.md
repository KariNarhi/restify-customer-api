# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

A small API exercise: customer CRUD built with Restify 12, MongoDB (Mongoose 9) and JWT authentication. TypeScript in ES modules with no build step: Node (22.18 or newer) runs the `.ts` files by stripping the types.

## Commands

```sh
npm install
npm run dev    # node --watch piped to pino-pretty
npm start      # node index.ts
npm run typecheck   # tsc, no output files
npm test       # vitest run
npx vitest run test/users.test.ts          # one file
npx vitest run -t "rejects a duplicate"     # tests matching a name
```

Tests start their own MongoDB with `mongodb-memory-server` (`MONGOMS_SYSTEM_BINARY` reuses an installed `mongod`). Neither Node nor Vitest checks types, so run `npm run typecheck` as well as the tests. There is no linter or formatter configured.

## TypeScript rules

- Relative imports include the `.ts` extension, and type-only imports use `import type`.
- Only erasable syntax works: no enums, namespaces with code or parameter properties (`erasableSyntaxOnly`).
- CommonJS packages are used through their default import (`mongoose.Schema`, `validator.isEmail`).
- `types/` declares the used parts of `restify-errors` and `restify-jwt-community`. Add an error class there before using a new one.

## Local configuration

`config/config.ts` reads only environment variables and throws if `MONGODB_URI` or `JWT_SECRET` is missing. `PORT` defaults to 3000. `JWT_SECRET` needs 32+ characters. `AUTH_RATE_LIMIT` (default 10 per minute, 0 off), `TRUST_PROXY`, `CORS_ORIGINS` (empty means no CORS) and `LOG_LEVEL` are optional. `index.ts` imports `config/load-env.ts` first, which loads the gitignored `.env` with Dotenvx (see `.env.example`). Nothing else loads `.env`.

## Architecture

`index.ts` connects to MongoDB (`config/db_setup.ts`) and then listens with the server from `app.ts`; a failed connection exits the process. `createServer()` in `app.ts` neither connects nor listens, so tests can use it directly.

- Each file in `routes/` default-exports `(server) => {...}`. A new route module must also be registered in `app.ts`.
- Protection is per route, with the `requireToken` middleware (`middleware/require-token.ts`), which also rejects revoked tokens and tokens without a `jti`. `GET /customers` and `GET /customers/:id` are public; customer `POST`, `PUT`, `DEL` and `POST /logout` require `Authorization: Bearer <token>`.
- `GET /customers` is paginated (`page`, `limit`) with the total in `X-Total-Count`. A new response header that browsers need must be exposed in `middleware/cors.ts`, and a new HTTP method allowed there.
- Log through `lib/logger.ts` (Pino), not `console`, as `logger.error({ err }, "message")`. Never log headers or bodies.
- `/auth` returns 401 only for `AuthenticationError`; other failures are 500.
- `POST /register` (public) checks the password length in the route, because the schema only sees the hash, and hashes it there. `POST /auth` verifies it through `auth.ts` and returns `{ iat, exp, token }`, valid for 15 minutes. The token carries only `sub` (user id), `email` and `jti`; never sign the user document, which holds the password hash.
- Route handlers are either `async (req, res)`, which `throw` errors from `restify-errors`, or callback-style `(req, res, next)`, which call `next`. Never both: Restify throws at startup for an async function that accepts `next`.
- `toHttpError` in `routes/customers.ts` maps Mongoose errors to statuses. A lookup by id that returns `null` must throw 404.
- `PUT /customers/:id` copies only the fields in `UPDATABLE_FIELDS`, since update operators can bypass validators. Add new customer fields there too.

- Unexpected errors are thrown with `internalError(err)` (`lib/internal-error.ts`), and `app.ts` logs them. Don't put internal messages in a response, and don't pass them as an error `cause`, which restify-errors adds to the body.
- `/auth` and `/register` are rate limited (`middleware/rate-limit.ts`). `GET /health` reports the database state, and `index.ts` shuts down cleanly on `SIGTERM` and `SIGINT`.

## Deployment

No build step: the `Dockerfile` installs production dependencies and runs `node index.ts`. Runtime code must not import dev dependencies. Don't run Docker commands, and there is intentionally no CI for now.

## Tests

`startApp()` turns the rate limit off unless given `authRateLimit`.

`test/helpers.ts` sets the environment variables before the config is first loaded, so it imports project modules with `await import(...)` inside `startApp()`. Keep static imports of project code in tests to `import type`.
