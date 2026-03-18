import type { FillRates, DelayRange } from "./types.js";

export interface ProviderConfig {
  delayMs: DelayRange;
  costPerCall: number;
  fillRates: FillRates;
}

export interface Config {
  providerA: ProviderConfig & {
    maxConcurrent: number;
    maxPerSecond: number;
  };
  providerB: {
    costPerCall: number;
    fillRates: FillRates;
    validDomains: string[];
    phoneDelayMs: DelayRange;
  };
  providerC: {
    emailDelayMs: DelayRange;
    phoneDelayMs: DelayRange;
    maxPerMinute: number;
    costPerCall: number;
    emailFillRates: FillRates;
    phoneFillRates: FillRates;
  };
  providerD: {
    delayMs: DelayRange;
    maxBatchSize: number;
    maxPerMinute: number;
    queueCapacity: number;
    costPerContact: number;
    fillRates: FillRates;
    overloadDelayMultiplier: number;
  };
}

const defaults: Config = {
  providerA: {
    delayMs: { min: 1000, max: 3000 },
    maxConcurrent: 5,
    maxPerSecond: 10,
    costPerCall: 0.2,
    fillRates: { email: 0.8, phone: 0.6, company: 0.8, title: 0.7 },
  },
  providerB: {
    costPerCall: 0.03,
    fillRates: { email: 0.75, phone: 0.65, company: 0.7, title: 0.65 },
    validDomains: [
      "google.com",
      "microsoft.com",
      "apple.com",
      "amazon.com",
      "meta.com",
      "netflix.com",
      "salesforce.com",
      "stripe.com",
      "shopify.com",
      "github.com",
      "openai.com",
      "anthropic.com",
    ],
    phoneDelayMs: { min: 5000, max: 15000 },
  },
  providerC: {
    emailDelayMs: { min: 15000, max: 45000 },
    phoneDelayMs: { min: 15000, max: 45000 },
    maxPerMinute: 50,
    costPerCall: 0.2,
    emailFillRates: { email: 0.85, phone: 0, company: 0.9, title: 0.8 },
    phoneFillRates: { email: 0, phone: 0.75, company: 0, title: 0 },
  },
  providerD: {
    delayMs: { min: 15000, max: 45000 },
    maxBatchSize: 100,
    maxPerMinute: 60,
    queueCapacity: 200,
    costPerContact: 0.2,
    fillRates: { email: 0.6, phone: 0.3, company: 0.7, title: 0.4 },
    overloadDelayMultiplier: 5,
  },
};

function deepClone<T>(obj: T): T {
  return JSON.parse(JSON.stringify(obj));
}

export let config: Config = deepClone(defaults);

export function configure(overrides: DeepPartial<Config>): void {
  config = deepMerge(deepClone(defaults), overrides) as Config;
}

export function resetConfig(): void {
  config = deepClone(defaults);
}

type DeepPartial<T> = {
  [P in keyof T]?: T[P] extends object ? DeepPartial<T[P]> : T[P];
};

function deepMerge(target: any, source: any): any {
  for (const key of Object.keys(source)) {
    if (
      source[key] &&
      typeof source[key] === "object" &&
      !Array.isArray(source[key])
    ) {
      target[key] = deepMerge(target[key] ?? {}, source[key]);
    } else {
      target[key] = source[key];
    }
  }
  return target;
}
