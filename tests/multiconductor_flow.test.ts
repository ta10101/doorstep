/**
 * Optional multi-conductor + dhtSync (real P2P shape). Often flaky without a working
 * kitsune2-bootstrap-srv and good network; default CI does not run this file.
 *
 *   COVENANT_TRYORAMA_MULTICONDUCTOR=1 npm run test:multiconductor
 *
 * Prefer `COVENANT_SKIP_TRYORAMA_BOOTSTRAP=1 npm install` and a local bootstrap binary on PATH.
 */
import path from "path";
import { fileURLToPath } from "url";
import {
  dhtSync,
  getZomeCaller,
  runScenario,
  type NetworkConfig,
  type PlayerApp,
} from "@holochain-open-dev/tryorama";
import { expect, test } from "vitest";

const runMulti = process.env.COVENANT_TRYORAMA_MULTICONDUCTOR === "1";
const mc = runMulti ? test : test.skip;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const happPath = path.join(__dirname, "..", "workdir", "covenant.happ");

const ROLE = "covenant";
const ZOME = "covenant";

const happBundle: { type: "path"; value: string } = {
  type: "path",
  value: happPath,
};

const tryoramaNetwork: NetworkConfig = {
  initiateIntervalMs: 200,
  minInitiateIntervalMs: 200,
  initiateJitterMs: 50,
  roundTimeoutMs: 3_000,
  transportTimeoutS: 120,
  targetArcFactor: 1,
};

const syncOpts = [250, 180_000] as const;

function cellFor(player: PlayerApp) {
  const c = player.namedCells.get(ROLE);
  if (!c) throw new Error(`missing cell ${ROLE}`);
  return c;
}

mc(
  "multi-conductor: three agents flow (dhtSync)",
  async () => {
    await runScenario(async (scenario) => {
      const [alice, bob, carol] = await scenario.addPlayersWithApps([
        { appBundleSource: happBundle, options: { networkConfig: tryoramaNetwork } },
        { appBundleSource: happBundle, options: { networkConfig: tryoramaNetwork } },
        { appBundleSource: happBundle, options: { networkConfig: tryoramaNetwork } },
      ]);

      await scenario.shareAllAgents();

      const aliceCall = getZomeCaller(cellFor(alice), ZOME);
      const bobCall = getZomeCaller(cellFor(bob), ZOME);
      const carolCall = getZomeCaller(cellFor(carol), ZOME);

      const dnaHash = cellFor(alice).cell_id[0];

      const expires = Math.floor(Date.now() / 1000) + 86_400 * 7;

      const root = await aliceCall<ActionHashLike>("create_offer_or_need", {
        kind: 1,
        crisis_mode: false,
        region_code: "pilot-a",
        title: "Need water",
        body: "Cases for community fridge",
        expires_ts: expires,
      });

      await dhtSync([alice, bob, carol], dnaHash, ...syncOpts);

      const listed = await bobCall<OfferSummaryLike[]>("list_open_offers", null);
      expect(listed.length).toBeGreaterThanOrEqual(1);
      const mine = listed.find((x) => u8eq(x.root_action_hash, root));
      expect(mine).toBeDefined();

      await bobCall("accept_offer", root);
      await dhtSync([alice, bob, carol], dnaHash, ...syncOpts);

      await expect(carolCall("accept_offer", root)).rejects.toThrow();

      await bobCall("mark_in_progress", root);
      await dhtSync([alice, bob, carol], dnaHash, ...syncOpts);

      await bobCall("mark_fulfilled", {
        offer_root_hash: root,
        note: "Delivered",
      });
      await dhtSync([alice, bob, carol], dnaHash, ...syncOpts);

      await aliceCall("create_attestation", {
        offer_root_hash: root,
        kind: 0,
        note: "Bob showed up",
      });
      await dhtSync([alice, bob, carol], dnaHash, ...syncOpts);

      const n = await carolCall<number>("count_attestations_for_offer", root);
      expect(n).toBeGreaterThanOrEqual(1);
    });
  },
  900_000,
);

mc(
  "multi-conductor: cancel after commit fails",
  async () => {
    await runScenario(async (scenario) => {
      const [alice, bob] = await scenario.addPlayersWithApps([
        { appBundleSource: happBundle, options: { networkConfig: tryoramaNetwork } },
        { appBundleSource: happBundle, options: { networkConfig: tryoramaNetwork } },
      ]);
      await scenario.shareAllAgents();

      const aliceCall = getZomeCaller(cellFor(alice), ZOME);
      const bobCall = getZomeCaller(cellFor(bob), ZOME);
      const dnaHash = cellFor(alice).cell_id[0];

      const expires = Math.floor(Date.now() / 1000) + 86_400;
      const root = await aliceCall<Uint8Array>("create_offer_or_need", {
        kind: 0,
        crisis_mode: false,
        region_code: "pilot-b",
        title: "Offer ride",
        body: "",
        expires_ts: expires,
      });

      await dhtSync([alice, bob], dnaHash, ...syncOpts);
      await bobCall("accept_offer", root);
      await dhtSync([alice, bob], dnaHash, ...syncOpts);

      await expect(aliceCall("cancel_offer", root)).rejects.toThrow();
    });
  },
  900_000,
);

type ActionHashLike = Uint8Array;

function u8eq(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

interface OfferSummaryLike {
  root_action_hash: Uint8Array;
  author: Uint8Array;
  attestation_count: number;
  offer: {
    kind: number;
    status: number;
    title: string;
    region_code: string;
  };
}
