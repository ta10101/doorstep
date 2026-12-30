# Pilot, security, and DNA governance (Phase 5)

## Security review checklist

- **Capability tokens:** default zome calls are **unrestricted** in dev; for production, tighten `init` / cap grants per Holochain best practices.
- **Validation:** all writes go through integrity rules: lengths, who may write each record, matching link bases and targets, one attestation/report per agent, author-only updates and deletes. `tests/hostile_peer.test.ts` attacks them with a modified coordinator zome.
- **Known limit:** action timestamps are set by their author. A modified app could backdate an acceptance to take over an offer that is accepted but not yet marked fulfilled by the poster.
- **Entry size:** enforce max sizes in validation (`title`, `body`, `reason`, `note`).
- **Dependencies:** pin `hdk` / `hdi` to the same minor series as your Holochain `hc` binary; run `cargo audit` in CI when Rust is available.

## Packaging

- Build WASM: `npm run build:zomes` (requires Rust `wasm32-unknown-unknown` and pinned toolchain).
- Pack hApp: `npm run build:happ` (requires `hc`).
- Web bundle: `npm run build:webhapp` → Vite build in `ui/` + zip + `.webhapp`.

## Neighborhood pilot (4–8 weeks)

- Start with **10–30** participants, one steward contact.
- Collect qualitative feedback on **trust**, **UX friction**, and **connectivity**.
- Track MVP metrics from `MVP_SPEC.md`.

## DNA / coordinator changes

- **Integrity zome changes** → new DNA hash → new DHT partition. Plan migrations explicitly.
- **Coordinator-only changes** → same DNA hash (per Holochain split integrity/coordinator model). Document every coordinator release in `CHANGELOG.md`.
- **Shipping a new version:** follow [desktop/README.md](../desktop/README.md); report security issues per `SECURITY.md`.

