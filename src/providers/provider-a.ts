import { Router } from "express";
import { config } from "../config.js";
import { state } from "../state.js";
import { slidingWindowLimiter, concurrencyLimiter } from "../middleware/rate-limiter.js";
import { enrichContact, randomDelay } from "./shared.js";

const router = Router();

router.post(
  "/enrich",
  concurrencyLimiter({
    max: config.providerA.maxConcurrent,
    getActive: () => state.providerA.activeRequests,
    increment: () => { state.providerA.activeRequests++; },
    decrement: () => { state.providerA.activeRequests--; },
  }),
  slidingWindowLimiter({
    maxRequests: config.providerA.maxPerSecond,
    windowMs: 1000,
    getTimestamps: () => state.providerA.requestTimestamps,
    setTimestamps: (ts) => { state.providerA.requestTimestamps = ts; },
  }),
  async (req, res) => {
    const contact = req.body;
    const delay = randomDelay(config.providerA.delayMs.min, config.providerA.delayMs.max);

    if (delay > 0) {
      await new Promise((resolve) => setTimeout(resolve, delay));
    }

    const enriched = enrichContact(contact, config.providerA.fillRates);

    // No re-charge: only bill for new contact IDs
    if (!state.providerA.seenContacts.has(contact.id)) {
      state.providerA.seenContacts.add(contact.id);
      state.stats.providers.a.calls++;
      state.stats.providers.a.cost += config.providerA.costPerCall;
      state.stats.totalCost += config.providerA.costPerCall;
    }

    res.json({ contact, enriched, provider: "a" });
  }
);

export default router;
