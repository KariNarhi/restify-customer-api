# Restify and JWT API exercise

Simple API exercise using Restify backend and JWT authentication.

It is a REST API for managing customers (name, email and balance) stored in MongoDB. Anyone can read customers, but adding, updating and deleting them requires a JSON Web Token, which you get by registering a user and logging in.

## Technologies

- [Node.js](https://nodejs.org/) 22.18 or newer
- [TypeScript](https://www.typescriptlang.org/), run directly by Node without a build step
- [Restify](http://restify.com/) 12 for the REST server
- [MongoDB](https://www.mongodb.com/) with [Mongoose](https://mongoosejs.com/) 9
- [jsonwebtoken](https://github.com/auth0/node-jsonwebtoken) 9 and restify-jwt-community 2 for authentication
- [bcryptjs](https://github.com/dcodeIO/bcrypt.js) 3 for password hashing
- [validator](https://github.com/validatorjs/validator.js) for email format checks
- [Vitest](https://vitest.dev/) and [mongodb-memory-server](https://github.com/typegoose/mongodb-memory-server) for testing
- [Dotenvx](https://dotenvx.com/) for loading settings from `.env`
- [Pino](https://getpino.io/) for logging

## Getting started

### Prerequisites

- Node.js 22.18 or newer
- A running MongoDB server. With a Homebrew installation on macOS: `brew services start mongodb-community`

### Installation

```sh
npm install
```

### Local settings

Copy the example file and fill in your own values. Git ignores `.env`.

```sh
cp .env.example .env
```

```sh
MONGODB_URI=mongodb://127.0.0.1:27017/customer_api
JWT_SECRET=replace-with-a-random-string-of-32-or-more-characters
```

You can generate a secret with:

```sh
node -p "require('crypto').randomBytes(32).toString('hex')"
```

Optionally, `npx dotenvx encrypt` encrypts the values in `.env`. The private key is written to `.env.keys`, which Git ignores. Keep that file private.

If you used an earlier version of this app, move the two values from `config/keys.js` to `.env` (`MONGO_STRING` becomes `MONGODB_URI` and `JWT_SECRET_STRING` becomes `JWT_SECRET`), then delete `config/keys.js`.

### Running

```sh
npm run dev        # restarts on file changes
npm start          # plain Node
npm run typecheck  # check types with tsc
```

Node only removes the types when it runs the code. It doesn't check them, so run the type check yourself.

The server starts listening once it has connected to MongoDB. If it can't connect, it exits with an error.

You don't need to create the database by hand. MongoDB creates it, along with the `users` and `customers` collections, when they are first needed.

## Configuration

Set these in `.env` or as environment variables. Environment variables take precedence.

| Variable      | Default  | Description                           |
| ------------- | -------- | ------------------------------------- |
| `PORT`        | `3000`   | Port the server listens on            |
| `MONGODB_URI` | Required | MongoDB connection string             |
| `JWT_SECRET`  | Required | Secret used to sign and verify tokens |

`JWT_SECRET` must be at least 32 characters long. Two more settings are optional:

| Variable          | Default | Description                                                          |
| ----------------- | ------- | -------------------------------------------------------------------- |
| `AUTH_RATE_LIMIT` | `10`    | Requests per minute per client to `/auth` and to `/register`, `0` off |
| `TRUST_PROXY`     | `false` | Set to `true` behind one reverse proxy, to use `X-Forwarded-For`      |
| `CORS_ORIGINS`    | Empty   | Comma-separated browser origins allowed to call the API, `*` for any  |
| `LOG_LEVEL`       | `info`  | `fatal`, `error`, `warn`, `info`, `debug`, `trace` or `silent`        |

The app logs one JSON object per line, including each request's method, path, status and duration. `npm run dev` formats the output for reading.

## API endpoints

| Method   | Path             | Token required | Body                                               | Success response                 |
| -------- | ---------------- | -------------- | -------------------------------------------------- | -------------------------------- |
| `GET`    | `/health`        | No             |                                                    | `200` with `{ status }`          |
| `POST`   | `/register`      | No             | `email`, `password`                                | `201`                            |
| `POST`   | `/auth`          | No             | `email`, `password`                                | `200` with `{ iat, exp, token }` |
| `POST`   | `/logout`        | Yes            |                                                    | `204`                            |
| `GET`    | `/customers`     | No             |                                                    | `200` with a list of customers   |
| `GET`    | `/customers/:id` | No             |                                                    | `200` with one customer          |
| `POST`   | `/customers`     | Yes            | `name`, `email`, `balance` (optional, default `0`) | `201`                            |
| `PUT`    | `/customers/:id` | Yes            | Fields to change                                   | `200`                            |
| `DELETE` | `/customers/:id` | Yes            |                                                    | `204`                            |

- Send bodies as JSON with the header `Content-Type: application/json`.
- Send the token in the header `Authorization: Bearer <token>`.
- Email addresses must be valid. User emails are case-insensitive and can be registered only once.
- Passwords need at least 8 characters and at most 72 bytes.
- A token is valid for 15 minutes. It contains the user's id (`sub`), email and a token id (`jti`).
- `POST /logout` revokes the token it is called with. Other tokens of the same user stay valid.
- `GET /customers` takes `?page=` (default 1) and `?limit=` (default 20, at most 100). The `X-Total-Count` response header holds the total.
- Customers also have `createdAt` and `updatedAt` timestamps, set automatically.
- Only `name`, `email` and `balance` can be updated. Other fields are ignored.

| Error status | Meaning                                                     |
| ------------ | ----------------------------------------------------------- |
| `400`        | Invalid data, or a body that isn't JSON where JSON is needed |
| `401`        | Missing or invalid token, or wrong email or password        |
| `404`        | No customer with that id                                    |
| `409`        | Email is already registered                                 |
| `429`        | Too many logins or registrations                            |
| `500`        | Unexpected error. Details are only in the server log        |

If your database has users from an earlier version of this app:

- Emails stored with capital letters no longer match at login. Change them to lowercase.
- The unique email index can't be built while duplicate emails exist. The server logs an error at startup until you remove them.

## Running tests

```sh
npm test             # run once
npm run test:watch   # rerun on changes
```

The tests use a temporary in-memory MongoDB, so they don't touch your data and don't read your `.env`. The first run may download a MongoDB binary. To use an installed one instead, set `MONGOMS_SYSTEM_BINARY`, for example `MONGOMS_SYSTEM_BINARY=$(which mongod) npm test`.

## Example usage

Register a user:

```sh
curl -i -H 'Content-Type: application/json' \
  -d '{"email":"you@example.com","password":"your-password"}' \
  http://localhost:3000/register
```

Log in and copy the `token` from the response:

```sh
curl -H 'Content-Type: application/json' \
  -d '{"email":"you@example.com","password":"your-password"}' \
  http://localhost:3000/auth
```

Add a customer:

```sh
TOKEN="paste-the-token-here"

curl -i -H 'Content-Type: application/json' \
  -H "Authorization: Bearer $TOKEN" \
  -d '{"name":"Jane Doe","email":"jane@example.com","balance":100}' \
  http://localhost:3000/customers
```

List customers:

```sh
curl http://localhost:3000/customers
```

## Deployment

This is a practice app and isn't deployed anywhere. There is no build step, because Node runs the TypeScript files directly.

With Docker (the Docker files have not been built or run yet):

```sh
docker build -t customer-api .
docker run -p 3000:3000 \
  -e MONGODB_URI="mongodb://host.docker.internal:27017/customer_api" \
  -e JWT_SECRET="your-secret-of-32-or-more-characters" \
  customer-api
```

Without Docker:

```sh
npm ci --omit=dev
npm start
```

- The app serves plain HTTP. Terminate HTTPS at a reverse proxy or the hosting platform.
- Use a MongoDB with authentication and TLS.
- `GET /health` returns `503` while the database is disconnected.
- On `SIGTERM` or `SIGINT` the app finishes running requests and closes the database connection.

## Project structure

```
index.ts            Loads settings, connects to MongoDB and starts the server
app.ts              Creates the server and registers the routes
auth.ts             Checks email and password
config/config.ts    Settings from environment variables
config/load-env.ts  Loads .env with Dotenvx
config/db_setup.ts  Connects to MongoDB
models/             Mongoose models: Customer, User and RevokedToken
routes/             Endpoints for customers, users and the health check
middleware/         CORS, rate limiting and the token check
lib/                Logger and hiding of internal error details
Dockerfile          Production container image
types/              Type declarations for packages that have none
test/               Vitest tests for the endpoints
```

## Limitations

This is an exercise and is not ready for production use:

- Registration is open, so anyone who can reach the API can create a user and then change customer data.
- There is no way to revoke all of a user's tokens at once.
- The rate limit is kept in memory, separately in each running instance.

## License

[MIT](LICENSE)
