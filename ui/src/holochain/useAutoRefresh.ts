import { useEffect, useRef } from "react";

const AUTO_REFRESH_MS = 10_000;

/** Picks up what neighbors write: repeats `refresh` while the window is visible, one at a time. */
export function useAutoRefresh(refresh: () => Promise<unknown>, enabled: boolean) {
  const busy = useRef(false);

  useEffect(() => {
    if (!enabled) return;
    const run = async () => {
      if (busy.current || document.visibilityState !== "visible") return;
      busy.current = true;
      try {
        await refresh();
      } catch (error) {
        console.warn("[AutoRefresh] failed, will try again", error);
      } finally {
        busy.current = false;
      }
    };
    const timer = window.setInterval(() => void run(), AUTO_REFRESH_MS);
    const onVisible = () => void run();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [enabled, refresh]);
}
