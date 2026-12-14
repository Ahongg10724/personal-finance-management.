import { resolve } from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  build: {
    target: "es2022",
    sourcemap: true,
    rollupOptions: {
      input: {
        main: resolve(process.cwd(), "index.html"),
        g05b01: resolve(process.cwd(), "g05-b01.html"),
        g05b04: resolve(process.cwd(), "g05-b04.html"),
        g05b05: resolve(process.cwd(), "g05-b05.html"),
      },
    },
  },
  server: {
    host: "0.0.0.0",
  },
});
