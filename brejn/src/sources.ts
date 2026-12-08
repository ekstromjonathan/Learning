import { SOURCE_DOMAINS } from "./config.ts";

export type Source = { title: string; url: string };

export function hostAllowed(hostname: string, domains: readonly string[] = SOURCE_DOMAINS): boolean {
  const host = hostname.toLowerCase().replace(/\.$/, "");
  if (!host || host === "localhost") return false;
  return domains.some((domain) => host === domain || host.endsWith(`.${domain}`));
}

/** Bare https-lenker på den godkjente listen. Alt annet kastes. */
export function filterSources(input: unknown, limit = 4): Source[] {
  if (!Array.isArray(input)) return [];
  const out: Source[] = [];
  const seen = new Set<string>();
  for (const item of input) {
    if (!item || typeof item !== "object") continue;
    const rec = item as { title?: unknown; url?: unknown };
    if (typeof rec.url !== "string" || typeof rec.title !== "string") continue;
    let url: URL;
    try {
      url = new URL(rec.url);
    } catch {
      continue;
    }
    if (url.protocol !== "https:") continue;
    if (url.username || url.password) continue;
    if (!hostAllowed(url.hostname)) continue;
    const href = url.toString();
    if (seen.has(href)) continue;
    seen.add(href);
    const title = rec.title.replace(/\s+/g, " ").trim().slice(0, 120);
    if (!title) continue;
    out.push({ title, url: href });
    if (out.length >= limit) break;
  }
  return out;
}
