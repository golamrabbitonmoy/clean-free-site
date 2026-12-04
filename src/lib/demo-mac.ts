// The example Mac used across the prototype: the same 494 GB Mac as the
// app's demo data and the screenshots. Illustrative, and labelled so.
export const TOTAL = 494;

/** Storage layers, bottom → top, as in Storage Intelligence's jar. */
export const layers = [
  { id: "system", label: "macOS", gb: 38, color: "#8b8fa8", blurb: "macOS and system-wide files. Never touched." },
  { id: "applications", label: "Apps", gb: 92, color: "#5aa9ff", blurb: "Apps in your Applications folders." },
  { id: "media", label: "Photos & media", gb: 120, color: "#b98cff", blurb: "Photos library, movies and music." },
  { id: "documents", label: "Documents", gb: 98.1, color: "#ffb35c", blurb: "Documents, Desktop, Downloads and cloud folders." },
  { id: "developer", label: "Developer", gb: 59.3, color: "#4fd1c5", blurb: "Xcode, package caches, toolchains and project dependencies.", clear: 41.8 },
  { id: "mail", label: "Mail", gb: 17.2, color: "#7fb8d6", blurb: "Mail's attachments, cache and leftovers.", clear: 3.2 },
  { id: "caches", label: "Caches & logs", gb: 8.4, color: "#ff8fa3", blurb: "Caches, logs, temporary files and the Trash.", clear: 6.4 },
] as const;

export const used = layers.reduce((n, l) => n + l.gb, 0);
export const clearable = layers.reduce((n, l) => n + ("clear" in l ? l.clear : 0), 0);
export const free = TOTAL - used;
export const fmt = (n: number) => n.toFixed(1).replace(/\.0$/, "");
