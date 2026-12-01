/**
 * @file Tests for the customer endpoints.
 */

import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { startApp } from "./helpers.ts";
import type { TestApp } from "./helpers.ts";
import type { CustomerInput } from "../routes/customers.ts";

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

/** Valid customer data. */
const customer: CustomerInput = { name: "Jane Doe", email: "jane@example.com", balance: 100 };
/** A well-formed id that matches no customer. */
const missingId = "0123456789abcdef01234567";

// Request helpers. The write requests send the token of the current test
/** @param body Customer data */
const create = (body: unknown) => app.request("POST", "/customers", { body, token });
/**
 * @param id Customer id
 * @param body Fields to change
 */
const update = (id: string, body: unknown) =>
  app.request("PUT", `/customers/${id}`, { body, token });
/** @param id Customer id */
const remove = (id: string) => app.request("DELETE", `/customers/${id}`, { token });
/** @param id Customer id */
const get = (id: string) => app.request("GET", `/customers/${id}`);
/** @returns All stored customers */
const list = async (): Promise<any[]> => (await app.request("GET", "/customers")).body;
/** @returns A newly stored customer, including its _id */
const createOne = async () => {
  await create(customer);
  return (await list())[0];
};

describe("authentication", () => {
  it.each([
    ["POST", "/customers"],
    ["PUT", `/customers/${missingId}`],
    ["DELETE", `/customers/${missingId}`],
  ])("requires a token for %s", async (method, path) => {
    const res = await app.request(method, path, { body: customer });
    expect(res.status).toBe(401);
  });

  it("allows reading without a token", async () => {
    const res = await app.request("GET", "/customers");
    expect(res).toMatchObject({ status: 200, body: [] });
  });
});

describe("creating", () => {
  it("creates a customer with timestamps", async () => {
    expect((await create(customer)).status).toBe(201);
    const [saved] = await list();
    expect(saved).toMatchObject(customer);
    expect(saved.createdAt).toBeDefined();
    expect(saved.updatedAt).toBeDefined();
  });

  it.each([
    ["a missing name", { email: customer.email }],
    ["an invalid email", { ...customer, email: "nope" }],
    ["a non-numeric balance", { ...customer, balance: "lots" }],
  ])("rejects %s", async (_, body) => {
    expect((await create(body)).status).toBe(400);
    expect(await list()).toEqual([]);
  });
});

describe("ids that match no customer", () => {
  it.each([
    ["well-formed", missingId],
    ["malformed", "not-an-id"],
  ])("returns 404 for a %s id", async (_, id) => {
    expect((await get(id)).status).toBe(404);
    expect((await update(id, { balance: 1 })).status).toBe(404);
    expect((await remove(id)).status).toBe(404);
  });
});

describe("updating", () => {
  it("changes only the given fields", async () => {
    const { _id } = await createOne();
    expect((await update(_id, { balance: 5 })).status).toBe(200);
    expect((await get(_id)).body).toMatchObject({ ...customer, balance: 5 });
  });

  it.each([
    ["an invalid email", { email: "nope" }],
    ["an empty name", { name: "" }],
    ["a null name", { name: null }],
    ["a non-numeric balance", { balance: "lots" }],
  ])("rejects %s", async (_, body) => {
    const { _id } = await createOne();
    expect((await update(_id, body)).status).toBe(400);
    expect((await get(_id)).body).toMatchObject(customer);
  });

  // Operators could remove required fields without being validated
  it("ignores update operators", async () => {
    const { _id } = await createOne();
    await update(_id, { $unset: { name: 1 }, $rename: { email: "other" } });
    expect((await get(_id)).body).toMatchObject(customer);
  });
});

describe("deleting", () => {
  it("removes the customer", async () => {
    const { _id } = await createOne();
    expect((await remove(_id)).status).toBe(204);
    expect((await get(_id)).status).toBe(404);
  });
});
