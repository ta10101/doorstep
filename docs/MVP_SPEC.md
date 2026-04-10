# Covenant MVP specification (Phase 0)

## Purpose

Covenant is a neighborhood-scoped mutual aid hApp: **offers and needs**, **acceptance**, **fulfillment**, lightweight **attestations**, and **reports**. One DNA / cell per pilot cohort (not global discovery).

## Geography and membership

- **Pilot boundary:** single `happ` install per neighborhood; participants share the same DNA hash and network seed (distributed out of band by stewards).
- **MVP membership:** open install for dev; production pilots SHOULD use membrane proof / invite (configure via conductor when installing the app).
- **Region:** every post carries `region_code` (coarse string, e.g. geohash prefix or neighborhood label). **Exact street addresses MUST NOT** be required in entries; share privately off-app if needed.

## DHT visibility

| Data | Visibility |
|------|------------|
| `OfferOrNeed` | Public within cell |
| `Acceptance`, `FulfillmentNote` | Public within cell |
| `Attestation` | Public within cell |
| `Report` | Public within cell |
| Path anchor `offers` | Public within cell |

## Entry types (summary)

- **OfferOrNeed** — `kind` (offer/need), `crisis_mode`, `region_code`, `title`, `body`, `expires_ts`, `status`, `created_ts`.
- **Acceptance** — links to offer create hash; single acceptor per offer (enforced by validation on link type `OfferToAcceptance`).
- **FulfillmentNote** — optional text after resolution; linked via `OfferToFulfillment`.
- **Attestation** — post-fulfillment signal (`showed_up` / `accurate`); **one per agent per offer** via link tag = agent pubkey prefix.
- **Report** — reason text; **one per agent per offer** via tagged link `OfferToReport`.

## Status machine (`OfferOrNeed.status`)

| Value | Name | Notes |
|-------|------|--------|
| 0 | Open | Initial create |
| 1 | Committed | Someone accepted |
| 2 | InProgress | Acceptor marked progress |
| 3 | Fulfilled | Terminal |
| 4 | Cancelled | Terminal (author) |

**Allowed transitions**

- Open → Committed (on `accept_offer`)
- Committed → InProgress (acceptor)
- InProgress → Fulfilled (author or acceptor)
- Committed → Fulfilled (author or acceptor)
- Open → Cancelled (author only)

## Abuse scenarios (MVP focus)

1. **Spam / flood** — Mitigations: field length caps; link-based listing only through anchor path; optional future rate limits on creates (documented for Phase 3+). Pilot ops: steward removes bad actors from **network** by rotating invite / cell.
2. **Fake fulfillment** — Mitigations: fulfillment changes status only through validated transitions; **attestations** are separate, optional social signals (not a score); reports for stewards.

## Success metrics (pilot)

- Median time from **need posted** to **committed**.
- Share of posts reaching **Fulfilled** or **Cancelled** (closed loop).
- Validator rejection rate (instrument via conductor logs).

## Non-goals (MVP)

- End-to-end encrypted chat, escrow/payments, global directory, Sybil-proof identity.
