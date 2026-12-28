import { fileURLToPath, URL } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    {
      // Local dev only: Cloudflare serves /api/weather in production, so answer it here with the same loader.
      name: "dev-weather-api",
      apply: "serve",
      configureServer(server) {
        server.middlewares.use("/api/weather", async (req, res) => {
          const slug = new URL(req.url ?? "", "http://localhost").searchParams.get("loc") ?? "";
          const { loadWeather } = await server.ssrLoadModule("/functions/api/weather.ts");
          // Dev requests identify themselves generically rather than with the production contact address.
          const devFetch = (url: string, init?: RequestInit) => fetch(url, { ...init, headers: { "User-Agent": "weather-dev-preview", Accept: "application/geo+json" } });
          res.setHeader("Content-Type", "application/json");
          res.end(JSON.stringify(await loadWeather(slug, devFetch).catch(() => null)));
        });
      },
    },
  ],
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  server: { port: 3100 },
});
