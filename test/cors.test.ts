/**
 * @file Tests for CORS with a configured origin.
 */

import { afterAll, beforeAll, expect, it } from "vitest";
import { startApp } from "./helpers.ts";
import type { TestApp } from "./helpers.ts";

const allowed = "http://app.test";

let app: TestApp;
beforeAll(async () => {
  app = await startApp({ corsOrigins: [allowed] });
});
afterAll(() => app?.stop());

it("allows a configured origin, also on errors", async () => {
  for (const path of ["/customers", "/customers/nope", "/no-such-route"]) {
    const res = await app.request("GET", path, {
      headers: { Origin: allowed },
    });
    expect(res.headers.get("access-control-allow-origin")).toBe(allowed);
    expect(res.headers.get("access-control-expose-headers")).toBe(
      "X-Total-Count"
    );
  }
});

it("gives other origins no permission", async () => {
  const res = await app.request("GET", "/customers", {
    headers: { Origin: "http://evil.test" },
  });
  expect(res.headers.get("access-control-allow-origin")).toBeNull();
  expect(res.headers.get("vary")).toContain("Origin");
});

it("answers a preflight request", async () => {
  const res = await app.request("OPTIONS", "/customers/123", {
    headers: { Origin: allowed, "Access-Control-Request-Method": "DELETE" },
  });
  expect(res.status).toBe(204);
  expect(res.headers.get("access-control-allow-methods")).toContain("DELETE");
  expect(res.headers.get("access-control-allow-headers")).toContain(
    "Authorization"
  );
});
