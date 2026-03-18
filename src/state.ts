import type { Stats } from "./types.js";

function createInitialStats(): Stats {
  return {
    providers: {
      a: { calls: 0, cost: 0 },
      b: { calls: 0, cost: 0 },
      c: { calls: 0, cost: 0 },
      d: { calls: 0, cost: 0 },
    },
    totalCost: 0,
    providerC: { rechargeCount: 0 },
  };
}

export const state = {
  stats: createInitialStats(),
  providerA: {
    activeRequests: 0,
    requestTimestamps: [] as number[],
    seenContacts: new Set<string>(),
  },
  providerB: {
    seenContacts: new Set<string>(),
  },
  providerC: {
    seenContacts: new Set<string>(),
    requestTimestamps: [] as number[],
  },
  providerD: {
    queueDepth: 0,
    requestTimestamps: [] as number[],
    seenContacts: new Set<string>(),
  },
  pendingTimers: [] as ReturnType<typeof setTimeout>[],
};

export function resetState(): void {
  state.stats = createInitialStats();
  state.providerA.activeRequests = 0;
  state.providerA.requestTimestamps = [];
  state.providerA.seenContacts.clear();
  state.providerB.seenContacts.clear();
  state.providerC.seenContacts.clear();
  state.providerC.requestTimestamps = [];
  state.providerD.queueDepth = 0;
  state.providerD.requestTimestamps = [];
  state.providerD.seenContacts.clear();
  for (const timer of state.pendingTimers) {
    clearTimeout(timer);
  }
  state.pendingTimers = [];
}
