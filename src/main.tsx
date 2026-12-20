import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { I18nProvider } from "@/i18n/I18nContext";
import { registerServiceWorker } from "@/lib/pwa";
import { initAnalytics } from "@/lib/analytics";
import App from "./App";
import "./index.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <I18nProvider>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </I18nProvider>
  </StrictMode>,
);

// Anonymous funnel analytics (no-op until enabled in the Vercel dashboard).
initAnalytics();

// Enable installable PWA + offline shell (production only).
registerServiceWorker();
