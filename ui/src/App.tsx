import { useEffect, useState } from "react";
import HomePage from "./pages/HomePage";
import BoardPage from "./pages/BoardPage";
import HelpPage from "./pages/HelpPage";
import OrganizersPage from "./pages/OrganizersPage";

function normalizeHash(hash: string): string {
  if (!hash || hash === "#") return "/";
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
      return <BoardPage />;
    case "/help":
      return <HelpPage />;
    case "/organizers":
      return <OrganizersPage />;
    case "/":
    default:
      return <HomePage />;
  }
}
