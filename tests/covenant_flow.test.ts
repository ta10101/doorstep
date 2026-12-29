import path from "path";
import { fileURLToPath } from "url";
import {
  getZomeCaller,
  pause,
  runScenario,
  Scenario,
  type NetworkConfig,
  type Player,
  type PlayerApp,
} from "@holochain-open-dev/tryorama";
import { expect, test } from "vitest";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const happPath = path.join(__dirname, "..", "workdir", "covenant.happ");

const ROLE = "covenant";
const ZOME = "covenant";

const happBundle: { type: "path"; value: string } = {
  type: "path",
  value: happPath,
};

/** One conductor = one local DHT; avoids flaky multi-conductor P2P (Tryorama + HC 0.6/0.7 on WSL). */
const tryoramaNetwork: NetworkConfig = {
  initiateIntervalMs: 200,
  minInitiateIntervalMs: 200,
  initiateJitterMs: 50,
  roundTimeoutMs: 3_000,
  transportTimeoutS: 120,
  targetArcFactor: 1,
};

/** Let the conductor schedule source chain + publish between dependent zome calls. */
const settleMs = 600;

async function playersOnSharedConductor(
  scenario: Scenario,
  count: number,
): Promise<Player[]> {
  const conductor = await scenario.addConductor(tryoramaNetwork, "shared");
  const admin = conductor.adminWs();
  const players: Player[] = [];
  for (let i = 0; i < count; i++) {
    players.push({
      conductor,
      agentPubKey: await admin.generateAgentPubKey(),
    });
  }
  return players;
}

function cellFor(player: PlayerApp) {
  const c = player.namedCells.get(ROLE);
  if (!c) throw new Error(`missing cell ${ROLE}`);
  return c;
}

test(
  "three agents: create, list sync, accept, fulfill, attestation; reject double accept",
  async () => {
    await runScenario(async (scenario) => {
      const players = await playersOnSharedConductor(scenario, 3);
      const [alice, bob, carol] = await scenario.installSameAppForPlayers(
        {
          appBundleSource: happBundle,
          options: { networkSeed: scenario.networkSeed },
        },
        players,
      );

      await scenario.shareAllAgents();

      const aliceCall = getZomeCaller(cellFor(alice), ZOME);
      const bobCall = getZomeCaller(cellFor(bob), ZOME);
      const carolCall = getZomeCaller(cellFor(carol), ZOME);

      const expires = Math.floor(Date.now() / 1000) + 86_400 * 7;

      const root = await aliceCall<ActionHashLike>("create_offer_or_need", {
        kind: 1,
        crisis_mode: false,
        region_code: "pilot-a",
        title: "Need water",
        body: "Cases for community fridge",
        expires_ts: expires,
      });

      await pause(settleMs);

      const listed = await bobCall<OfferSummaryLike[]>("list_open_offers", null);
      expect(listed.length).toBeGreaterThanOrEqual(1);
      const mine = listed.find((x) => u8eq(x.root_action_hash, root));
      expect(mine).toBeDefined();
      expect(mine!.author).toBeDefined();
      expect(u8eq(mine!.author!, alice.agentPubKey)).toBe(true);
      expect(mine!.attestation_count).toBe(0);

      await bobCall("accept_offer", root);
      await pause(settleMs);

      await expect(carolCall("accept_offer", root)).rejects.toThrow();

      await bobCall("mark_in_progress", root);
      await pause(settleMs);

      await bobCall("mark_fulfilled", {
        offer_root_hash: root,
        note: "Delivered",
      });
      await pause(settleMs);

      await aliceCall("create_attestation", {
        offer_root_hash: root,
        kind: 0,
        note: "Bob showed up",
      });
      await pause(settleMs);

      const n = await carolCall<number>("count_attestations_for_offer", root);
      expect(n).toBeGreaterThanOrEqual(1);

      const acc = await carolCall<AcceptanceSummaryLike | null>(
        "get_acceptance_summary",
        root,
      );
      expect(acc).toBeTruthy();
      expect(acc!.created_ts).toBeGreaterThan(0);

      const ful = await carolCall<FulfillmentSummaryLike | null>(
        "get_fulfillment_summary",
        root,
      );
      expect(ful?.note).toBe("Delivered");

      const attRows = await carolCall<AttestationSummaryLike[]>(
        "list_attestation_summaries",
        root,
      );
      expect(attRows.length).toBeGreaterThanOrEqual(1);

      const stats = await carolCall<CoordinatorStatsLike>(
        "get_coordinator_stats",
        null,
      );
      expect(stats.fulfilled).toBeGreaterThanOrEqual(1);
      expect(stats.attestation_entries_total).toBeGreaterThanOrEqual(1);

      const allSummaries = await carolCall<OfferSummaryLike[]>(
        "list_offer_summaries_all",
        null,
      );
      expect(allSummaries.some((x) => u8eq(x.root_action_hash, root))).toBe(
        true,
      );
    });
  },
);

test("thread replies: poster only before accept; poster and acceptor after", async () => {
  await runScenario(async (scenario) => {
    const players = await playersOnSharedConductor(scenario, 2);
    const [alice, bob] = await scenario.installSameAppForPlayers(
      {
        appBundleSource: happBundle,
        options: { networkSeed: scenario.networkSeed },
      },
      players,
    );
    await scenario.shareAllAgents();

    const aliceCall = getZomeCaller(cellFor(alice), ZOME);
    const bobCall = getZomeCaller(cellFor(bob), ZOME);

    const expires = Math.floor(Date.now() / 1000) + 86_400 * 7;
    const root = await aliceCall<Uint8Array>("create_offer_or_need", {
      kind: 1,
      crisis_mode: false,
      region_code: "thr-test",
      title: "Need help",
      body: "Details",
      expires_ts: expires,
    });
    await pause(settleMs);

    await expect(
      bobCall("create_thread_reply", {
        offer_root_hash: root,
        body: "Bob early",
      }),
    ).rejects.toThrow();

    await aliceCall("create_thread_reply", {
      offer_root_hash: root,
      body: "Alice update",
    });
    await pause(settleMs);

    let replies = await bobCall<ThreadReplyLike[]>("list_thread_replies", root);
    expect(replies.length).toBe(1);
    expect(replies[0].body).toContain("Alice");

    await bobCall("accept_offer", root);
    await pause(settleMs);

    await bobCall("create_thread_reply", {
      offer_root_hash: root,
      body: "Bob here",
    });
    await pause(settleMs);

    replies = await aliceCall<ThreadReplyLike[]>("list_thread_replies", root);
    expect(replies.length).toBe(2);
  });
});

test("nicknames: neighbors see the newest name, and only names people shared", async () => {
  await runScenario(async (scenario) => {
    const players = await playersOnSharedConductor(scenario, 2);
    const [alice, bob] = await scenario.installSameAppForPlayers(
      { appBundleSource: happBundle, options: { networkSeed: scenario.networkSeed } },
      players,
    );
    await scenario.shareAllAgents();
    const aliceCall = getZomeCaller(cellFor(alice), ZOME);
    const bobCall = getZomeCaller(cellFor(bob), ZOME);
    const names = () =>
      bobCall<(string | null)[]>("get_nicknames", [alice.agentPubKey, bob.agentPubKey]);

    expect(await names()).toEqual([null, null]);
    await aliceCall("set_nickname", "  Åse   from no. 7 ");
    await pause(settleMs);
    expect(await names()).toEqual(["Åse from no. 7", null]);

    await aliceCall("set_nickname", "Åse");
    await aliceCall("set_nickname", "Åse");
    await pause(settleMs);
    expect(await names()).toEqual(["Åse", null]);
    await expect(aliceCall("set_nickname", "   ")).rejects.toThrow(/nickname/);
  });
});

test("invalid transition: cancel after commit fails", async () => {
  await runScenario(async (scenario) => {
    const players = await playersOnSharedConductor(scenario, 2);
    const [alice, bob] = await scenario.installSameAppForPlayers(
      {
        appBundleSource: happBundle,
        options: { networkSeed: scenario.networkSeed },
      },
      players,
    );
    await scenario.shareAllAgents();

    const aliceCall = getZomeCaller(cellFor(alice), ZOME);
    const bobCall = getZomeCaller(cellFor(bob), ZOME);

    const expires = Math.floor(Date.now() / 1000) + 86_400;
    const root = await aliceCall<Uint8Array>("create_offer_or_need", {
      kind: 0,
      crisis_mode: false,
      region_code: "pilot-b",
      title: "Offer ride",
      body: "",
      expires_ts: expires,
    });

    await pause(settleMs);
    await bobCall("accept_offer", root);
    await pause(settleMs);

    await expect(aliceCall("cancel_offer", root)).rejects.toThrow();
  });
});

test("integrity rules reject invalid entries", async () => {
  await runScenario(async (scenario) => {
    const players = await playersOnSharedConductor(scenario, 1);
    const [alice] = await scenario.installSameAppForPlayers(
      {
        appBundleSource: happBundle,
        options: { networkSeed: scenario.networkSeed },
      },
      players,
    );
    const aliceCall = getZomeCaller(cellFor(alice), ZOME);

    const valid = {
      kind: 0,
      crisis_mode: false,
      region_code: "rules",
      title: "Offer ride",
      body: "",
      expires_ts: Math.floor(Date.now() / 1000) + 86_400,
    };
    await aliceCall("create_offer_or_need", valid);

    // These limits live only in the integrity zome, so the messages prove `validate` ran.
    await expect(
      aliceCall("create_offer_or_need", { ...valid, title: "x".repeat(121) }),
    ).rejects.toThrow(/title length out of bounds/);
    await expect(
      aliceCall("create_offer_or_need", {
        ...valid,
        location_lat: 91,
        location_lng: 0,
      }),
    ).rejects.toThrow(/location coordinates out of bounds/);
  });
});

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

interface AcceptanceSummaryLike {
  created_ts: number;
  acceptor: Uint8Array;
}

interface FulfillmentSummaryLike {
  note: string;
  created_ts: number;
  author: Uint8Array;
}

interface AttestationSummaryLike {
  kind: number;
  note: string;
  created_ts: number;
  author: Uint8Array;
}

interface ThreadReplyLike {
  body: string;
  created_ts: number;
  author: Uint8Array;
}

interface CoordinatorStatsLike {
  open_total: number;
  open_offers: number;
  open_needs: number;
  open_crisis: number;
  accepted_in_flight: number;
  fulfilled: number;
  cancelled: number;
  attestation_entries_total: number;
  attestation_weeks_12?: number[];
  attestor_leaderboard?: { author: Uint8Array; count: number }[];
  avg_accept_hours?: number | null;
  hours_since_last_post?: number | null;
  hours_oldest_open_need?: number | null;
}
