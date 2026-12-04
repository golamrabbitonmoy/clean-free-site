# Clean Free website

The home and download page for Clean Free: a static [Astro](https://astro.build)
site, plain CSS and a little TypeScript, with three.js for the two 3D scenes.
Live at **https://golamrabbitonmoy.github.io/clean-free-site/**.

The design is "The Reveal". Its notes, the product brief and a backup of the
first version of the site are kept with the app's own project
(`design/website/`).

```bash
npm install
npm run dev       # http://localhost:4321
npm run build     # static files in dist/
npm run preview   # serve dist/ on http://localhost:4322
```

## How it fits together

- `src/pages/index.astro` lists the sections in order; `src/pages/privacy.astro`
  is the privacy note. `src/layouts/Base.astro` has the SEO and share tags.
- `src/components/`: one file per section. Nav, Hero (the 3D bubble), Promises,
  Story (the scroll-scrubbed reveal), Jar (Storage Intelligence in 3D), Dev
  (the developer workspace), Demos ("Try it"), BeforeAfter (Magic Folder),
  Tools (all 13 tools with real screenshots), Safety, Comparison, Install,
  Faq, Closing and Footer.
- `src/scripts/`: `main.ts` wires everything up and lazy-loads each scene
  when it nears the screen. `motion.ts` is the shared motion kit; `gl.ts` has
  the glass and particle shaders.
- `src/lib/release.ts` reads the newest version and date at build time from
  the app's update feed (`latest.json`). Rebuild after a release.
- `src/lib/demo-mac.ts` is the example 494 GB Mac all the scenes share. It's
  illustrative and labelled as such on the page.
- Every animation has a still version under "Reduce motion".

## Keep it true

Every claim has to match what the app does. The Large Files advice strings
come from `src-tauri/src/advice.rs`, the Developer Git check is the app's own
`git ls-files`, and Magic Folder's categories are the app's. Cloud Space is off
in the shipped app, so it isn't on the site. No invented stats or reviews.

## Images

- Screenshots in `src/assets/screens/` are real app UI from its browser
  preview. To refresh them, start the app with `npm run dev` at the repo root
  (port 1420), then run `npm run screens` here.
- `public/og.png` (the link preview) comes from the hero:
  `node tools/og-image.mjs public/og.png http://localhost:4321/` with the dev
  server running.

## 3D notes

The bubble and jar glass use plain additive blending. A blend that leaves the
canvas alpha at 0 looks fine in headless Chrome but disappears on the Mac's
GPU compositor, so check 3D changes in a real browser on a Mac.

## Publishing

Pushing to `main` publishes the site: `.github/workflows/deploy.yml` builds it
with `SITE_BASE=/clean-free-site` and deploys `dist/` to GitHub Pages. It also
runs once a day, so the version on the page follows the newest app release,
and can be run by hand from the Actions tab.

To build for another address locally:

```bash
SITE_URL=https://<user>.github.io SITE_BASE=/<repo> npm run build
```

Astro is pinned to 5.x because this Mac's default Node is 20; Astro 7 needs
Node 22+. `npm audit` advisories cover Astro features this static site
doesn't use.
