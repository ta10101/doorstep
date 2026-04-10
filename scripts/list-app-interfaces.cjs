"use strict";
/** List app interfaces via Admin WS. COVENANT_ADMIN_WS_URL default ws://127.0.0.1:4444 */
(async () => {
  const { AdminWebsocket } = await import("@holochain/client");
  const url = process.env.COVENANT_ADMIN_WS_URL || "ws://127.0.0.1:4444";
  const adminUrl = new URL(url);
  const origin =
    process.env.COVENANT_ADMIN_WS_ORIGIN?.trim() ||
    (adminUrl.hostname === "127.0.0.1" ||
    adminUrl.hostname === "localhost" ||
    adminUrl.hostname === "[::1]"
      ? `http://${adminUrl.hostname}`
      : `${adminUrl.protocol === "wss:" ? "https:" : "http:"}//${adminUrl.host}`);
  const admin = await AdminWebsocket.connect({
    url: adminUrl,
    wsClientOptions: { headers: { Origin: origin } },
  });
  const ifaces = await admin.listAppInterfaces();
  console.log(JSON.stringify(ifaces, null, 2));
  console.error("\n# summary (port → app id, allowed_origins)");
  for (const i of ifaces) {
    const id = i.installed_app_id ?? "(unbound)";
    console.error(`  ${i.port}\t${id}\t${i.allowed_origins}`);
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
