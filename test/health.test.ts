/**
 * @file Tests for the health check.
 */

import mongoose from "mongoose";
import { afterAll, beforeAll, expect, it } from "vitest";
import { startApp } from "./helpers.ts";
import type { TestApp } from "./helpers.ts";

let app: TestApp;
beforeAll(async () => {
  app = await startApp();
});
afterAll(() => app?.stop());

it("reports whether the database is connected", async () => {
  const up = await app.request("GET", "/health");
  expect(up).toMatchObject({ status: 200, body: { status: "ok" } });

  await mongoose.disconnect();
  const down = await app.request("GET", "/health");
  expect(down).toMatchObject({ status: 503, body: { status: "unavailable" } });
});
