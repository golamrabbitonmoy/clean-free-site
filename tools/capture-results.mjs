// Second pass: results screens after pressing the tool's main button.
import puppeteer from "puppeteer-core";
import path from "node:path";

const OUT = process.argv[2];
const URL = "http://localhost:1420";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const STEPS = [
  ["storage", "Storage Intelligence", "Scan"],
  ["explorer", "Space Explorer", "Scan"],
  ["large", "Large Files", "Scan"],
  ["email", "Email", "Scan"],
  ["uninstaller", "Uninstaller", "View apps"],
  ["cleanup", "Cleanup", null],
];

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

for (const [id, label, button] of STEPS) {
  await page.goto(URL, { waitUntil: "networkidle0" });
  await sleep(2500);
  await page.evaluate((label) => {
    [...document.querySelectorAll(".nav-item")].find((el) => el.textContent?.trim().startsWith(label))?.click();
  }, label);
  await sleep(3000);
  if (button) {
    const ok = await page.evaluate((text) => {
      const b = [...document.querySelectorAll("main button")].reverse().find((el) => el.textContent?.trim() === text);
      b?.click();
      return !!b;
    }, button);
    if (!ok) console.log("no button", button, "on", id);
    await sleep(9000);
  }
  // Demo data still uses the project's old folder name; show a neutral one.
  await page.evaluate(() => {
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) {
      const n = walk.currentNode;
      if (n.nodeValue?.includes("tauri-starter")) n.nodeValue = n.nodeValue.replaceAll("tauri-starter", "my-app");
    }
  });
  await sleep(300);
  await page.screenshot({ path: path.join(OUT, `${id}.png`) });
  console.log("saved", id);
}
await browser.close();
