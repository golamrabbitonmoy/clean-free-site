// The newest release, read once at build time from the same feed the app's
// updater uses. If GitHub can't be reached the build still works, with the
// version it was written against.

const REPO = "golamrabbitonmoy/clean-free-releases";

export const links = {
  download: `https://github.com/${REPO}/releases/latest/download/Clean-Free.dmg`,
  releases: `https://github.com/${REPO}/releases`,
  feed: `https://github.com/${REPO}/releases/latest/download/latest.json`,
};

export type Release = { version: string; date: Date | null; notes: string };

const FALLBACK: Release = { version: "0.2.2", date: new Date("2026-12-04T00:00:00Z"), notes: "" };

let cached: Promise<Release> | undefined;

export function latestRelease(): Promise<Release> {
  cached ??= (async () => {
    try {
      const res = await fetch(links.feed, { signal: AbortSignal.timeout(8000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const j = (await res.json()) as { version?: string; pub_date?: string; notes?: string };
      if (!j.version) throw new Error("no version");
      return { version: j.version, date: j.pub_date ? new Date(j.pub_date) : null, notes: j.notes ?? "" };
    } catch (e) {
      console.warn(`[release] using fallback ${FALLBACK.version}: ${(e as Error).message}`);
      return FALLBACK;
    }
  })();
  return cached;
}

export const dmgSize = "13 MB";

export function formatDate(d: Date | null): string {
  return d ? d.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" }) : "";
}
