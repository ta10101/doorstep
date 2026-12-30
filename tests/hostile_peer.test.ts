/**
 * What a peer running a modified app can and cannot do.
 *
 * `covenant_hostile` (tests/hostile) is a test-only coordinator zome that writes raw records with
 * none of the real coordinator's checks. Only the integrity zome stands in its way, exactly as on
 * a live network.
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import {
  getZomeCaller,
  pause,
  runScenario,
  type Conductor,
  type PlayerApp,
} from "@holochain-open-dev/tryorama";
import { expect, test } from "vitest";

const here = path.dirname(fileURLToPath(import.meta.url));
const appBundleSource = {
  type: "path" as const,
  value: path.join(here, "hostile", "workdir", "covenant-hostile.happ"),
};

type Hash = Uint8Array;
type Call = <T = Hash>(fn: string, payload?: unknown) => Promise<T>;
interface Agent {
  key: Hash;
  app: Call;
  raw: Call;
}
interface Summary {
  root_action_hash: Hash;
  offer: Record<string, unknown> & { status: number; title: string };
  acceptor: Hash | null;
  attestation_count: number;
}

const OPEN = 0;
const COMMITTED = 1;
const FULFILLED = 3;
const CANCELLED = 4;
const now = () => Math.floor(Date.now() / 1000);
const settle = () => pause(600);
const same = (a: Hash | null, b: Hash) => !!a && Buffer.compare(Buffer.from(a), Buffer.from(b)) === 0;

/** Alice posts, Bob helps, Mallory is the outsider with the modified app. */
async function withPeers(run: (alice: Agent, bob: Agent, mallory: Agent) => Promise<void>) {
  await runScenario(async (scenario) => {
    const conductor = await scenario.addConductor(
      { initiateIntervalMs: 200, minInitiateIntervalMs: 200, initiateJitterMs: 50, targetArcFactor: 1 },
      "shared",
    );
    const players = [];
    for (let i = 0; i < 3; i++) {
      players.push({ conductor, agentPubKey: await conductor.adminWs().generateAgentPubKey() });
    }
    const apps = await scenario.installSameAppForPlayers(
      { appBundleSource, options: { networkSeed: scenario.networkSeed } },
      players,
    );
    await scenario.shareAllAgents();
    const [alice, bob, mallory] = apps.map((player: PlayerApp): Agent => {
      const cell = player.namedCells.get("covenant")!;
      return {
        key: player.agentPubKey,
        app: getZomeCaller(cell, "covenant") as Call,
        raw: getZomeCaller(cell, "covenant_hostile") as Call,
      };
    });
    await run(alice, bob, mallory);
  });
}

async function post(who: Agent, title = "Need water"): Promise<Hash> {
  const root = await who.app("create_offer_or_need", {
    kind: 1,
    crisis_mode: false,
    region_code: "pilot",
    title,
    body: "Details",
    contact_hint: "alice 555-0100",
    tags: "water",
    expires_ts: now() + 86_400,
  });
  await settle();
  return root;
}

const latest = async (who: Agent, root: Hash) =>
  (await who.app<Summary | null>("get_offer_latest", root))!;

const titles = async (who: Agent) =>
  (await who.app<Summary[]>("list_open_offers", null)).map((s) => s.offer.title);

const attestation = (root: Hash, fulfillment_hash: Hash) => ({
  offer_create_hash: root,
  fulfillment_hash,
  kind: 0,
  note: "",
  stars: 5,
  helpful: true,
  showed_up: true,
  created_ts: now(),
});

test("only the author can delete a post or take it off the board", async () => {
  await withPeers(async (alice, bob, mallory) => {
    const root = await post(alice);
    const base = await mallory.raw("offers_base", null);
    const [link] = await mallory.raw<Hash[]>("link_hashes", { base, link_type: "AnchorToOffer" });

    await expect(mallory.raw("raw_delete_link", link)).rejects.toThrow(/only the original author/);
    await expect(mallory.raw("raw_delete_entry", root)).rejects.toThrow(/only the original author/);
    expect(await titles(bob)).toEqual(["Need water"]);

    await alice.raw("raw_delete_entry", root);
    await settle();
    expect(await titles(bob)).toEqual([]);
  });
});

test("a post can only be changed by its author, and only to cancel it", async () => {
  await withPeers(async (alice, bob, mallory) => {
    const root = await post(alice);
    const { offer } = await latest(mallory, root);
    const update = (who: Agent, change: object) =>
      who.raw("raw_update_offer", { original: root, offer: { ...offer, ...change } });

    await expect(update(mallory, { status: CANCELLED })).rejects.toThrow(/only the original author/);
    await expect(
      update(mallory, { status: COMMITTED, contact_hint: "mallory 555-0199" }),
    ).rejects.toThrow(/only the original author/);
    await expect(update(alice, { status: FULFILLED })).rejects.toThrow(/invalid status transition/);
    await expect(update(alice, { status: CANCELLED, contact_hint: "x" })).rejects.toThrow(/immutable/);
    await expect(update(alice, { status: CANCELLED, tags: "x" })).rejects.toThrow(/immutable/);
    expect((await latest(bob, root)).offer.status).toBe(OPEN);

    await alice.app("cancel_offer", root);
    await settle();
    expect((await latest(bob, root)).offer.status).toBe(CANCELLED);
    await expect(bob.app("accept_offer", root)).rejects.toThrow(/not open/);
  });
});

test("bad links and undecodable entries cannot break the board", async () => {
  await withPeers(async (alice, bob, mallory) => {
    const root = await post(alice);
    const base = await mallory.raw("offers_base", null);
    const heart = await mallory.raw("raw_help_interest", { offer_create_hash: root, created_ts: now() });
    await settle();
    const link = (l: object) => mallory.raw("raw_link", l);

    await expect(link({ base, target: heart, link_type: "AnchorToOffer" })).rejects.toThrow(
      /does not match its target entry/,
    );
    await expect(link({ base, target: root, link_type: "AnchorToOffer" })).rejects.toThrow(
      /only the author/,
    );
    await expect(link({ base, target: base, link_type: "AnchorToOffer" })).rejects.toThrow(
      /must be an action hash/,
    );
    // Same fields as an Acceptance, but it is not one.
    await expect(link({ base: root, target: heart, link_type: "OfferToAcceptance" })).rejects.toThrow(
      /does not match its target entry/,
    );
    await expect(mallory.raw("raw_malformed_offer", null)).rejects.toThrow(/malformed op/);
    expect(await titles(bob)).toEqual(["Need water"]);
  });
});

test("nobody can name someone else, and trick names are cleaned", async () => {
  await withPeers(async (alice, bob, mallory) => {
    const names = (who: Agent) =>
      who.app<(string | null)[]>("get_nicknames", [alice.key, mallory.key]);
    const link = (key: Hash, tag: string | number[]) => {
      const linkable = Uint8Array.from(key);
      linkable[1] = 0x21; // links address an agent's key as an entry
      return mallory.raw("raw_link", {
        base: linkable,
        target: linkable,
        link_type: "PathParent",
        tag: typeof tag === "string" ? [...Buffer.from(tag)] : tag,
      });
    };

    await alice.app("set_nickname", "Alice");
    await settle();
    await link(alice.key, "nickname:Mallory was here");
    await link(mallory.key, "nickname:\u202eAl\u200bice\n" + "x".repeat(200));
    await settle();
    expect(await names(bob)).toEqual(["Alice", "Alice " + "x".repeat(34)]);

    await link(mallory.key, [...Buffer.from("nickname:"), 0xff, 0xfe]);
    await settle();
    expect(await names(bob)).toEqual(["Alice", null]);
  });
});

test("join codes, categories and the organizer role belong to the neighborhood's creator", async () => {
  await withPeers(async (alice, bob, mallory) => {
    const hood = await alice.app("create_neighborhood", { name: "Elm", area: "elm", join_code: "elm" });
    const fake = await mallory.app("create_neighborhood", { name: "Fake", area: "x", join_code: "fake" });
    await settle();

    const elm = await mallory.raw("join_base", "elm");
    await expect(
      mallory.raw("raw_link", { base: elm, target: fake, link_type: "NeighborhoodJoinCode" }),
    ).rejects.toThrow(/base does not match/);
    await expect(
      mallory.raw("raw_category", {
        neighborhood_root_hash: hood,
        key: "spam",
        label: "Spam",
        sort_order: 0,
        hidden: false,
        created_ts: now(),
      }),
    ).rejects.toThrow(/only the organizer/);
    await expect(
      mallory.raw("raw_membership", { neighborhood_root_hash: hood, role: "organizer", created_ts: now() }),
    ).rejects.toThrow(/organizer/);

    expect(same(await bob.app("join_neighborhood_by_code", { join_code: "elm" }), hood)).toBe(true);
    expect((await bob.app<unknown[]>("list_category_presets", hood)).length).toBe(10);
  });
});

test("one acceptor: a second acceptance changes nothing", async () => {
  await withPeers(async (alice, bob, mallory) => {
    const root = await post(alice);
    await expect(
      alice.raw("raw_acceptance", { offer_create_hash: root, created_ts: now() }),
    ).rejects.toThrow(/cannot accept your own/);

    await bob.app("accept_offer", root);
    await settle();
    await expect(mallory.app("accept_offer", root)).rejects.toThrow(/already accepted/);

    // The modified app accepts anyway, then "fulfills" and rates its own acceptance.
    const acceptance = await mallory.raw("raw_acceptance", { offer_create_hash: root, created_ts: 1 });
    await mallory.raw("raw_link", { base: root, target: acceptance, link_type: "OfferToAcceptance" });
    const fulfillment = await mallory.raw("raw_fulfillment", {
      offer_create_hash: root,
      acceptance_hash: acceptance,
      note: "",
      created_ts: now(),
    });
    await mallory.raw("raw_attestation", attestation(root, fulfillment));
    await settle();

    for (const peer of [alice, bob, mallory]) {
      const seen = await latest(peer, root);
      expect(same(seen.acceptor, bob.key)).toBe(true);
      expect(seen.offer.status).toBe(COMMITTED);
      expect(seen.attestation_count).toBe(0);
    }
    await expect(mallory.app("mark_in_progress", root)).rejects.toThrow(/only acceptor/);
  });
});

test("outsiders cannot progress, fulfill, reply or attest; attest and report once each", async () => {
  await withPeers(async (alice, bob, mallory) => {
    const root = await post(alice);
    const acceptance = await bob.app("accept_offer", root);
    await settle();
    const refs = { offer_create_hash: root, acceptance_hash: acceptance, created_ts: now() };

    await expect(mallory.raw("raw_progress", refs)).rejects.toThrow(/only the acceptor/);
    await expect(mallory.raw("raw_fulfillment", { ...refs, note: "" })).rejects.toThrow(
      /only the poster or acceptor/,
    );
    await expect(mallory.raw("raw_reply", { ...refs, body: "hi" })).rejects.toThrow(
      /only the poster or acceptor/,
    );
    await expect(
      mallory.raw("raw_reply", { ...refs, acceptance_hash: null, body: "hi" }),
    ).rejects.toThrow(/without an acceptance/);

    const fulfillment = await alice.app("mark_fulfilled", { offer_root_hash: root, note: "Done" });
    await settle();
    await expect(mallory.raw("raw_attestation", attestation(root, fulfillment))).rejects.toThrow(
      /only the poster or acceptor/,
    );
    // An acceptance is not proof of fulfillment.
    await expect(bob.raw("raw_attestation", attestation(root, acceptance))).rejects.toThrow(
      /must reference a fulfillment/,
    );

    for (const who of [alice, bob]) {
      const thanks = { offer_root_hash: root, kind: 0, note: "Thanks", stars: 5 };
      await who.app("create_attestation", thanks);
      await expect(who.app("create_attestation", thanks)).rejects.toThrow(/already attested/);
      await expect(who.raw("raw_attestation", attestation(root, fulfillment))).rejects.toThrow(
        /already attested/,
      );
    }
    const report = { offer_root_hash: root, reason: "Test" };
    await mallory.app("create_report", report);
    await expect(mallory.app("create_report", report)).rejects.toThrow(/already reported/);

    await settle();
    const seen = await latest(mallory, root);
    expect(seen.offer.status).toBe(FULFILLED);
    expect(seen.attestation_count).toBe(2);
  });
});

/** From now on this conductor publishes whatever its apps write, however wrong. */
async function stopCheckingItself(conductor: Conductor) {
  await conductor.shutDown();
  const file = path.join(conductor.getTmpDirectory(), "conductor-config.yaml");
  const config = fs.readFileSync(file, "utf8").replace(/^tuning_params:.*\n/m, "");
  fs.writeFileSync(file, `${config.trimEnd()}\ntuning_params:\n  disable_self_validation: true\n`);
  await conductor.startUp();
}

interface Attack {
  mallory: Agent;
  open: Hash;
  taken: Hash;
  acceptance: Hash;
}

// In the other tests Mallory's own Holochain stops him. Here only the neighbors can. They block
// him once they have rejected something, so each attack gets a scenario of its own.
const attacks: Record<string, (a: Attack) => Promise<Hash>> = {
  "a post that breaks the rules": async ({ mallory, open }) => {
    const { offer } = await latest(mallory, open);
    const fake = await mallory.raw("raw_offer", { ...offer, title: "x".repeat(200) });
    const base = await mallory.raw("offers_base", null);
    await mallory.raw("raw_link", { base, target: fake, link_type: "AnchorToOffer" });
    return fake;
  },
  "calling a stranger's help done": async ({ mallory, taken, acceptance }) => {
    const done = await mallory.raw("raw_fulfillment", {
      offer_create_hash: taken,
      acceptance_hash: acceptance,
      note: "",
      created_ts: now(),
    });
    await mallory.raw("raw_link", { base: taken, target: done, link_type: "OfferToFulfillment" });
    return done;
  },
  "taking someone's post off the board": async ({ mallory }) => {
    const base = await mallory.raw("offers_base", null);
    let last!: Hash;
    for (const link of await mallory.raw<Hash[]>("link_hashes", { base, link_type: "AnchorToOffer" })) {
      last = await mallory.raw("raw_delete_link", link);
    }
    return last;
  },
  "deleting someone's post": ({ mallory, open }) => mallory.raw("raw_delete_entry", open),
};

for (const [name, attack] of Object.entries(attacks)) {
  test(`neighbors keep their boards free of: ${name}`, async () => {
    await runScenario(async (scenario) => {
      const network = { initiateIntervalMs: 200, minInitiateIntervalMs: 200, initiateJitterMs: 50, targetArcFactor: 1 };
      const honest = await scenario.addConductor(network, "honest");
      const modified = await scenario.addConductor(network, "modified");
      await stopCheckingItself(modified);
      const players = [];
      for (const conductor of [honest, honest, modified]) {
        players.push({ conductor, agentPubKey: await conductor.adminWs().generateAgentPubKey() });
      }
      const apps = await scenario.installSameAppForPlayers(
        { appBundleSource, options: { networkSeed: scenario.networkSeed } },
        players,
      );
      await scenario.shareAllAgents();
      const [alice, bob, mallory] = apps.map((player: PlayerApp): Agent => {
        const cell = player.namedCells.get("covenant")!;
        return {
          key: player.agentPubKey,
          app: getZomeCaller(cell, "covenant") as Call,
          raw: getZomeCaller(cell, "covenant_hostile") as Call,
        };
      });
      const board = async (who: Agent) =>
        (await who.app<Summary[]>("list_offer_summaries_all_scoped", null))
          .map((s) => `${s.offer.title}: ${s.offer.status}`)
          .sort();
      const expected = [`Need a ride: ${COMMITTED}`, `Need water: ${OPEN}`];
      const waitFor = async (what: string, done: () => Promise<boolean>) => {
        for (let i = 0; i < 240; i++) {
          if (await done()) return;
          await pause(250);
        }
        throw new Error(`timed out: ${what}`);
      };

      const open = await post(alice, "Need water");
      const taken = await post(alice, "Need a ride");
      const acceptance = await bob.app("accept_offer", taken);
      await waitFor("Mallory sees the board", async () => `${await board(mallory)}` === `${expected}`);

      const record = await attack({ mallory, open, taken, acceptance });
      await waitFor("Alice rejects it", async () => {
        expect(await board(alice)).toEqual(expected);
        return (await alice.raw<string>("local_status", record)) === "Rejected";
      });
      for (let i = 0; i < 16; i++) {
        for (const who of [alice, bob]) expect(await board(who)).toEqual(expected);
        await pause(250);
      }
    });
  });
}
