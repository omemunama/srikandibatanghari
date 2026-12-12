import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath } from "node:url";

const WORKER_ORIGIN = "http://localhost:4321";

export default defineConfig({
  base: "/admin/",
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  build: {
    outDir: "../web/public/admin",
    emptyOutDir: true,
  },
  server: {
    proxy: {
      // Cek Origin di API (Task 7) mengharapkan origin Worker, bukan origin Vite.
      "/api": {
        target: WORKER_ORIGIN,
        headers: { origin: WORKER_ORIGIN },
      },
    },
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./src/test-setup.ts"],
    css: false,
  },
});
