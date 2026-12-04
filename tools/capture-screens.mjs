// Captures real Clean Free UI from the app's browser dev preview (demo data).
// node capture.mjs <outDir>
import puppeteer from "puppeteer-core";
import fs from "node:fs";
import path from "node:path";

const OUT = process.argv[2];
const URL = "http://localhost:1420";
fs.mkdirSync(OUT, { recursive: true });

const TOOLS = [
  ["overview", "Overview"],
  ["health", "Mac Health"],
  ["activity", "Activity"],
  ["suggestions", "Suggestions"],
  ["guardian", "Storage Guardian"],
  ["cleanup", "Cleanup"],
  ["developer", "Developer"],
  ["email", "Email"],
  ["uninstaller", "Uninstaller"],
  ["storage", "Storage Intelligence"],
  ["magic", "Magic Folder"],
  ["explorer", "Space Explorer"],
  ["large", "Large Files"],
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({
  executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
  args: ["--hide-scrollbars", "--force-color-profile=srgb"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1045, height: 763, deviceScaleFactor: 2 });
page.on("pageerror", (e) => console.log("pageerror:", e.message));

await page.goto(URL, { waitUntil: "networkidle0" });
await page.evaluate(() => localStorage.setItem("onboarding.done", "1"));
await page.goto(URL, { waitUntil: "networkidle0" });
await sleep(4500);

for (const [id, label] of TOOLS) {
  if (id !== "overview") {
    const ok = await page.evaluate((label) => {
      const b = [...document.querySelectorAll(".nav-item")].find((el) => el.textContent?.trim().startsWith(label));
      b?.click();
      return !!b;
    }, label);
    if (!ok) { console.log("missing nav item", label); continue; }
    await sleep(4000);
  }
  await page.screenshot({ path: path.join(OUT, `${id}.png`) });
  console.log("saved", id);
}

// Menu bar popover, on a transparent background, cropped to the panel.
const tray = await browser.newPage();
await tray.setViewport({ width: 520, height: 900, deviceScaleFactor: 2 });
await tray.goto(`${URL}/?window=tray`, { waitUntil: "networkidle0" });
await sleep(3500);
const el = await tray.$(".bb-root");
if (el) {
  await el.screenshot({ path: path.join(OUT, "tray.png"), omitBackground: true });
  console.log("saved tray");
} else console.log("no .bb-root");

// Onboarding first screen.
const ob = await browser.newPage();
await ob.setViewport({ width: 1045, height: 763, deviceScaleFactor: 2 });
await ob.goto(`${URL}/?onboarding=1`, { waitUntil: "networkidle0" });
await sleep(6000);
await ob.screenshot({ path: path.join(OUT, "onboarding.png") });
console.log("saved onboarding");

await browser.close();
