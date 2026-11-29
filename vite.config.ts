import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react()],
  server: {
    // Die API läuft lokal in "wrangler pages dev" (Port 8788).
    proxy: { "/api": "http://localhost:8788" },
  },
});
