import { state } from "./state.js";

export function scheduleWebhook(url: string, payload: any, delayMs: number): void {
  const timer = setTimeout(async () => {
    try {
      await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
    } catch (err) {
      console.error(`Webhook delivery failed to ${url}:`, err);
    }
    state.pendingTimers = state.pendingTimers.filter((t) => t !== timer);
  }, delayMs);

  state.pendingTimers.push(timer);
}
