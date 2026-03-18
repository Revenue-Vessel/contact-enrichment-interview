# Contact Enrichment Mock Providers

Mock server simulating 4 data enrichment providers for interview testing.

## Setup

```bash
npm install
npm start     # starts on port 3000
npm test      # runs test suite
```

## Providers

### Provider A — Sync enrichment ($0.20/call)
- 1–3 second response time
- Max 5 concurrent requests, 10 requests/second (429 if exceeded)

```bash
curl -X POST http://localhost:3000/providers/a/enrich \
  -H "Content-Type: application/json" \
  -d '{"id":"c01","firstName":"Alice","lastName":"Johnson"}'
```

### Provider B — Sync enrichment + async phone ($0.03/call)
- Sync endpoint requires a valid `domain` field
- Phone endpoint returns immediately, delivers result via webhook

```bash
# Sync (requires domain)
curl -X POST http://localhost:3000/providers/b/enrich \
  -H "Content-Type: application/json" \
  -d '{"id":"c01","firstName":"Alice","lastName":"Johnson","domain":"google.com"}'

# Async phone lookup
curl -X POST http://localhost:3000/providers/b/phone \
  -H "Content-Type: application/json" \
  -d '{"id":"c01","firstName":"Alice","lastName":"Johnson","webhookUrl":"http://localhost:4000/webhook"}'
```

### Provider C — Async email + phone webhooks ($0.20/call)
- Two separate endpoints: `/providers/c/email` and `/providers/c/phone`
- Each returns different enrichment fields (email endpoint: email, company, title; phone endpoint: phone)
- Both return immediately, deliver via webhook in 15–45 seconds
- Shared rate limit: max 50 requests/minute across both endpoints (429 if exceeded)
- Tracks re-charges (submitting the same contact ID again, even across endpoints)

```bash
# Email enrichment
curl -X POST http://localhost:3000/providers/c/email \
  -H "Content-Type: application/json" \
  -d '{"id":"c01","firstName":"Alice","lastName":"Johnson","webhookUrl":"http://localhost:4000/webhook"}'

# Phone enrichment
curl -X POST http://localhost:3000/providers/c/phone \
  -H "Content-Type: application/json" \
  -d '{"id":"c01","firstName":"Alice","lastName":"Johnson","webhookUrl":"http://localhost:4000/webhook"}'
```

### Provider D — Async batch webhook ($0.20/contact)
- Accepts arrays of up to 100 contacts
- Returns immediately, delivers via webhook in 15–45 seconds
- Max 60 requests/minute (429 if exceeded)
- 200-contact queue — response times increase when overloaded

```bash
curl -X POST http://localhost:3000/providers/d/enrich \
  -H "Content-Type: application/json" \
  -d '{"contacts":[{"id":"c01","firstName":"Alice"},{"id":"c02","firstName":"Bob"}],"webhookUrl":"http://localhost:4000/webhook"}'
```

## Stats & Reset

```bash
# View stats
curl http://localhost:3000/stats

# Reset all state
curl -X POST http://localhost:3000/reset
```

## Seed Data

`seed.json` contains 20 test contacts:
- 8 with valid/resolvable domains (work with Provider B)
- 4 with invalid domains (will be rejected by Provider B)
- 4 duplicates of the first 4 (for testing Provider C re-charge detection)
- 4 with missing fields (partial data)

## Valid Domains

Provider B accepts: `google.com`, `microsoft.com`, `apple.com`, `amazon.com`, `meta.com`, `netflix.com`, `salesforce.com`, `stripe.com`, `shopify.com`, `github.com`, `openai.com`, `anthropic.com`

## Billing Behavior

**Providers A, B, D do not re-charge.** If you submit the same contact ID twice, only the first call is billed. Subsequent calls return data but at no additional cost.

**Provider C always re-charges.** Every call for the same contact ID incurs a new charge. The re-charge count is tracked in `/stats`.

## Cost Summary

| Provider | Cost | Re-charge? | Notes |
|----------|------|-----------|-------|
| A | $0.20/call | No | Sync, rate limited |
| B | $0.03/call | No | Sync + async phone, cheapest option |
| C | $0.20/call | Yes | Async email + phone (separate endpoints) |
| D | $0.20/contact | No | Async batch, rate limited |
