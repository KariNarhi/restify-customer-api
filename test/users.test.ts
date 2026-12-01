/**
 * @file Tests for registration and login.
 */

import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { startApp } from "./helpers.ts";
import type { RequestOptions, TestApp } from "./helpers.ts";

let app: TestApp;
beforeAll(async () => {
  app = await startApp();
});
afterAll(() => app?.stop());
beforeEach(() => app.clearDb());

/** Valid registration data. */
const user = { email: "user@example.com", password: "long-enough" };
/** @param body Request body */
const register = (body: unknown, options?: RequestOptions) =>
  app.request("POST", "/register", { body, ...options });
/** @param body Request body */
const login = (body: unknown) => app.request("POST", "/auth", { body });

describe("POST /register", () => {
  it("registers a user", async () => {
    expect((await register(user)).status).toBe(201);
  });

  it.each([
    ["an invalid email", { ...user, email: "not-an-email" }],
    ["a missing email", { password: user.password }],
    ["a missing password", { email: user.email }],
    ["a short password", { ...user, password: "1234567" }],
    ["a password over 72 bytes", { ...user, password: "a".repeat(73) }],
    ["a non-string password", { ...user, password: 123456789 }],
  ])("rejects %s", async (_, body) => {
    expect((await register(body)).status).toBe(400);
  });

  it("accepts passwords of exactly 8 and 72 characters", async () => {
    const short = { ...user, password: "a".repeat(8) };
    expect((await register(short)).status).toBe(201);
    const other = { email: "b@example.com", password: "a".repeat(72) };
    expect((await register(other)).status).toBe(201);
  });

  it("rejects a missing or non-JSON body", async () => {
    expect((await register(undefined)).status).toBe(400);
    const text = await register("hello", {
      headers: { "Content-Type": "text/plain" },
    });
    expect(text.status).toBe(400);
  });

  it("rejects a duplicate email regardless of case", async () => {
    await register(user);
    expect((await register(user)).status).toBe(409);
    const upper = { ...user, email: " USER@Example.com " };
    expect((await register(upper)).status).toBe(409);
  });

  // Both requests can pass the duplicate check, so this relies on the handling
  // of the unique index
  it("creates only one user when the same email is registered at once", async () => {
    const results = await Promise.all([register(user), register(user)]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
  });
});

describe("POST /auth", () => {
  beforeEach(() => register(user));

  it("returns a token that holds no password hash", async () => {
    const res = await login(user);
    expect(res.status).toBe(200);

    // The payload is the middle part of the token, encoded but not encrypted
    const payload = JSON.parse(
      Buffer.from(res.body.token.split(".")[1], "base64url").toString()
    );
    expect(Object.keys(payload).sort()).toEqual([
      "email",
      "exp",
      "iat",
      "jti",
      "sub",
    ]);
  });

  it("ignores the case of the email", async () => {
    const res = await login({ ...user, email: "User@EXAMPLE.com" });
    expect(res.status).toBe(200);
  });

  it.each([
    ["a wrong password", { ...user, password: "wrong-password" }],
    ["an unknown email", { ...user, email: "nobody@example.com" }],
    ["a query operator as email", { ...user, email: { $ne: null } }],
    ["an empty body", {}],
  ])("rejects %s", async (_, body) => {
    expect((await login(body)).status).toBe(401);
  });
});
