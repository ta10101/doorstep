import React from "react";
import ReactDOM from "react-dom/client";
import { Toaster } from "sonner";
import App from "./App";
import { ThemeProvider } from "./components/theme-provider";
import { HolochainProvider } from "./holochain/HolochainContext";
import "./styles/globals.css";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <HolochainProvider>
      <ThemeProvider attribute="class" defaultTheme="light">
        <App />
        <Toaster richColors position="top-right" />
      </ThemeProvider>
    </HolochainProvider>
  </React.StrictMode>,
);
