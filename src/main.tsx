import { StrictMode } from "react";
import { createRoot, hydrateRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import "@fontsource-variable/inter";
import "./index.css";
import App from "./App";
import { loadTagManager } from "./lib/gtm";

const app = (
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>
);

const root = document.getElementById("root")!;
const fallback = root.hasAttribute("data-fallback");
if (fallback) root.removeAttribute("data-fallback");
// Prerendered pages already contain matching React HTML, so hydrate them; server-fallback and shell routes render from scratch.
if (root.hasChildNodes() && !fallback) hydrateRoot(root, app);
else createRoot(root).render(app);

loadTagManager();
