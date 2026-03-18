import { describe, it, expect, beforeEach } from "vitest";
import request from "supertest";
import { createApp } from "../src/app.js";
import { configure } from "../src/config.js";
import { resetState } from "../src/state.js";

const app = createApp();

beforeEach(() => {
  resetState();
  configure({
    providerA: { delayMs: { min: 0, max: 0 } },
    providerB: { phoneDelayMs: { min: 50, max: 50 } },
  });
});

describe("GET /stats", () => {
  it("returns zeroes after reset", async () => {
    const res = await request(app).get("/stats");

    expect(res.status).toBe(200);
    expect(res.body.providers.a).toEqual({ calls: 0, cost: 0 });
    expect(res.body.providers.b).toEqual({ calls: 0, cost: 0 });
    expect(res.body.providers.c).toEqual({ calls: 0, cost: 0 });
    expect(res.body.providers.d).toEqual({ calls: 0, cost: 0 });
    expect(res.body.totalCost).toBe(0);
    expect(res.body.providerC.rechargeCount).toBe(0);
  });

  it("accumulates across multiple provider calls", async () => {
    // Call Provider A twice
    await request(app).post("/providers/a/enrich").send({ id: "s1", firstName: "A" });
    await request(app).post("/providers/a/enrich").send({ id: "s2", firstName: "B" });

    // Call Provider B once
    await request(app).post("/providers/b/enrich").send({ id: "s3", firstName: "C", domain: "google.com" });

    const res = await request(app).get("/stats");

    expect(res.body.providers.a.calls).toBe(2);
    expect(res.body.providers.a.cost).toBeCloseTo(0.4);
    expect(res.body.providers.b.calls).toBe(1);
    expect(res.body.providers.b.cost).toBeCloseTo(0.03);
    expect(res.body.totalCost).toBeCloseTo(0.43);
  });

  it("resets all stats via POST /reset", async () => {
    await request(app).post("/providers/a/enrich").send({ id: "s1", firstName: "A" });

    let res = await request(app).get("/stats");
    expect(res.body.providers.a.calls).toBe(1);

    await request(app).post("/reset");

    res = await request(app).get("/stats");
    expect(res.body.providers.a.calls).toBe(0);
    expect(res.body.totalCost).toBe(0);
  });
});
