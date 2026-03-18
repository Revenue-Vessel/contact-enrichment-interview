import { Router } from "express";
import { randomUUID } from "crypto";
import { config } from "../config.js";
import { state } from "../state.js";
import { slidingWindowLimiter } from "../middleware/rate-limiter.js";
import { enrichContact, randomDelay } from "./shared.js";
import { scheduleWebhook } from "../webhook.js";
import type { FillRates, DelayRange } from "../types.js";

const router = Router();

// Shared rate limit across both endpoints (50/min)
const sharedRateLimiter = slidingWindowLimiter({
  maxRequests: config.providerC.maxPerMinute,
  windowMs: 60000,
  getTimestamps: () => state.providerC.requestTimestamps,
  setTimestamps: (ts) => { state.providerC.requestTimestamps = ts; },
});

function handleEnrich(getFillRates: () => FillRates, getDelayMs: () => DelayRange) {
  return (req: any, res: any) => {
    const { webhookUrl, ...contact } = req.body;
    const requestId = randomUUID();

    // Re-charge detection
    const contactKey = contact.id;
    if (state.providerC.seenContacts.has(contactKey)) {
      state.stats.providerC.rechargeCount++;
    } else {
      state.providerC.seenContacts.add(contactKey);
    }

    state.stats.providers.c.calls++;
    state.stats.providers.c.cost += config.providerC.costPerCall;
    state.stats.totalCost += config.providerC.costPerCall;

    const delayMs = getDelayMs();
    const delay = randomDelay(delayMs.min, delayMs.max);
    const enriched = enrichContact(contact, getFillRates());

    scheduleWebhook(webhookUrl, { requestId, result: { contact, enriched, provider: "c" } }, delay);

    res.json({ requestId, status: "accepted" });
  };
}

router.post(
  "/email",
  sharedRateLimiter,
  handleEnrich(() => config.providerC.emailFillRates, () => config.providerC.emailDelayMs)
);

router.post(
  "/phone",
  sharedRateLimiter,
  handleEnrich(() => config.providerC.phoneFillRates, () => config.providerC.phoneDelayMs)
);

export default router;
