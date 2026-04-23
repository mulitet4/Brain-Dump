/**
 * Capacitor Background Runner — runs in a JS sandbox (no DOM, no Dexie).
 * Fires even when the app is fully closed on iOS and Android.
 *
 * We can't access IndexedDB here, so we use CapacitorKV (key-value store)
 * as a lightweight flag. When the app is open, it writes "hasPending=true"
 * to CapacitorKV. The background runner reads this flag and makes an API
 * call to a lightweight server ping, so the server can push a silent
 * notification to wake the foreground sync service next time the app opens.
 *
 * Event: "syncCheck" — triggered every 15 minutes by capacitor.config.ts
 */

addEventListener("syncCheck", async (resolve, reject, args) => {
  try {
    const siteUrl = args?.siteUrl;
    if (!siteUrl) {
      resolve();
      return;
    }

    // Check if the app flagged pending sync operations (set by sync-service.ts)
    const { value: hasPending } = await CapacitorKV.get("hasPendingSync");

    if (hasPending === "true") {
      // Ping the server; server can send a silent push to wake foreground sync
      await fetch(`${siteUrl}/api/sync/background-ping`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ source: "background-runner" }),
      });

      // Clear the flag — foreground sync will re-set it if more ops are queued
      await CapacitorKV.set("hasPendingSync", "false");
    }

    resolve();
  } catch (err) {
    // Don't reject — background runners that error too often get throttled
    resolve();
  }
});
