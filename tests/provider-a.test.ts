import { describe, it, expect, beforeEach } from "vitest";
import request from "supertest";
import { createApp } from "../src/app.js";
import { configure } from "../src/config.js";
import { resetState } from "../src/state.js";

const app = createApp();

const testContact = {
  id: "test-1",
  firstName: "Jane",
  lastName: "Doe",
};

beforeEach(() => {
  resetState();
  configure({
    providerA: { delayMs: { min: 0, max: 0 } },
  });
});

describe("Provider A - POST /providers/a/enrich", () => {
  it("returns 200 with correct response shape", async () => {
    const res = await request(app)
      .post("/providers/a/enrich")
      .send(testContact);

    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty("contact");
    expect(res.body).toHaveProperty("enriched");
    expect(res.body).toHaveProperty("provider", "a");
    expect(res.body.contact.id).toBe("test-1");
  });

  it("returns enriched fields based on fill rates", async () => {
    // Use unique IDs so no-recharge dedup doesn't interfere
    const results = await Promise.all(
      Array.from({ length: 20 }, (_, i) =>
        request(app).post("/providers/a/enrich").send({ id: `fill-${i}`, firstName: "Jane", lastName: "Doe" })
      )
    );

    const enrichedFields = results.map((r) => r.body.enriched);
    const hasAnyEmail = enrichedFields.some((e) => e.email);
    const hasAnyCompany = enrichedFields.some((e) => e.company);

    // With 80% email fill rate and 80% company fill rate, extremely unlikely none appear in 20 tries
    expect(hasAnyEmail).toBe(true);
    expect(hasAnyCompany).toBe(true);
  });

  it("returns 429 when exceeding 5 concurrent requests", async () => {
    // Set delay high enough that requests overlap
    configure({
      providerA: { delayMs: { min: 500, max: 500 } },
    });
    // Recreate app to pick up config
    const slowApp = createApp();

    const requests = Array.from({ length: 6 }, () =>
      request(slowApp).post("/providers/a/enrich").send(testContact)
    );

    const results = await Promise.all(requests);
    const statuses = results.map((r) => r.status);

    expect(statuses.filter((s) => s === 200)).toHaveLength(5);
    expect(statuses.filter((s) => s === 429)).toHaveLength(1);
  });

  it("returns 429 when exceeding 10 requests per second", async () => {
    // Use unique contact IDs so no-recharge dedup doesn't interfere
    const results = [];
    for (let i = 0; i < 11; i++) {
      results.push(await request(app).post("/providers/a/enrich").send({ id: `rps-${i}`, firstName: "Test" }));
    }

    const statuses = results.map((r) => r.status);
    expect(statuses.filter((s) => s === 200).length).toBe(10);
    expect(statuses[10]).toBe(429);
  });

  it("increments stats after a call", async () => {
    await request(app).post("/providers/a/enrich").send(testContact);

    const statsRes = await request(app).get("/stats");
    expect(statsRes.status).toBe(200);
    expect(statsRes.body.providers.a.calls).toBe(1);
    expect(statsRes.body.providers.a.cost).toBeCloseTo(0.2);
    expect(statsRes.body.totalCost).toBeCloseTo(0.2);
  });

  it("does not charge again for the same contact ID", async () => {
    await request(app).post("/providers/a/enrich").send(testContact);
    const res = await request(app).post("/providers/a/enrich").send(testContact);

    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty("provider", "a");

    const statsRes = await request(app).get("/stats");
    // Should still only show 1 call and $0.20 — second call was free
    expect(statsRes.body.providers.a.calls).toBe(1);
    expect(statsRes.body.providers.a.cost).toBeCloseTo(0.2);
  });
});
