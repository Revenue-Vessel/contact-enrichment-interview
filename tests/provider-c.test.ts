import { describe, it, expect, beforeEach, afterEach } from "vitest";
import request from "supertest";
import { createApp } from "../src/app.js";
import { configure } from "../src/config.js";
import { resetState } from "../src/state.js";
import { createWebhookReceiver, type WebhookReceiver } from "./helpers/webhook-receiver.js";

const app = createApp();

const testContact = {
  id: "test-c-1",
  firstName: "Alice",
  lastName: "Wonder",
};

let receiver: WebhookReceiver;

beforeEach(async () => {
  resetState();
  configure({
    providerA: { delayMs: { min: 0, max: 0 } },
    providerC: {
      emailDelayMs: { min: 50, max: 50 },
      phoneDelayMs: { min: 50, max: 50 },
    },
  });
  receiver = await createWebhookReceiver();
});

afterEach(async () => {
  resetState();
  await receiver.close();
});

describe("Provider C - POST /providers/c/email", () => {
  it("returns accepted response immediately", async () => {
    const res = await request(app)
      .post("/providers/c/email")
      .send({ ...testContact, webhookUrl: receiver.url });

    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty("requestId");
    expect(res.body).toHaveProperty("status", "accepted");
  });

  it("delivers webhook with email-related enrichment", async () => {
    await request(app)
      .post("/providers/c/email")
      .send({ ...testContact, webhookUrl: receiver.url });

    const webhooks = await receiver.waitForWebhooks(1, 5000);
    expect(webhooks).toHaveLength(1);
    expect(webhooks[0]).toHaveProperty("requestId");
    expect(webhooks[0]).toHaveProperty("result");
    expect(webhooks[0].result).toHaveProperty("provider", "c");
    expect(webhooks[0].result).toHaveProperty("contact");
    expect(webhooks[0].result).toHaveProperty("enriched");
  });

  it("tracks cost at $0.20 per call", async () => {
    await request(app)
      .post("/providers/c/email")
      .send({ ...testContact, webhookUrl: receiver.url });

    const statsRes = await request(app).get("/stats");
    expect(statsRes.body.providers.c.calls).toBe(1);
    expect(statsRes.body.providers.c.cost).toBeCloseTo(0.2);
  });
});

describe("Provider C - POST /providers/c/phone", () => {
  it("returns accepted response immediately", async () => {
    const res = await request(app)
      .post("/providers/c/phone")
      .send({ ...testContact, webhookUrl: receiver.url });

    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty("requestId");
    expect(res.body).toHaveProperty("status", "accepted");
  });

  it("delivers webhook with phone-related enrichment", async () => {
    await request(app)
      .post("/providers/c/phone")
      .send({ ...testContact, webhookUrl: receiver.url });

    const webhooks = await receiver.waitForWebhooks(1, 5000);
    expect(webhooks).toHaveLength(1);
    expect(webhooks[0].result).toHaveProperty("provider", "c");
    expect(webhooks[0].result).toHaveProperty("enriched");
  });

  it("tracks cost at $0.20 per call", async () => {
    await request(app)
      .post("/providers/c/phone")
      .send({ ...testContact, webhookUrl: receiver.url });

    const statsRes = await request(app).get("/stats");
    expect(statsRes.body.providers.c.calls).toBe(1);
    expect(statsRes.body.providers.c.cost).toBeCloseTo(0.2);
  });
});

describe("Provider C - shared rate limit across endpoints", () => {
  it("returns 429 when combined email+phone calls exceed 50 per minute", async () => {
    const results = [];
    // 25 email + 25 phone = 50 (all should succeed)
    for (let i = 0; i < 25; i++) {
      results.push(
        await request(app)
          .post("/providers/c/email")
          .send({ id: `rate-e-${i}`, firstName: "Test", webhookUrl: receiver.url })
      );
    }
    for (let i = 0; i < 25; i++) {
      results.push(
        await request(app)
          .post("/providers/c/phone")
          .send({ id: `rate-p-${i}`, firstName: "Test", webhookUrl: receiver.url })
      );
    }
    // 51st should fail
    results.push(
      await request(app)
        .post("/providers/c/email")
        .send({ id: "rate-over", firstName: "Test", webhookUrl: receiver.url })
    );

    const statuses = results.map((r) => r.status);
    expect(statuses.filter((s) => s === 200).length).toBe(50);
    expect(statuses[50]).toBe(429);
  });

  it("tracks re-charges when same contact is submitted to same endpoint again", async () => {
    await request(app)
      .post("/providers/c/email")
      .send({ ...testContact, webhookUrl: receiver.url });

    await request(app)
      .post("/providers/c/email")
      .send({ ...testContact, webhookUrl: receiver.url });

    const statsRes = await request(app).get("/stats");
    expect(statsRes.body.providerC.rechargeCount).toBe(1);
  });

  it("tracks re-charges across endpoints for same contact", async () => {
    await request(app)
      .post("/providers/c/email")
      .send({ ...testContact, webhookUrl: receiver.url });

    await request(app)
      .post("/providers/c/phone")
      .send({ ...testContact, webhookUrl: receiver.url });

    const statsRes = await request(app).get("/stats");
    expect(statsRes.body.providerC.rechargeCount).toBe(1);
  });
});
