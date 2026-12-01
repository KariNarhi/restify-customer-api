/**
 * @file Tests for rate limiting, error hiding and settings checks.
 */

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { startApp } from "./helpers.ts";
import type { TestApp } from "./helpers.ts";

let app: TestApp;
beforeAll(async () => {
  app = await startApp({ authRateLimit: 2 });
});
afterAll(() => app?.stop());

describe("rate limit", () => {
  it.each(["/auth", "/register"])("applies to %s", async (path) => {
    const send = async () =>
      (await app.request("POST", path, { body: {} })).status;
    expect(await send()).not.toBe(429);
    expect(await send()).not.toBe(429);
    expect(await send()).toBe(429);
  });

  it("doesn't apply to reading customers", async () => {
    for (let i = 0; i < 3; i++) {
      expect((await app.request("GET", "/customers")).status).toBe(200);
    }
  });
});

describe("unexpected errors", () => {
  it("are logged but not shown to the client", async () => {
    const { default: Customer } = await import("../models/Customer.ts");
    const failure = new Error("secret database detail");
    const { default: logger } = await import("../lib/logger.ts");
    const count = vi
      .spyOn(Customer, "countDocuments")
      .mockImplementation(() => Promise.reject(failure) as never);
    const log = vi.spyOn(logger, "error");

    const res = await app.request("GET", "/customers");
    expect(res).toMatchObject({
      status: 500,
      body: { code: "Internal", message: "Internal server error" },
    });
    expect(log).toHaveBeenCalledWith({ err: failure }, "Request failed");

    count.mockRestore();
    log.mockRestore();
  });
});

describe("settings", () => {
  it("rejects a short JWT_SECRET", async () => {
    vi.stubEnv("JWT_SECRET", "too-short");
    vi.resetModules();
    await expect(import("../config/config.ts")).rejects.toThrow("32 characters");
    vi.unstubAllEnvs();
  });
});
