import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { readFileSync } from "node:fs";

// The app version goes into crash reports, so a fault can be matched to a release.
const version = (JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8")) as { version?: string }).version ?? "";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  define: { "import.meta.env.VITE_APP_VERSION": JSON.stringify(version) },
  server: {
    port: 5173,
    proxy: { "/v1": process.env.API_PROXY_TARGET ?? "http://127.0.0.1:4101", "/health": process.env.API_PROXY_TARGET ?? "http://127.0.0.1:4101" }
  }
});
