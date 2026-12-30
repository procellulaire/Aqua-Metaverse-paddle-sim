import { defineConfig } from "vite";

const pages = process.env.GITHUB_PAGES === "true" || process.env.GITHUB_PAGES === "1";

export default defineConfig({
  base: pages ? "/acquametaverse-breakline/" : "/",
  server: {
    host: "0.0.0.0",
    port: 5173,
    proxy: {
      "/api": "http://127.0.0.1:8787",
    },
  },
  build: {
    target: "es2022",
    sourcemap: false,
  },
});
