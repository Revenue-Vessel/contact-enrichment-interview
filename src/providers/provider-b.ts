import { Router } from "express";
import { randomUUID } from "crypto";
import { config } from "../config.js";
import { state } from "../state.js";
import { enrichContact, randomDelay } from "./shared.js";
import { scheduleWebhook } from "../webhook.js";

const router = Router();

router.post("/enrich", (req, res) => {
  const contact = req.body;

  if (!contact.domain) {
    res.status(400).json({ error: "Missing required field: domain" });
    return;
  }

  if (!config.providerB.validDomains.includes(contact.domain)) {
    res.status(400).json({ error: `Domain "${contact.domain}" is not resolvable` });
    return;
  }

  const enriched = enrichContact(contact, config.providerB.fillRates);

  // No re-charge: only bill for new contact IDs
  if (!state.providerB.seenContacts.has(contact.id)) {
    state.providerB.seenContacts.add(contact.id);
    state.stats.providers.b.calls++;
    state.stats.providers.b.cost += config.providerB.costPerCall;
    state.stats.totalCost += config.providerB.costPerCall;
  }

  res.json({ contact, enriched, provider: "b" });
});

router.post("/phone", (req, res) => {
  const { webhookUrl, ...contact } = req.body;
  const requestId = randomUUID();

  // No re-charge: only bill for new contact IDs
  if (!state.providerB.seenContacts.has(contact.id)) {
    state.providerB.seenContacts.add(contact.id);
    state.stats.providers.b.calls++;
    state.stats.providers.b.cost += config.providerB.costPerCall;
    state.stats.totalCost += config.providerB.costPerCall;
  }

  const delay = randomDelay(config.providerB.phoneDelayMs.min, config.providerB.phoneDelayMs.max);
  const enriched = enrichContact(contact, config.providerB.fillRates);

  scheduleWebhook(webhookUrl, { requestId, result: { contact, enriched, provider: "b" } }, delay);

  res.json({ requestId, status: "accepted" });
});

export default router;
