import { useEffect, useState } from "react";
import HomePage from "./pages/HomePage";
import BoardPage from "./pages/BoardPage";
import DownloadPage from "./pages/DownloadPage";
import HelpPage from "./pages/HelpPage";
import OrganizersPage from "./pages/OrganizersPage";
import { isDownloadSite, launcherConnectEligible } from "./holochain/HolochainContext";

function normalizeHash(hash: string): string {
  // The desktop app opens on the board; the home page introduces the public site.
  if (!hash || hash === "#") return launcherConnectEligible() ? "/board" : "/";
  if (hash.startsWith("#/")) return hash.slice(1);
  return "/";
}

export default function App() {
  const [route, setRoute] = useState(() => normalizeHash(window.location.hash));

  useEffect(() => {
    const onHashChange = () => setRoute(normalizeHash(window.location.hash));
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  switch (route) {
    case "/board":
      return isDownloadSite() ? <DownloadPage /> : <BoardPage />;
    case "/download":
      return <DownloadPage />;
    case "/help":
      return <HelpPage />;
    case "/organizers":
      return <OrganizersPage />;
    case "/":
    default:
      return <HomePage />;
  }
}
