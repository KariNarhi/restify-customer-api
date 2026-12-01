/**
 * @file Shared setup for the endpoint tests.
 */

import { MongoMemoryServer } from "mongodb-memory-server";

/** Response of a request made by the tests. */
export interface ApiResponse {
  /** HTTP status code */
  status: number;
  /** Parsed JSON body, or undefined when the body is empty */
  body: any;
}

/** Optional parts of a request. */
export interface RequestOptions {
  /**
   * Strings are sent as they are, other values as JSON. Content-Type is set to
   * JSON whenever a body is given
   */
  body?: unknown;
  /** JWT sent as a Bearer token */
  token?: string;
  /** Extra or overriding headers */
  headers?: Record<string, string>;
}

/** A running API with helpers for the tests. */
export interface TestApp {
  /** Sends a request to the running server. The path starts with "/" */
  request(
    method: string,
    path: string,
    options?: RequestOptions
  ): Promise<ApiResponse>;
  /** Registers a test user, logs in and returns a valid token */
  getToken(): Promise<string>;
  /** Deletes all documents but keeps the indexes */
  clearDb(): Promise<void>;
  /** Closes the server, the connection and the database, in that order */
  stop(): Promise<void>;
}

/** Starts a temporary MongoDB and the API on a free port. */
export const startApp = async (): Promise<TestApp> => {
  const mongod = await MongoMemoryServer.create();

  // Must be set before the config is loaded by the imports below
  process.env.MONGODB_URI = mongod.getUri("customer_api_test");
  process.env.JWT_SECRET = "test-secret";

  // Imported here rather than at the top, so that the variables above are set
  const { default: mongoose } = await import("mongoose");
  const { default: connectDb } = await import("../config/db_setup.ts");
  const { default: createServer } = await import("../app.ts");
  const { default: User } = await import("../models/User.ts");

  await connectDb();
  // Wait for the unique index, which the duplicate email tests depend on
  await User.init();

  // Port 0 lets the system pick a free port
  const server = createServer();
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const url = `http://127.0.0.1:${server.address().port}`;

  const request: TestApp["request"] = async (
    method,
    path,
    { body, token, headers } = {}
  ) => {
    const res = await fetch(url + path, {
      method,
      headers: {
        ...(body !== undefined && { "Content-Type": "application/json" }),
        ...(token && { Authorization: `Bearer ${token}` }),
        ...headers,
      },
      body:
        body === undefined || typeof body === "string"
          ? body
          : JSON.stringify(body),
    });
    // Some responses have no body, so read text first and parse only if present
    const text = await res.text();
    return { status: res.status, body: text ? JSON.parse(text) : undefined };
  };

  const getToken: TestApp["getToken"] = async () => {
    const user = { email: "tester@example.com", password: "test-password" };
    await request("POST", "/register", { body: user });
    const res = await request("POST", "/auth", { body: user });
    return res.body.token;
  };

  const clearDb: TestApp["clearDb"] = async () => {
    await Promise.all(
      Object.values(mongoose.connection.collections).map((c) => c.deleteMany({}))
    );
  };

  const stop: TestApp["stop"] = async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await mongoose.disconnect();
    await mongod.stop();
  };

  return { request, getToken, clearDb, stop };
};
