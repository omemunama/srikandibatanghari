import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const WORKER_ORIGIN = "http://localhost:4321";

export default defineConfig({
  base: "/admin/",
  plugins: [react()],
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
});
