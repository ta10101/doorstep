# Crisis mode and offline behavior (Phase 4)

## Crisis mode (product)

- **Normal vs crisis** is a **UI flag** stored on each `OfferOrNeed` as `crisis_mode: bool`.
- Crisis posting uses the same zome API; the UI SHOULD:
  - Show a **high-visibility banner** (“Crisis mode — verify safety and local emergency numbers”).
  - Reduce optional fields (e.g. hide long description expansion by default).
  - Prefer short titles and coarse region codes.

## Offline and stale data (UI)

- The web UI caches the last successful `list_open_offers` payload in **`localStorage`** under `covenant_board_cache_v1`.
- Fields: `fetchedAt` (ISO timestamp), `crisisModeFilter`, `offers` (serialized summaries).
- When displaying cached data, show a **Stale** badge if `Date.now() - fetchedAt` exceeds a threshold (default **5 minutes** in the shipped UI).
- **Queued creates** when offline are a non-goal for this MVP; the UI disables submit when `AppWebsocket` is disconnected.

## Pilot drill (suggested)

1. **Tabletop:** walk through ice-storm scenario — who posts needs, who accepts, how stewards handle a spam report.
2. **Live drill (15 min):** two devices on LAN, third player joins; create offer → accept → fulfill → attestation; disconnect one player and confirm stale badge appears if applicable.
