export interface Contact {
  id: string;
  firstName?: string;
  lastName?: string;
  email?: string;
  phone?: string;
  company?: string;
  title?: string;
  domain?: string;
}

export interface FillRates {
  email: number;
  phone: number;
  company: number;
  title: number;
}

export interface EnrichmentResult {
  contact: Contact;
  enriched: Partial<Contact>;
  provider: "a" | "b" | "c" | "d";
}

export interface AsyncAcceptedResponse {
  requestId: string;
  status: "accepted";
}

export interface WebhookPayload {
  requestId: string;
  result: EnrichmentResult;
}

export interface BatchWebhookPayload {
  requestId: string;
  results: EnrichmentResult[];
}

export interface ProviderStats {
  calls: number;
  cost: number;
}

export interface Stats {
  providers: {
    a: ProviderStats;
    b: ProviderStats;
    c: ProviderStats;
    d: ProviderStats;
  };
  totalCost: number;
  providerC: { rechargeCount: number };
}

export interface DelayRange {
  min: number;
  max: number;
}
