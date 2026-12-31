import {
  AppWebsocket,
  HolochainError,
  encodeHashToBase64,
  setSigningCredentials,
  WsClient,
} from "@holochain/client";
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { toast } from "sonner";
import {
  type DemoPersona,
  type OfferSummary,
  ROLE,
  ZOME,
} from "./types";

interface LauncherEnv {
  APP_INTERFACE_PORT?: number;
  APP_INTERFACE_TOKEN?: number[] | Uint8Array;
}

interface SavedConnectSession {
  kind: "demo" | "pilot" | "baked";
  nick: string;
  appUrl?: string;
  tokenJson?: string;
  zomeSigningJson?: string;
  persona?: DemoPersona;
}

interface HolochainContextValue {
  appWs: AppWebsocket | null;
  callZome: <T>(fn: string, payload: unknown) => Promise<T>;
  isConnected: boolean;
  isConnecting: boolean;
  agentPubKey: Uint8Array | null;
  agentPubKeyB64: string | null;
  connectError: string | null;
  persona: DemoPersona;
  setDemoPersona: (persona: DemoPersona) => void;
  connectDemo: (nick?: string) => Promise<void>;
  connectAsMe: (opts?: {
    nick?: string;
    appUrl?: string;
    tokenJson?: string;
    zomeSigningJson?: string;
  }) => Promise<void>;
  disconnect: () => Promise<void>;
  appWsUrl: string;
  refreshAppUrlFromDevEnvFile: () => Promise<void>;
  isPublicDemoOnly: boolean;
  /** Running inside the desktop app, which brings its own conductor and signer. */
  isDesktopApp: boolean;
  hasDualDemoCredentials: boolean;
  nickname: string;
  setNickname: (nick: string) => void;
  demoOwnPosts: Set<string>;
  rememberDemoOwnPost: (root: Uint8Array) => void;
  isDemoOwnPost: (root: Uint8Array | null | undefined) => boolean;
  isOwnPost: (summary: OfferSummary) => boolean;
}

const HolochainContext = createContext<HolochainContextValue | null>(null);

function defaultProdAppWsUrl(): string {
  if (typeof window === "undefined") return "";
  const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
  return `${protocol}//${window.location.host}/ws`;
}
const SS_DEMO_PERSONA = "covenant_demo_persona";
const SS_DEMO_OWN_POSTS = "covenant_demo_own_posts_v1";
const SS_NICK = "covenant_nick";
const SS_CONNECT_SESSION = "covenant_connect_session_v1";
const CONNECT_TIMEOUT_MS = 300_000;
const FIRST_CALL_TIMEOUT_MS = 30_000;

let doConnectGeneration = 0;
let applyConnectCodesGeneration = 0;

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = window.setTimeout(() => {
      reject(new Error(`${label} timed out after ${Math.ceil(ms / 1000)}s`));
    }, ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

function readLauncherEnv(): LauncherEnv | undefined {
  if (typeof window === "undefined") return undefined;
  return (window as unknown as { __HC_LAUNCHER_ENV__?: LauncherEnv })
    .__HC_LAUNCHER_ENV__;
}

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

function bakedAppWsUrl(): string {
  const launcherPort = readLauncherEnv()?.APP_INTERFACE_PORT;
  if (launcherPort) return `ws://localhost:${launcherPort}`;
  const v = import.meta.env.VITE_APP_WS_URL;
  if (typeof v === "string" && v.trim()) return v.trim();
  if (import.meta.env.PROD) return defaultProdAppWsUrl();
  return "";
}

/** The desktop app has one user, so it remembers the name between launches. */
function nicknameStorage(): Storage {
  return launcherConnectEligible() ? localStorage : sessionStorage;
}

function isPublicDemoOnlySite(): boolean {
  const mode = import.meta.env.VITE_PUBLIC_SITE_MODE?.trim().toLowerCase();
  if (mode === "demo") return true;
  if (mode === "full") return false;
  return import.meta.env.VITE_PERSONAL_PILOT_ENABLED === "false";
}

function hasDualDemoCredentials(): boolean {
  const a = import.meta.env.VITE_DEMO_NEEDHELP_APP_INTERFACE_TOKEN?.trim();
  const b = import.meta.env.VITE_DEMO_NEEDHELP_ZOME_SIGNING_CREDENTIALS?.trim();
  const c = import.meta.env.VITE_DEMO_HELPER_APP_INTERFACE_TOKEN?.trim();
  const d = import.meta.env.VITE_DEMO_HELPER_ZOME_SIGNING_CREDENTIALS?.trim();
  return Boolean(a && b && c && d);
}

function normalizeDemoPersonaParam(raw: string | null): DemoPersona | null {
  if (raw == null || !String(raw).trim()) return null;
  const s = String(raw).trim().toLowerCase().replace(/_/g, "").replace(/-/g, "");
  if (s === "helper") return "helper";
  if (s === "needhelp" || s === "need") return "needhelp";
  return null;
}

function getDemoPersona(): DemoPersona {
  if (!hasDualDemoCredentials()) return "needhelp";
  try {
    const v = sessionStorage.getItem(SS_DEMO_PERSONA)?.trim();
    return v === "helper" ? "helper" : "needhelp";
  } catch {
    return "needhelp";
  }
}

function setDemoPersona(persona: DemoPersona): void {
  try {
    sessionStorage.setItem(SS_DEMO_PERSONA, persona);
  } catch {
    /* private mode */
  }
}

function tokenToNumbers(t: number[] | Uint8Array): number[] {
  return [...t];
}

function demoAppInterfaceTokenRaw(persona: DemoPersona): string | undefined {
  if (hasDualDemoCredentials()) {
    const raw =
      persona === "helper"
        ? import.meta.env.VITE_DEMO_HELPER_APP_INTERFACE_TOKEN
        : import.meta.env.VITE_DEMO_NEEDHELP_APP_INTERFACE_TOKEN;
    const trimmed = raw?.trim();
    if (trimmed) return String(raw);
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

function demoZomeSigningCredentialsRaw(persona: DemoPersona): string | undefined {
  if (hasDualDemoCredentials()) {
    const raw =
      persona === "helper"
        ? import.meta.env.VITE_DEMO_HELPER_ZOME_SIGNING_CREDENTIALS
        : import.meta.env.VITE_DEMO_NEEDHELP_ZOME_SIGNING_CREDENTIALS;
    const trimmed = raw?.trim();
    if (trimmed) return String(raw);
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

/** A public site without demo credentials has nothing to connect to, so it offers the desktop app for download. */
function isDownloadSite(): boolean {
  return (
    isPublicDemoOnlySite() &&
    !launcherConnectEligible() &&
    !demoAppInterfaceTokenRaw(getDemoPersona())?.trim()
  );
}

function parseJsonNumberArrayTicket(raw: string, label: string): number[] | undefined {
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (
      !Array.isArray(parsed) ||
      !parsed.every((x) => typeof x === "number" && Number.isFinite(x))
    ) {
      toast.warning(`${label} must be a JSON array of numbers.`);
      return undefined;
    }
    return parsed as number[];
  } catch {
    toast.warning(`${label} is not valid JSON.`);
    return undefined;
  }
}

function parseAppToken(tokenJson?: string): number[] | undefined {
  const env = readLauncherEnv();
  if (env?.APP_INTERFACE_TOKEN) return tokenToNumbers(env.APP_INTERFACE_TOKEN);
  const raw = tokenJson ?? import.meta.env.VITE_APP_INTERFACE_TOKEN;
  if (!raw) return undefined;
  try {
    const arr = JSON.parse(String(raw)) as number[];
    return Array.isArray(arr) ? arr : undefined;
  } catch {
    return undefined;
  }
}

function launcherProvidesZomeSigner(): boolean {
  return (
    typeof window !== "undefined" &&
    "__HC_ZOME_CALL_SIGNER__" in (window as unknown as Record<string, unknown>)
  );
}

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
    setSigningCredentials(
      [Uint8Array.from(o.cellId0), Uint8Array.from(o.cellId1)],
      {
        capSecret: Uint8Array.from(o.capSecret),
        signingKey: Uint8Array.from(o.signingKey),
        keyPair: {
          publicKey: Uint8Array.from(o.keyPairPublic),
          privateKey: Uint8Array.from(o.keyPairPrivate),
        },
      },
    );
  } catch (error) {
    console.error("[Holochain] zome signing JSON", error);
  }
}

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

async function interruptibleSleep(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0) return;
  if (signal?.aborted) {
    throw signal.reason instanceof Error
      ? signal.reason
      : new Error(String(signal?.reason ?? "Aborted"));
  }
  await new Promise<void>((resolve, reject) => {
    const timeout = window.setTimeout(resolve, ms);
    if (!signal) return;
    const onAbort = () => {
      window.clearTimeout(timeout);
      reject(
        signal.reason instanceof Error
          ? signal.reason
          : new Error(String(signal.reason ?? "Aborted")),
      );
    };
    signal.addEventListener("abort", onAbort, { once: true });
  });
}

function abortPromise(signal: AbortSignal): Promise<never> {
  if (signal.aborted) {
    return Promise.reject(
      signal.reason instanceof Error
        ? signal.reason
        : new Error(String(signal.reason ?? "Aborted")),
    );
  }
  return new Promise((_, reject) => {
    signal.addEventListener(
      "abort",
      () => {
        reject(
          signal.reason instanceof Error
            ? signal.reason
            : new Error(String(signal.reason ?? "Aborted")),
        );
      },
      { once: true },
    );
  });
}

/** The app client's transport is only closable when it is a websocket (not Tauri IPC). */
async function closeAppWebsocketTransport(ws: AppWebsocket): Promise<void> {
  if (ws.client instanceof WsClient) await ws.client.close();
}

/**
 * The first zome call by a new agent runs `init`, which writes to its source chain. The board
 * loads with several calls at once, and all but one of them would fail with "source chain head
 * has moved", so let a single call finish first. The board's own calls report any real problem.
 */
async function finishFirstRunSetup(ws: AppWebsocket): Promise<void> {
  try {
    await ws.callZome(
      {
        role_name: ROLE,
        zome_name: ZOME,
        fn_name: "list_neighborhoods",
        payload: null,
      },
      FIRST_CALL_TIMEOUT_MS,
    );
  } catch (error) {
    console.warn("[Connect] first zome call failed", error);
  }
}

async function connectAppWebsocketWithAuthSettle(
  url: URL,
  token: number[],
  authSettleMs: number,
  defaultTimeout: number,
  signal?: AbortSignal,
): Promise<AppWebsocket> {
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
      "The app your connection token was issued for was not found.",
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
  const max = 12;
  const authSettleMsList = [
    600, 1500, 3000, 5000, 8000, 12_000, 16_000, 20_000, 25_000, 30_000, 40_000,
    55_000,
  ];

  let lastError: unknown;
  for (let i = 0; i < max; i++) {
    try {
      if (readLauncherEnv()?.APP_INTERFACE_PORT || i === 0) {
        return signal != null
          ? await Promise.race([
              AppWebsocket.connect({ url, token, defaultTimeout }),
              abortPromise(signal),
            ])
          : await AppWebsocket.connect({ url, token, defaultTimeout });
      }
      return await connectAppWebsocketWithAuthSettle(
        url,
        token,
        authSettleMsList[i - 1] ?? 8000,
        defaultTimeout,
        signal,
      );
    } catch (error) {
      lastError = error;
      if (i < max - 1 && isLikelyRecoverableSocketError(error)) {
        await interruptibleSleep(Math.min(8000, 450 * 2 ** i), signal);
        continue;
      }
      throw error;
    }
  }
  throw lastError;
}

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

function rootToCsv(root: Uint8Array): string {
  return Array.from(root).join(",");
}

function readSessionStringList(key: string): string[] {
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((v): v is string => typeof v === "string" && v.length > 0)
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

function readSavedConnectSession(): SavedConnectSession | null {
  try {
    const raw = sessionStorage.getItem(SS_CONNECT_SESSION);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SavedConnectSession;
    if (!parsed || typeof parsed !== "object") return null;
    if (
      parsed.kind !== "demo" &&
      parsed.kind !== "pilot" &&
      parsed.kind !== "baked"
    ) {
      return null;
    }
    if (typeof parsed.nick !== "string" || !parsed.nick.trim()) return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeSavedConnectSession(session: SavedConnectSession | null): void {
  try {
    if (!session) {
      sessionStorage.removeItem(SS_CONNECT_SESSION);
      return;
    }
    sessionStorage.setItem(SS_CONNECT_SESSION, JSON.stringify(session));
  } catch {
    /* private mode */
  }
}

export function HolochainProvider({ children }: { children: React.ReactNode }) {
  const [appWs, setAppWs] = useState<AppWebsocket | null>(null);
  const [agentPubKey, setAgentPubKey] = useState<Uint8Array | null>(null);
  const [connectError, setConnectError] = useState<string | null>(null);
  const [isConnecting, setIsConnecting] = useState(false);
  const [persona, setPersonaState] = useState<DemoPersona>(() => getDemoPersona());
  const [appWsUrl, setAppWsUrl] = useState<string>(() => bakedAppWsUrl());
  const [nickname, setNicknameState] = useState<string>(() => {
    const fallback = launcherConnectEligible() ? "" : "demo_guest";
    try {
      return nicknameStorage().getItem(SS_NICK)?.trim() || fallback;
    } catch {
      return fallback;
    }
  });
  const [demoOwnPostsVersion, setDemoOwnPostsVersion] = useState(0);

  const lastAppSessionRef = useRef<{ url: URL; token: number[] } | null>(null);
  const connectKindRef = useRef<"none" | "demo" | "pilot" | "baked">("none");
  const restoreAttemptedRef = useRef(false);

  const refreshAppUrlFromDevEnvFile = useCallback(async () => {
    try {
      const res = await fetch("/__covenant/env-local.json", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as { viteAppWsUrl?: string };
      if (data.viteAppWsUrl?.trim()) setAppWsUrl(data.viteAppWsUrl.trim());
    } catch {
      /* dev-only helper */
    }
  }, []);

  useEffect(() => {
    void refreshAppUrlFromDevEnvFile();
  }, [refreshAppUrlFromDevEnvFile]);

  useEffect(() => {
    if (!hasDualDemoCredentials()) return;
    try {
      const u = new URL(window.location.href);
      const q = u.searchParams.get("demo_persona") ?? u.searchParams.get("demo");
      const forced = normalizeDemoPersonaParam(q);
      if (!forced) return;
      setDemoPersona(forced);
      setPersonaState(forced);
      u.searchParams.delete("demo_persona");
      u.searchParams.delete("demo");
      history.replaceState(null, "", u.pathname + u.search + u.hash);
    } catch {
      /* ignore */
    }
  }, []);

  const closeExistingAppWebsocket = useCallback(async (): Promise<void> => {
    const prev = appWs;
    if (!prev) return;
    setAppWs(null);
    setAgentPubKey(null);
    try {
      await closeAppWebsocketTransport(prev);
    } catch {
      /* ignore */
    }
  }, [appWs]);

  const disconnect = useCallback(async () => {
    await closeExistingAppWebsocket();
    lastAppSessionRef.current = null;
    connectKindRef.current = "none";
    setConnectError(null);
    writeSavedConnectSession(null);
  }, [closeExistingAppWebsocket]);

  const applySigningForConnectKind = useCallback(
    (kind: "demo" | "pilot" | "baked", override?: string) => {
      if (launcherProvidesZomeSigner()) return;
      if (override?.trim()) {
        applyZomeSigningFromEnvString(override);
        return;
      }
      if (kind === "demo") {
        applyZomeSigningFromEnvString(demoZomeSigningCredentialsRaw(persona));
        return;
      }
      applyZomeSigningFromEnvString(import.meta.env.VITE_ZOME_SIGNING_CREDENTIALS);
    },
    [persona],
  );

  const connectCore = useCallback(
    async (
      nick: string,
      url: URL,
      token: number[],
      kind: "demo" | "pilot" | "baked",
      zomeSigningOverride?: string,
    ) => {
      if (appWs) {
        toast.message("You’re already connected in this browser. Use Disconnect to switch.");
        return;
      }
      setIsConnecting(true);
      setConnectError(null);
      const gen = ++doConnectGeneration;
      try {
        await closeExistingAppWebsocket();
        if (gen !== doConnectGeneration) return;
        applyConnectCodesGeneration++;
        const controller = new AbortController();
        window.setTimeout(() => {
          controller.abort(new Error("Connect timed out."));
        }, CONNECT_TIMEOUT_MS);
        const client = await withTimeout(
          appWebsocketConnectWithRetry(url, token, controller.signal),
          CONNECT_TIMEOUT_MS,
          "Connect",
        );
        if (gen !== doConnectGeneration) {
          await closeAppWebsocketTransport(client).catch(() => {});
          return;
        }
        applySigningForConnectKind(kind, zomeSigningOverride);
        await finishFirstRunSetup(client);
        if (gen !== doConnectGeneration) {
          await closeAppWebsocketTransport(client).catch(() => {});
          return;
        }
        setAppWs(client);
        setAgentPubKey(client.myPubKey);
        lastAppSessionRef.current = { url: new URL(url.href), token: [...token] };
        connectKindRef.current = kind;
        try {
          nicknameStorage().setItem(SS_NICK, nick);
        } catch {
          /* private mode */
        }
        setNicknameState(nick);
        toast.success(
          kind === "demo"
            ? "Connected to the demo board."
            : "Connected to your board.",
        );
      } catch (error) {
        if (gen !== doConnectGeneration) return;
        setAppWs(null);
        setAgentPubKey(null);
        lastAppSessionRef.current = null;
        connectKindRef.current = "none";
        writeSavedConnectSession(null);
        const message = error instanceof Error ? error.message : String(error);
        setConnectError(message);
        toast.error(message);
      } finally {
        if (gen === doConnectGeneration) setIsConnecting(false);
      }
    },
    [applySigningForConnectKind, closeExistingAppWebsocket],
  );

  const connectDemo = useCallback(
    async (nick?: string) => {
      const chosenNick = nick?.trim() || nickname.trim() || "demo_guest";
      const rawTok = demoAppInterfaceTokenRaw(persona);
      if (!rawTok?.trim()) {
        throw new Error("Shared demo isn’t configured on this build.");
      }
      const token = parseJsonNumberArrayTicket(rawTok, "Demo ticket");
      if (!token) return;
      const ws =
        (persona === "helper"
          ? import.meta.env.VITE_DEMO_HELPER_APP_WS_URL?.trim()
          : undefined) ||
        import.meta.env.VITE_DEMO_APP_WS_URL?.trim() ||
        appWsUrl ||
        bakedAppWsUrl();
      if (!ws) throw new Error("No WebSocket URL for demo.");
      await connectCore(
        chosenNick,
        new URL(ws),
        token,
        "demo",
        demoZomeSigningCredentialsRaw(persona),
      );
      writeSavedConnectSession({
        kind: "demo",
        nick: chosenNick,
        persona,
      });
    },
    [appWsUrl, connectCore, nickname, persona],
  );

  const connectAsMe = useCallback(
    async (opts?: {
      nick?: string;
      appUrl?: string;
      tokenJson?: string;
      zomeSigningJson?: string;
    }) => {
      if (isPublicDemoOnlySite() && !launcherConnectEligible()) {
        throw new Error("This build is demo-only. Use Try demo.");
      }
      const chosenNick = opts?.nick?.trim() || nickname.trim();
      if (!chosenNick) throw new Error("Type a nickname first.");
      const token = parseAppToken(opts?.tokenJson);
      if (!token) throw new Error("No app interface token available.");
      const wsUrl = opts?.appUrl?.trim() || appWsUrl || bakedAppWsUrl();
      if (!wsUrl) throw new Error("No App WebSocket URL available.");
      await connectCore(
        chosenNick,
        new URL(wsUrl),
        token,
        opts?.tokenJson ? "pilot" : "baked",
        opts?.zomeSigningJson,
      );
      writeSavedConnectSession({
        kind: opts?.tokenJson ? "pilot" : "baked",
        nick: chosenNick,
        appUrl: opts?.appUrl?.trim() || undefined,
        tokenJson: opts?.tokenJson?.trim() || undefined,
        zomeSigningJson: opts?.zomeSigningJson?.trim() || undefined,
      });
    },
    [appWsUrl, connectCore, nickname],
  );

  const tearDownLiveConnection = useCallback(
    (message: string) => {
      void closeExistingAppWebsocket();
      lastAppSessionRef.current = null;
      connectKindRef.current = "none";
      writeSavedConnectSession(null);
      setConnectError(message);
      toast.error(message);
    },
    [closeExistingAppWebsocket],
  );

  useEffect(() => {
    if (restoreAttemptedRef.current || appWs || isConnecting) return;
    restoreAttemptedRef.current = true;
    const saved = readSavedConnectSession();
    if (!saved) return;
    if (saved.kind === "demo") {
      if (saved.persona) {
        setDemoPersona(saved.persona);
        setPersonaState(saved.persona);
      }
      void connectDemo(saved.nick);
      return;
    }
    void connectAsMe({
      nick: saved.nick,
      appUrl: saved.appUrl,
      tokenJson: saved.tokenJson,
      zomeSigningJson: saved.zomeSigningJson,
    });
  }, [appWs, connectAsMe, connectDemo, isConnecting]);

  const callZomeNow = useCallback(
    async <T,>(fn: string, payload: unknown): Promise<T> => {
      if (!appWs) throw new Error("Not connected yet.");
      const invoke = () =>
        appWs.callZome({
          role_name: ROLE,
          zome_name: ZOME,
          fn_name: fn,
          payload,
        }) as Promise<T>;
      try {
        return await invoke();
      } catch (error) {
        if (appWs && isLikelyRecoverableSocketError(error) && lastAppSessionRef.current) {
          try {
            const nextClient = await withTimeout(
              appWebsocketConnectWithRetry(
                lastAppSessionRef.current.url,
                lastAppSessionRef.current.token,
              ),
              130_000,
              "Reconnect",
            );
            setAppWs(nextClient);
            setAgentPubKey(nextClient.myPubKey);
            applySigningForConnectKind(
              connectKindRef.current === "none" ? "baked" : connectKindRef.current,
            );
            return await nextClient.callZome({
              role_name: ROLE,
              zome_name: ZOME,
              fn_name: fn,
              payload,
            });
          } catch {
            tearDownLiveConnection(
              "Lost connection and couldn’t reconnect. Check your board address and try again.",
            );
          }
        }
        throw error;
      }
    },
    [appWs, applySigningForConnectKind, tearDownLiveConnection],
  );

  // Holochain rejects a write when another one finishes while it runs. The nickname is shared in
  // the background, so without a queue it could make the user's own post fail.
  const lastWrite = useRef<Promise<unknown>>(Promise.resolve());
  const callZome = useCallback(
    <T,>(fn: string, payload: unknown): Promise<T> => {
      if (/^(get|list|count)_/.test(fn)) return callZomeNow<T>(fn, payload);
      const result = lastWrite.current.then(() => callZomeNow<T>(fn, payload));
      lastWrite.current = result.catch(() => {});
      return result;
    },
    [callZomeNow],
  );

  // Neighbors see this name, so wait until the user has stopped typing. Not on the demo board:
  // its visitors share one identity.
  useEffect(() => {
    const name = nickname.trim();
    if (!appWs || !name || connectKindRef.current === "demo") return;
    const timer = window.setTimeout(() => {
      callZome("set_nickname", name).catch((error) =>
        console.warn("[Nicknames] could not be shared", error),
      );
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [appWs, callZome, nickname]);

  const demoOwnPosts = useMemo(
    () => new Set(readSessionStringList(SS_DEMO_OWN_POSTS)),
    [demoOwnPostsVersion],
  );

  const rememberDemoOwnPost = useCallback((root: Uint8Array) => {
    const next = new Set(readSessionStringList(SS_DEMO_OWN_POSTS));
    next.add(rootToCsv(root));
    writeSessionStringList(SS_DEMO_OWN_POSTS, next);
    setDemoOwnPostsVersion((v) => v + 1);
  }, []);

  const isDemoOwnPost = useCallback(
    (root: Uint8Array | null | undefined) => {
      if (!root || connectKindRef.current !== "demo" || hasDualDemoCredentials()) {
        return false;
      }
      return demoOwnPosts.has(rootToCsv(root));
    },
    [demoOwnPosts],
  );

  const isOwnPost = useCallback(
    (summary: OfferSummary) => {
      if (!agentPubKey) return false;
      if (connectKindRef.current === "demo" && !hasDualDemoCredentials()) {
        return isDemoOwnPost(summary.root_action_hash);
      }
      if (!summary.author) return false;
      return encodeHashToBase64(summary.author) === encodeHashToBase64(agentPubKey);
    },
    [agentPubKey, isDemoOwnPost],
  );

  const agentPubKeyB64 = useMemo(
    () => (agentPubKey ? encodeHashToBase64(agentPubKey) : null),
    [agentPubKey],
  );

  const setNickname = useCallback((nick: string) => {
    setNicknameState(nick);
    try {
      nicknameStorage().setItem(SS_NICK, nick);
    } catch {
      /* private mode */
    }
  }, []);

  const updatePersona = useCallback(
    (next: DemoPersona) => {
      setDemoPersona(next);
      setPersonaState(next);
    },
    [],
  );

  const value = useMemo<HolochainContextValue>(
    () => ({
      appWs,
      callZome,
      isConnected: appWs != null,
      isConnecting,
      agentPubKey,
      agentPubKeyB64,
      connectError,
      persona,
      setDemoPersona: updatePersona,
      connectDemo,
      connectAsMe,
      disconnect,
      appWsUrl,
      refreshAppUrlFromDevEnvFile,
      isPublicDemoOnly: isPublicDemoOnlySite() && !launcherConnectEligible(),
      isDesktopApp: launcherConnectEligible(),
      hasDualDemoCredentials: hasDualDemoCredentials(),
      nickname,
      setNickname,
      demoOwnPosts,
      rememberDemoOwnPost,
      isDemoOwnPost,
      isOwnPost,
    }),
    [
      appWs,
      appWsUrl,
      agentPubKey,
      agentPubKeyB64,
      callZome,
      connectAsMe,
      connectDemo,
      connectError,
      demoOwnPosts,
      disconnect,
      isConnecting,
      isDemoOwnPost,
      isOwnPost,
      nickname,
      persona,
      refreshAppUrlFromDevEnvFile,
      rememberDemoOwnPost,
      setNickname,
      updatePersona,
    ],
  );

  return (
    <HolochainContext.Provider value={value}>{children}</HolochainContext.Provider>
  );
}

export function useHolochain(): HolochainContextValue {
  const ctx = useContext(HolochainContext);
  if (!ctx) throw new Error("useHolochain must be used inside HolochainProvider");
  return ctx;
}

export {
  applyConnectCodesGeneration,
  bakedAppWsUrl,
  doConnectGeneration,
  getDemoPersona,
  hasDualDemoCredentials,
  isDownloadSite,
  isPublicDemoOnlySite,
  launcherConnectEligible,
  normalizeDemoPersonaParam,
  readLauncherEnv,
  setDemoPersona,
};
