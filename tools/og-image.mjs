// Makes public/og.png (1200×630, the link preview) from the live hero: the
// headline and the 3D bubble, without the nav and small print.
// Usage: node tools/og-image.mjs public/og.png [http://localhost:4321/]
import puppeteer from "puppeteer-core";
const [OUT, URL = "http://localhost:4321/"] = process.argv.slice(2);
const b = await puppeteer.launch({ executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", headless: true, args: ["--hide-scrollbars"] });
const p = await b.newPage();
await p.setViewport({ width: 1200, height: 630, deviceScaleFactor: 1 });
await p.goto(URL, { waitUntil: "networkidle0" });
await p.addStyleTag({ content: ".nav,.scroll-cue,.hero-note,.hero .lead,.hero .meta,.hero .ctas,.chips,.skip{display:none!important}.hero{min-height:630px!important}.hero-copy{padding:0!important;gap:18px!important}.hero-copy h1{font-size:84px!important}" });
await new Promise((r) => setTimeout(r, 5000));
await p.screenshot({ path: OUT });
await b.close();
