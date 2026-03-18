import type { Contact, FillRates } from "../types.js";

// Mulberry32 seeded PRNG
export function createRng(seed?: number): () => number {
  if (seed === undefined) return Math.random;
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function enrichContact(
  contact: Contact,
  fillRates: FillRates,
  rng: () => number = Math.random
): Partial<Contact> {
  const enriched: Partial<Contact> = {};

  if (!contact.email && rng() < fillRates.email) {
    enriched.email = generateFakeEmail(contact);
  }
  if (!contact.phone && rng() < fillRates.phone) {
    enriched.phone = generateFakePhone(rng);
  }
  if (!contact.company && rng() < fillRates.company) {
    enriched.company = generateFakeCompany(rng);
  }
  if (!contact.title && rng() < fillRates.title) {
    enriched.title = generateFakeTitle(rng);
  }

  return enriched;
}

export function randomDelay(min: number, max: number, rng: () => number = Math.random): number {
  return Math.floor(rng() * (max - min + 1) + min);
}

function generateFakeEmail(contact: Contact): string {
  const first = (contact.firstName ?? "user").toLowerCase();
  const last = (contact.lastName ?? "unknown").toLowerCase();
  return `${first}.${last}@enriched.com`;
}

function generateFakePhone(rng: () => number): string {
  const digits = Array.from({ length: 10 }, () => Math.floor(rng() * 10)).join("");
  return `+1${digits}`;
}

const companies = [
  "Acme Corp",
  "Globex Inc",
  "Initech",
  "Umbrella Corp",
  "Stark Industries",
  "Wayne Enterprises",
  "Cyberdyne Systems",
  "Soylent Corp",
];

function generateFakeCompany(rng: () => number): string {
  return companies[Math.floor(rng() * companies.length)];
}

const titles = [
  "Software Engineer",
  "Product Manager",
  "VP of Engineering",
  "Director of Sales",
  "CTO",
  "Data Scientist",
  "Marketing Lead",
  "CEO",
];

function generateFakeTitle(rng: () => number): string {
  return titles[Math.floor(rng() * titles.length)];
}
