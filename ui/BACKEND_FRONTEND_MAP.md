# Covenant UI ↔ zome contract

This file tracks what the **Doorstep-style** `ui/` shell expects versus what the **coordinator zome** (`dnas/covenant/zomes/coordinator/covenant`) exposes.

## Wired in `src/main.ts`

| UI area | Zome fn | Notes |
|--------|---------|--------|
| Connect | `AppWebsocket` + token | Launcher injects token; dev uses `VITE_*` or `npm run dev:env`. UI labels: **YOUR ID CODE** / **APP CODE** (`#agentKey` / `#dnaHash`). |
| Board list | `list_open_offers` | Region filter ↔ board “Same area name” field. `OfferSummary.attestation_count` on cards. |
| Compose | `create_offer_or_need` | Kind, crisis, region, title, body, contact, tags, 7-day expiry. |
| Card actions | `accept_offer`, `cancel_offer` | Accept for others’ open posts; **Cancel post** when `OfferSummary.author` matches your agent key. |
| Thread header | `get_offer_latest` | Loads current `OfferOrNeed` + `author` by root hash. |
| Thread timeline | `get_acceptance_summary`, `get_fulfillment_summary`, `list_attestation_summaries`, `list_thread_replies` | `#threadEvents` shows chain events + thread replies. |
| Thread composer | `create_thread_reply` | Poster only while open; poster + acceptor after acceptance. |
| Thread actions | `accept_offer`, `cancel_offer`, `mark_in_progress`, `mark_fulfilled`, `create_report` | Report uses `window.prompt` for reason. |
| Attest | `create_attestation` | Valence maps to attestation `kind` 0 / 1. |
| Coordinator | `get_coordinator_stats` | Six summary cards. |
| Coordinator lists + charts | `list_offer_summaries_all` + `get_coordinator_stats` (parallel) | Velocity, NWR, OT, **12-week attestation heatmap**, **top attestors**, **mesh health** cards from stats + summaries. |
| Neighborhoods | `create_neighborhood`, `list_neighborhoods`, `join_neighborhood_by_code` | Neighborhoods are now first-class boards with organizer ownership and join codes. |
| Categories | `list_category_presets`, `create_category_preset`, `update_category_preset` | Each neighborhood starts with 10 defaults and organizers can add/hide more. |
| Scoped board list | `list_open_offers_scoped`, `list_offer_summaries_all_scoped` | Filters posts by optional `neighborhood_root_hash` and/or region. |
| Reputation | `create_attestation`, `list_attestation_summaries`, `OfferSummary.average_stars/helpful_count/showed_up_count` | Thank-you notes now support stars, helpful, and showed-up signals. |

## Backend gaps (UI shows mock or toast)

| UI (doorstep template) | Status |
|------------------------|--------|
| “Gossiped to N peers” system lines | **Not exposed**; placeholder text only. |

## Frontend gaps

| Zome capability | UI |
|-----------------|-----|
| `count_attestations_for_offer` | Redundant vs `OfferSummary.attestation_count` on summaries. |

**Coordinator “nudge”** in the offline dashboard sample row is not a separate zome: live flows use **thread replies** (`create_thread_reply`) after opening the thread from the board or coordinator list.

When you add a zome fn, add a row here and hook it in `main.ts` (or split modules as the UI grows).
