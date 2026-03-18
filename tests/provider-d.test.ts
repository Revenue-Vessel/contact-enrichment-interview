import { describe, it, expect, beforeEach, afterEach } from "vitest";
import request from "supertest";
import { createApp } from "../src/app.js";
import { configure } from "../src/config.js";
import { resetState } from "../src/state.js";
import { createWebhookReceiver, type WebhookReceiver } from "./helpers/webhook-receiver.js";

const app = createApp();

function makeContacts(count: number) {
  return Array.from({ length: count }, (_, i) => ({
    id: `batch-${i}`,
    firstName: `First${i}`,
    lastName: `Last${i}`,
  }));
}

let receiver: WebhookReceiver;

beforeEach(async () => {
  resetState();
  configure({
    providerA: { delayMs: { min: 0, max: 0 } },
    providerD: { delayMs: { min: 50, max: 50 } },
  });
  receiver = await createWebhookReceiver();
});

afterEach(async () => {
  resetState();
  await receiver.close();
});

describe("Provider D - POST /providers/d/enrich", () => {
  it("returns accepted for a batch of contacts", async () => {
    const res = await request(app)
      .post("/providers/d/enrich")
      .send({ contacts: makeContacts(5), webhookUrl: receiver.url });

    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty("requestId");
    expect(res.body).toHaveProperty("status", "accepted");
  });

  it("returns 400 when batch exceeds 100 contacts", async () => {
    const res = await request(app)
      .post("/providers/d/enrich")
      .send({ contacts: makeContacts(101), webhookUrl: receiver.url });

    expect(res.status).toBe(400);
    expect(res.body).toHaveProperty("error");
  });

  it("returns 400 when contacts field is missing", async () => {
    const res = await request(app)
      .post("/providers/d/enrich")
      .send({ webhookUrl: receiver.url });

    expect(res.status).toBe(400);
    expect(res.body).toHaveProperty("error");
  });

  it("delivers webhook with all enriched results", async () => {
    const contacts = makeContacts(3);
    await request(app)
      .post("/providers/d/enrich")
      .send({ contacts, webhookUrl: receiver.url });

    const webhooks = await receiver.waitForWebhooks(1, 5000);
    expect(webhooks).toHaveLength(1);
    expect(webhooks[0]).toHaveProperty("requestId");
    expect(webhooks[0]).toHaveProperty("results");
    expect(webhooks[0].results).toHaveLength(3);
    expect(webhooks[0].results[0]).toHaveProperty("provider", "d");
    expect(webhooks[0].results[0]).toHaveProperty("contact");
    expect(webhooks[0].results[0]).toHaveProperty("enriched");
  });

  it("tracks cost at $0.20 per contact", async () => {
    await request(app)
      .post("/providers/d/enrich")
      .send({ contacts: makeContacts(10), webhookUrl: receiver.url });

    const statsRes = await request(app).get("/stats");
    expect(statsRes.body.providers.d.calls).toBe(1);
    expect(statsRes.body.providers.d.cost).toBeCloseTo(2.0);
  });

  it("returns 429 when exceeding 60 requests per minute", async () => {
    const results = [];
    for (let i = 0; i < 61; i++) {
      results.push(
        await request(app)
          .post("/providers/d/enrich")
          .send({ contacts: makeContacts(1), webhookUrl: receiver.url })
      );
    }

    const statuses = results.map((r) => r.status);
    expect(statuses.filter((s) => s === 200).length).toBe(60);
    expect(statuses[60]).toBe(429);
  });

  it("does not charge again for contacts already seen", async () => {
    const contacts = makeContacts(5);
    await request(app)
      .post("/providers/d/enrich")
      .send({ contacts, webhookUrl: receiver.url });

    // Submit same contacts again
    await request(app)
      .post("/providers/d/enrich")
      .send({ contacts, webhookUrl: receiver.url });

    const statsRes = await request(app).get("/stats");
    // Should charge for 5 contacts, not 10 — second batch was all duplicates
    expect(statsRes.body.providers.d.calls).toBe(2);
    expect(statsRes.body.providers.d.cost).toBeCloseTo(1.0);
  });

  it("increases delay when queue depth exceeds capacity", async () => {
    // Configure with short base delay and high overload multiplier
    configure({
      providerD: {
        delayMs: { min: 100, max: 100 },
        overloadDelayMultiplier: 5,
      },
    });

    // Fill the queue past 200 capacity
    const promises = [];
    for (let i = 0; i < 3; i++) {
      promises.push(
        request(app)
          .post("/providers/d/enrich")
          .send({ contacts: makeContacts(80), webhookUrl: receiver.url })
      );
    }
    await Promise.all(promises); // 240 contacts in queue

    // Now send another batch — it should take longer (overloaded)
    const start = Date.now();
    await request(app)
      .post("/providers/d/enrich")
      .send({ contacts: makeContacts(5), webhookUrl: receiver.url });

    // Wait for the overloaded webhook (should take 100 * 5 = 500ms)
    const overloadedReceiver = await createWebhookReceiver();
    configure({
      providerD: {
        delayMs: { min: 100, max: 100 },
        overloadDelayMultiplier: 5,
      },
    });

    // Submit with fresh receiver to isolate timing
    await request(app)
      .post("/providers/d/enrich")
      .send({ contacts: makeContacts(2), webhookUrl: overloadedReceiver.url });

    const webhooks = await overloadedReceiver.waitForWebhooks(1, 3000);
    const elapsed = Date.now() - start;

    // The overloaded delay should be noticeably longer than 100ms base
    expect(elapsed).toBeGreaterThan(200);
    expect(webhooks).toHaveLength(1);

    await overloadedReceiver.close();
  });
});
