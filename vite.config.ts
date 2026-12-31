import { defineConfig } from "vite";

const pages = process.env.GITHUB_PAGES === "true" || process.env.GITHUB_PAGES === "1";

function normalizeBase(value: string): string {
  const trimmed = value.trim();
  if (!trimmed || trimmed === "." || trimmed === "./") return "./";
  const withSlash = trimmed.startsWith("/") || trimmed.startsWith(".") ? trimmed : `/${trimmed}`;
  return withSlash.endsWith("/") ? withSlash : `${withSlash}/`;
}

function pagesBase(): string {
  const explicit = process.env.PAGES_BASE;
  if (explicit) return normalizeBase(explicit);

  const repository = process.env.GITHUB_REPOSITORY?.trim();
  if (repository?.includes("/")) {
    const [owner, name] = repository.split("/");
    if (name && owner && name.toLowerCase() === `${owner.toLowerCase()}.github.io`) return "/";
    if (name) return `/${name}/`;
  }

  return "./";
}

export default defineConfig({
  base: pages ? pagesBase() : "/",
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
