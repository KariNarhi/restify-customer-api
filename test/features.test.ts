/**
 * @file Tests for pagination, logout and failures during login.
 */

import jwt from "jsonwebtoken";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { startApp } from "./helpers.ts";
import type { TestApp } from "./helpers.ts";

let app: TestApp;
let token: string;
beforeAll(async () => {
  app = await startApp();
});
afterAll(() => app?.stop());
beforeEach(async () => {
  await app.clearDb();
  token = await app.getToken();
});

const customer = { name: "Jane Doe", email: "jane@example.com" };
const create = (withToken: string, name = customer.name) =>
  app.request("POST", "/customers", {
    body: { ...customer, name },
    token: withToken,
  });

describe("pagination", () => {
  const names = async (query: string) => {
    const res = await app.request("GET", `/customers${query}`);
    return {
      names: res.body.map((c: { name: string }) => c.name),
      total: res.headers.get("x-total-count"),
    };
  };

  beforeEach(async () => {
    for (let i = 1; i <= 21; i++) await create(token, `c${i}`);
  });

  it("returns 20 customers by default, with the total", async () => {
    const result = await names("");
    expect(result.names).toHaveLength(20);
    expect(result.total).toBe("21");
  });

  it("returns the requested page in creation order", async () => {
    expect((await names("?page=2&limit=3")).names).toEqual(["c4", "c5", "c6"]);
    expect((await names("?page=2")).names).toEqual(["c21"]);
    expect((await names("?page=9")).names).toEqual([]);
  });

  it.each([
    "page=0",
    "page=-1",
    "page=abc",
    "limit=0",
    "limit=101",
    "limit=1.5",
    "limit=",
  ])("rejects %s", async (query) => {
    expect((await app.request("GET", `/customers?${query}`)).status).toBe(400);
  });
});

describe("POST /logout", () => {
  const logout = (withToken?: string) =>
    app.request("POST", "/logout", { token: withToken });

  it("revokes the token that was used, and only it", async () => {
    const other = await app.getToken();
    expect((await logout(token)).status).toBe(204);

    expect((await create(token)).status).toBe(401);
    expect((await logout(token)).status).toBe(401);
    expect((await create(other)).status).toBe(201);
  });

  it("requires a token", async () => {
    expect((await logout()).status).toBe(401);
    expect((await logout("garbage")).status).toBe(401);
  });

  it("rejects a token without an id", async () => {
    const old = jwt.sign({ email: "a@example.com" }, process.env.JWT_SECRET!);
    expect((await create(old)).status).toBe(401);
  });

  it("gives 500, not access, if the revocation list can't be read", async () => {
    const { default: RevokedToken } = await import("../models/RevokedToken.ts");
    const { default: logger } = await import("../lib/logger.ts");
    const exists = vi
      .spyOn(RevokedToken, "exists")
      .mockImplementation(() => Promise.reject(new Error("db down")) as never);
    const log = vi.spyOn(logger, "error");

    expect((await create(token)).status).toBe(500);
    expect(log).toHaveBeenCalled();

    exists.mockRestore();
    log.mockRestore();
  });
});

describe("POST /auth", () => {
  it("gives 500 and logs the cause if the database fails", async () => {
    const { default: User } = await import("../models/User.ts");
    const { default: logger } = await import("../lib/logger.ts");
    const failure = new Error("db down");
    const find = vi.spyOn(User, "findOne").mockRejectedValue(failure);
    const log = vi.spyOn(logger, "error");

    const res = await app.request("POST", "/auth", {
      body: { email: "tester@example.com", password: "test-password" },
    });
    expect(res.status).toBe(500);
    expect(res.body.message).toBe("Internal server error");
    expect(log).toHaveBeenCalledWith({ err: failure }, "Request failed");

    find.mockRestore();
    log.mockRestore();
  });
});

describe("CORS", () => {
  it("is off by default", async () => {
    const res = await app.request("GET", "/customers", {
      headers: { Origin: "http://app.test" },
    });
    expect(res.headers.get("access-control-allow-origin")).toBeNull();
  });
});
