import { fileURLToPath, URL } from "node:url";
import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig(({ mode }) => {
  // The public forms refuse submissions without a Turnstile token (functions/_lib/captcha.ts fails closed). So the PRODUCTION build
  // (Cloudflare Pages building main) must not ship without the widget's site key: fail the build loudly, which keeps the previous
  // deploy live, instead of publishing forms nobody can submit. Preview branches and local builds are not affected.
  const env = loadEnv(mode, process.cwd(), "");
  if (process.env.CF_PAGES_BRANCH === "main" && !env.VITE_TURNSTILE_SITE_KEY)
    throw new Error("VITE_TURNSTILE_SITE_KEY is not set for the production build. Add it (and the TURNSTILE_SECRET_KEY secret) in Cloudflare Pages > Settings > Environment variables.");
  return {
    plugins: [react(), tailwindcss()],
    resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
    server: { port: 3100 },
  };
});
