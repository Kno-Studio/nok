import sitemap from "@astrojs/sitemap";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "astro/config";

const onVercel = process.env.VERCEL_PROJECT_PRODUCTION_URL;

export default defineConfig({
  // The domain isn't chosen yet. SITE_URL sets it; Vercel's own address is the fallback.
  site: process.env.SITE_URL ?? (onVercel ? `https://${onVercel}` : "http://localhost:4321"),
  devToolbar: { enabled: false },
  integrations: [sitemap()],
  markdown: { syntaxHighlight: false },
  redirects: { "/docs": "/docs/start" },
  vite: { plugins: [tailwindcss()] },
});
