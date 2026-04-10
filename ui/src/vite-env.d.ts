/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_APP_WS_URL?: string;
  readonly VITE_APP_INTERFACE_TOKEN?: string;
  /** Shared sandbox: same Holochain agent for everyone who clicks Try shared demo. */
  readonly VITE_DEMO_APP_WS_URL?: string;
  /** When helper app is on another published WSS (second Traefik route + bridge). */
  readonly VITE_DEMO_HELPER_APP_WS_URL?: string;
  readonly VITE_DEMO_APP_INTERFACE_TOKEN?: string;
  readonly VITE_DEMO_ZOME_SIGNING_CREDENTIALS?: string;
  /**
   * Optional second sandbox: when all four are set, Step 1 offers “need help” vs “can help” demo roles
   * (two agents — e.g. post a need in one browser, accept from another).
   */
  readonly VITE_DEMO_NEEDHELP_APP_INTERFACE_TOKEN?: string;
  readonly VITE_DEMO_NEEDHELP_ZOME_SIGNING_CREDENTIALS?: string;
  readonly VITE_DEMO_HELPER_APP_INTERFACE_TOKEN?: string;
  readonly VITE_DEMO_HELPER_ZOME_SIGNING_CREDENTIALS?: string;
  /**
   * Primary switch: `demo` = public site is Try-shared-demo only (no full Connect/pilot UI); `full` = enable that UI.
   * When unset, `VITE_PERSONAL_PILOT_ENABLED=false` still means demo-only (legacy).
   */
  readonly VITE_PUBLIC_SITE_MODE?: string;
  /** Legacy: `"false"` means demo-only public chrome if `VITE_PUBLIC_SITE_MODE` is unset. */
  readonly VITE_PERSONAL_PILOT_ENABLED?: string;
  /** Set to "true" for internal builds: prefill pilot textareas from VITE_DEMO_* so QA sees demo JSON in the form. */
  readonly VITE_TEST_PREFILL_DEMO?: string;
  /** JSON from `npm run dev:env` — cap secret + signing keypair for browser zome calls */
  readonly VITE_ZOME_SIGNING_CREDENTIALS?: string;
  /**
   * Optional URL for “Download app” (GitHub Release, store, etc.).
   * Edge bundle can also set `<meta name="client-download-url">` via DOORSTEP_EDGE_CLIENT_DOWNLOAD_URL (or legacy COVENANT_EDGE_CLIENT_DOWNLOAD_URL).
   */
  readonly VITE_CLIENT_DOWNLOAD_URL?: string;
  /** When `true`, show **Connect as me** on demo-only public board (default: hidden). */
  readonly VITE_SHOW_CONNECT_AS_ME?: string;
  /**
   * Optional edge auth service (email verify + session bootstrap). Same origin or CORS-enabled.
   * Example: https://auth.example.com
   */
  readonly VITE_EDGE_AUTH_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
