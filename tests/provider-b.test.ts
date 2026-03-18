import { describe, it, expect, beforeEach, afterEach } from "vitest";
import request from "supertest";
import { createApp } from "../src/app.js";
import { configure } from "../src/config.js";
import { resetState } from "../src/state.js";
import { createWebhookReceiver, type WebhookReceiver } from "./helpers/webhook-receiver.js";

const app = createApp();

const validContact = {
  id: "test-b-1",
  firstName: "John",
  lastName: "Smith",
  domain: "google.com",
};

const invalidDomainContact = {
  id: "test-b-2",
  firstName: "John",
  lastName: "Smith",
  domain: "notreal.xyz",
};

const noDomainContact = {
  id: "test-b-3",
  firstName: "John",
  lastName: "Smith",
};

let receiver: WebhookReceiver;

beforeEach(async () => {
  resetState();
  configure({
    providerA: { delayMs: { min: 0, max: 0 } },
    providerB: { phoneDelayMs: { min: 50, max: 50 } },
  });
  receiver = await createWebhookReceiver();
});

afterEach(async () => {
  resetState(); // clears pending webhook timers
  await receiver.close();
});

describe("Provider B - POST /providers/b/enrich (sync)", () => {
  it("returns 200 with valid domain", async () => {
    const res = await request(app)
      .post("/providers/b/enrich")
      .send(validContact);

    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty("contact");
    expect(res.body).toHaveProperty("enriched");
    expect(res.body).toHaveProperty("provider", "b");
    expect(res.body.contact.id).toBe("test-b-1");
  });

  it("returns 400 when domain is missing", async () => {
    const res = await request(app)
      .post("/providers/b/enrich")
      .send(noDomainContact);

    expect(res.status).toBe(400);
    expect(res.body).toHaveProperty("error");
  });

  it("returns 400 when domain is not in whitelist", async () => {
    const res = await request(app)
      .post("/providers/b/enrich")
      .send(invalidDomainContact);

    expect(res.status).toBe(400);
    expect(res.body).toHaveProperty("error");
  });
});

describe("Provider B - POST /providers/b/phone (async)", () => {
  it("returns accepted response immediately", async () => {
    const res = await request(app)
      .post("/providers/b/phone")
      .send({ ...validContact, webhookUrl: receiver.url });

    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty("requestId");
    expect(res.body).toHaveProperty("status", "accepted");
  });

  it("delivers webhook with enrichment result", async () => {
    await request(app)
      .post("/providers/b/phone")
      .send({ ...validContact, webhookUrl: receiver.url });

    const webhooks = await receiver.waitForWebhooks(1, 5000);
    expect(webhooks).toHaveLength(1);
    expect(webhooks[0]).toHaveProperty("requestId");
    expect(webhooks[0]).toHaveProperty("result");
    expect(webhooks[0].result).toHaveProperty("provider", "b");
    expect(webhooks[0].result).toHaveProperty("contact");
    expect(webhooks[0].result).toHaveProperty("enriched");
  });

  it("increments stats for both sync and phone calls", async () => {
    const contact2 = { ...validContact, id: "test-b-phone" };
    await request(app).post("/providers/b/enrich").send(validContact);
    await request(app).post("/providers/b/phone").send({ ...contact2, webhookUrl: receiver.url });

    const statsRes = await request(app).get("/stats");
    expect(statsRes.body.providers.b.calls).toBe(2);
    expect(statsRes.body.providers.b.cost).toBeCloseTo(0.06);
  });

  it("does not charge again for the same contact ID (sync)", async () => {
    await request(app).post("/providers/b/enrich").send(validContact);
    const res = await request(app).post("/providers/b/enrich").send(validContact);

    expect(res.status).toBe(200);

    const statsRes = await request(app).get("/stats");
    expect(statsRes.body.providers.b.calls).toBe(1);
    expect(statsRes.body.providers.b.cost).toBeCloseTo(0.03);
  });

  it("does not charge again for the same contact ID (phone)", async () => {
    await request(app).post("/providers/b/phone").send({ ...validContact, webhookUrl: receiver.url });
    await request(app).post("/providers/b/phone").send({ ...validContact, webhookUrl: receiver.url });

    const statsRes = await request(app).get("/stats");
    expect(statsRes.body.providers.b.calls).toBe(1);
    expect(statsRes.body.providers.b.cost).toBeCloseTo(0.03);
  });
});
