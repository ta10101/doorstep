import {
  AppWebsocket,
  CellType,
  encodeHashToBase64,
  HolochainError,
  setSigningCredentials,
  WsClient,
  type AppInfo,
} from "@holochain/client";

/** Kangaroo / launcher injects this global. */
interface LauncherEnv {
  APP_INTERFACE_PORT?: number;
  APP_INTERFACE_TOKEN?: number[] | Uint8Array;
}

function readLauncherEnv(): LauncherEnv | undefined {
  if (typeof window === "undefined") return undefined;
  return (window as unknown as { __HC_LAUNCHER_ENV__?: LauncherEnv })
    .__HC_LAUNCHER_ENV__;
}

/** Kangaroo / launcher injected port or token — enables Connect as me when browser pilot UI is off. */
function launcherConnectEligible(): boolean {
  const env = readLauncherEnv();
  const portOk =
    typeof env?.APP_INTERFACE_PORT === "number" &&
    Number.isFinite(env.APP_INTERFACE_PORT);
  const tok = env?.APP_INTERFACE_TOKEN;
  const tokLen =
    tok == null
      ? 0
      : Array.isArray(tok)
        ? tok.length
        : tok instanceof Uint8Array
          ? tok.length
          : 0;
  return portOk || tokLen > 0;
}

/** Default browser app WebSocket for production bundles: same host, `/ws`. */
function defaultProdAppWsUrl(): string {
  if (typeof window === "undefined") return "";
  const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
  return `${proto}//${window.location.host}/ws`;
}

function bakedAppWsUrl(): string {
  const v = import.meta.env.VITE_APP_WS_URL;
  if (typeof v === "string" && v.trim()) return v.trim();
  if (import.meta.env.PROD) return defaultProdAppWsUrl();
  return "";
}

/**
 * Public UI: demo-only (shared “Try shared demo”, no full per-user Connect/pilot) vs full login-style flows.
 * Prefer `VITE_PUBLIC_SITE_MODE=demo` or `full` at build time. Legacy: `VITE_PERSONAL_PILOT_ENABLED=false`
 * also selects demo-only if `VITE_PUBLIC_SITE_MODE` is unset.
 */
function isPublicDemoOnlySite(): boolean {
  const mode = import.meta.env.VITE_PUBLIC_SITE_MODE?.trim().toLowerCase();
  if (mode === "demo") return true;
  if (mode === "full") return false;
  return import.meta.env.VITE_PERSONAL_PILOT_ENABLED === "false";
}

type DemoPersona = "needhelp" | "helper";
const SS_DEMO_PERSONA = "covenant_demo_persona";

/** Two minted agents: need-help vs helper. All four env vars must be non-empty. */
function hasDualDemoCredentials(): boolean {
  const a = import.meta.env.VITE_DEMO_NEEDHELP_APP_INTERFACE_TOKEN?.trim();
  const b = import.meta.env.VITE_DEMO_NEEDHELP_ZOME_SIGNING_CREDENTIALS?.trim();
  const c = import.meta.env.VITE_DEMO_HELPER_APP_INTERFACE_TOKEN?.trim();
  const d = import.meta.env.VITE_DEMO_HELPER_ZOME_SIGNING_CREDENTIALS?.trim();
  return Boolean(a && b && c && d);
}

function getDemoPersona(): DemoPersona {
  if (!hasDualDemoCredentials()) return "needhelp";
  try {
    const v = sessionStorage.getItem(SS_DEMO_PERSONA)?.trim();
    if (v === "helper") return "helper";
    return "needhelp";
  } catch {
    return "needhelp";
  }
}

function defaultDemoNicknameForPersona(p: DemoPersona): string {
  return p === "helper" ? "demo_helper" : "demo_needhelp";
}

/** ?demo_persona=needhelp|helper (aliases: need-help) — per-tab role for dual demo; stripped from URL after apply. */
function normalizeDemoPersonaParam(raw: string | null): DemoPersona | null {
  if (raw == null || !String(raw).trim()) return null;
  const s = String(raw).trim().toLowerCase().replace(/_/g, "").replace(/-/g, "");
  if (s === "helper") return "helper";
  if (s === "needhelp" || s === "need") return "needhelp";
  return null;
}

/**
 * Call before nickname hydrate. Returns true if URL forced a persona (new tab / bookmark).
 */
function applyDemoPersonaFromUrl(): boolean {
  if (!hasDualDemoCredentials() || typeof window === "undefined") return false;
  try {
    const u = new URL(window.location.href);
    const q =
      u.searchParams.get("demo_persona") ?? u.searchParams.get("demo");
    const p = normalizeDemoPersonaParam(q);
    if (!p) return false;
    sessionStorage.setItem(SS_DEMO_PERSONA, p);
    u.searchParams.delete("demo_persona");
    u.searchParams.delete("demo");
    const path = u.pathname + u.search + u.hash;
    history.replaceState(null, "", path);

    const ni = document.getElementById("nickname") as HTMLInputElement | null;
    if (ni) {
      const cur = ni.value.trim();
      if (
        !cur ||
        cur === "demo_guest" ||
        cur === "demo_needhelp" ||
        cur === "demo_helper"
      ) {
        ni.value = defaultDemoNicknameForPersona(p);
      }
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * JSON array text for Try shared demo: `VITE_DEMO_APP_INTERFACE_TOKEN` first; when the public site is demo-only,
 * same baked `VITE_APP_INTERFACE_TOKEN` as the public sandbox (avoids duplicating env names on the hosted site).
 * With dual demo env, branches on the selected demo role.
 */
function demoAppInterfaceTokenRaw(): string | undefined {
  if (hasDualDemoCredentials()) {
    const p = getDemoPersona();
    const raw =
      p === "helper"
        ? import.meta.env.VITE_DEMO_HELPER_APP_INTERFACE_TOKEN
        : import.meta.env.VITE_DEMO_NEEDHELP_APP_INTERFACE_TOKEN;
    const t = raw?.trim();
    if (t) return String(raw);
    return undefined;
  }
  const d = import.meta.env.VITE_DEMO_APP_INTERFACE_TOKEN?.trim();
  if (d) return String(import.meta.env.VITE_DEMO_APP_INTERFACE_TOKEN);
  if (isPublicDemoOnlySite()) {
    const a = import.meta.env.VITE_APP_INTERFACE_TOKEN?.trim();
    if (a) return String(import.meta.env.VITE_APP_INTERFACE_TOKEN);
  }
  return undefined;
}

/** Zome signing JSON for demo connect: `VITE_DEMO_ZOME_SIGNING_CREDENTIALS` or, when the public site is demo-only, `VITE_ZOME_SIGNING_CREDENTIALS`; dual-demo env uses role-specific credentials. */
function demoZomeSigningCredentialsRaw(): string | undefined {
  if (hasDualDemoCredentials()) {
    const p = getDemoPersona();
    const raw =
      p === "helper"
        ? import.meta.env.VITE_DEMO_HELPER_ZOME_SIGNING_CREDENTIALS
        : import.meta.env.VITE_DEMO_NEEDHELP_ZOME_SIGNING_CREDENTIALS;
    const t = raw?.trim();
    if (t) return String(raw);
    return undefined;
  }
  const d = import.meta.env.VITE_DEMO_ZOME_SIGNING_CREDENTIALS?.trim();
  if (d) return String(import.meta.env.VITE_DEMO_ZOME_SIGNING_CREDENTIALS);
  if (isPublicDemoOnlySite()) {
    const z = import.meta.env.VITE_ZOME_SIGNING_CREDENTIALS?.trim();
    if (z) return String(import.meta.env.VITE_ZOME_SIGNING_CREDENTIALS);
  }
  return undefined;
}

function tokenToNumbers(t: number[] | Uint8Array): number[] {
  return [...t];
}

const ROLE = "covenant";
const ZOME = "covenant";

/** localStorage: pilot URL + ticket + zome JSON for “same browser next visit”. */
const LS_PILOT_PACK_KEY = "covenant_pilot_pack_v1";
const LS_PACK_NUDGE_ACK = "covenant_pack_nudge_ack";
const LS_EDGE_AUTH_SESSION = "doorstep_edge_session";
const SS_DEMO_OWN_POSTS = "covenant_demo_own_posts_v1";

/** Optional: maps agent pubkeys (base64) → display name from edge auth service. */
const neighborDisplayMap: Record<string, string> = {};

interface StoredPilotPackV1 {
  v: 1;
  appUrl: string;
  interfaceTokenJson: string;
  zomeSigningJson: string;
  nick: string;
  kind: "pilot" | "baked";
}

const STATUS_OPEN = 0;
const STATUS_COMMITTED = 1;
const STATUS_IN_PROGRESS = 2;
const STATUS_FULFILLED = 3;
const STATUS_CANCELLED = 4;

const KIND_OFFER = 0;

interface OfferOrNeed {
  kind: number;
  crisis_mode: boolean;
  region_code: string;
  title: string;
  body: string;
  contact_hint: string;
  tags: string;
  expires_ts: number;
  status: number;
  created_ts: number;
}

interface OfferSummary {
  root_action_hash: Uint8Array;
  offer: OfferOrNeed;
  /** Present when conductor runs zomes that include author on OfferSummary. */
  author?: Uint8Array;
  attestation_count?: number;
}

interface AcceptanceSummary {
  created_ts: number;
  acceptor: Uint8Array;
}

interface FulfillmentSummary {
  note: string;
  created_ts: number;
  author: Uint8Array;
}

interface AttestationSummary {
  kind: number;
  note: string;
  created_ts: number;
  author: Uint8Array;
}

interface ThreadReplySummary {
  body: string;
  created_ts: number;
  author: Uint8Array;
}

interface AttestorRank {
  author: Uint8Array;
  count: number;
}

interface CoordinatorStats {
  open_total: number;
  open_offers: number;
  open_needs: number;
  open_crisis: number;
  accepted_in_flight: number;
  fulfilled: number;
  cancelled: number;
  attestation_entries_total: number;
  attestation_weeks_12?: number[];
  attestor_leaderboard?: AttestorRank[];
  avg_accept_hours?: number | null;
  hours_since_last_post?: number | null;
  hours_oldest_open_need?: number | null;
}

let appClient: AppWebsocket | null = null;
/** Last good session for one-shot reconnect after `ClientClosedWithPendingRequests` on zome calls. */
let lastAppSession: { url: URL; token: number[] } | null = null;
/** How we authenticated: demo sandbox vs pasted pilot ticket vs build-baked cohort ticket. */
let connectKind: "none" | "demo" | "pilot" | "baked" = "none";
/** Supersedes overlapping `doConnect` runs (e.g. nickname change + Connect twice). */
let doConnectGeneration = 0;
/** Supersedes stale `applyConnectCodeFields` timers from a previous connect. */
let applyConnectCodesGeneration = 0;
let useLiveBoard = false;
let liveOffers: OfferSummary[] = [];
/** Set when `list_open_offers` succeeds (connection confidence / “did the board load?”). */
let boardLastRefreshedMs: number | null = null;
let selectedKind: "offer" | "need" = "offer";
let boardFilter: "all" | "offer" | "need" | "crisis" = "all";
let valence: "pos" | "neu" = "pos";
let threadRoot: Uint8Array | null = null;

/** Last `goPage` id (e.g. `landing`, `app`) for board-flow leave detection. */
let previousPage: string | null = null;

const BOARD_FLOW_PAGES = new Set(["app", "thread"]);
const SS_BOARD_LEFT_AT = "covenant_board_left_at";

const DEMO_POSTS = [
  {
    id: 1,
    kind: "offer" as const,
    title: "Cargo bike free this weekend",
    body: "Happy to lend my Babboe box bike Sat–Sun. Can carry up to 80kg. Message me the evening before.",
    cat: "🚗 Transport",
    region: "North Side",
    crisis: false,
    depth: 4,
    responses: 3,
    status: "attested",
    responders: ["SP", "NM"],
    expiry: "3 days",
    trust: "12 thank-yous",
  },
  {
    id: 2,
    kind: "need" as const,
    title: "Help moving a sofa — two hours max",
    body: "Third floor, no lift. I have a friend helping but need one more person. I'll make lunch.",
    cat: "🛠 Skills",
    region: "East Village",
    crisis: false,
    depth: 3,
    responses: 2,
    status: "fulfilled",
    responders: ["JR"],
    expiry: "today",
    trust: "new here",
  },
  {
    id: 3,
    kind: "offer" as const,
    title: "Fresh sourdough every Saturday",
    body: "I bake a big batch and always have loaves left over. Free to anyone who needs it. 9–11am.",
    cat: "🌿 Food",
    region: "South End",
    crisis: false,
    depth: 2,
    responses: 1,
    status: "accepted",
    responders: ["AK"],
    expiry: "recurring",
    trust: "7 thank-yous",
  },
  {
    id: 4,
    kind: "need" as const,
    title: "URGENT — baby formula, 0–6 months",
    body: "We ran out and shops are closed. Any brand works. Will pay you back or cook for you.",
    cat: "🌿 Food",
    region: "North Side",
    crisis: true,
    depth: 1,
    responses: 1,
    status: "accepted",
    responders: ["TR"],
    expiry: "today",
    trust: "1 thank-you",
  },
  {
    id: 5,
    kind: "offer" as const,
    title: "Free legal Q&A (housing rights)",
    body: "I'm a tenant rights paralegal. Happy to answer basic housing questions over a 20-min call.",
    cat: "💬 Companionship",
    region: "Downtown",
    crisis: false,
    depth: 0,
    responses: 0,
    status: "open",
    responders: [] as string[],
    expiry: "2 weeks",
    trust: "5 thank-yous",
  },
  {
    id: 6,
    kind: "need" as const,
    title: "Looking for a spare baby monitor",
    body: "Ours broke. Just need to borrow for 2–3 weeks while we wait for a replacement.",
    cat: "📦 Stuff",
    region: "North Side",
    crisis: false,
    depth: 0,
    responses: 0,
    status: "open",
    responders: [] as string[],
    expiry: "ongoing",
    trust: "2 thank-yous",
  },
];

const VEL = [
  { o: 3, n: 4, f: 2 },
  { o: 5, n: 3, f: 3 },
  { o: 4, n: 5, f: 4 },
  { o: 6, n: 4, f: 5 },
  { o: 5, n: 6, f: 4 },
  { o: 7, n: 5, f: 6 },
  { o: 6, n: 7, f: 5 },
  { o: 8, n: 6, f: 7 },
];
const WLBL = ["8w", "7w", "6w", "5w", "4w", "3w", "2w", "1w"];
const NWR = [
  {
    title: "Baby formula — 0–6 months",
    meta: "North Side · 🌿 Food · crisis",
    age: "6h",
    heat: "hot" as const,
  },
  {
    title: "Wheelchair ramp access — temporary",
    meta: "South End · 🏠 Space",
    age: "1d 4h",
    heat: "warm" as const,
  },
  {
    title: "Help with immigration paperwork",
    meta: "East Village · 🛠 Skills",
    age: "2d 1h",
    heat: "warm" as const,
  },
  {
    title: "Looking for a sewing machine",
    meta: "North Side · 📦 Stuff",
    age: "3d",
    heat: "cool" as const,
  },
  {
    title: "Can anyone walk my dog this week?",
    meta: "Downtown · 💬 Companionship",
    age: "4d",
    heat: "cool" as const,
  },
];
const OT = [
  {
    stage: "accepted",
    title: "Cargo bike loan",
    meta: "SP accepted · North Side",
    age: "3d",
    nudge: true,
  },
  {
    stage: "accepted",
    title: "Legal Q&A session",
    meta: "2 accepted · Downtown",
    age: "5d",
    nudge: true,
  },
  {
    stage: "fulfilled",
    title: "Sofa move help",
    meta: "javi_repair fulfilled · East Village",
    age: "1d",
    nudge: false,
  },
  {
    stage: "fulfilled",
    title: "Sourdough pickup",
    meta: "AK fulfilled · South End",
    age: "2d",
    nudge: false,
  },
];
const TGN = [
  { i: "SP", name: "solarpunk_sara", c: 12, hub: true, bg: "var(--ac-d)", tc: "var(--ac)" },
  { i: "JR", name: "javi_repair", c: 8, hub: false, bg: "var(--pu-d)", tc: "var(--pu)" },
  { i: "NM", name: "nour_mutual", c: 7, hub: false, bg: "var(--ok-d)", tc: "var(--ok)" },
  { i: "AK", name: "amara_k", c: 6, hub: false, bg: "var(--wa-d)", tc: "var(--wa)" },
  { i: "TR", name: "theo_r", c: 5, hub: false, bg: "var(--ac-d)", tc: "var(--ac)" },
  { i: "LB", name: "lena_builds", c: 4, hub: false, bg: "var(--pu-d)", tc: "var(--pu)" },
  { i: "MW", name: "mira_w", c: 3, hub: false, bg: "var(--ok-d)", tc: "var(--ok)" },
  { i: "CS", name: "carlos_s", c: 2, hub: false, bg: "var(--el)", tc: "var(--mu)" },
];
const ATD = Array.from({ length: 12 }, (_, i) =>
  Math.min(4, Math.max(0, Math.floor(Math.random() * 5) + (i > 6 ? 1 : 0))),
);

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

/** Msgpack / conductor sometimes returns `number[]`; browser Base64 needs `Uint8Array` (`.subarray`). */
function coerceHoloHashBytes(h: unknown): Uint8Array {
  if (h instanceof Uint8Array) return h;
  if (Array.isArray(h)) return Uint8Array.from(h);
  if (h instanceof ArrayBuffer) return new Uint8Array(h);
  if (
    h &&
    typeof h === "object" &&
    typeof (h as ArrayBufferView).byteLength === "number"
  ) {
    const v = h as ArrayBufferView;
    return new Uint8Array(v.buffer, v.byteOffset, v.byteLength);
  }
  throw new TypeError("Expected HoloHash bytes");
}

function cellInfoAsRecord(
  cellInfo: unknown,
): Record<string, unknown> | undefined {
  if (!cellInfo) return undefined;
  if (cellInfo instanceof Map) return Object.fromEntries(cellInfo);
  if (typeof cellInfo === "object") return cellInfo as Record<string, unknown>;
  return undefined;
}

/** Conductor may send one cell object instead of `[cell]`. */
function normalizeCellList(list: unknown): unknown[] {
  if (list == null) return [];
  if (Array.isArray(list)) return list;
  if (typeof list === "object") return [list];
  return [];
}

/** `cell_id` may be `[a,b]` or msgpack map `{0: a, 1: b}`. */
function cellIdTuple(tuple: unknown): [unknown, unknown] | undefined {
  if (Array.isArray(tuple) && tuple.length >= 2)
    return [tuple[0], tuple[1]];
  if (tuple && typeof tuple === "object") {
    const o = tuple as Record<string, unknown>;
    const a = o[0] ?? o["0"];
    const b = o[1] ?? o["1"];
    if (a != null && b != null) return [a, b];
  }
  return undefined;
}

function tl(x: unknown): string {
  return typeof x === "string" ? x.toLowerCase() : "";
}

function dnaFromCellIdTuple(tuple: unknown): Uint8Array | undefined {
  const t = cellIdTuple(tuple);
  const dna = t?.[0];
  if (dna == null) return undefined;
  try {
    return coerceHoloHashBytes(dna);
  } catch {
    return undefined;
  }
}

function agentFromCellIdTuple(tuple: unknown): Uint8Array | undefined {
  const t = cellIdTuple(tuple);
  const agent = t?.[1];
  if (agent == null) return undefined;
  try {
    return coerceHoloHashBytes(agent);
  } catch {
    return undefined;
  }
}

/** DNA for APP CODE: provisioned/cloned `cell_id[0]`, stem `dna`; internal + serde external tags. */
function findAppDnaBytes(
  cellInfo: Record<string, unknown> | null | undefined,
): Uint8Array | undefined {
  if (!cellInfo) return undefined;

  const fromEntry = (entry: unknown): Uint8Array | undefined => {
    if (!entry || typeof entry !== "object") return undefined;
    const e = entry as Record<string, unknown>;

    const extP = e.Provisioned ?? e.provisioned;
    if (extP && typeof extP === "object") {
      const u = dnaFromCellIdTuple((extP as { cell_id?: unknown }).cell_id);
      if (u) return u;
    }
    const extC = e.Cloned ?? e.cloned;
    if (extC && typeof extC === "object") {
      const u = dnaFromCellIdTuple((extC as { cell_id?: unknown }).cell_id);
      if (u) return u;
    }
    const extS = e.Stem ?? e.stem;
    if (extS && typeof extS === "object") {
      const d = (extS as { dna?: unknown }).dna;
      if (d != null) {
        try {
          return coerceHoloHashBytes(d);
        } catch {
          /* */
        }
      }
    }

    const t = e.type;
    const val = e.value;
    if (val && typeof val === "object") {
      const v = val as Record<string, unknown>;
      if (
        t === CellType.Provisioned ||
        t === CellType.Cloned ||
        tl(t) === "provisioned" ||
        tl(t) === "cloned"
      ) {
        const u = dnaFromCellIdTuple(v.cell_id);
        if (u) return u;
      }
      if (t === CellType.Stem || tl(t) === "stem") {
        if (v.dna != null) {
          try {
            return coerceHoloHashBytes(v.dna);
          } catch {
            /* */
          }
        }
      }
    }
    return undefined;
  };

  const tryList = (list: unknown): Uint8Array | undefined => {
    for (const entry of normalizeCellList(list)) {
      const got = fromEntry(entry);
      if (got) return got;
    }
    return undefined;
  };

  const fromRole = tryList(cellInfo[ROLE]);
  if (fromRole) return fromRole;
  for (const k of Object.keys(cellInfo)) {
    if (k === ROLE) continue;
    const got = tryList(cellInfo[k]);
    if (got) return got;
  }
  return undefined;
}

/** When `agent_pub_key` is missing, first provisioned/cloned `cell_id[1]` is the same agent key. */
function findAgentBytesFromCells(
  cellInfo: Record<string, unknown> | null | undefined,
): Uint8Array | undefined {
  if (!cellInfo) return undefined;

  const fromEntry = (entry: unknown): Uint8Array | undefined => {
    if (!entry || typeof entry !== "object") return undefined;
    const e = entry as Record<string, unknown>;

    const extP = e.Provisioned ?? e.provisioned;
    if (extP && typeof extP === "object") {
      const u = agentFromCellIdTuple((extP as { cell_id?: unknown }).cell_id);
      if (u) return u;
    }
    const extC = e.Cloned ?? e.cloned;
    if (extC && typeof extC === "object") {
      const u = agentFromCellIdTuple((extC as { cell_id?: unknown }).cell_id);
      if (u) return u;
    }

    const t = e.type;
    const val = e.value;
    if (val && typeof val === "object") {
      const v = val as Record<string, unknown>;
      if (
        t === CellType.Provisioned ||
        t === CellType.Cloned ||
        tl(t) === "provisioned" ||
        tl(t) === "cloned"
      ) {
        return agentFromCellIdTuple(v.cell_id);
      }
    }
    return undefined;
  };

  const tryList = (list: unknown): Uint8Array | undefined => {
    for (const entry of normalizeCellList(list)) {
      const got = fromEntry(entry);
      if (got) return got;
    }
    return undefined;
  };

  const fromRole = tryList(cellInfo[ROLE]);
  if (fromRole) return fromRole;
  for (const k of Object.keys(cellInfo)) {
    if (k === ROLE) continue;
    const got = tryList(cellInfo[k]);
    if (got) return got;
  }
  return undefined;
}

function setInputDisplayVal(el: HTMLInputElement, s: string): void {
  el.value = s;
  el.setAttribute("value", s);
}

function pickAgentPubKeyRaw(
  client: AppWebsocket,
  info: Record<string, unknown>,
): unknown {
  const c = client as unknown as { myPubKey?: unknown };
  const base = c.myPubKey ?? info.agent_pub_key ?? info.agentPubKey;
  if (base != null) return base;
  const ci = cellInfoAsRecord(info.cell_info ?? info.cellInfo);
  return findAgentBytesFromCells(ci);
}

/** Conductor sometimes omits `agent_pub_key` on the wire; constructor may still set `myPubKey`. */
function formatAgentPubKeyFromClient(client: AppWebsocket): string {
  const pk = (client as unknown as { myPubKey?: unknown }).myPubKey;
  if (pk == null) return "";
  try {
    return encodeHashToBase64(coerceHoloHashBytes(pk));
  } catch {
    return "";
  }
}

/** Returns display string (uhC… / uhCEk…) or "" if nothing usable. */
function formatConnectAgentDisplay(
  client: AppWebsocket,
  info: Record<string, unknown>,
): string {
  const raw = pickAgentPubKeyRaw(client, info);
  if (raw == null) return "";
  if (typeof raw === "string") {
    const t = raw.trim();
    if (!t) return "";
    if (t.startsWith("u")) return t;
    if (/^[A-Za-z0-9_-]+$/.test(t) && t.length >= 39) return `u${t}`;
  }
  try {
    return encodeHashToBase64(coerceHoloHashBytes(raw));
  } catch (e) {
    console.error("[Connect] YOUR ID CODE", e);
    return "";
  }
}

function formatConnectDnaDisplay(info: Record<string, unknown>): string {
  const ci = cellInfoAsRecord(info.cell_info ?? info.cellInfo);
  const dnaBytes = findAppDnaBytes(ci);
  if (!dnaBytes) return "";
  try {
    return encodeHashToBase64(dnaBytes);
  } catch (e) {
    console.error("[Connect] APP CODE", e);
    return "";
  }
}

/**
 * When manual `cell_info` parsing misses (msgpack / serde shape quirks), use the
 * same resolution path as `callZome` so YOUR ID CODE / APP CODE match a working session.
 */
function enrichConnectCodesFromProvisionedCell(
  client: AppWebsocket,
  info: Record<string, unknown>,
  agentStr: string,
  dnaStr: string,
): { agentStr: string; dnaStr: string } {
  if (agentStr && dnaStr) return { agentStr, dnaStr };
  const appTyped = info as unknown as AppInfo;
  const tryRole = (roleName: string): [Uint8Array, Uint8Array] | undefined => {
    try {
      return client.getCellIdFromRoleName(roleName as never, appTyped);
    } catch {
      return undefined;
    }
  };
  let cellId = tryRole(ROLE);
  if (!cellId) {
    const ci = cellInfoAsRecord(info.cell_info ?? info.cellInfo);
    if (ci) {
      for (const roleName of Object.keys(ci)) {
        cellId = tryRole(roleName);
        if (cellId) break;
      }
    }
  }
  if (!cellId) return { agentStr, dnaStr };
  return {
    agentStr: agentStr || encodeHashToBase64(cellId[1]),
    dnaStr: dnaStr || encodeHashToBase64(cellId[0]),
  };
}

function clearConnectCodeFields(): void {
  const agentKey = document.getElementById("agentKey") as HTMLInputElement | null;
  const dnaHash = document.getElementById("dnaHash") as HTMLInputElement | null;
  if (agentKey) setInputDisplayVal(agentKey, "");
  if (dnaHash) setInputDisplayVal(dnaHash, "");
}

/** Dev: `import.meta.env` is fixed until Vite restarts; refresh App URL from disk via Vite middleware. */
async function refreshAppUrlFromDevEnvFile(): Promise<void> {
  if (!import.meta.env.DEV) return;
  try {
    const r = await fetch("/__covenant/env-local.json", { cache: "no-store" });
    if (!r.ok) return;
    const j = (await r.json()) as { viteAppWsUrl?: string };
    const u = j.viteAppWsUrl?.trim();
    if (!u) return;
    const el = document.getElementById("appUrl") as HTMLInputElement | null;
    if (el) setInputDisplayVal(el, u);
  } catch {
    /* ignore */
  }
}

/** Some browsers/extensions clear inputs after async work; re-apply a few times. */
function applyConnectCodeFields(agentStr: string, dnaStr: string): void {
  const gen = ++applyConnectCodesGeneration;
  const run = () => {
    if (gen !== applyConnectCodesGeneration) return;
    const agentKey = document.getElementById("agentKey") as HTMLInputElement | null;
    const dnaHash = document.getElementById("dnaHash") as HTMLInputElement | null;
    if (agentKey && agentStr) setInputDisplayVal(agentKey, agentStr);
    if (dnaHash && dnaStr) setInputDisplayVal(dnaHash, dnaStr);
  };
  run();
  requestAnimationFrame(run);
  queueMicrotask(run);
  window.setTimeout(run, 50);
  window.setTimeout(run, 250);
  window.setTimeout(run, 700);
  window.setTimeout(run, 2000);
}

async function withTimeout<T>(
  p: Promise<T>,
  ms: number,
  label: string,
): Promise<T> {
  let t: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, rej) => {
    t = setTimeout(() => rej(new Error(`${label} timed out after ${ms / 1000}s`)), ms);
  });
  try {
    return await Promise.race([p, timeout]);
  } finally {
    if (t !== undefined) clearTimeout(t);
  }
}

/** Holochain connect can exceed 180s when auth-settle retries stack; cooperative cancel stops orphan handshakes. */
function createConnectAbortSignal(ms: number): AbortSignal {
  if (
    typeof AbortSignal !== "undefined" &&
    "timeout" in AbortSignal &&
    typeof AbortSignal.timeout === "function"
  ) {
    return AbortSignal.timeout(ms);
  }
  const c = new AbortController();
  setTimeout(() => {
    c.abort(new Error(`Connect timed out after ${ms / 1000}s`));
  }, ms);
  return c.signal;
}

function throwIfAborted(signal: AbortSignal | undefined): void {
  if (!signal?.aborted) return;
  const r = signal.reason;
  throw r instanceof Error ? r : new Error(String(r ?? "Connect cancelled"));
}

function abortPromise(signal: AbortSignal): Promise<never> {
  if (signal.aborted) {
    const r = signal.reason;
    return Promise.reject(r instanceof Error ? r : new Error(String(r ?? "Aborted")));
  }
  return new Promise((_, rej) => {
    signal.addEventListener(
      "abort",
      () => {
        const r = signal.reason;
        rej(r instanceof Error ? r : new Error(String(r ?? "Aborted")));
      },
      { once: true },
    );
  });
}

async function interruptibleSleep(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0) return;
  throwIfAborted(signal);
  await new Promise<void>((resolve, reject) => {
    const t = setTimeout(resolve, ms);
    if (!signal) return;
    const onAbort = () => {
      clearTimeout(t);
      const r = signal.reason;
      reject(r instanceof Error ? r : new Error(String(r ?? "Aborted")));
    };
    if (signal.aborted) {
      clearTimeout(t);
      onAbort();
      return;
    }
    signal.addEventListener("abort", onAbort, { once: true });
  });
}

/** Socket dropped mid-request (handshake or `callZome`) — worth retry / reconnect. */
function isLikelyRecoverableSocketError(e: unknown): boolean {
  if (e instanceof HolochainError) {
    const n = e.name;
    if (
      n === "ClientClosedWithPendingRequests" ||
      n === "WebsocketClosedError" ||
      n === "ConnectionError"
    ) {
      return true;
    }
  }
  const msg = e instanceof Error ? e.message : String(e);
  return (
    msg.includes("client closed with") ||
    msg.includes("pending requests") ||
    msg.includes("ClientClosedWithPendingRequests") ||
    msg.includes("1005") ||
    msg.includes("WebsocketClosedError") ||
    msg.includes("Websocket is not open")
  );
}

/**
 * `AppWebsocket.connect` resolves `authenticate` after 10ms then immediately sends `app_info`.
 * Over slow WSS / busy conductors the socket can drop before `app_info` (request id 0) — `1005`.
 * This mirrors connect but waits `authSettleMs` after authenticate before `app_info`.
 */
/** The app client's transport is only closable when it is a websocket (not Tauri IPC). */
async function closeAppWebsocketTransport(ws: AppWebsocket): Promise<void> {
  if (ws.client instanceof WsClient) await ws.client.close();
}

async function connectAppWebsocketWithAuthSettle(
  url: URL,
  token: number[],
  authSettleMs: number,
  defaultTimeout: number,
  signal?: AbortSignal,
): Promise<AppWebsocket> {
  throwIfAborted(signal);
  const client =
    signal != null
      ? await Promise.race([WsClient.connect(url, undefined), abortPromise(signal)])
      : await WsClient.connect(url, undefined);
  await client.authenticate({ token });
  await interruptibleSleep(authSettleMs, signal);
  const requester = (
    AppWebsocket as unknown as {
      requester: (
        c: WsClient,
        tag: string,
        t: number,
      ) => (inner: null) => Promise<object | null>;
    }
  ).requester(client, "app_info", defaultTimeout);
  const appInfo =
    signal != null
      ? await Promise.race([requester(null), abortPromise(signal)])
      : await requester(null);
  if (!appInfo) {
    throw new HolochainError(
      "AppNotFound",
      "The app your connection token was issued for was not found. The app needs to be installed and enabled.",
    );
  }
  const AppWebsocketCtor = AppWebsocket as unknown as new (
    c: WsClient,
    info: object,
    transform?: unknown,
    timeout?: number,
  ) => AppWebsocket;
  return new AppWebsocketCtor(client, appInfo, undefined, defaultTimeout);
}

async function appWebsocketConnectWithRetry(
  url: URL,
  token: number[],
  signal?: AbortSignal,
): Promise<AppWebsocket> {
  const defaultTimeout = 180_000;
  /** Stock connect first (immediate `app_info`); settle retries stay short so total time fits `createConnectAbortSignal`. */
  const max = 12;
  const authSettleMsList = [
    600, 1500, 3000, 5000, 8000, 12_000, 16_000, 20_000, 25_000, 30_000, 40_000,
    55_000,
  ];
  let last: unknown;

  for (let i = 0; i < max; i++) {
    throwIfAborted(signal);
    try {
      if (readLauncherEnv()?.APP_INTERFACE_PORT) {
        return signal != null
          ? await Promise.race([
              AppWebsocket.connect({
                url,
                token,
                defaultTimeout,
              }),
              abortPromise(signal),
            ])
          : await AppWebsocket.connect({
              url,
              token,
              defaultTimeout,
            });
      }
      if (i === 0) {
        return signal != null
          ? await Promise.race([
              AppWebsocket.connect({
                url,
                token,
                defaultTimeout,
              }),
              abortPromise(signal),
            ])
          : await AppWebsocket.connect({
              url,
              token,
              defaultTimeout,
            });
      }
      return await connectAppWebsocketWithAuthSettle(
        url,
        token,
        authSettleMsList[i - 1] ?? 8000,
        defaultTimeout,
        signal,
      );
    } catch (e) {
      if (signal?.aborted) throw e;
      last = e;
      if (i < max - 1 && isLikelyRecoverableSocketError(e)) {
        await interruptibleSleep(Math.min(8000, 450 * 2 ** i), signal);
        continue;
      }
      throw e;
    }
  }
  throw last;
}

function launcherProvidesZomeSigner(): boolean {
  return (
    typeof window !== "undefined" &&
    "__HC_ZOME_CALL_SIGNER__" in (window as unknown as Record<string, unknown>)
  );
}

/** Browser hApps need cap + keypair for zome calls (see @holochain/client README). Minted by `npm run dev:env`. */
function applyZomeSigningFromEnvString(raw: string | undefined): void {
  if (launcherProvidesZomeSigner()) return;
  if (!raw?.trim()) return;
  try {
    const o = JSON.parse(String(raw)) as {
      cellId0: number[];
      cellId1: number[];
      capSecret: number[];
      signingKey: number[];
      keyPairPublic: number[];
      keyPairPrivate: number[];
    };
    const cellId: [Uint8Array, Uint8Array] = [
      Uint8Array.from(o.cellId0),
      Uint8Array.from(o.cellId1),
    ];
    setSigningCredentials(cellId, {
      capSecret: Uint8Array.from(o.capSecret),
      signingKey: Uint8Array.from(o.signingKey),
      keyPair: {
        publicKey: Uint8Array.from(o.keyPairPublic),
        privateKey: Uint8Array.from(o.keyPairPrivate),
      },
    });
  } catch (e) {
    console.error("[Connect] zome signing JSON", e);
  }
}

function applyBakedZomeSigningCredentials(): void {
  applyZomeSigningFromEnvString(import.meta.env.VITE_ZOME_SIGNING_CREDENTIALS);
}

/** Prefer pasted signing blob (organizer export); else demo- or cohort-baked env. */
function applySigningForConnectKind(kind: "demo" | "pilot" | "baked"): void {
  if (launcherProvidesZomeSigner()) return;
  const pilotSigning = (
    document.getElementById("pilotZomeSigning") as HTMLTextAreaElement | null
  )?.value?.trim();
  if (pilotSigning) {
    applyZomeSigningFromEnvString(pilotSigning);
    return;
  }
  if (kind === "demo") {
    applyZomeSigningFromEnvString(demoZomeSigningCredentialsRaw());
    return;
  }
  applyZomeSigningFromEnvString(import.meta.env.VITE_ZOME_SIGNING_CREDENTIALS);
}

function parseJsonNumberArrayTicket(
  raw: string,
  label: string,
): number[] | undefined {
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (
      !Array.isArray(parsed) ||
      !parsed.every((x) => typeof x === "number" && Number.isFinite(x))
    ) {
      toast(`${label} must be a JSON array of numbers.`, "warn");
      return undefined;
    }
    return parsed as number[];
  } catch {
    toast(`${label} is not valid JSON.`, "warn");
    return undefined;
  }
}

function parseAppToken(): number[] | undefined {
  const env = readLauncherEnv();
  if (env?.APP_INTERFACE_TOKEN)
    return tokenToNumbers(env.APP_INTERFACE_TOKEN);
  const raw = import.meta.env.VITE_APP_INTERFACE_TOKEN;
  if (!raw) return undefined;
  try {
    const arr = JSON.parse(String(raw)) as number[];
    return Array.isArray(arr) ? arr : undefined;
  } catch {
    return undefined;
  }
}

function appWsUrl(): URL | undefined {
  const env = readLauncherEnv();
  if (env?.APP_INTERFACE_PORT)
    return new URL(`ws://127.0.0.1:${env.APP_INTERFACE_PORT}`);
  const v = bakedAppWsUrl();
  if (v) return new URL(v);
  const input = (document.getElementById("appUrl") as HTMLInputElement | null)
    ?.value?.trim();
  if (input) {
    try {
      return new URL(input);
    } catch {
      return undefined;
    }
  }
  return undefined;
}

const TEAR_DOWN_SOCKET_MSG =
  "Lost connection and couldn’t reconnect. Check Wi‑Fi, then Step 1 — Retry or your organizer’s board address.";

let resilienceBannerDismissed = false;

function updateResilienceBanner(show: boolean, text?: string) {
  const bar = document.getElementById("connResilienceBanner");
  const el = document.getElementById("connResilienceBannerText");
  if (!bar || !el) return;
  if (show && text && !resilienceBannerDismissed) {
    el.textContent = text;
    bar.hidden = false;
  } else {
    bar.hidden = true;
  }
}

function dismissResilienceBanner() {
  resilienceBannerDismissed = true;
  updateResilienceBanner(false);
}

function clearResilienceBannerAfterHealthyConnect() {
  resilienceBannerDismissed = false;
  updateResilienceBanner(false);
}

/** Socket dead and reconnect failed (or no session to reconnect). Resets live UI and shows banner. */
function tearDownLiveConnection(message: string) {
  appClient = null;
  useLiveBoard = false;
  lastAppSession = null;
  connectKind = "none";
  boardLastRefreshedMs = null;
  resilienceBannerDismissed = false;
  setConnectedUi(false);
  updateResilienceBanner(true, message);
  renderBoard();
}

async function callZome<T>(fn: string, payload: unknown): Promise<T> {
  if (!appClient) throw new Error("Not connected — join under Step 1 first.");
  const invoke = () =>
    appClient!.callZome({
      role_name: ROLE,
      zome_name: ZOME,
      fn_name: fn,
      payload,
    }) as Promise<T>;
  try {
    return await invoke();
  } catch (e) {
    if (useLiveBoard && appClient && isLikelyRecoverableSocketError(e)) {
      if (lastAppSession) {
        try {
          appClient = await withTimeout(
            appWebsocketConnectWithRetry(
              lastAppSession.url,
              lastAppSession.token,
            ),
            130_000,
            "Reconnect",
          );
          applySigningForConnectKind(
            connectKind === "none" ? "baked" : connectKind,
          );
          clearResilienceBannerAfterHealthyConnect();
          return await invoke();
        } catch {
          tearDownLiveConnection(TEAR_DOWN_SOCKET_MSG);
        }
      } else {
        tearDownLiveConnection(
          "Connection dropped. Check Step 1 and tap Retry.",
        );
      }
    }
    throw e;
  }
}

function rootToCsv(root: Uint8Array): string {
  return Array.from(root).join(",");
}

function csvToRoot(csv: string): Uint8Array {
  return Uint8Array.from(csv.split(",").map((x) => Number.parseInt(x, 10)));
}

function pubKeysEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

function readSessionStringList(key: string): string[] {
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((v): v is string => typeof v === "string" && v.trim().length > 0)
      : [];
  } catch {
    return [];
  }
}

function writeSessionStringList(key: string, values: Iterable<string>): void {
  try {
    sessionStorage.setItem(key, JSON.stringify(Array.from(new Set(values))));
  } catch {
    /* private mode */
  }
}

function usesSharedDemoIdentity(): boolean {
  return connectKind === "demo" && !hasDualDemoCredentials();
}

function demoOwnPostRoots(): Set<string> {
  return new Set(readSessionStringList(SS_DEMO_OWN_POSTS));
}

function rememberDemoOwnPost(root: Uint8Array): void {
  const next = demoOwnPostRoots();
  next.add(rootToCsv(root));
  writeSessionStringList(SS_DEMO_OWN_POSTS, next);
}

function isDemoOwnPostRoot(root: Uint8Array | null | undefined): boolean {
  if (!root || !usesSharedDemoIdentity()) return false;
  return demoOwnPostRoots().has(rootToCsv(root));
}

function isOfferMineForUi(
  author: Uint8Array | undefined,
  root: Uint8Array,
  myPubKey: Uint8Array,
): boolean {
  if (usesSharedDemoIdentity()) return isDemoOwnPostRoot(root);
  return author !== undefined && pubKeysEqual(author, myPubKey);
}

function guardDemoSelfInteraction(root: Uint8Array, action: "accept" | "reply"): boolean {
  if (!usesSharedDemoIdentity() || !isDemoOwnPostRoot(root)) return false;
  toast(
    action === "accept"
      ? "That one is your demo post in this browser. Open another post to help a neighbor, or use another tab if you want to test both sides."
      : "That thread started from your demo post in this browser. Wait for another neighbor to answer first, or open another post to reply there.",
    "info",
  );
  return true;
}

function agentLabel(pk: Uint8Array): string {
  const b64 = encodeHashToBase64(pk);
  const mapped = neighborDisplayMap[b64];
  if (mapped) return mapped;
  return b64.length > 10 ? `${b64.slice(0, 6)}…${b64.slice(-4)}` : b64;
}

function edgeAuthBaseUrl(): string | null {
  const u = import.meta.env.VITE_EDGE_AUTH_URL?.trim();
  return u || null;
}

function dismissPilotPackNudge(): void {
  document.getElementById("pilotPackNudge")?.setAttribute("hidden", "");
  try {
    localStorage.setItem(LS_PACK_NUDGE_ACK, "1");
  } catch {
    /* */
  }
}

function maybeShowPilotPackNudgeAfterRealConnect(kind: "demo" | "pilot" | "baked"): void {
  if (kind === "demo" || isPublicDemoOnlySite()) return;
  try {
    if (localStorage.getItem(LS_PACK_NUDGE_ACK) === "1") return;
  } catch {
    return;
  }
  const title = document.getElementById("pilotPackNudgeTitle");
  const body = document.getElementById("pilotPackNudgeBody");
  const backupLine = document.getElementById("pilotPackNudgeBackupLine");
  const dlBtn = document.getElementById("pilotPackNudgeDownloadBtn");
  const withEmail = Boolean(edgeAuthBaseUrl());
  if (title) title.textContent = "You’re in";
  if (body) {
    body.innerHTML = withEmail
      ? "This browser will keep you signed in. Next visit, use <strong>I’ve confirmed my email — continue</strong> if your group uses email — same idea as other sites you use."
      : "This browser will keep you signed in while you use Doorstep. On a <strong>new device or cleared browser</strong>, use the same join flow your organizer gave you.";
  }
  if (backupLine) {
    backupLine.innerHTML = withEmail
      ? "Optional: some groups still use a small backup file — only if your organizer said so."
      : "Optional: save a small backup file (like a spare key). Anyone with it can post as you — keep it private.";
    backupLine.style.display = "";
  }
  if (dlBtn)
    dlBtn.textContent = withEmail
      ? "Save optional backup file"
      : "Save optional backup file";
  document.getElementById("pilotPackNudge")?.removeAttribute("hidden");
}

function showLandJoinPath(which: "organizer" | "explore"): void {
  const o = document.getElementById("landJoinPathOrganizer");
  const e = document.getElementById("landJoinPathExplore");
  if (o) o.hidden = which !== "organizer";
  if (e) e.hidden = which !== "explore";
}

function goForOrganizers(): void {
  window.location.href = "./pilot.html#for-organizers";
}

function applyEdgeSessionFromUrl(): void {
  if (typeof window === "undefined") return;
  try {
    const u = new URL(window.location.href);
    const s = u.searchParams.get("doorstep_edge_session")?.trim();
    if (s) {
      localStorage.setItem(LS_EDGE_AUTH_SESSION, s);
      u.searchParams.delete("doorstep_edge_session");
      history.replaceState(null, "", u.pathname + u.search + u.hash);
      toast("Session saved — you can load codes with “Load session”.", "ok");
    }
  } catch {
    /* */
  }
}

async function refreshNeighborDisplayMapFromEdge(): Promise<void> {
  const base = edgeAuthBaseUrl();
  if (!base) return;
  try {
    const url = `${base.replace(/\/+$/, "")}/api/display-map`;
    const res = await fetch(url);
    if (!res.ok) return;
    const data = (await res.json()) as {
      entries?: { pubkeys?: string[]; displayName?: string }[];
    };
    for (const k of Object.keys(neighborDisplayMap)) delete neighborDisplayMap[k];
    for (const ent of data.entries ?? []) {
      const name = ent.displayName?.trim();
      if (!name) continue;
      for (const pk of ent.pubkeys ?? []) {
        if (typeof pk === "string" && pk.trim()) neighborDisplayMap[pk.trim()] = name;
      }
    }
    renderBoard();
    void refreshThreadPanel();
  } catch {
    /* offline / CORS */
  }
}

async function bindEdgePubkeyAfterConnect(): Promise<void> {
  const base = edgeAuthBaseUrl();
  if (!base || !appClient) return;
  let session: string;
  try {
    session = localStorage.getItem(LS_EDGE_AUTH_SESSION) ?? "";
  } catch {
    return;
  }
  if (!session.trim()) return;
  const pk = appClient.myPubKey;
  if (!pk) return;
  const agentPubKeyBase64 = encodeHashToBase64(pk);
  try {
    await fetch(`${base.replace(/\/+$/, "")}/api/auth/bind-pubkey`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sessionToken: session.trim(), agentPubKeyBase64 }),
    });
    await refreshNeighborDisplayMapFromEdge();
  } catch {
    /* */
  }
}

function edgeAuthSetMessage(text: string): void {
  const el = document.getElementById("edgeAuthMessage");
  if (el) el.textContent = text;
}

async function edgeAuthRegister(): Promise<void> {
  const base = edgeAuthBaseUrl();
  if (!base) return;
  const email = (
    document.getElementById("edgeAuthEmail") as HTMLInputElement | null
  )?.value?.trim();
  const nickname = (
    document.getElementById("edgeAuthNickReg") as HTMLInputElement | null
  )?.value?.trim();
  if (!email) {
    edgeAuthSetMessage("Enter your email.");
    return;
  }
  if (!nickname) {
    edgeAuthSetMessage("Enter the nickname you want on posts.");
    return;
  }
  edgeAuthSetMessage("Sending…");
  try {
    const res = await fetch(`${base.replace(/\/+$/, "")}/api/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, nickname }),
    });
    const j = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) {
      edgeAuthSetMessage(j.error ?? `Register failed (${res.status}).`);
      return;
    }
    edgeAuthSetMessage(
      "Check your email for the confirm link (or ask your host if mail isn’t set up yet).",
    );
    toast("If your host sent email, check your inbox.", "info");
  } catch (e) {
    edgeAuthSetMessage(e instanceof Error ? e.message : String(e));
  }
}

async function edgeAuthBootstrapSession(): Promise<void> {
  const base = edgeAuthBaseUrl();
  if (!base) return;
  let session: string;
  try {
    session = localStorage.getItem(LS_EDGE_AUTH_SESSION) ?? "";
  } catch {
    session = "";
  }
  if (!session.trim()) {
    edgeAuthSetMessage(
      "No session yet — open the confirm link from your email first.",
    );
    return;
  }
  edgeAuthSetMessage("Loading…");
  try {
    const res = await fetch(`${base.replace(/\/+$/, "")}/api/auth/bootstrap`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.trim()}`,
      },
      body: "{}",
    });
    const j = (await res.json().catch(() => ({}))) as {
      error?: string;
      appWsUrl?: string;
      interfaceToken?: number[];
      zomeSigningCredentials?: string;
    };
    if (!res.ok) {
      edgeAuthSetMessage(j.error ?? `Bootstrap failed (${res.status}).`);
      return;
    }
    const urlEl = document.getElementById("appUrl") as HTMLInputElement | null;
    const tokEl = document.getElementById(
      "pilotInterfaceToken",
    ) as HTMLTextAreaElement | null;
    const zEl = document.getElementById(
      "pilotZomeSigning",
    ) as HTMLTextAreaElement | null;
    if (urlEl && j.appWsUrl) urlEl.value = j.appWsUrl;
    if (tokEl && j.interfaceToken)
      tokEl.value = JSON.stringify(j.interfaceToken);
    if (zEl && j.zomeSigningCredentials?.trim())
      zEl.value = j.zomeSigningCredentials.trim();
    const cb = document.getElementById(
      "rememberPilotOnDevice",
    ) as HTMLInputElement | null;
    if (cb) cb.checked = true;
    edgeAuthSetMessage("Ready — tap Join the board (Connect as me) with your nickname.");
    toast("You’re signed in on the server side — tap Connect as me.", "ok");
  } catch (e) {
    edgeAuthSetMessage(e instanceof Error ? e.message : String(e));
  }
}

async function edgeAuthRecover(): Promise<void> {
  const base = edgeAuthBaseUrl();
  if (!base) return;
  const email = (
    document.getElementById("edgeAuthEmail") as HTMLInputElement | null
  )?.value?.trim();
  if (!email) {
    edgeAuthSetMessage("Enter your email first.");
    return;
  }
  edgeAuthSetMessage("Sending…");
  try {
    const res = await fetch(`${base.replace(/\/+$/, "")}/api/recover/request`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email }),
    });
    const j = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) {
      edgeAuthSetMessage(j.error ?? `Request failed (${res.status}).`);
      return;
    }
    edgeAuthSetMessage(
      "If that email is registered, you’ll get a link. Open it on this device.",
    );
    toast("Check your email if your host sends mail.", "info");
  } catch (e) {
    edgeAuthSetMessage(e instanceof Error ? e.message : String(e));
  }
}

function syncStep1EdgeAuthPanelVisibility(demoOnly: boolean): void {
  const panel = document.getElementById("step1EdgeAuth");
  if (!panel) return;
  panel.hidden = !edgeAuthBaseUrl() || demoOnly;
}

function initEdgeAuthButtonListeners(): void {
  document.getElementById("btnEdgeAuthRegister")?.addEventListener("click", () => {
    void edgeAuthRegister();
  });
  document.getElementById("btnEdgeAuthBootstrap")?.addEventListener("click", () => {
    void edgeAuthBootstrapSession();
  });
  document.getElementById("btnEdgeAuthRecover")?.addEventListener("click", () => {
    void edgeAuthRecover();
  });
}

function fmtRelativeAge(createdTsSec: number): string {
  const sec = Math.max(0, Math.floor(Date.now() / 1000) - createdTsSec);
  if (sec < 3600) return `${Math.floor(sec / 60)}m`;
  if (sec < 86_400) return `${Math.floor(sec / 3600)}h`;
  return `${Math.floor(sec / 86_400)}d`;
}

function fmtThreadTime(tsSec: number): string {
  return new Date(tsSec * 1000).toLocaleString();
}

/** 0 = oldest week in window, 7 = current week; null if older than 8 weeks. */
function weekSlotFromCreated(createdTsSec: number): number | null {
  const ageMs = Date.now() - createdTsSec * 1000;
  if (ageMs < 0) return null;
  const W = 7 * 86_400 * 1000;
  const bi = Math.floor(ageMs / W);
  if (bi > 7) return null;
  return 7 - bi;
}

function statusDepth(o: OfferOrNeed): number {
  switch (o.status) {
    case STATUS_FULFILLED:
      return 4;
    case STATUS_IN_PROGRESS:
      return 3;
    case STATUS_COMMITTED:
      return 2;
    default:
      return o.crisis_mode ? 1 : 0;
  }
}

function statusLabel(status: number): string {
  const simple = isPublicDemoOnlySite();
  switch (status) {
    case STATUS_OPEN:
      return simple ? "New" : "open";
    case STATUS_COMMITTED:
      return simple ? "Taken" : "accepted";
    case STATUS_IN_PROGRESS:
      return simple ? "In progress" : "in progress";
    case STATUS_FULFILLED:
      return simple ? "Completed" : "fulfilled";
    case STATUS_CANCELLED:
      return simple ? "Closed" : "cancelled";
    default:
      return simple ? "—" : "other";
  }
}

function demoBoardTrustMeta(trust: string): string {
  if (!isPublicDemoOnlySite()) return trust;
  return trust
    .replace(/thank-yous/gi, "thanks")
    .replace(/thank-you/gi, "thanks");
}

function demoPostStatusSpan(status: string): string {
  if (!isPublicDemoOnlySite()) {
    if (status === "attested")
      return '<span class="ds-attested">● attested</span>';
    if (status === "fulfilled")
      return '<span class="ds-fulfilled">● fulfilled</span>';
    if (status === "accepted")
      return '<span class="ds-accepted">● accepted</span>';
    return '<span class="ds-open">○ open</span>';
  }
  if (status === "open") return '<span class="ds-open">○ New</span>';
  if (status === "accepted")
    return '<span class="ds-accepted">● Taken</span>';
  if (status === "fulfilled" || status === "attested")
    return '<span class="ds-fulfilled">● Completed</span>';
  return '<span class="ds-open">○ New</span>';
}

function liveOfferStatusSpan(status: number): string {
  const label = statusLabel(status);
  const cls =
    status === STATUS_FULFILLED
      ? "ds-fulfilled"
      : status === STATUS_IN_PROGRESS || status === STATUS_COMMITTED
        ? "ds-accepted"
        : "ds-open";
  const open = status === STATUS_OPEN;
  const dot = open ? "○" : "●";
  return `<span class="${cls}">${dot} ${escapeAttr(label)}</span>`;
}

/** Default region when the simple board hides the region field. */
const SIMPLE_BOARD_DEFAULT_REGION = "Local";

function fmtExpiry(ts: number): string {
  const ms = ts * 1000 - Date.now();
  const days = Math.ceil(ms / 86_400_000);
  if (days < 0) return "expired";
  if (days === 0) return "today";
  if (days === 1) return "1 day";
  return `${days} days`;
}

function selectedTagString(): string {
  const sel = document.querySelectorAll(".ctag.sel");
  return [...sel]
    .map((n) => (n.textContent ?? "").trim())
    .filter(Boolean)
    .join(", ");
}

function setConnectedUi(on: boolean, nick?: string) {
  if (!on) {
    boardLastRefreshedMs = null;
    try {
      sessionStorage.removeItem(SS_BOARD_LEFT_AT);
    } catch {
      /* private mode */
    }
  }
  ["connDot", "navDot"].forEach((id) => {
    document.getElementById(id)?.classList.toggle("on", on);
  });
  const connStatus = document.getElementById("connStatus");
  const navStatus = document.getElementById("navStatus");
  const simple = isPublicDemoOnlySite();
  if (on && nick) {
    if (connStatus)
      connStatus.textContent = simple ? `${nick} · on the board` : `${nick} · connected`;
    if (navStatus) navStatus.textContent = nick;
  } else {
    if (connStatus) connStatus.textContent = simple ? "not joined yet" : "not connected";
    if (navStatus) navStatus.textContent = simple ? "not joined yet" : "not connected";
  }
  updateDayToDayHints();
}

/** Landing + board copy for “normal use” — demo vs live, no-push, sync expectations. */
function updateDayToDayHints() {
  const live = appClient != null && useLiveBoard;
  const nick =
    sessionStorage.getItem("covenant_nick")?.trim() ||
    (document.getElementById("nickname") as HTMLInputElement | null)?.value?.trim() ||
    "";

  const land = document.getElementById("landD2dHint");
  if (land) {
    if (isPublicDemoOnlySite() && !live) {
      land.textContent = hasDualDemoCredentials()
        ? "1. Open Board. 2. Pick a nickname and tap Try a demo board. 3. Post or help on the live board. Want a second demo neighbor? Open Advanced under Step 1."
        : "1. Open Board. 2. Nickname + Try a demo board. 3. Post or read. 4. Chat when someone helps. We don’t buzz your phone — check the board when you can.";
    } else {
      land.textContent = live
        ? `You’re in${nick ? ` as ${nick}` : ""}. Same every day: open Board, read or post, use threads for chats. If something’s slow, wait a sec or tap Retry (Step 1). Yellow bar? It tells you what to tap.`
        : `1. Open Board. 2. Connect once. 3. Post or read. 4. Chat when someone helps. We don’t buzz your phone — check the board when you can.`;
    }
  }

  const board = document.getElementById("boardD2dHint");
  if (board) {
    const demoOnlySite = isPublicDemoOnlySite();
    if (live && connectKind === "demo") {
      board.innerHTML = hasDualDemoCredentials()
        ? "<strong>Demo board.</strong> This tab can post a need, post an offer, and reply on other threads. Want a second demo neighbor? Open <strong>Advanced</strong> in Step 1 or use the extra-tab links there."
        : demoOnlySite
          ? "<strong>Demo board.</strong> You can ask, offer, and reply on neighbors’ threads here. Posts created in this browser are treated as yours so you don’t accidentally respond to yourself."
          : "<strong>Shared demo.</strong> Everyone on <em>Try a demo board</em> is the <strong>same</strong> practice identity — good for learning. Your own group? Use <strong>Connect as me</strong> + what your organizer gave you.";
    } else if (live) {
      board.innerHTML =
        "<strong>Live board.</strong> Tap <strong>Refresh board</strong> for the newest list. If the line drops, you’ll see a <strong>yellow bar</strong> — tap <strong>Board &amp; Retry</strong> or <strong>Retry</strong> in Step 1. No push alerts.";
    } else {
      board.innerHTML = demoOnlySite
        ? "<strong>Preview:</strong> sample posts below. Step 1 → nickname + <strong>Try a demo board</strong> for the live preview."
        : "<strong>Demo mode.</strong> Sample posts below. For real ones: Step 1 → <strong>Try a demo board</strong> or <strong>Connect as me</strong>.";
    }
  }
  updateBoardRefreshMeta();
  updateBoardUnreadUi();
}

function boardRefreshedLabel(ms: number): string {
  const elapsed = Date.now() - ms;
  if (elapsed < 120_000) return "Updated just now";
  if (elapsed < 3_600_000) return `Updated ${Math.floor(elapsed / 60_000)} min ago`;
  return `Updated ${new Date(ms).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}`;
}

function updateBoardRefreshMeta() {
  const row = document.getElementById("boardRefreshRow");
  const meta = document.getElementById("boardRefreshMeta");
  if (!row || !meta) return;
  const live = appClient != null && useLiveBoard;
  if (!live || boardLastRefreshedMs == null) {
    row.hidden = true;
    meta.textContent = "";
    return;
  }
  row.hidden = false;
  meta.textContent = boardRefreshedLabel(boardLastRefreshedMs);
}

function boardLeftAtMsForUnread(): number | null {
  try {
    const v = sessionStorage.getItem(SS_BOARD_LEFT_AT);
    if (v == null || v === "") return null;
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  } catch {
    return null;
  }
}

function recordBoardFlowLeave(prev: string | null, next: string) {
  if (prev == null) return;
  if (BOARD_FLOW_PAGES.has(prev) && !BOARD_FLOW_PAGES.has(next)) {
    try {
      sessionStorage.setItem(SS_BOARD_LEFT_AT, String(Date.now()));
    } catch {
      /* private mode */
    }
  }
}

function boardUnreadCount(): number {
  if (!appClient || !useLiveBoard) return 0;
  const leftAt = boardLeftAtMsForUnread();
  if (leftAt == null) return 0;
  return liveOffers.filter((row) => row.offer.created_ts * 1000 > leftAt)
    .length;
}

function currentActivePage(): string | null {
  const el = document.querySelector(".page.active") as HTMLElement | null;
  const id = el?.id ?? "";
  return id.startsWith("pg-") ? id.slice(3) : null;
}

function offerIsUnreadSinceBoardFlow(createdTsSec: number): boolean {
  const leftAt = boardLeftAtMsForUnread();
  if (leftAt == null) return false;
  return createdTsSec * 1000 > leftAt;
}

/** Light “unread”: session-only, no push — new since you left Board/thread for Home/Help/Coordinator. */
function updateBoardUnreadUi() {
  const count = boardUnreadCount();
  const cur = currentActivePage();
  const inBoardFlow = cur === "app" || cur === "thread";
  const badge = document.getElementById("navBoardBadge");
  if (badge) {
    if (!inBoardFlow && count > 0) {
      badge.textContent = count > 99 ? "99+" : String(count);
      badge.hidden = false;
    } else {
      badge.hidden = true;
    }
  }

  const hint = document.getElementById("boardNewHint");
  if (hint) {
    const live = appClient != null && useLiveBoard;
    if (live && cur === "app" && count > 0) {
      hint.hidden = false;
      hint.textContent = `${count} new on the mesh since you last left the board — matching cards have a purple edge (filters may hide some). Threads don’t clear this until you go Home, Help, or Coordinator.`;
    } else {
      hint.hidden = true;
      hint.textContent = "";
    }
  }
}

function goHelpAnchor(anchorId: string) {
  goPage("help");
  window.setTimeout(() => {
    document.getElementById(anchorId)?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  }, 120);
}

/** After posting, show Step 3 (board) so “it landed” is obvious. */
function scrollFlowToStep3() {
  document.querySelectorAll(".flow-strip .fs").forEach((f) => f.classList.remove("active"));
  const third = document.querySelector(".flow-strip .fs:nth-child(3)");
  third?.classList.add("active");
  document.getElementById("step3")?.scrollIntoView({ behavior: "smooth", block: "start" });
}

function goPage(pg: string) {
  recordBoardFlowLeave(previousPage, pg);
  previousPage = pg;

  document.querySelectorAll(".page").forEach((p) => p.classList.remove("active"));
  document.querySelectorAll(".nl").forEach((n) => n.classList.remove("active"));
  document.getElementById(`pg-${pg}`)?.classList.add("active");
  const nl = document.getElementById(`nl-${pg}`);
  if (nl) nl.classList.add("active");
  window.scrollTo(0, 0);

  if (pg === "app") {
    try {
      if (!sessionStorage.getItem(SS_BOARD_LEFT_AT)) {
        sessionStorage.setItem(SS_BOARD_LEFT_AT, String(Date.now()));
      }
    } catch {
      /* private mode */
    }
  }

  updateDayToDayHints();
  updateBoardUnreadUi();
  if (pg === "thread") void refreshThreadPanel();
  if (pg === "coord")
    void loadCoordStats().catch((e) => {
      console.error(e);
      toast(e instanceof Error ? e.message : String(e), "warn");
    });
}

function toast(msg: string, type: "info" | "ok" | "warn" = "info") {
  const area = document.getElementById("toastArea");
  if (!area) return;
  const el = document.createElement("div");
  el.className = `toast ${type}`;
  el.textContent = msg;
  area.appendChild(el);
  const visibleMs = type === "warn" ? 5000 : 3000;
  window.setTimeout(() => {
    el.style.animation = "tOut .35s ease forwards";
    window.setTimeout(() => el.remove(), 350);
  }, visibleMs);
}

/** Browsers often omit `error` on WebSocket error events — Holochain client then appends " - undefined". */
function formatAppWebsocketConnectError(e: unknown): string {
  const raw = e instanceof Error ? e.message : String(e);
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const isLocalPage =
    /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/i.test(origin);
  const onDoorstep = /doorstep\.social/i.test(origin);

  if (raw.endsWith(" - undefined")) {
    const base = raw.slice(0, -" - undefined".length);
    let hint: string;
    if (isLocalPage) {
      hint =
        " Often the conductor rejects the page Origin: add http://127.0.0.1:5173 and http://localhost:5173 to the app interface allowed_origins (then re-attach the interface), or open this UI from the same HTTPS origin you configured.";
    } else if (onDoorstep) {
      hint =
        ` In the browser: set App URL to ${bakedAppWsUrl() || "wss://your-host.example/ws"}, then Connect again. Organizer: allowed_origins must include this page's origin; re-attach the app interface after changing that.`;
    } else {
      hint =
        " Check App URL (wss), TLS, and that the app interface allows this page’s origin.";
    }
    return `${base} (no browser error detail)${hint}`;
  }
  if (
    raw.includes("pending requests") ||
    raw.includes("client closed with")
  ) {
    const doorstepLine = onDoorstep
      ? ` Confirm App URL is ${bakedAppWsUrl() || "wss://your-host.example/ws"}. `
      : "";
    const id0 =
      raw.includes("request id: 0") || raw.includes("request id:0")
        ? "`request id: 0` is `app_info` right after authenticate — stock client sends it too fast for many WSS paths; this build delays and retries. Redeploy the UI if you still see this on the first attempt only. "
        : "";
    return `${raw} — The WebSocket closed while Holochain was answering (typical over WSS right after auth). ${id0}${doorstepLine}Use Retry, or wait a few seconds. If it persists, raise nginx/proxy read timeouts or check the conductor.`;
  }
  return raw;
}

/** Second Connect without closing the first socket can confuse the client; clear UI so codes aren’t stale. */
async function closeExistingAppWebsocket(): Promise<void> {
  const prev = appClient;
  if (!prev) return;
  appClient = null;
  useLiveBoard = false;
  setConnectedUi(false);
  try {
    await closeAppWebsocketTransport(prev);
  } catch {
    /* ignore */
  }
}

async function connectCore(
  nick: string,
  url: URL,
  token: number[],
  kind: "demo" | "pilot" | "baked",
) {
  toast("Connecting…", "info");
  const gen = ++doConnectGeneration;
  try {
    await closeExistingAppWebsocket();
    if (gen !== doConnectGeneration) return;
    clearConnectCodeFields();
    applyConnectCodesGeneration++;
    const connectSignal = createConnectAbortSignal(300_000);
    const newClient = await appWebsocketConnectWithRetry(
      url,
      token,
      connectSignal,
    );
    if (gen !== doConnectGeneration) {
      void closeAppWebsocketTransport(newClient).catch(() => {});
      return;
    }
    appClient = newClient;
    lastAppSession = { url: new URL(url.href), token: [...token] };
    applySigningForConnectKind(kind);
    // Prefer cache from the handshake (avoids a second `app_info` that often 1005s on WSS).
    let info = appClient.cachedAppInfo;
    if (!info) {
      try {
        info = await appClient.appInfo();
      } catch {
        throw new Error(
          "App info missing after connect (unexpected). Try Connect again.",
        );
      }
    }
    if (gen !== doConnectGeneration) return;
    const infoRec = info as Record<string, unknown>;
    let agentStr = formatConnectAgentDisplay(appClient, infoRec);
    let dnaStr = formatConnectDnaDisplay(infoRec);
    ({ agentStr, dnaStr } = enrichConnectCodesFromProvisionedCell(
      appClient,
      infoRec,
      agentStr,
      dnaStr,
    ));
    if (!agentStr) agentStr = formatAgentPubKeyFromClient(appClient);
    if (!agentStr || !dnaStr) {
      try {
        const full = await appClient.appInfo();
        if (gen !== doConnectGeneration) return;
        if (full) {
          const rec = full as Record<string, unknown>;
          let a = formatConnectAgentDisplay(appClient, rec);
          let d = formatConnectDnaDisplay(rec);
          ({ agentStr: a, dnaStr: d } = enrichConnectCodesFromProvisionedCell(
            appClient,
            rec,
            a,
            d,
          ));
          if (!a) a = formatAgentPubKeyFromClient(appClient);
          agentStr = a;
          dnaStr = d;
          appClient.cachedAppInfo = full;
        }
      } catch (e) {
        console.warn("[Connect] appInfo() retry for codes failed", e);
      }
    }
    if (gen !== doConnectGeneration) return;
    applyConnectCodeFields(agentStr, dnaStr);
    if (!agentStr && !dnaStr) {
      const ci = cellInfoAsRecord(infoRec.cell_info ?? infoRec.cellInfo);
      console.warn("[Connect] ID and APP codes empty after handshake", {
        infoKeys: Object.keys(infoRec),
        cellRoles: ci ? Object.keys(ci) : [],
        hasMyPubKey:
          (appClient as unknown as { myPubKey?: unknown }).myPubKey != null,
      });
    }
    if (gen !== doConnectGeneration) return;
    sessionStorage.setItem("covenant_nick", nick);
    try {
      sessionStorage.setItem("covenant_connect_mode", kind);
    } catch {
      /* private mode */
    }
    connectKind = kind;
    syncPilotPackPersistence(kind);
    setConnectedUi(true, nick);
    useLiveBoard = true;
    clearResilienceBannerAfterHealthyConnect();
    toast(
      kind === "demo"
        ? hasDualDemoCredentials()
          ? isPublicDemoOnlySite()
            ? "You’re on the demo board. You can ask, offer, and reply here. Want a second demo neighbor? Open Advanced in Step 1 and this tab can reconnect."
            : "Connected to the demo board. This tab can ask, offer, and reply. Want a second demo neighbor? Use the Advanced switch or open the extra-tab links."
          : isPublicDemoOnlySite()
            ? "You’re on the demo board. You can ask, offer, and reply here; posts created in this browser count as yours."
            : "Connected to the shared demo — everyone in demo uses the same sandbox identity."
        : "Connected! The board can show real posts.",
      "ok",
    );
    maybeShowPilotPackNudgeAfterRealConnect(kind);
    void refreshNeighborDisplayMapFromEdge();
    void bindEdgePubkeyAfterConnect();
    try {
      await refreshOffers();
      if (gen !== doConnectGeneration) return;
      void refreshCoordinatorLists();
    } catch (e) {
      if (gen !== doConnectGeneration) return;
      console.error("[Connect] board refresh after handshake", e);
      toast(
        e instanceof Error ? e.message : String(e),
        "warn",
      );
    }
  } catch (e) {
    if (gen !== doConnectGeneration) return;
    appClient = null;
    useLiveBoard = false;
    lastAppSession = null;
    connectKind = "none";
    setConnectedUi(false);
    console.error("[Connect]", e);
    toast(formatAppWebsocketConnectError(e), "warn");
  }
}

function syncPilotPackPersistence(kind: "demo" | "pilot" | "baked"): void {
  const cb = document.getElementById(
    "rememberPilotOnDevice",
  ) as HTMLInputElement | null;
  if (kind === "demo") return;
  if (!cb?.checked) {
    try {
      localStorage.removeItem(LS_PILOT_PACK_KEY);
    } catch {
      /* private mode */
    }
    return;
  }
  if (!lastAppSession) return;
  const urlEl = document.getElementById("appUrl") as HTMLInputElement | null;
  const tokEl = document.getElementById(
    "pilotInterfaceToken",
  ) as HTMLTextAreaElement | null;
  const zomeEl = document.getElementById(
    "pilotZomeSigning",
  ) as HTMLTextAreaElement | null;
  const nickEl = document.getElementById("nickname") as HTMLInputElement | null;
  const interfaceTokenJson =
    tokEl?.value?.trim() || JSON.stringify(lastAppSession.token);
  const zomeSigningJson = zomeEl?.value?.trim() || "";
  const pack: StoredPilotPackV1 = {
    v: 1,
    appUrl: urlEl?.value?.trim() || lastAppSession.url.href,
    interfaceTokenJson,
    zomeSigningJson,
    nick: nickEl?.value?.trim() || "",
    kind: kind === "pilot" ? "pilot" : "baked",
  };
  try {
    localStorage.setItem(LS_PILOT_PACK_KEY, JSON.stringify(pack));
  } catch {
    /* quota / private mode */
  }
}

function restorePilotPackFromStorage(): void {
  if (isPublicDemoOnlySite()) return;
  try {
    const raw = localStorage.getItem(LS_PILOT_PACK_KEY);
    if (!raw) return;
    const p = JSON.parse(raw) as Partial<StoredPilotPackV1>;
    if (p.v !== 1 || typeof p.interfaceTokenJson !== "string") return;
    const appUrlEl = document.getElementById("appUrl") as HTMLInputElement | null;
    const tok = document.getElementById(
      "pilotInterfaceToken",
    ) as HTMLTextAreaElement | null;
    const zome = document.getElementById(
      "pilotZomeSigning",
    ) as HTMLTextAreaElement | null;
    const nick = document.getElementById("nickname") as HTMLInputElement | null;
    const cb = document.getElementById(
      "rememberPilotOnDevice",
    ) as HTMLInputElement | null;
    if (p.appUrl && appUrlEl) appUrlEl.value = p.appUrl;
    if (tok) tok.value = p.interfaceTokenJson;
    if (zome && typeof p.zomeSigningJson === "string")
      zome.value = p.zomeSigningJson;
    if (nick && p.nick && !nick.value.trim()) nick.value = p.nick;
    if (cb) cb.checked = true;
  } catch {
    /* bad JSON */
  }
}

function exportPilotPackFile(): void {
  const url =
    (document.getElementById("appUrl") as HTMLInputElement | null)?.value?.trim() ||
    bakedAppWsUrl();
  let interfaceTokenJson = (
    document.getElementById("pilotInterfaceToken") as HTMLTextAreaElement | null
  )?.value?.trim();
  let zomeSigningJson = (
    document.getElementById("pilotZomeSigning") as HTMLTextAreaElement | null
  )?.value?.trim();
  const nick =
    (document.getElementById("nickname") as HTMLInputElement | null)?.value?.trim() ||
    "";
  const envTok = parseAppToken();
  if (!interfaceTokenJson && envTok)
    interfaceTokenJson = JSON.stringify(envTok);
  const zEnv = import.meta.env.VITE_ZOME_SIGNING_CREDENTIALS;
  if (!zomeSigningJson?.trim() && zEnv) zomeSigningJson = String(zEnv);
  if (!interfaceTokenJson) {
    toast(
      "Nothing to save yet — connect once, or paste what your organizer sent, then try again.",
      "warn",
    );
    return;
  }
  const pack = {
    v: 1 as const,
    appUrl: url || "",
    interfaceTokenJson,
    zomeSigningJson: zomeSigningJson || "",
    nick,
  };
  const blob = new Blob([JSON.stringify(pack, null, 2)], {
    type: "application/json",
  });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "doorstep-pilot-pack.json";
  a.click();
  URL.revokeObjectURL(a.href);
  toast("Backup saved — treat it like a password.", "ok");
  try {
    localStorage.setItem(LS_PACK_NUDGE_ACK, "1");
  } catch {
    /* */
  }
  dismissPilotPackNudge();
}

function importPilotPackFile(ev: Event): void {
  if (isPublicDemoOnlySite()) {
    toast("Personal pilot sign-in isn’t open on this site yet.", "info");
    return;
  }
  const input = ev.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    input.value = "";
    try {
      const p = JSON.parse(String(reader.result)) as {
        v?: number;
        appUrl?: string;
        interfaceTokenJson?: string;
        zomeSigningJson?: string;
        nick?: string;
      };
      if (p.v !== 1 || typeof p.interfaceTokenJson !== "string") {
        toast("That file doesn’t look like a Doorstep backup (v1).", "warn");
        return;
      }
      const appUrlEl = document.getElementById("appUrl") as HTMLInputElement | null;
      const tok = document.getElementById(
        "pilotInterfaceToken",
      ) as HTMLTextAreaElement | null;
      const zome = document.getElementById(
        "pilotZomeSigning",
      ) as HTMLTextAreaElement | null;
      const nick = document.getElementById("nickname") as HTMLInputElement | null;
      const cb = document.getElementById(
        "rememberPilotOnDevice",
      ) as HTMLInputElement | null;
      if (p.appUrl && appUrlEl) appUrlEl.value = p.appUrl;
      if (tok) tok.value = p.interfaceTokenJson;
      if (zome) zome.value = typeof p.zomeSigningJson === "string" ? p.zomeSigningJson : "";
      if (nick && p.nick) nick.value = p.nick;
      if (cb) cb.checked = true;
      toast("Backup loaded — tap Connect as me.", "ok");
    } catch {
      toast("Could not read that JSON file.", "warn");
    }
  };
  reader.readAsText(file);
}

function forgetPilotPackOnDevice(): void {
  try {
    localStorage.removeItem(LS_PILOT_PACK_KEY);
  } catch {
    /* */
  }
  const cb = document.getElementById(
    "rememberPilotOnDevice",
  ) as HTMLInputElement | null;
  if (cb) cb.checked = false;
  const tok = document.getElementById(
    "pilotInterfaceToken",
  ) as HTMLTextAreaElement | null;
  const zome = document.getElementById(
    "pilotZomeSigning",
  ) as HTMLTextAreaElement | null;
  if (tok) tok.value = "";
  if (zome) zome.value = "";
  toast("Cleared saved sign-in data on this browser.", "ok");
}

/** Paste YOUR ticket + optional signing JSON so you are a distinct agent (Alice vs Bob) from the cohort / demo. */
async function doConnect() {
  if (isPublicDemoOnlySite() && !launcherConnectEligible()) {
    toast(
      "This browser build is demo-only — tap Try a demo board.",
      "info",
    );
    return;
  }
  const nick = (document.getElementById("nickname") as HTMLInputElement).value.trim();
  if (!nick) {
    toast("Type a nickname first (just what people see)", "info");
    return;
  }
  const pilotRaw = (
    document.getElementById("pilotInterfaceToken") as HTMLTextAreaElement | null
  )?.value?.trim();
  let token: number[] | undefined;
  let kind: "pilot" | "baked";
  if (pilotRaw) {
    token = parseJsonNumberArrayTicket(pilotRaw, "Pilot ticket");
    if (!token) return;
    kind = "pilot";
  } else {
    token = parseAppToken();
    if (!token) {
      toast(
        isPublicDemoOnlySite()
          ? "Paste what your organizer sent below, use Try a demo board, or use a build that already includes a join code."
          : "Paste what your organizer sent below, use Try shared demo, or use a build that already includes a join code.",
        "warn",
      );
      return;
    }
    kind = "baked";
  }
  const url = appWsUrl();
  if (!url) {
    toast(
      "Add the board address in the box above (your organizer may use ws:// or wss://).",
      "warn",
    );
    return;
  }
  await connectCore(nick, url, token, kind);
}

/** Host-configured sandbox: same ticket + signing for every visitor who tries the UI. */
async function doConnectDemo() {
  const nick = (document.getElementById("nickname") as HTMLInputElement).value.trim();
  if (!nick) {
    toast("Type a nickname first (just what people see)", "info");
    return;
  }
  const rawTok = demoAppInterfaceTokenRaw();
  if (!rawTok?.trim()) {
    toast(
      "Shared demo isn’t configured yet. Your host adds the demo ticket when building the site (see Doorstep env docs).",
      "info",
    );
    return;
  }
  const token = parseJsonNumberArrayTicket(
    rawTok,
    "Demo ticket (build config)",
  );
  if (!token) return;
  const ws =
    (getDemoPersona() === "helper"
      ? import.meta.env.VITE_DEMO_HELPER_APP_WS_URL?.trim()
      : undefined) ||
    import.meta.env.VITE_DEMO_APP_WS_URL?.trim() ||
    bakedAppWsUrl();
  if (!ws) {
    toast("No WebSocket URL for demo (host configuration).", "warn");
    return;
  }
  let url: URL;
  try {
    url = new URL(ws);
  } catch {
    toast("Demo WebSocket URL is invalid.", "warn");
    return;
  }
  await connectCore(nick, url, token, "demo");
}

function retryConnect() {
  try {
    if (sessionStorage.getItem("covenant_connect_mode") === "demo") {
      void doConnectDemo();
      return;
    }
  } catch {
    /* private mode */
  }
  void doConnect();
}

async function copyAppUrl() {
  const el = document.getElementById("appUrl") as HTMLInputElement;
  const v = el?.value ?? "";
  try {
    await navigator.clipboard.writeText(v);
    toast("Board address copied", "ok");
  } catch {
    toast(v, "info");
  }
}

async function copyInviteLink() {
  const url = window.location.href;
  try {
    await navigator.clipboard.writeText(url);
    toast("Link copied — send it to neighbors", "ok");
  } catch {
    toast(url, "info");
  }
}

async function refreshOffers() {
  if (!appClient || !useLiveBoard) return;
  const reg = (
    document.getElementById("boardRegionFilter") as HTMLInputElement
  )?.value?.trim();
  try {
    liveOffers = await callZome<OfferSummary[]>(
      "list_open_offers",
      reg?.length ? reg : null,
    );
    boardLastRefreshedMs = Date.now();
    updateBoardRefreshMeta();
    renderBoard();
  } catch (e) {
    toast(e instanceof Error ? e.message : String(e), "warn");
  }
}

function setKind(k: "offer" | "need") {
  selectedKind = k;
  const ko = document.getElementById("kindOffer");
  const kn = document.getElementById("kindNeed");
  if (ko) ko.className = "kind-card" + (k === "offer" ? " so" : "");
  if (kn) kn.className = "kind-card" + (k === "need" ? " sn" : "");
}

async function sendPost() {
  const title = (document.getElementById("postTitle") as HTMLInputElement).value.trim();
  if (!title) {
    toast(
      isPublicDemoOnlySite()
        ? "Add a short line: what you need or what you’re offering."
        : "Give your post a title",
      "info",
    );
    return;
  }
  if (!appClient) {
    toast(
      isPublicDemoOnlySite()
        ? "Join the board first (Step 1 — Try a demo board)."
        : "Connect first (Step 1)",
      "info",
    );
    return;
  }
  let region = (document.getElementById("postRegion") as HTMLInputElement).value.trim();
  if (!region) {
    if (isPublicDemoOnlySite()) {
      region = SIMPLE_BOARD_DEFAULT_REGION;
    } else {
      toast("Add an area name (like your neighborhood)", "info");
      return;
    }
  }
  const body = (document.getElementById("postBody") as HTMLTextAreaElement).value.trim();
  const contact = (document.getElementById("postContact") as HTMLInputElement).value.trim();
  const crisis = (document.getElementById("crisisCheck") as HTMLInputElement).checked;
  const expires_ts = Math.floor(Date.now() / 1000) + 86_400 * 7;
  try {
    const createdRoot = await callZome<Uint8Array>("create_offer_or_need", {
      kind: selectedKind === "offer" ? KIND_OFFER : 1,
      crisis_mode: crisis,
      region_code: region,
      title,
      body,
      contact_hint: contact,
      tags: selectedTagString(),
      expires_ts,
    });
    if (usesSharedDemoIdentity()) {
      rememberDemoOwnPost(coerceHoloHashBytes(createdRoot));
    }
    toast("Posted — on your board below; neighbors see it as the mesh syncs.", "ok");
    (document.getElementById("postTitle") as HTMLInputElement).value = "";
    (document.getElementById("postBody") as HTMLTextAreaElement).value = "";
    (document.getElementById("crisisCheck") as HTMLInputElement).checked = false;
    document.querySelectorAll(".ctag").forEach((c) => c.classList.remove("sel"));
    await refreshOffers();
    scrollFlowToStep3();
    void refreshCoordinatorLists();
  } catch (e) {
    toast(e instanceof Error ? e.message : String(e), "warn");
  }
}

function setFilter(f: typeof boardFilter, el: HTMLElement) {
  boardFilter = f;
  document.querySelectorAll(".fpill").forEach((p) => p.classList.remove("af"));
  el.classList.add("af");
  renderBoard();
}

function openThreadClick(ev: MouseEvent) {
  const el = ev.currentTarget as HTMLElement;
  const csv = el.dataset.root;
  if (csv) openThreadFromCsv(csv);
  else goPage("thread");
}

function openThreadFromCsv(csv: string) {
  threadRoot = csvToRoot(csv);
  goPage("thread");
}

function setThreadShellLive(on: boolean) {
  document.querySelector(".thread-shell")?.classList.toggle("live-thread", on);
}

function emptyThreadBlurb(): string {
  return isPublicDemoOnlySite()
    ? "Try a demo board on the Board tab, then open a card. Chat, mark done, and short thanks save for this session."
    : "Connect, then open a card from the board. Chats, “done,” and thank-yous save in your app on your device.";
}

function resetEmptyThreadTimeline() {
  const box = document.getElementById("threadEvents");
  if (!box) return;
  const msg = isPublicDemoOnlySite()
    ? "After Try a demo board, open a post. You’ll see: someone says yes, chat, mark done, thanks."
    : "Connect and open a post from the board. Then you’ll see the story: post, someone says yes, chat, done, thank-yous.";
  box.innerHTML = `<div class="te"><div class="te-av av-sys"><svg width="12" height="12" viewBox="0 0 12 12" fill="none"><circle cx="6" cy="6" r="4.5" stroke="#94a3b8" stroke-width=".9"/></svg></div><div class="te-body"><div class="te-msg sys">${escapeAttr(msg)}</div></div></div>`;
}

function resetThreadLcbarPlaceholder() {
  const el = document.querySelector(".thread-shell .lcbar");
  if (!el) return;
  if (isPublicDemoOnlySite()) {
    el.innerHTML =
      '<div class="lcs done"><div class="lcs-dot"></div><div class="lcs-name">Posted</div><div class="lcs-desc">You opened this thread</div></div><div class="lcs pend"><div class="lcs-dot"></div><div class="lcs-name">Taken</div><div class="lcs-desc">—</div></div><div class="lcs pend"><div class="lcs-dot"></div><div class="lcs-name">In progress</div><div class="lcs-desc">—</div></div><div class="lcs pend"><div class="lcs-dot"></div><div class="lcs-name">Completed</div><div class="lcs-desc">—</div></div><div class="lcs pend"><div class="lcs-dot"></div><div class="lcs-name">Thanks</div><div class="lcs-desc">—</div></div>';
    return;
  }
  el.innerHTML =
    '<div class="lcs done"><div class="lcs-dot"></div><div class="lcs-name">Posted</div><div class="lcs-desc">You opened this thread</div></div><div class="lcs pend"><div class="lcs-dot"></div><div class="lcs-name">Accepted</div><div class="lcs-desc">—</div></div><div class="lcs pend"><div class="lcs-dot"></div><div class="lcs-name">In progress</div><div class="lcs-desc">—</div></div><div class="lcs pend"><div class="lcs-dot"></div><div class="lcs-name">Fulfilled</div><div class="lcs-desc">—</div></div><div class="lcs pend"><div class="lcs-dot"></div><div class="lcs-name">Attested</div><div class="lcs-desc">—</div></div>';
}

function resetThreadPanelsForMarketing() {
  const fulfillLbl = document.getElementById("fulfillSection");
  const fulfillPanel = document.getElementById("threadFulfillPanel");
  const attestLbl = document.getElementById("attestSection");
  const attestPanel = document.getElementById("threadAttestPanel");
  const fh = document.getElementById("fulfillHint");
  for (const el of [fulfillLbl, fulfillPanel, attestLbl, attestPanel]) {
    if (el) el.style.display = "";
  }
  const formRow = fulfillPanel?.querySelector(".faction");
  if (formRow instanceof HTMLElement) formRow.style.display = "";
  if (fh)
    fh.textContent =
      "Either person can tap the buttons below when it’s time.";
}

function paintThreadChrome(
  sum: OfferSummary,
  acc: AcceptanceSummary | null,
  hasAttestation: boolean,
  isAuthor: boolean,
  attestationCount: number,
) {
  const o = sum.offer;
  const acceptorLabel = acc ? agentLabel(acc.acceptor) : null;
  const simpleThread = isPublicDemoOnlySite();
  const lblTaken = simpleThread ? "Taken" : "Accepted";
  const lblDone = simpleThread ? "Completed" : "Fulfilled";
  const lblThanks = simpleThread ? "Thanks" : "Thank-yous";
  const lc = document.querySelector(".thread-shell .lcbar");
  if (lc) {
    const step = (cls: string, name: string, desc: string) =>
      `<div class="lcs ${cls}"><div class="lcs-dot"></div><div class="lcs-name">${escapeAttr(name)}</div><div class="lcs-desc">${escapeAttr(desc)}</div></div>`;
    if (o.status === STATUS_CANCELLED) {
      const cx = simpleThread ? "Closed" : "Cancelled";
      const cxD = simpleThread
        ? "This post was closed"
        : "This thread was cancelled";
      lc.innerHTML =
        step("done", "Posted", "Was on the board") +
        step("pend", cx, cxD) +
        step("pend", "—", "—") +
        step("pend", "—", "—") +
        step("pend", "—", "—");
    } else {
      let s1 = "done",
        s2 = "pend",
        s3 = "pend",
        s4 = "pend",
        s5 = "pend";
      const accDesc = acceptorLabel ?? "—";
      if (o.status === STATUS_OPEN) {
        s2 = s3 = s4 = s5 = "pend";
      } else if (o.status === STATUS_COMMITTED) {
        s2 = "done";
        s3 = "cur";
        s4 = s5 = "pend";
      } else if (o.status === STATUS_IN_PROGRESS) {
        s2 = s3 = "done";
        s4 = "cur";
        s5 = "pend";
      } else if (o.status === STATUS_FULFILLED) {
        s2 = s3 = s4 = "done";
        s5 = hasAttestation ? "done" : "cur";
      }
      lc.innerHTML =
        step(s1, "Posted", "On the board") +
        step(s2, lblTaken, accDesc) +
        step(
          s3,
          "In progress",
          o.status >= STATUS_IN_PROGRESS ? "Coordinating" : "—",
        ) +
        step(s4, lblDone, o.status === STATUS_FULFILLED ? "Recorded" : "—") +
        step(s5, lblThanks, hasAttestation ? "Someone wrote one" : "Optional");
    }
  }

  const poster = sum.author ? agentLabel(sum.author) : "Poster";
  const accep = acceptorLabel ?? "—";
  const role1 =
    o.kind === KIND_OFFER ? "Posted the offer" : "Posted the need";
  const role2 =
    o.kind === KIND_OFFER ? "Taking it up" : "Offering help";
  const fpNodes = document.querySelectorAll(".fparties .fp-node");
  if (fpNodes.length >= 2) {
    const a0 = fpNodes[0].querySelector(".fp-av");
    const n0 = fpNodes[0].querySelector(".fp-name");
    const r0 = fpNodes[0].querySelector(".fp-role");
    const a1 = fpNodes[1].querySelector(".fp-av");
    const n1 = fpNodes[1].querySelector(".fp-name");
    const r1 = fpNodes[1].querySelector(".fp-role");
    if (a0) a0.textContent = poster.slice(0, 2).toUpperCase();
    if (n0) n0.textContent = poster;
    if (r0) r0.textContent = role1;
    if (a1) a1.textContent = accep !== "—" ? accep.slice(0, 2).toUpperCase() : "—";
    if (n1) n1.textContent = accep;
    if (r1) r1.textContent = role2;
  }

  const otherParty =
    isAuthor && acc
      ? agentLabel(acc.acceptor)
      : !isAuthor && sum.author
        ? agentLabel(sum.author)
        : "the other party";
  const attestTitle = document.querySelector(".attest-title");
  if (attestTitle)
    attestTitle.textContent = `Leave a note about ${otherParty}`;
  const aname = document.querySelector(".aabout .aname");
  const aav = document.querySelector(".aabout .aav");
  const athread = document.querySelector(".aabout .athread");
  if (aname) aname.textContent = otherParty;
  if (aav)
    aav.textContent = otherParty.slice(0, 2).toUpperCase();
  if (athread) {
    const st = statusLabel(o.status);
    athread.textContent = `re: ${o.title} · ${o.region_code} · ${st}`;
  }
  const aexisting = document.querySelector(".aexisting");
  if (aexisting) {
    const n = attestationCount;
    if (simpleThread) {
      aexisting.innerHTML = `<strong>${n}</strong> thanks<br>on this thread`;
    } else {
      aexisting.innerHTML = `<strong>${n}</strong> thank-you note${n !== 1 ? "s" : ""}<br>on this thread`;
    }
  }
  const fh = document.getElementById("fulfillHint");
  if (fh) {
    if (o.status === STATUS_FULFILLED) {
      fh.textContent = simpleThread
        ? "Marked completed — see above. You can add a thanks note below."
        : "Marked done — see the story above. You can add a thank-you note below.";
    } else if (
      o.status === STATUS_COMMITTED ||
      o.status === STATUS_IN_PROGRESS
    ) {
      fh.textContent = simpleThread
        ? "Either person can mark this completed when the help really happened."
        : "Either person can mark this done when the help really happened.";
    } else {
      fh.textContent = simpleThread
        ? "After someone says they’ll help, both of you can mark it completed here."
        : "After someone accepts this post, both sides can mark fulfilled here.";
    }
  }

  const fulfillLbl = document.getElementById("fulfillSection");
  const fulfillPanel = document.getElementById("threadFulfillPanel");
  const attestLbl = document.getElementById("attestSection");
  const attestPanel = document.getElementById("threadAttestPanel");
  const showFulfill =
    o.status === STATUS_COMMITTED ||
    o.status === STATUS_IN_PROGRESS ||
    o.status === STATUS_FULFILLED;
  const showAttest = o.status === STATUS_FULFILLED;
  const setVis = (el: HTMLElement | null, show: boolean) => {
    if (!el) return;
    el.style.display = show ? "" : "none";
  };
  setVis(fulfillLbl, showFulfill);
  setVis(fulfillPanel, showFulfill);
  setVis(attestLbl, showAttest);
  setVis(attestPanel, showAttest);
  const formRow = fulfillPanel?.querySelector(".faction");
  if (formRow instanceof HTMLElement) {
    formRow.style.display =
      o.status === STATUS_FULFILLED ? "none" : "";
  }
}

function pilotOpenMeshSetup() {
  goPage("app");
  window.setTimeout(() => {
    document.getElementById("step2")?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
    (document.getElementById("postRegion") as HTMLInputElement | null)?.focus();
  }, 120);
}

function pilotSeeMeshActivity() {
  goPage("coord");
}

function coordOfflineNudgeHint() {
  goPage("app");
  toast(
    "Open a thread from the board where someone already said yes — then use the chat there.",
    "info",
  );
}

function openThreadFromCoordList(ev: MouseEvent) {
  ev.stopPropagation();
  const csv = (ev.currentTarget as HTMLElement).dataset.root;
  if (csv) openThreadFromCsv(csv);
}

async function renderThreadTimeline(sum: OfferSummary) {
  const box = document.getElementById("threadEvents");
  if (!box || !threadRoot || !appClient) return;
  const o = sum.offer;
  const poster = sum.author ? agentLabel(sum.author) : "author";
  try {
    const [acc, ful, atts, replies] = await Promise.all([
      callZome<AcceptanceSummary | null>(
        "get_acceptance_summary",
        threadRoot,
      ),
      callZome<FulfillmentSummary | null>(
        "get_fulfillment_summary",
        threadRoot,
      ),
      callZome<AttestationSummary[]>(
        "list_attestation_summaries",
        threadRoot,
      ),
      callZome<ThreadReplySummary[]>("list_thread_replies", threadRoot),
    ]);
    const isAuthor = isOfferMineForUi(
      sum.author,
      threadRoot,
      appClient.myPubKey,
    );
    paintThreadChrome(
      sum,
      acc,
      atts.length > 0,
      isAuthor,
      atts.length,
    );
    setThreadShellLive(true);
    const simpleTl = isPublicDemoOnlySite();
    const savedLine = simpleTl
      ? `Saved with your group · ${statusLabel(o.status)}`
      : `Saved in the network · status: ${statusLabel(o.status)}`;
    const takenWord = simpleTl ? "taken" : "accepted";
    const doneWord = simpleTl ? "completed" : "fulfilled";
    const rows: string[] = [];
    rows.push(
      `<div class="te"><div class="te-av av-pu">${escapeAttr(poster.slice(0, 2).toUpperCase())}</div><div class="te-body"><div class="te-who">${escapeAttr(poster)} <em>· posted</em></div><div class="te-msg">${escapeAttr(o.body || o.title)}</div><div class="te-time">${fmtThreadTime(o.created_ts)}</div></div></div>`,
    );
    rows.push(
      `<div class="te"><div class="te-av av-sys"><svg width="12" height="12" viewBox="0 0 12 12" fill="none"><circle cx="6" cy="6" r="4.5" stroke="#94a3b8" stroke-width=".9"/><line x1="6" y1="3.5" x2="6" y2="6.5" stroke="#94a3b8" stroke-width="1" stroke-linecap="round"/><circle cx="6" cy="8.2" r=".65" fill="#94a3b8"/></svg></div><div class="te-body"><div class="te-msg sys">${escapeAttr(savedLine)}</div><div class="te-time">${fmtThreadTime(o.created_ts)}</div></div></div>`,
    );
    if (acc) {
      const who = agentLabel(acc.acceptor);
      rows.push(
        `<div class="te"><div class="te-av av-ac">${escapeAttr(who.slice(0, 2).toUpperCase())}</div><div class="te-body"><div class="te-who">${escapeAttr(who)} <em>· ${escapeAttr(takenWord)}</em></div><div class="te-msg">Someone said yes to helping.</div><div class="te-time">${fmtThreadTime(acc.created_ts)}</div></div></div>`,
      );
    }
    if (o.status === STATUS_IN_PROGRESS && acc) {
      rows.push(
        `<div class="te"><div class="te-av av-sys"><svg width="12" height="12" viewBox="0 0 12 12" fill="none"><circle cx="6" cy="6" r="4.5" stroke="#94a3b8" stroke-width=".9"/></svg></div><div class="te-body"><div class="te-msg sys">Marked as in progress</div><div class="te-time">—</div></div></div>`,
      );
    }
    if (ful) {
      const who = agentLabel(ful.author);
      const doneP = simpleTl
        ? "Done — saved on this thread."
        : "Done — saved as part of this thread.";
      rows.push(
        `<div class="te"><div class="te-av av-ac">${escapeAttr(who.slice(0, 2).toUpperCase())}</div><div class="te-body"><div class="te-who">${escapeAttr(who)} <em>· ${escapeAttr(doneWord)}</em></div><div class="te-msg">${escapeAttr(ful.note)}</div><div class="te-time">${fmtThreadTime(ful.created_ts)}</div><div class="te-accepted"><svg width="15" height="15" viewBox="0 0 15 15" fill="none"><circle cx="7.5" cy="7.5" r="6" stroke="#4ade80" stroke-width=".9"/><path d="M5 7.5l2 2 3.5-3.5" stroke="#4ade80" stroke-width="1.1" stroke-linecap="round" stroke-linejoin="round"/></svg><p>${escapeAttr(doneP)}</p></div></div></div>`,
      );
    }
    for (const a of atts) {
      const who = agentLabel(a.author);
      const val = a.kind === 0 ? "positive" : "neutral";
      const thanksLbl = simpleTl ? "thanks" : "thank-you";
      rows.push(
        `<div class="te"><div class="te-av av-ac">${escapeAttr(who.slice(0, 2).toUpperCase())}</div><div class="te-body"><div class="te-who">${escapeAttr(who)} <em>· ${escapeAttr(thanksLbl)} (${escapeAttr(val)})</em></div><div class="te-msg">${escapeAttr(a.note)}</div><div class="te-time">${fmtThreadTime(a.created_ts)}</div></div></div>`,
      );
    }
    for (const r of replies) {
      const who = agentLabel(r.author);
      rows.push(
        `<div class="te"><div class="te-av av-pu">${escapeAttr(who.slice(0, 2).toUpperCase())}</div><div class="te-body"><div class="te-who">${escapeAttr(who)} <em>· thread</em></div><div class="te-msg">${escapeAttr(r.body)}</div><div class="te-time">${fmtThreadTime(r.created_ts)}</div></div></div>`,
      );
    }
    if (
      o.status === STATUS_COMMITTED ||
      o.status === STATUS_IN_PROGRESS
    ) {
      const fulfillNudge = simpleTl
        ? "When you’re done, mark completed below — either person can tap."
        : "When you are done, mark fulfilled below — both parties can submit.";
      const fulfillBtn = simpleTl
        ? "Ready to mark completed ✓"
        : "Ready to mark fulfilled ✓";
      rows.push(
        `<div class="te"><div class="te-av av-sys"><svg width="12" height="12" viewBox="0 0 12 12" fill="none"><circle cx="6" cy="6" r="4.5" stroke="#94a3b8" stroke-width=".9"/></svg></div><div class="te-body"><div class="te-msg sys">${escapeAttr(fulfillNudge)}</div><div class="te-time">—</div><div class="te-action-card"><div class="tac-label">THREAD STATUS</div><div class="tac-btns"><button type="button" class="btn btn-ok btn-sm" onclick="window.scrollToFulfill()">${escapeAttr(fulfillBtn)}</button></div></div></div></div>`,
      );
    }
    box.innerHTML = rows.join("");
  } catch (e) {
    box.innerHTML = `<div class="te"><div class="te-body"><div class="te-msg sys">${escapeAttr(e instanceof Error ? e.message : String(e))}</div></div></div>`;
  }
}

async function refreshThreadPanel() {
  const titleEl = document.getElementById("threadTitle");
  const bodyEl = document.getElementById("threadBody");
  const pillsEl = document.getElementById("threadPills");
  const actions = document.getElementById("threadActions");
  if (!threadRoot || !appClient) {
    setThreadShellLive(false);
    resetEmptyThreadTimeline();
    resetThreadLcbarPlaceholder();
    resetThreadPanelsForMarketing();
    if (titleEl) titleEl.textContent = "Open a post from the board";
    if (bodyEl)
      bodyEl.textContent = emptyThreadBlurb();
    if (pillsEl) pillsEl.innerHTML = "";
    if (actions) actions.innerHTML = "";
    return;
  }
  try {
    const sum = await callZome<OfferSummary | null>("get_offer_latest", threadRoot);
    if (!sum) {
      toast("Couldn’t load that post", "warn");
      setThreadShellLive(false);
      resetEmptyThreadTimeline();
      resetThreadLcbarPlaceholder();
      resetThreadPanelsForMarketing();
      return;
    }
    const o = sum.offer;
    const me = appClient.myPubKey;
    const isAuthor = isOfferMineForUi(sum.author, threadRoot, me);
    if (titleEl) titleEl.textContent = o.title;
    if (bodyEl) {
      const contact =
        o.contact_hint?.trim() &&
        `\n\nContact: ${o.contact_hint.trim()}`;
      bodyEl.textContent = (o.body || "—") + (contact || "");
    }
    if (pillsEl) {
      const kind = o.kind === KIND_OFFER ? "offer" : "need";
      pillsEl.innerHTML = `<span class="pill ${kind === "offer" ? "p-offer" : "p-need"}">${kind}</span>${o.crisis_mode ? '<span class="pill p-crisis">⚠ urgent</span>' : ""}${o.tags ? `<span class="pill p-cat">${escapeAttr(o.tags)}</span>` : ""}<span class="pill p-reg">${escapeAttr(o.region_code)}</span><span class="pill" style="background:var(--wa-d);color:var(--wa);border-radius:999px;padding:.16rem .48rem;font-size:.6rem;font-weight:500">${escapeAttr(statusLabel(o.status))}</span>`;
    }
    if (actions) {
      const csv = rootToCsv(threadRoot);
      let html = "";
      if (o.status === STATUS_OPEN) {
        if (isAuthor) {
          html += `<button class="btn btn-gh btn-sm" type="button" data-act="cancel" data-root="${csv}">Cancel post</button>`;
        } else {
          html += `<button class="btn btn-ac btn-sm" type="button" data-act="accept" data-root="${csv}">Accept / respond</button>`;
        }
      }
      if (o.status === STATUS_COMMITTED) {
        html += `<button class="btn btn-pu btn-sm" type="button" data-act="progress" data-root="${csv}">Mark in progress</button>`;
      }
      if (o.status === STATUS_COMMITTED || o.status === STATUS_IN_PROGRESS) {
        html += `<button class="btn btn-ok btn-sm" type="button" data-act="fulfill" data-root="${csv}">Mark done (form below)</button>`;
      }
      if (!isAuthor && o.status !== STATUS_CANCELLED) {
        html += `<button class="btn btn-gh btn-sm" type="button" data-act="report" data-root="${csv}">Report concern</button>`;
      }
      actions.innerHTML = html;
      actions.querySelectorAll("button[data-act]").forEach((btn) => {
        btn.addEventListener("click", threadActionClick);
      });
    }
    await renderThreadTimeline(sum);
  } catch (e) {
    toast(e instanceof Error ? e.message : String(e), "warn");
  }
}

function escapeAttr(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
}

async function threadActionClick(ev: Event) {
  const btn = ev.currentTarget as HTMLButtonElement;
  const act = btn.dataset.act;
  const csv = btn.dataset.root;
  if (!csv || !act) return;
  const root = csvToRoot(csv);
  try {
    if (act === "accept") {
      if (guardDemoSelfInteraction(root, "accept")) return;
      await callZome("accept_offer", root);
      toast("Accepted", "ok");
    } else if (act === "progress") {
      await callZome("mark_in_progress", root);
      toast("Marked as in progress", "ok");
    } else if (act === "cancel") {
      await callZome("cancel_offer", root);
      toast("Post cancelled", "ok");
      threadRoot = null;
      await refreshOffers();
      void refreshCoordinatorLists();
      goPage("app");
      return;
    } else if (act === "report") {
      const reason = window.prompt(
        "Describe the concern (saved with this post so adults can review):",
      );
      if (!reason?.trim()) {
        toast("Report cancelled", "info");
        return;
      }
      await callZome("create_report", {
        offer_root_hash: root,
        reason: reason.trim(),
      });
      toast("Report submitted", "ok");
    } else if (act === "fulfill") {
      document.getElementById("fulfillSection")?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
      return;
    }
    await refreshOffers();
    await refreshThreadPanel();
    void refreshCoordinatorLists();
  } catch (e) {
    toast(e instanceof Error ? e.message : String(e), "warn");
  }
}

async function acceptOfferFromBoard(csv: string, ev: MouseEvent) {
  ev.stopPropagation();
  if (!appClient) {
    toast("Connect first", "info");
    return;
  }
  const root = csvToRoot(csv);
  if (guardDemoSelfInteraction(root, "accept")) return;
  try {
    await callZome("accept_offer", root);
    toast("Accepted ✓", "ok");
    await refreshOffers();
    void refreshCoordinatorLists();
  } catch (e) {
    toast(e instanceof Error ? e.message : String(e), "warn");
  }
}

async function cancelOfferFromBoard(csv: string, ev: MouseEvent) {
  ev.stopPropagation();
  if (!appClient) {
    toast("Connect first", "info");
    return;
  }
  if (!window.confirm("Cancel this post? Only works if nobody has accepted yet.")) {
    return;
  }
  try {
    await callZome("cancel_offer", csvToRoot(csv));
    toast("Post cancelled", "ok");
    await refreshOffers();
    void refreshCoordinatorLists();
  } catch (e) {
    toast(e instanceof Error ? e.message : String(e), "warn");
  }
}

function renderBoard() {
  const q = (
    document.getElementById("searchInput") as HTMLInputElement
  )?.value?.toLowerCase() ?? "";
  const el = document.getElementById("postList");
  if (!el) return;

  if (!useLiveBoard || !appClient) {
    const list = DEMO_POSTS.filter((p) => {
      if (boardFilter === "offer" && p.kind !== "offer") return false;
      if (boardFilter === "need" && p.kind !== "need") return false;
      if (boardFilter === "crisis" && !p.crisis) return false;
      if (
        q &&
        !p.title.toLowerCase().includes(q) &&
        !p.body.toLowerCase().includes(q)
      )
        return false;
      return true;
    });
    if (!list.length) {
      el.innerHTML =
        '<div style="text-align:center;padding:2rem;color:var(--dim);font-size:.82rem">No posts match (demo data).</div>';
      updateBoardUnreadUi();
      return;
    }
    el.innerHTML = list
      .map((p) => {
        const dc = `depth-${Math.min(p.depth, 4)}`;
        const avs = p.responders
          .map((r) => `<div class="depth-av">${r}</div>`)
          .join("");
        const st = demoPostStatusSpan(p.status);
        const trustM = demoBoardTrustMeta(p.trust);
        const dr =
          p.depth > 0
            ? `<div class="depth-row"><div class="depth-avatars">${avs}</div><div class="depth-meta">&nbsp;${p.responses} response${p.responses !== 1 ? "s" : ""} · ${trustM}</div><div class="depth-status">${st}</div></div>`
            : `<div class="depth-row"><div class="depth-meta" style="color:var(--dim)">no responses yet · ${trustM}</div><div class="depth-status">${st}</div></div>`;
        return `<div class="pcard ${dc}${p.crisis ? " crisis" : ""}" onclick="window.openThreadClick(event)"><div class="depth-bar"><div class="depth-bar-fill"></div></div><div class="pcard-body"><div class="card-meta"><span class="pill ${p.kind === "offer" ? "p-offer" : "p-need"}">${p.kind}</span>${p.crisis ? '<span class="pill p-crisis">⚠ urgent</span>' : ""}<span class="pill p-cat">${p.cat}</span><span class="pill p-reg">${p.region}</span></div><div class="card-title">${p.title}</div><div class="card-excerpt">${p.body.length > 110 ? `${p.body.slice(0, 110)}…` : p.body}</div></div>${dr}<div class="card-actions"><button class="btn-help ${p.kind === "offer" ? "na" : "oa"}" onclick="event.stopPropagation();window.toast('Connect on the Board tab first — then you can say yes for real.','info')">${p.kind === "offer" ? "I'll take this up" : "I can help with this"}</button><span class="card-expiry">${p.expiry}</span></div></div>`;
      })
      .join("");
    updateBoardUnreadUi();
    return;
  }

  const byKind = liveOffers.filter((row) => {
    const o = row.offer;
    if (boardFilter === "offer" && o.kind !== KIND_OFFER) return false;
    if (boardFilter === "need" && o.kind === KIND_OFFER) return false;
    if (boardFilter === "crisis" && !o.crisis_mode) return false;
    return true;
  });

  const list = byKind.filter((row) => {
    const o = row.offer;
    const hay = `${o.title} ${o.body} ${o.tags}`.toLowerCase();
    if (q && !hay.includes(q)) return false;
    return true;
  });

  if (!list.length) {
    let inner: string;
    if (byKind.length === 0) {
      if (liveOffers.length === 0) {
        inner =
          connectKind === "demo"
            ? hasDualDemoCredentials()
              ? "<strong>You’re on the demo board.</strong> It’s quiet right now, so post a need or an offer in Step 2. Want to test with a second neighbor too? Open <strong>Advanced</strong> in Step 1."
              : "<strong>You’re on the demo board.</strong> It’s quiet right now, so post a need or an offer in Step 2. New demo posts can take a moment to sync; use <strong>Refresh board</strong> if you’re waiting on another neighbor."
            : "<strong>You’re connected.</strong> Nothing open on the board right now — the pilot may be quiet, or the <strong>area</strong> field above might not match how posts are labeled (try clearing it). New posts can take a moment to sync; use <strong>Refresh board</strong> or add one in Step 2.";
      } else {
        inner =
          "<strong>Nothing in this tab.</strong> Try <strong>All</strong>, or switch between Offers and Needs. Urgent only shows crisis-tagged posts.";
      }
    } else {
      inner =
        "<strong>No posts match your search.</strong> Clear the search box or try a shorter keyword.";
    }
    el.innerHTML = `<div class="board-empty">${inner}</div>`;
    updateBoardUnreadUi();
    return;
  }

  const myPk = appClient.myPubKey;
  el.innerHTML = list
    .map((row) => {
      const o = row.offer;
      const kind = o.kind === KIND_OFFER ? "offer" : "need";
      const depth = statusDepth(o);
      const dc = `depth-${Math.min(depth, 4)}`;
      const csv = rootToCsv(row.root_action_hash);
      const isMine = isOfferMineForUi(row.author, row.root_action_hash, myPk);
      const st = liveOfferStatusSpan(o.status);
      const tagPill = o.tags
        ? `<span class="pill p-cat">${escapeAttr(o.tags)}</span>`
        : "";
      const attN = row.attestation_count ?? 0;
      const dr = `<div class="depth-row"><div class="depth-meta" style="color:var(--dim)">${escapeAttr(statusLabel(o.status))} · ${attN} thank-you${attN !== 1 ? "s" : ""} · expires ${fmtExpiry(o.expires_ts)}</div><div class="depth-status">${st}</div></div>`;
      const helpBtn =
        isMine && o.status === STATUS_OPEN
          ? `<button type="button" class="btn-help oa" onclick="window.cancelOfferFromBoard('${csv}',event)">${usesSharedDemoIdentity() ? "Your post · cancel" : "Cancel post"}</button>`
          : kind === "offer"
            ? `<button type="button" class="btn-help na" onclick="window.acceptOfferFromBoard('${csv}',event)">I'll take this up</button>`
            : `<button type="button" class="btn-help oa" onclick="window.acceptOfferFromBoard('${csv}',event)">I can help with this</button>`;
      const unreadCls = offerIsUnreadSinceBoardFlow(o.created_ts)
        ? " pcard-new"
        : "";
      return `<div class="pcard ${dc}${o.crisis_mode ? " crisis" : ""}${unreadCls}" data-root="${csv}" onclick="window.openThreadClick(event)"><div class="depth-bar"><div class="depth-bar-fill"></div></div><div class="pcard-body"><div class="card-meta"><span class="pill ${kind === "offer" ? "p-offer" : "p-need"}">${kind}</span>${o.crisis_mode ? '<span class="pill p-crisis">⚠ urgent</span>' : ""}${tagPill}<span class="pill p-reg">${escapeAttr(o.region_code)}</span></div><div class="card-title">${escapeAttr(o.title)}</div><div class="card-excerpt">${o.body.length > 110 ? `${escapeAttr(o.body.slice(0, 110))}…` : escapeAttr(o.body)}</div></div>${dr}<div class="card-actions">${helpBtn}<span class="card-expiry">${fmtExpiry(o.expires_ts)}</span></div></div>`;
    })
    .join("");
  updateBoardUnreadUi();
}

function scrollToId(id: string, el: HTMLElement) {
  document.querySelectorAll(".fs").forEach((f) => f.classList.remove("active"));
  el.classList.add("active");
  document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
}

function scrollToFulfill() {
  document.getElementById("fulfillSection")?.scrollIntoView({
    behavior: "smooth",
    block: "start",
  });
  if (!appClient || !threadRoot) {
    toast("Connect and open this thread to mark it done for real", "info");
  }
}

async function doFulfill() {
  if (!appClient || !threadRoot) {
    toast("Connect and open this thread first", "info");
    return;
  }
  const note = (document.getElementById("fulfillNote") as HTMLInputElement).value.trim() || "Fulfilled";
  try {
    await callZome("mark_fulfilled", {
      offer_root_hash: threadRoot,
      note,
    });
    toast("Marked as done — saved in the app", "ok");
    await refreshOffers();
    await refreshThreadPanel();
    void refreshCoordinatorLists();
  } catch (e) {
    toast(e instanceof Error ? e.message : String(e), "warn");
  }
}

async function sendReply() {
  const inp = document.getElementById("replyInput") as HTMLTextAreaElement;
  const text = inp.value.trim();
  if (!text) {
    inp.focus();
    return;
  }
  if (!appClient || !threadRoot) {
    toast("Connect and open this thread to send a reply", "info");
    return;
  }
  if (usesSharedDemoIdentity() && isDemoOwnPostRoot(threadRoot)) {
    try {
      const sum = await callZome<OfferSummary | null>("get_offer_latest", threadRoot);
      if (sum?.offer.status === STATUS_OPEN) {
        guardDemoSelfInteraction(threadRoot, "reply");
        return;
      }
    } catch {
      guardDemoSelfInteraction(threadRoot, "reply");
      return;
    }
  }
  try {
    await callZome("create_thread_reply", {
      offer_root_hash: threadRoot,
      body: text,
    });
    inp.value = "";
    toast("Reply saved", "ok");
    await refreshThreadPanel();
  } catch (e) {
    toast(e instanceof Error ? e.message : String(e), "warn");
  }
}

function setValence(v: "pos" | "neu") {
  valence = v;
  const vPos = document.getElementById("vPos");
  const vNeu = document.getElementById("vNeu");
  if (vPos) vPos.className = "vbtn" + (v === "pos" ? " sp" : "");
  if (vNeu) vNeu.className = "vbtn" + (v === "neu" ? " sn" : "");
}

async function doAttest() {
  const inp = document.getElementById("attestText") as HTMLTextAreaElement;
  const text = inp.value.trim();
  if (!text) {
    inp.focus();
    return;
  }
  if (!appClient || !threadRoot) {
    toast("Connect and open this thread first", "info");
    return;
  }
  try {
    await callZome("create_attestation", {
      offer_root_hash: threadRoot,
      kind: valence === "pos" ? 0 : 1,
      note: text,
    });
    toast("Thank-you note saved", "ok");
    inp.value = "";
    await refreshThreadPanel();
    void refreshCoordinatorLists();
  } catch (e) {
    toast(e instanceof Error ? e.message : String(e), "warn");
  }
}

function buildDashboard() {
  const vel = document.getElementById("velBars");
  if (vel) {
    const mx = Math.max(...VEL.map((d) => d.o + d.n));
    vel.innerHTML = VEL.map((d, i) => {
      const oh = Math.round((d.o / mx) * 80);
      const nh = Math.round((d.n / mx) * 80);
      const fh = Math.round((d.f / mx) * 48);
      return `<div class="vel-col"><div class="vel-stack" style="height:80px"><div class="vel-bar-seg" style="height:${oh}px;background:var(--ac);opacity:.75;width:80%;border-radius:2px 2px 0 0"></div><div class="vel-bar-seg" style="height:${nh}px;background:var(--pu);opacity:.75;width:80%;border-radius:2px 2px 0 0"></div><div class="vel-bar-seg" style="height:${fh}px;background:var(--ok);opacity:.6;width:80%;border-radius:2px 2px 0 0"></div></div><div class="vel-day">${WLBL[i]}</div></div>`;
    }).join("");
  }
  const nwr = document.getElementById("nwrList");
  if (nwr)
    nwr.innerHTML = NWR.map(
      (n) =>
        `<div class="nwr-item ${n.heat === "hot" ? "urgent" : n.heat === "warm" ? "stale" : ""}" onclick="window.goPage('thread')"><div class="nwr-aging ${n.heat}">${n.heat === "hot" ? "!" : n.heat === "warm" ? "~" : "·"}</div><div class="nwr-body"><div class="nwr-title">${n.title}</div><div class="nwr-meta">${n.meta}</div></div><div class="nwr-age">${n.age}</div></div>`,
    ).join("");
  const atd = document.getElementById("atdGrid");
  if (atd)
    atd.innerHTML = ATD.map((w) => `<div class="atd-cell w${w}"></div>`).join("");
  const tg = document.getElementById("tgNodes");
  if (tg)
    tg.innerHTML = TGN.map(
      (n) =>
        `<div class="tg-node ${n.hub ? "hub" : n.c >= 6 ? "act" : ""}" onclick="window.toast('${n.name} · ${n.c} thank-you notes','info')"><div class="tg-av" style="background:${n.bg};color:${n.tc}">${n.i}</div><div class="tg-name">${n.name}</div><div class="tg-count">${n.c}</div></div>`,
    ).join("");
  const ot = document.getElementById("otList");
  if (ot)
    ot.innerHTML = OT.map(
      (o) =>
        `<div class="ot-item"><span class="ot-stage ot-s-${o.stage.slice(0, 3)}">${o.stage}</span><div class="ot-body"><div class="ot-title">${o.title}</div><div class="ot-meta">${o.meta}</div></div><div class="ot-age">${o.age}</div>${o.nudge ? `<span class="ot-nudge" onclick="event.stopPropagation();window.coordOfflineNudgeHint()">nudge</span>` : ""}</div>`,
    ).join("");
}

function paintCoordinatorStatCards(s: CoordinatorStats) {
  const setN = (id: string, v: number | string) => {
    const n = document.getElementById(id);
    if (n) n.textContent = String(v);
  };
  setN("coordStatOpen", s.open_total);
  setN("coordStatNeeds", s.open_needs);
  setN("coordStatFulfilled", s.fulfilled);
  setN("coordStatInflight", s.accepted_in_flight);
  setN("coordStatAttest", s.attestation_entries_total);
  setN("coordStatCrisis", s.open_crisis);
}

function renderAttestationHeatmap(weeks: number[] | undefined) {
  const atd = document.getElementById("atdGrid");
  if (!atd) return;
  const w = weeks && weeks.length >= 12 ? weeks.slice(0, 12) : null;
  if (!w) {
    atd.innerHTML = ATD.map((x) => `<div class="atd-cell w${x}"></div>`).join(
      "",
    );
    return;
  }
  const mx = Math.max(1, ...w);
  atd.innerHTML = w
    .map((c) => {
      const intensity =
        mx <= 0 ? 0 : Math.min(4, Math.ceil((c / mx) * 4));
      return `<div class="atd-cell w${intensity}"></div>`;
    })
    .join("");
}

function renderAttestorLeaderboardLive(rows: AttestorRank[] | undefined) {
  const tg = document.getElementById("tgNodes");
  if (!tg) return;
  if (!rows?.length) {
    tg.innerHTML =
      '<div style="padding:1rem;color:var(--dim);font-size:.8rem">No thank-you notes in this area yet.</div>';
    return;
  }
  tg.innerHTML = rows
    .map((r, i) => {
      const label = agentLabel(r.author);
      const ini = escapeAttr(label.slice(0, 2).toUpperCase());
      const hub = i === 0 && r.count >= 2;
      const act = !hub && r.count >= 2;
      return `<div class="tg-node ${hub ? "hub" : act ? "act" : ""}"><div class="tg-av" style="background:var(--ac-d);color:var(--ac)">${ini}</div><div class="tg-name">${escapeAttr(label)}</div><div class="tg-count">${r.count}</div></div>`;
    })
    .join("");
}

function renderCoordinatorHealthGrid(s: CoordinatorStats) {
  const el = document.getElementById("coordHealthGrid");
  if (!el) return;
  const total =
    s.open_total + s.accepted_in_flight + s.fulfilled + s.cancelled;
  const last =
    s.hours_since_last_post != null
      ? `${s.hours_since_last_post}h ago`
      : "—";
  const oldNeed =
    s.hours_oldest_open_need != null
      ? `${s.hours_oldest_open_need}h`
      : "no open needs";
  const crisis = `${s.open_crisis} open`;
  const avg =
    s.avg_accept_hours != null
      ? `~${s.avg_accept_hours.toFixed(1)}h`
      : "—";
  const att = `${s.attestation_entries_total} thank-you notes`;
  el.innerHTML = `<div class="hs-card"><div class="hs-icon">📡</div><div class="hs-label">Posts counted</div><div class="hs-val">${total} total</div><div class="hs-signal hs-ok">● in this filter</div></div><div class="hs-card"><div class="hs-icon">⏱</div><div class="hs-label">Last new post</div><div class="hs-val">${last}</div><div class="hs-signal ${s.hours_since_last_post != null && s.hours_since_last_post < 72 ? "hs-ok" : "hs-info"}">● ${s.hours_since_last_post != null && s.hours_since_last_post < 72 ? "recent" : "quiet"}</div></div><div class="hs-card"><div class="hs-icon">🙋</div><div class="hs-label">Oldest open need</div><div class="hs-val">${oldNeed}</div><div class="hs-signal ${s.hours_oldest_open_need != null && s.hours_oldest_open_need > 72 ? "hs-warn" : "hs-ok"}">● ${s.hours_oldest_open_need != null && s.hours_oldest_open_need > 72 ? "check it" : "ok"}</div></div><div class="hs-card"><div class="hs-icon">⚠</div><div class="hs-label">Urgent posts</div><div class="hs-val">${crisis}</div><div class="hs-signal ${s.open_crisis > 0 ? "hs-warn" : "hs-ok"}">● ${s.open_crisis > 0 ? "check board" : "none"}</div></div><div class="hs-card"><div class="hs-icon">🤝</div><div class="hs-label">Avg time to “yes”</div><div class="hs-val">${avg}</div><div class="hs-signal hs-info">● from post to accept</div></div><div class="hs-card"><div class="hs-icon">✅</div><div class="hs-label">Thank-you notes</div><div class="hs-val">${att}</div><div class="hs-signal hs-ok">● on threads</div></div>`;
}

async function refreshCoordinatorLists(): Promise<boolean> {
  const vel = document.getElementById("velBars");
  const nwr = document.getElementById("nwrList");
  const ot = document.getElementById("otList");
  if (!vel || !nwr || !ot) return false;
  if (!appClient) {
    buildDashboard();
    return true;
  }
  const reg = (
    document.getElementById("boardRegionFilter") as HTMLInputElement
  )?.value?.trim();
  const regArg = reg?.length ? reg : null;
  try {
    const [all, s] = await Promise.all([
      callZome<OfferSummary[]>("list_offer_summaries_all", regArg),
      callZome<CoordinatorStats>("get_coordinator_stats", regArg),
    ]);
    paintCoordinatorStatCards(s);
    renderAttestationHeatmap(s.attestation_weeks_12);
    renderAttestorLeaderboardLive(s.attestor_leaderboard);
    renderCoordinatorHealthGrid(s);
    const statusLine = document.getElementById("coordStatusLine");
    if (statusLine) {
      const avg =
        s.avg_accept_hours != null
          ? `${s.avg_accept_hours.toFixed(1)}h avg accept`
          : "no accept sample yet";
      statusLine.textContent = `Open “I can help” posts: ${s.open_offers} · cancelled: ${s.cancelled} · ${avg} · ${new Date().toLocaleTimeString()}`;
    }
    const buckets = Array.from({ length: 8 }, () => ({ o: 0, n: 0, f: 0 }));
    for (const row of all) {
      const slot = weekSlotFromCreated(row.offer.created_ts);
      if (slot === null) continue;
      if (row.offer.kind === KIND_OFFER) buckets[slot].o++;
      else buckets[slot].n++;
      if (row.offer.status === STATUS_FULFILLED) buckets[slot].f++;
    }
    const mx = Math.max(
      1,
      ...buckets.map((d) => d.o + d.n + Math.ceil(d.f * 0.6)),
    );
    vel.innerHTML = buckets
      .map((d, i) => {
        const oh = Math.round((d.o / mx) * 80);
        const nh = Math.round((d.n / mx) * 80);
        const fh = Math.round((d.f / mx) * 48);
        return `<div class="vel-col"><div class="vel-stack" style="height:80px"><div class="vel-bar-seg" style="height:${oh}px;background:var(--ac);opacity:.75;width:80%;border-radius:2px 2px 0 0"></div><div class="vel-bar-seg" style="height:${nh}px;background:var(--pu);opacity:.75;width:80%;border-radius:2px 2px 0 0"></div><div class="vel-bar-seg" style="height:${fh}px;background:var(--ok);opacity:.6;width:80%;border-radius:2px 2px 0 0"></div></div><div class="vel-day">${WLBL[i]}</div></div>`;
      })
      .join("");

    const needsOpen = all
      .filter(
        (r) => r.offer.kind !== KIND_OFFER && r.offer.status === STATUS_OPEN,
      )
      .sort((a, b) => a.offer.created_ts - b.offer.created_ts);
    if (!needsOpen.length) {
      nwr.innerHTML =
        '<div style="padding:1rem;color:var(--dim);font-size:.8rem">No open “need help” posts for this area.</div>';
    } else {
      nwr.innerHTML = needsOpen
        .map((r) => {
          const csv = rootToCsv(r.root_action_hash);
          const age = fmtRelativeAge(r.offer.created_ts);
          const sec = Math.max(
            0,
            Math.floor(Date.now() / 1000) - r.offer.created_ts,
          );
          const heat =
            r.offer.crisis_mode || sec > 2 * 86_400
              ? "hot"
              : sec > 86_400
                ? "warm"
                : "cool";
          const meta = `${escapeAttr(r.offer.region_code)}${r.offer.tags ? ` · ${escapeAttr(r.offer.tags)}` : ""}`;
          return `<div class="nwr-item ${heat === "hot" ? "urgent" : heat === "warm" ? "stale" : ""}" data-root="${csv}" onclick="window.openThreadFromCoordList(event)"><div class="nwr-aging ${heat}">${heat === "hot" ? "!" : heat === "warm" ? "~" : "·"}</div><div class="nwr-body"><div class="nwr-title">${escapeAttr(r.offer.title)}</div><div class="nwr-meta">${meta}</div></div><div class="nwr-age">${age}</div></div>`;
        })
        .join("");
    }

    const inflight = all
      .filter(
        (r) =>
          r.offer.status === STATUS_COMMITTED ||
          r.offer.status === STATUS_IN_PROGRESS,
      )
      .sort((a, b) => b.offer.created_ts - a.offer.created_ts);
    if (!inflight.length) {
      ot.innerHTML =
        '<div style="padding:1rem;color:var(--dim);font-size:.8rem">No threads waiting to finish.</div>';
    } else {
      ot.innerHTML = inflight
        .map((r) => {
          const stage =
            r.offer.status === STATUS_IN_PROGRESS
              ? "in progress"
              : "accepted";
          const csv = rootToCsv(r.root_action_hash);
          return `<div class="ot-item" data-root="${csv}" onclick="window.openThreadFromCoordList(event)" style="cursor:pointer"><span class="ot-stage ot-s-acc">${escapeAttr(stage)}</span><div class="ot-body"><div class="ot-title">${escapeAttr(r.offer.title)}</div><div class="ot-meta">${escapeAttr(r.offer.region_code)} · ${fmtRelativeAge(r.offer.created_ts)}</div></div><div class="ot-age">${fmtRelativeAge(r.offer.created_ts)}</div></div>`;
        })
        .join("");
    }
    return true;
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    toast(msg, "warn");
    return false;
  }
}

async function loadCoordStats() {
  const badge = document.getElementById("coordRegionBadge");
  const meta = document.getElementById("coordPilotMeta");
  const statusLine = document.getElementById("coordStatusLine");
  const reg = (
    document.getElementById("boardRegionFilter") as HTMLInputElement
  )?.value?.trim();
  if (badge) badge.textContent = reg?.length ? reg : "All areas";
  if (meta)
    meta.textContent = reg?.length
      ? `Only posts in this area`
      : `Same area box as the board (when you type one)`;

  const setN = (id: string, v: number | string) => {
    const n = document.getElementById(id);
    if (n) n.textContent = String(v);
  };

  if (!appClient) {
    setN("coordStatOpen", "—");
    setN("coordStatNeeds", "—");
    setN("coordStatFulfilled", "—");
    setN("coordStatInflight", "—");
    setN("coordStatAttest", "—");
    setN("coordStatCrisis", "—");
    if (statusLine)
      statusLine.textContent =
        "Connect on the Board tab to load these numbers.";
    buildDashboard();
    return;
  }

  const ok = await refreshCoordinatorLists();
  if (!ok && statusLine) {
    statusLine.textContent = "Couldn’t load numbers — see the message popup.";
  }
}

function clientDownloadFromConfig():
  | { href: string; download?: string; external: boolean }
  | null {
  const fromMeta = document
    .querySelector('meta[name="client-download-url"]')
    ?.getAttribute("content")
    ?.trim();
  const fromVite = (import.meta.env.VITE_CLIENT_DOWNLOAD_URL || "").trim();
  const explicit = fromMeta || fromVite;
  if (!explicit) return null;
  try {
    const u = new URL(explicit, window.location.href);
    const external = u.origin !== window.location.origin;
    const name = u.pathname.split("/").filter(Boolean).pop() || "download";
    return { href: u.href, download: external ? undefined : name, external };
  } catch {
    return null;
  }
}

async function downloadSelf() {
  const target = clientDownloadFromConfig();
  if (target) {
    const a = document.createElement("a");
    a.href = target.href;
    a.rel = "noopener noreferrer";
    if (target.external) {
      a.target = "_blank";
      a.click();
      toast("Opened the download link in a new tab.", "ok");
    } else {
      if (target.download) a.download = target.download;
      a.click();
      toast("Starting download…", "ok");
    }
    return;
  }

  if (!import.meta.env.DEV) {
    const webhapp = new URL(
      "./artifacts/doorstep.webhapp",
      window.location.href
    ).href;
    try {
      const r = await fetch(webhapp, { method: "HEAD", cache: "no-store" });
      if (r.ok) {
        const a = Object.assign(document.createElement("a"), {
          href: webhapp,
          download: "doorstep.webhapp",
        });
        a.click();
        toast(
          "Downloading doorstep.webhapp — open it in your desktop Doorstep / Kangaroo app, or keep using this website.",
          "ok"
        );
        return;
      }
    } catch {
      /* same-origin only; ignore */
    }
  }

  const html = `<!DOCTYPE html>\n${document.documentElement.outerHTML}`;
  const a = Object.assign(document.createElement("a"), {
    href: URL.createObjectURL(new Blob([html], { type: "text/html" })),
    download: "covenant-ui-snapshot.html",
  });
  a.click();
  URL.revokeObjectURL(a.href);
  toast(
    "Saved an offline HTML snapshot (Connect still needs the live app or a desktop bundle).",
    "ok"
  );
}

function toggleCat(el: HTMLElement) {
  el.classList.toggle("sel");
}

Object.assign(window, {
  goPage,
  goHelpAnchor,
  dismissResilienceBanner,
  dismissPilotPackNudge,
  showLandJoinPath,
  goForOrganizers,
  doConnect,
  doConnectDemo,
  retryConnect,
  copyAppUrl,
  copyInviteLink,
  setKind,
  toggleCat,
  sendPost,
  setFilter,
  renderBoard,
  refreshOffers,
  openThreadClick,
  acceptOfferFromBoard,
  cancelOfferFromBoard,
  openThreadFromCoordList,
  scrollToId,
  scrollToFulfill,
  doFulfill,
  sendReply,
  setValence,
  doAttest,
  buildDashboard,
  toast,
  downloadSelf,
  pilotOpenMeshSetup,
  pilotSeeMeshActivity,
  coordOfflineNudgeHint,
  exportPilotPackFile,
  forgetPilotPackOnDevice,
});

declare global {
  interface Window {
    goPage: typeof goPage;
    goHelpAnchor: typeof goHelpAnchor;
    dismissResilienceBanner: typeof dismissResilienceBanner;
    doConnect: typeof doConnect;
    doConnectDemo: typeof doConnectDemo;
    retryConnect: typeof retryConnect;
    exportPilotPackFile: typeof exportPilotPackFile;
    forgetPilotPackOnDevice: typeof forgetPilotPackOnDevice;
    openThreadClick: typeof openThreadClick;
    acceptOfferFromBoard: typeof acceptOfferFromBoard;
    toast: typeof toast;
    dismissPilotPackNudge: typeof dismissPilotPackNudge;
    showLandJoinPath: typeof showLandJoinPath;
    goForOrganizers: typeof goForOrganizers;
  }
}

const viteWs = bakedAppWsUrl();
if (viteWs) {
  const appUrlEl = document.getElementById("appUrl") as HTMLInputElement | null;
  if (appUrlEl) appUrlEl.value = viteWs;
}
void refreshAppUrlFromDevEnvFile();
applyEdgeSessionFromUrl();

const urlDemoPersonaApplied = applyDemoPersonaFromUrl();
const nickInput = document.getElementById("nickname") as HTMLInputElement | null;
if (nickInput && !urlDemoPersonaApplied) {
  const savedNick = sessionStorage.getItem("covenant_nick")?.trim();
  if (savedNick) nickInput.value = savedNick;
} else if (nickInput && urlDemoPersonaApplied && !nickInput.value.trim()) {
  nickInput.value = defaultDemoNicknameForPersona(getDemoPersona());
}

/** Public site mode from build env: demo-only vs full Connect/pilot UI; optional QA prefills when full mode is on. */
function applyConnectStep1LaunchState(): void {
  const demoOnly = isPublicDemoOnlySite();
  const launcherOn = launcherConnectEligible();
  /** TEMP: public demo board hides Connect as me unless this build sets `VITE_SHOW_CONNECT_AS_ME=true`. */
  const showConnectAsMeOnDemoBoard =
    import.meta.env.VITE_SHOW_CONNECT_AS_ME === "true";

  applyLauncherFirstBanner();
  applyDemoOnlyPublicChrome(demoOnly);

  const extras = document.getElementById("step1PersonalPilotExtras");
  if (extras) extras.hidden = demoOnly;

  const hintPrimary = document.getElementById("step1ConnHintPrimary");
  if (hintPrimary) hintPrimary.hidden = demoOnly;

  const btnCopy = document.getElementById("btnCopyAppUrl");
  if (btnCopy) btnCopy.hidden = demoOnly;

  const appUrlRow = document.getElementById("step1AppUrlRow");
  if (appUrlRow) appUrlRow.hidden = demoOnly && Boolean(bakedAppWsUrl());

  const sub = document.getElementById("step1Subtitle");
  if (sub) {
    if (demoOnly) {
      if (hasDualDemoCredentials()) {
        sub.innerHTML =
          launcherOn && showConnectAsMeOnDemoBoard
            ? "<strong>Desktop:</strong> Connect in your app if you use it. <strong>Here:</strong> nickname + <strong>Try a demo board</strong>. Need a second demo neighbor? Open <strong>Advanced</strong>."
            : launcherOn
              ? "<strong>Desktop:</strong> use Connect inside your app. <strong>Here:</strong> nickname + <strong>Try a demo board</strong>. Open <strong>Advanced</strong> only if you want a second demo neighbor."
              : "Pick a <strong>nickname</strong> and <strong>Try a demo board</strong>. Want to test a second demo neighbor? Open <strong>Advanced</strong> below.";
      } else if (launcherOn) {
        sub.innerHTML = showConnectAsMeOnDemoBoard
          ? "<strong>Desktop:</strong> nickname + Connect in the app when you need it. <strong>This page:</strong> nickname + <strong>Try a demo board</strong> to preview."
          : "<strong>Desktop:</strong> use Connect inside your app. <strong>This page:</strong> nickname + <strong>Try a demo board</strong> — preview how Doorstep works.";
      } else {
        sub.innerHTML =
          "Pick a <strong>nickname</strong> and <strong>Try a demo board</strong> — see example posts and how neighbors connect. No codes to paste.";
      }
    } else {
      sub.innerHTML =
        "Join once. <strong>Desktop app?</strong> Usually nickname + Connect. <strong>Website only?</strong> Your organizer shares the rest (or Try a demo board to practice).";
    }
  }

  const btnMe = document.getElementById(
    "btnConnectAsMe",
  ) as HTMLButtonElement | null;
  if (btnMe) {
    if (demoOnly) {
      btnMe.hidden = !showConnectAsMeOnDemoBoard;
      btnMe.disabled = false;
      btnMe.removeAttribute("title");
    } else {
      btnMe.hidden = false;
      btnMe.disabled = false;
      btnMe.removeAttribute("title");
    }
  }

  const tok = document.getElementById(
    "pilotInterfaceToken",
  ) as HTMLTextAreaElement | null;
  const zome = document.getElementById(
    "pilotZomeSigning",
  ) as HTMLTextAreaElement | null;
  if (!demoOnly) {
    if (tok) {
      tok.disabled = false;
      tok.placeholder =
        "Long number list from your organizer, like [12,34,…] — skip if you use only the desktop app.";
    }
    if (zome) {
      zome.disabled = false;
      zome.placeholder =
        "Second block from your organizer, if they sent one — otherwise leave empty.";
    }
  }

  const banner = document.getElementById("pilotComingSoonBanner");
  if (banner) banner.hidden = true;

  const personaDetails = document.getElementById("demoPersonaDetails");
  if (personaDetails instanceof HTMLElement) {
    personaDetails.hidden = !hasDualDemoCredentials();
  }

  const personaRow = document.getElementById("demoPersonaRow");
  if (personaRow instanceof HTMLElement) {
    personaRow.hidden = false;
    if (hasDualDemoCredentials()) {
      const p = getDemoPersona();
      document
        .querySelectorAll<HTMLInputElement>('input[name="demoPersona"]')
        .forEach((r) => {
          r.checked = r.value === p;
        });
    }
  }

  const demoBrowser = document.getElementById("demoPersonaBrowserOnly");
  if (demoBrowser instanceof HTMLElement) {
    if (hasDualDemoCredentials() && typeof window !== "undefined") {
      demoBrowser.hidden = false;
      const uNeed = new URL(window.location.href);
      uNeed.searchParams.set("demo_persona", "needhelp");
      const uHelp = new URL(window.location.href);
      uHelp.searchParams.set("demo_persona", "helper");
      demoBrowser.innerHTML =
        "<strong>Optional second neighbor:</strong> open " +
        `<a href="${uNeed.href}" target="_blank" rel="noopener noreferrer">Needs help in new tab</a> · ` +
        `<a href="${uHelp.href}" target="_blank" rel="noopener noreferrer">Can help in new tab</a>` +
        " — each tab keeps its own role. In <em>this</em> tab you can also switch above and we reconnect automatically.";
    } else {
      demoBrowser.hidden = true;
      demoBrowser.textContent = "";
    }
  }

  const ni = document.getElementById("nickname") as HTMLInputElement | null;
  if (ni && demoOnly) {
    if (hasDualDemoCredentials()) {
      ni.placeholder =
        "Name others see (defaults: demo_needhelp / demo_helper)";
      if (!ni.value.trim())
        ni.value = defaultDemoNicknameForPersona(getDemoPersona());
    } else {
      ni.placeholder = "Name others see (default: demo_guest — change if you like)";
      if (!ni.value.trim()) ni.value = "demo_guest";
    }
  }

  if (
    import.meta.env.VITE_TEST_PREFILL_DEMO === "true" &&
    !demoOnly &&
    import.meta.env.VITE_DEMO_APP_INTERFACE_TOKEN?.trim()
  ) {
    const dt = String(import.meta.env.VITE_DEMO_APP_INTERFACE_TOKEN).trim();
    const dz = import.meta.env.VITE_DEMO_ZOME_SIGNING_CREDENTIALS?.trim();
    if (tok && !tok.value.trim()) tok.value = dt;
    if (zome && dz && !zome.value.trim()) zome.value = String(dz);
    if (nickInput && !nickInput.value.trim()) nickInput.value = "demo_guest";
  }

  applySimplePublicBoardChrome(demoOnly);
  syncStep1EdgeAuthPanelVisibility(demoOnly);
}

/** On public demo builds: human flow labels, hide wire-up fields, shorten the post form. Restores defaults when `demoOnly` is false. */
function applySimplePublicBoardChrome(demoOnly: boolean): void {
  const setText = (id: string, text: string) => {
    const el = document.getElementById(id);
    if (el) el.textContent = text;
  };
  if (demoOnly) {
    setText("flowStep1Name", "Join");
    setText("flowStep1Sub", "Your neighborhood board");
    setText("flowStep2Name", "Offer or ask");
    setText("flowStep2Sub", "One short post");
    setText("flowStep3Name", "Neighbors");
    setText("flowStep3Sub", "Read and respond");
    setText("step1Heading", "Join your neighborhood");
    const nlab = document.getElementById("nicknameLabel");
    if (nlab) nlab.textContent = "WHAT SHOULD WE CALL YOU?";
    const agentR = document.getElementById("step1AgentRow");
    const dnaR = document.getElementById("step1DnaRow");
    if (agentR) (agentR as HTMLElement).hidden = true;
    if (dnaR) (dnaR as HTMLElement).hidden = true;
    const btnRetry = document.getElementById("btnRetryConnect");
    if (btnRetry) btnRetry.hidden = true;
    const simpRe = document.getElementById("step1SimpleReconnect");
    if (simpRe) simpRe.hidden = false;
    const disHint0 = document.getElementById("step1DisconnectedHint");
    if (disHint0) disHint0.hidden = true;
    const nu = document.getElementById("step1NewUserHint");
    if (nu) nu.hidden = true;
    const tryBtn = document.getElementById("btnTryDemo");
    if (tryBtn) tryBtn.textContent = "Try a demo board";
    const tag = document.getElementById("appTagline");
    if (tag) {
      tag.textContent =
        "Doorstep helps neighbors share skills, items, and support — privately, without a central company owning your data.";
    }
    setText("lpCardLabel", "· EXAMPLE POST ·");
    const fulfillSlab = document.querySelector("#fulfillSection span");
    if (fulfillSlab) fulfillSlab.textContent = "Mark as completed";
    const farr = document.querySelector("#threadFulfillPanel .farr-lbl");
    if (farr) farr.textContent = "completed";
    const fulBtn = document.querySelector(
      "#threadFulfillPanel .faction .btn.btn-ok",
    );
    if (fulBtn) fulBtn.textContent = "Mark completed →";
    const attestSlab = document.querySelector("#attestSection span");
    if (attestSlab) attestSlab.textContent = "Write a thanks note";
    const attestBtn = document.querySelector(
      "#threadAttestPanel .aactions .btn.btn-ac",
    );
    if (attestBtn) attestBtn.textContent = "Save thanks →";
    const xtr = document.getElementById("step2ExtraFields");
    if (xtr) (xtr as HTMLElement).hidden = true;
    setText("step2Heading", "Ask for help or offer help");
    setText("step2Sub", "A title and a short description are enough.");
    const ptl = document.getElementById("postTitleLabel");
    const pbl = document.getElementById("postBodyLabel");
    if (ptl) ptl.textContent = "WHAT DO YOU NEED OR OFFER?";
    if (pbl) pbl.textContent = "DESCRIBE IT";
    const cris = document.getElementById("crisisLabel");
    if (cris) {
      cris.textContent =
        "This is urgent — neighbors who can help will see it first.";
    }
    const sendB = document.getElementById("btnSendPost");
    if (sendB) sendB.textContent = "Post to the board →";
    setText("step3Heading", "See posts from neighbors");
    const navQ = document.getElementById("navQuickBoard");
    if (navQ) navQ.textContent = "Board →";
    const regRow0 = document.getElementById("boardRegionFilterRow");
    if (regRow0) (regRow0 as HTMLElement).hidden = true;
    const hintPrimary = document.getElementById("step1ConnHintPrimary");
    if (hintPrimary) {
      hintPrimary.innerHTML = hasDualDemoCredentials()
        ? "<strong>Try a demo board</strong> = join the shared practice board right away. Want to test two demo neighbors? Open <strong>Advanced</strong> under Step 1."
        : "<strong>Try a demo board</strong> = join the shared practice board right away. You can post a need, post an offer, and reply on neighbors’ threads.";
    }
    document.querySelectorAll("[data-thread-stage]").forEach((node) => {
      const k = node.getAttribute("data-thread-stage");
      const human: Record<string, string> = {
        posted: "Posted",
        taken: "Taken",
        progress: "In progress",
        done: "Completed",
        thanks: "Thanks",
      };
      if (k && human[k]) (node as HTMLElement).textContent = human[k];
    });
  } else {
    setText("flowStep1Name", "Connect");
    setText("flowStep1Sub", "Link the app");
    setText("flowStep2Name", "Post");
    setText("flowStep2Sub", "Offer or ask");
    setText("flowStep3Name", "Board");
    setText("flowStep3Sub", "Find & help");
    setText("step1Heading", "Connect");
    const nlab = document.getElementById("nicknameLabel");
    if (nlab) nlab.textContent = "NICKNAME";
    const agentR = document.getElementById("step1AgentRow");
    const dnaR = document.getElementById("step1DnaRow");
    if (agentR) (agentR as HTMLElement).hidden = false;
    if (dnaR) (dnaR as HTMLElement).hidden = false;
    const btnRetry = document.getElementById("btnRetryConnect");
    if (btnRetry) btnRetry.hidden = false;
    const simpRe = document.getElementById("step1SimpleReconnect");
    if (simpRe) simpRe.hidden = true;
    const disHint = document.getElementById("step1DisconnectedHint");
    if (disHint) disHint.hidden = false;
    const nu = document.getElementById("step1NewUserHint");
    if (nu) nu.hidden = false;
    const tryBtn = document.getElementById("btnTryDemo");
    if (tryBtn) tryBtn.textContent = "Try shared demo";
    const hintPrimary = document.getElementById("step1ConnHintPrimary");
    if (hintPrimary) {
      hintPrimary.innerHTML =
        "<strong>Try shared demo</strong> = look around on a shared practice board. <strong>Connect as me</strong> = your real group — desktop app or what your organizer sent.";
    }
    const appT = document.getElementById("appTagline");
    if (appT) {
      appT.textContent =
        "Helping people near you. Your data stays with you and neighbors — not a corporation.";
    }
    setText("lpCardLabel", "· LIVE FROM NORTH SIDE ·");
    const fulfillSlabF = document.querySelector("#fulfillSection span");
    if (fulfillSlabF) fulfillSlabF.textContent = "mark as fulfilled";
    const farrF = document.querySelector("#threadFulfillPanel .farr-lbl");
    if (farrF) farrF.textContent = "fulfilled";
    const fulBtnF = document.querySelector(
      "#threadFulfillPanel .faction .btn.btn-ok",
    );
    if (fulBtnF) fulBtnF.textContent = "Mark fulfilled →";
    const attestSlabF = document.querySelector("#attestSection span");
    if (attestSlabF) attestSlabF.textContent = "write a thank-you note";
    const attestBtnF = document.querySelector(
      "#threadAttestPanel .aactions .btn.btn-ac",
    );
    if (attestBtnF) attestBtnF.textContent = "Save thank-you →";
    const xtr = document.getElementById("step2ExtraFields");
    if (xtr) (xtr as HTMLElement).hidden = false;
    setText("step2Heading", "Write a post");
    setText("step2Sub", "What do you have to give, or need from neighbors?");
    const ptl = document.getElementById("postTitleLabel");
    const pbl = document.getElementById("postBodyLabel");
    if (ptl) ptl.textContent = "TITLE";
    if (pbl) pbl.textContent = "DETAILS";
    const cris = document.getElementById("crisisLabel");
    if (cris) {
      cris.textContent =
        "⚠ Mark as urgent / crisis — neighbors see this first";
    }
    const sendB = document.getElementById("btnSendPost");
    if (sendB) sendB.textContent = "Send my post →";
    setText("step3Heading", "Neighborhood board");
    const navQ2 = document.getElementById("navQuickBoard");
    if (navQ2) navQ2.textContent = "Connect →";
    const regRow1 = document.getElementById("boardRegionFilterRow");
    if (regRow1) (regRow1 as HTMLElement).hidden = false;
    document.querySelectorAll("[data-thread-stage]").forEach((node) => {
      const k = node.getAttribute("data-thread-stage");
      const full: Record<string, string> = {
        posted: "Posted",
        taken: "Accepted",
        progress: "In progress",
        done: "Fulfilled",
        thanks: "Attested",
      };
      if (k && full[k]) (node as HTMLElement).textContent = full[k];
    });
  }
}

function applyDemoOnlyPublicChrome(demoOnly: boolean): void {
  const root = document.documentElement;
  if (demoOnly) root.setAttribute("data-demo-only", "true");
  else root.removeAttribute("data-demo-only");

  const liConnect = document.getElementById("helpLiConnect");
  if (liConnect) {
    liConnect.innerHTML = demoOnly
      ? "Open <strong>Board</strong>, pick a <strong>nickname</strong>, tap <strong>Try a demo board</strong> — you’ll see how posts and replies work."
      : "Tap <strong>Connect as me</strong> (or what your organizer told you). Type a <strong>nickname</strong> others will see.";
  }
  const liOrg = document.getElementById("helpLiOrganizer");
  if (liOrg) {
    liOrg.innerHTML = demoOnly
      ? "Posts slow to show? Wait a few seconds, then use <strong>Try again</strong> under Step 1, or check Wi‑Fi."
      : "Still broken? Ask your <strong>organizer</strong> — they fix the server side.";
  }
  const helpRetry = document.getElementById("helpLiRetry");
  if (helpRetry) {
    helpRetry.innerHTML = demoOnly
      ? "Tap <strong>Try again</strong> on the Board page (Step 1), or use the yellow bar’s <strong>Board</strong> button."
      : "Tap <strong>Retry</strong> on the Board page (Step 1).";
  }
  const w = document.getElementById("helpWhatOthersSee");
  if (w) {
    w.innerHTML = demoOnly
      ? hasDualDemoCredentials()
        ? "By default the demo works like one neighborhood board: post a need, post an offer, or reply to someone else. If your host configured <strong>two demo neighbors</strong>, the Advanced switch gives you a second identity for deeper testing."
        : "On the <strong>demo board</strong>, everyone uses one practice account under the hood, but this browser still keeps track of the posts you created so you don’t accidentally respond to your own demo post."
      : "Your <strong>nickname</strong> and posts go to people in <strong>your group</strong> — not a big-company feed. On the website, your organizer may give you a <strong>one-time link or steps</strong> the first time.";
  }
  const s = document.getElementById("helpSafety");
  if (s) {
    s.innerHTML = demoOnly
      ? "<strong>Urgent</strong> in the app is <strong>not</strong> 911. Real emergency → call your local emergency number. Meet strangers in safe, public places when you can."
      : "<strong>Urgent</strong> in the app is <strong>not</strong> 911. Real emergency → call your local emergency number. Meet strangers in safe, public places when you can. Problems in the group → talk to your <strong>organizer</strong>.";
  }
  const how = document.getElementById("howCardConnectDesc");
  if (how) {
    how.textContent = demoOnly
      ? hasDualDemoCredentials()
        ? "Nickname + Try a demo board. Open Advanced only if you want a second demo neighbor."
        : "Nickname + Try a demo board — preview posts and replies. Your real group uses the same idea on their own board."
      : "Pick a nickname. Your group already set up the “wire” — app or browser, your organizer said which.";
  }
  const helpLead = document.getElementById("helpPageLead");
  if (helpLead) {
    helpLead.innerHTML = demoOnly
      ? "<strong>Doorstep</strong> is a neighborhood help board — offer or ask for help, privately to your group. This page is a <strong>demo</strong> you can click through."
      : "Doorstep is a small <strong>neighborhood help board</strong>. You and your group are on the same network — not the whole internet.";
  }
  const landLead = document.getElementById("landHeroLead");
  if (landLead) {
    landLead.innerHTML = demoOnly
      ? "Doorstep helps neighbors share skills, items, and support — <strong>privately</strong>, without a central company owning your data.<br>Try the demo board: ask for help, offer help, and reply like a real neighborhood board."
      : "A neighborhood help board — just your group. Ask for a hand, offer skills or stuff, see what neighbors posted. No endless feed from a distant company.";
  }
  const step2Priv = document.getElementById("step2PrivacyHint");
  if (step2Priv) {
    step2Priv.innerHTML = demoOnly
      ? "Only people on your group’s board see your post — not the whole internet. (The demo board is shared with everyone trying the preview.)"
      : "<strong>Privacy:</strong> Your post only goes to people in your group. It’s tied to you on the board so others can’t pretend to be you.";
  }
  const step3Lead = document.getElementById("step3BoardLead");
  if (step3Lead) {
    step3Lead.textContent = demoOnly
      ? "Below are sample posts — connect in Step 1 to load live ones. Strip = how active the thread is."
      : "Posts from people you’re connected to. The colored strip shows how busy a thread is.";
  }
  const regionInp = document.getElementById(
    "boardRegionFilter",
  ) as HTMLInputElement | null;
  if (regionInp) {
    regionInp.placeholder = demoOnly
      ? "Filter by area label (optional)"
      : "Area name (optional) — same spelling as on posts";
  }
  const siteStrip = document.getElementById("doorstep-site-strip");
  if (siteStrip instanceof HTMLElement)
    siteStrip.style.display = demoOnly ? "none" : "";
}

function applyLauncherFirstBanner(): void {
  const el = document.getElementById("launcherFirstBanner");
  if (!el) return;
  if (!launcherConnectEligible()) {
    el.hidden = true;
    return;
  }
  const showConnectAsMe =
    !isPublicDemoOnlySite() ||
    import.meta.env.VITE_SHOW_CONNECT_AS_ME === "true";
  el.hidden = !showConnectAsMe;
}

document.querySelectorAll('input[name="demoPersona"]').forEach((el) => {
  el.addEventListener("change", () => {
    if (!(el instanceof HTMLInputElement) || !el.checked) return;
    const v: DemoPersona = el.value === "helper" ? "helper" : "needhelp";
    try {
      sessionStorage.setItem(SS_DEMO_PERSONA, v);
    } catch {
      /* private mode */
    }
    const ni = document.getElementById("nickname") as HTMLInputElement | null;
    if (ni) {
      const cur = ni.value.trim();
      if (
        !cur ||
        cur === "demo_guest" ||
        cur === "demo_needhelp" ||
        cur === "demo_helper"
      ) {
        ni.value = defaultDemoNicknameForPersona(v);
        try {
          sessionStorage.setItem("covenant_nick", ni.value);
        } catch {
          /* private mode */
        }
      }
    }
    updateDayToDayHints();
    if (
      appClient != null &&
      connectKind === "demo" &&
      hasDualDemoCredentials()
    ) {
      toast("Switching demo identity…", "info");
      void doConnectDemo();
    }
  });
});

applyConnectStep1LaunchState();
restorePilotPackFromStorage();
initEdgeAuthButtonListeners();
document.getElementById("btnLandJoinOrganizer")?.addEventListener("click", () =>
  showLandJoinPath("organizer"),
);
document.getElementById("btnLandJoinExplore")?.addEventListener("click", () =>
  showLandJoinPath("explore"),
);

document.getElementById("pilotPackFile")?.addEventListener("change", (ev) => {
  importPilotPackFile(ev);
});

(() => {
  const active = document.querySelector(".page.active") as HTMLElement | null;
  const id = active?.id ?? "";
  if (id.startsWith("pg-")) previousPage = id.slice(3);
})();

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState !== "visible") return;
  if (!appClient || !useLiveBoard) return;
  void refreshOffers().then(() => {
    clearResilienceBannerAfterHealthyConnect();
  });
});

renderBoard();
buildDashboard();
updateDayToDayHints();
void refreshThreadPanel();
void refreshNeighborDisplayMapFromEdge();
