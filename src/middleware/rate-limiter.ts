import type { RequestHandler } from "express";

interface SlidingWindowOpts {
  maxRequests: number;
  windowMs: number;
  getTimestamps: () => number[];
  setTimestamps: (ts: number[]) => void;
}

export function slidingWindowLimiter(opts: SlidingWindowOpts): RequestHandler {
  return (req, res, next) => {
    const now = Date.now();
    const cutoff = now - opts.windowMs;
    const timestamps = opts.getTimestamps().filter((t) => t > cutoff);
    opts.setTimestamps(timestamps);

    if (timestamps.length >= opts.maxRequests) {
      res.status(429).json({ error: "Rate limit exceeded", retryAfter: opts.windowMs / 1000 });
      return;
    }

    timestamps.push(now);
    opts.setTimestamps(timestamps);
    next();
  };
}

interface ConcurrencyOpts {
  max: number;
  getActive: () => number;
  increment: () => void;
  decrement: () => void;
}

export function concurrencyLimiter(opts: ConcurrencyOpts): RequestHandler {
  return (req, res, next) => {
    if (opts.getActive() >= opts.max) {
      res.status(429).json({ error: "Too many concurrent requests" });
      return;
    }

    opts.increment();
    res.on("finish", () => opts.decrement());
    next();
  };
}
