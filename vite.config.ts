import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    proxy: { "/v1": process.env.API_PROXY_TARGET ?? "http://127.0.0.1:4101", "/health": process.env.API_PROXY_TARGET ?? "http://127.0.0.1:4101" }
  }
});
