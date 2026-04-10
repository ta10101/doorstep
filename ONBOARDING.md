# Covenant onboarding (Phase 5)

## Identity

- Each neighbor runs a **Holochain conductor** with an **agent keypair**. Losing the device loses the identity unless keys are backed up (conductor-specific; follow Holochain docs for your distribution).
- **There is no “Covenant account” server.** Your agent pubkey is how others correlate your offers and attestations.

## Joining a pilot neighborhood

1. **Preferred:** get **`doorstep.webhapp`** (or your steward’s branded `.webhapp`) from the **pilot downloads page** or release assets, and open it in **Kangaroo** / the cohort’s desktop app — see **`desktop/README.md`**. Your **keys stay on the device**; the launcher wires Connect for you.
2. **Fallback (browser):** if your cohort uses the **hosted web UI** only, obtain the **`wss://`** app URL and **pilot ticket** (or pilot pack) from the steward, open the site, and use **Connect as me** — same mesh once the operator has installed the hApp on the node.
3. **Operators** still install **`doorstep.happ`** (or equivalent) **on the Edge conductor**; neighbors typically do not install `.happ` themselves when using `.webhapp` or the browser.
4. Confirm the **region** label matches your cohort after you connect.

## Safety

- Covenant does not verify real-world identity. Meet strangers in public places when possible.
- **Crisis mode** simplifies posting; it is not a substitute for emergency services (call local emergency numbers).

## Backup checklist

- Export or backup conductor **keystore** if your stack supports it.
- Keep a copy of **which network / DNA** the pilot uses so you can rejoin after reinstall.
