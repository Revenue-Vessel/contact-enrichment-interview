import { Router } from "express";
import { randomUUID } from "crypto";
import { config } from "../config.js";
import { state } from "../state.js";
import { slidingWindowLimiter } from "../middleware/rate-limiter.js";
import { enrichContact, randomDelay } from "./shared.js";

const router = Router();

router.post(
  "/enrich",
  slidingWindowLimiter({
    maxRequests: config.providerD.maxPerMinute,
    windowMs: 60000,
    getTimestamps: () => state.providerD.requestTimestamps,
    setTimestamps: (ts) => { state.providerD.requestTimestamps = ts; },
  }),
  (req, res) => {
    const { contacts, webhookUrl } = req.body;

    if (!Array.isArray(contacts)) {
      res.status(400).json({ error: "Missing required field: contacts (must be an array)" });
      return;
    }

    if (contacts.length > config.providerD.maxBatchSize) {
      res.status(400).json({ error: `Batch size ${contacts.length} exceeds maximum of ${config.providerD.maxBatchSize}` });
      return;
    }

    const requestId = randomUUID();

    // No re-charge: only bill for contacts not previously seen
    const newContacts = contacts.filter((c: any) => !state.providerD.seenContacts.has(c.id));
    for (const c of newContacts) {
      state.providerD.seenContacts.add(c.id);
    }

    state.stats.providers.d.calls++;
    state.stats.providers.d.cost += newContacts.length * config.providerD.costPerContact;
    state.stats.totalCost += newContacts.length * config.providerD.costPerContact;

    state.providerD.queueDepth += contacts.length;

    let delay = randomDelay(config.providerD.delayMs.min, config.providerD.delayMs.max);
    if (state.providerD.queueDepth > config.providerD.queueCapacity) {
      delay *= config.providerD.overloadDelayMultiplier;
    }

    const results = contacts.map((contact: any) => ({
      contact,
      enriched: enrichContact(contact, config.providerD.fillRates),
      provider: "d" as const,
    }));

    const timer = setTimeout(async () => {
      state.providerD.queueDepth -= contacts.length;

      try {
        await fetch(webhookUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ requestId, results }),
        });
      } catch (err) {
        console.error(`Webhook delivery failed to ${webhookUrl}:`, err);
      }

      state.pendingTimers = state.pendingTimers.filter((t) => t !== timer);
    }, delay);

    state.pendingTimers.push(timer);

    res.json({ requestId, status: "accepted" });
  }
);

export default router;
