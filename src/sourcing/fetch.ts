import "server-only";
import { lookup } from "node:dns/promises";
import net from "node:net";

const UA = "SponsAiBot/1.0 (+https://sponsai.example/bot; sponsorship research, low rate)";

function isPrivate(ip: string) {
  if (net.isIPv6(ip)) return ip === "::1" || ip.startsWith("fc") || ip.startsWith("fd") || ip.startsWith("fe80") || ip.startsWith("::ffff:127.") || ip === "::";
  const [a, b] = ip.split(".").map(Number);
  return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
}

const BLOCKED_HOSTS = /(^|\.)(facebook|instagram|linkedin|fb)\.com$/i;

/** Fetches a public page as plain text. SSRF-guarded, robots.txt respected, social networks refused (no scraping). */
export async function fetchPublicPage(raw: string): Promise<{ url: string; text: string } | { error: string }> {
  let url: URL;
  try { url = new URL(raw.startsWith("http") ? raw : `https://${raw}`); } catch { return { error: "source.badUrl" }; }
  if (!["http:", "https:"].includes(url.protocol)) return { error: "source.badUrl" };
  if (BLOCKED_HOSTS.test(url.hostname)) return { error: "source.socialBlocked" };
  try {
    const addrs = await lookup(url.hostname, { all: true });
    if (addrs.some((a) => isPrivate(a.address))) return { error: "source.badUrl" };
  } catch { return { error: "source.unreachable" }; }
  if (!(await robotsAllows(url))) return { error: "source.robots" };
  try {
    const res = await fetch(url, { headers: { "User-Agent": UA, Accept: "text/html" }, redirect: "follow", signal: AbortSignal.timeout(10000) });
    if (!res.ok) return { error: "source.unreachable" };
    const html = (await res.text()).slice(0, 600_000);
    return { url: res.url, text: htmlToText(html) };
  } catch { return { error: "source.unreachable" }; }
}

async function robotsAllows(url: URL) {
  try {
    const res = await fetch(`${url.origin}/robots.txt`, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(5000) });
    if (!res.ok) return true;
    const lines = (await res.text()).split("\n").map((l) => l.trim());
    let applies = false; const disallow: string[] = [];
    for (const l of lines) {
      const [k, ...v] = l.split(":"); const val = v.join(":").trim();
      if (/^user-agent$/i.test(k)) applies = val === "*" || /sponsai/i.test(val);
      else if (applies && /^disallow$/i.test(k) && val) disallow.push(val);
    }
    return !disallow.some((d) => url.pathname.startsWith(d));
  } catch { return true; }
}

export function htmlToText(html: string) {
  const title = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]?.trim() ?? "";
  const desc = html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)/i)?.[1] ?? "";
  const body = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<noscript[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<(br|p|div|li|h\d|tr)[^>]*>/gi, "\n").replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&#39;|&rsquo;/g, "'").replace(/&quot;/g, '"')
    .replace(/[ \t]+/g, " ").replace(/\n\s*\n+/g, "\n").trim();
  return `TITLE: ${title}\nDESCRIPTION: ${desc}\n\n${body}`;
}
