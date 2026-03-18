import express from "express";
import type { Server } from "http";

export interface WebhookReceiver {
  url: string;
  received: any[];
  waitForWebhooks(count: number, timeoutMs?: number): Promise<any[]>;
  close(): Promise<void>;
}

export async function createWebhookReceiver(): Promise<WebhookReceiver> {
  const app = express();
  app.use(express.json());

  const received: any[] = [];
  const waiters: Array<{ count: number; resolve: (v: any[]) => void; reject: (e: Error) => void }> = [];

  app.post("/webhook", (req, res) => {
    received.push(req.body);
    res.status(200).json({ ok: true });

    for (let i = waiters.length - 1; i >= 0; i--) {
      if (received.length >= waiters[i].count) {
        waiters[i].resolve([...received]);
        waiters.splice(i, 1);
      }
    }
  });

  const server = await new Promise<Server>((resolve) => {
    const s = app.listen(0, () => resolve(s));
  });

  const address = server.address();
  const port = typeof address === "object" && address ? address.port : 0;

  return {
    url: `http://localhost:${port}/webhook`,
    received,
    waitForWebhooks(count: number, timeoutMs = 20000): Promise<any[]> {
      if (received.length >= count) {
        return Promise.resolve([...received]);
      }
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          const idx = waiters.findIndex((w) => w.resolve === resolve);
          if (idx >= 0) waiters.splice(idx, 1);
          reject(new Error(`Timed out waiting for ${count} webhooks (got ${received.length})`));
        }, timeoutMs);

        waiters.push({
          count,
          resolve: (v) => {
            clearTimeout(timer);
            resolve(v);
          },
          reject,
        });
      });
    },
    close(): Promise<void> {
      return new Promise((resolve) => server.close(() => resolve()));
    },
  };
}
