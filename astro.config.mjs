// @ts-check
import { defineConfig } from "astro/config";

// SITE_URL / SITE_BASE are set when publishing (e.g. GitHub Pages under a
// repo path). Locally the site runs at the root.
export default defineConfig({
  site: process.env.SITE_URL ?? "https://golamrabbitonmoy.github.io",
  base: process.env.SITE_BASE ?? "/",
  trailingSlash: "ignore",
  build: { inlineStylesheets: "auto" },
  devToolbar: { enabled: false },
  // three.js is one lazy chunk (~130 KB gzipped), loaded after the page paints.
  vite: { build: { chunkSizeWarningLimit: 600 } },
});
