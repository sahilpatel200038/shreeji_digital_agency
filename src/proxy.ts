import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { normalizePath } from "@/lib/safe-url";

const SESSION_COOKIE = "shreeji_session";
const CACHE_MS = 30_000;

type Rule = { to: string; status: number; id: number };
let cache: { at: number; rules: Map<string, Rule> } | null = null;

/** Redirect table, cached in-process (takes effect within ~30s of an admin change). */
async function getRules(): Promise<Map<string, Rule>> {
  if (cache && Date.now() - cache.at < CACHE_MS) return cache.rules;
  try {
    const rows = await db.redirect.findMany({ where: { isActive: true } });
    cache = { at: Date.now(), rules: new Map(rows.map((r) => [r.fromPath, { to: r.toPath, status: r.statusCode, id: r.id }])) };
  } catch {
    // DB unavailable: keep serving the site without redirects rather than failing every request.
    cache = { at: Date.now() - CACHE_MS + 5_000, rules: cache?.rules ?? new Map() };
  }
  return cache.rules;
}

/** Public HTML pages (not admin, API, MCP, files or Next internals). */
const isSitePage = (p: string) => !/^\/(admin|api|mcp|media|brand|_next|\.well-known)(\/|$)/.test(p) && !/\.[a-z0-9]+$/i.test(p);

/** Markdown for agents: `/page.md`, `/index.md`, or any page requested with `Accept: text/markdown`. */
function markdownRewrite(request: NextRequest): NextResponse | null {
  if (request.method !== "GET" && request.method !== "HEAD") return null;
  const { pathname } = request.nextUrl;
  let path: string | null = null;
  if (/\.md$/i.test(pathname) && isSitePage(pathname.slice(0, -3) || "/")) path = pathname.slice(0, -3).replace(/^\/index$/i, "/") || "/";
  else if (isSitePage(pathname) && /text\/markdown/i.test(request.headers.get("accept") ?? "")) path = pathname;
  if (path === null) return null;
  const url = request.nextUrl.clone();
  url.pathname = `/api/agent-markdown${path === "/" ? "" : path}`;
  url.search = "";
  return NextResponse.rewrite(url);
}

/** RFC 8288 Link header: where agents find the Markdown copy of this page, llms.txt and the MCP server card. */
function agentLinks(pathname: string): string {
  const md = pathname === "/" ? "/index.md" : `${pathname.replace(/\/+$/, "")}.md`;
  return [
    `<${md}>; rel="alternate"; type="text/markdown"`,
    `</llms.txt>; rel="describedby"; type="text/markdown"`,
    `</.well-known/mcp/server-card.json>; rel="service-desc"; type="application/json"`,
  ].join(", ");
}

export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  // Health probes must not depend on (or add to) the redirect-table query below.
  if (pathname === "/api/health") return NextResponse.next();

  const md = markdownRewrite(request);
  if (md) return md;

  if (pathname.startsWith("/admin")) {
    // Optimistic gate only. Real authorisation happens server-side in every page and action.
    if (!pathname.startsWith("/admin/login") && !request.cookies.get(SESSION_COOKIE)) {
      const url = new URL("/admin/login", request.url);
      url.searchParams.set("next", pathname + search);
      return NextResponse.redirect(url);
    }
    // One id per admin request; activity-log entries written by the same request share it.
    const requestHeaders = new Headers(request.headers);
    requestHeaders.set("x-request-id", crypto.randomUUID());
    const res = NextResponse.next({ request: { headers: requestHeaders } });
    res.headers.set("X-Robots-Tag", "noindex, nofollow, noarchive");
    res.headers.set("Cache-Control", "no-store");
    return res;
  }

  const rules = await getRules();
  const rule = rules.get(normalizePath(pathname));
  if (rule) {
    const target = /^https:\/\//i.test(rule.to) ? new URL(rule.to) : new URL(rule.to, request.url);
    void db.redirect.update({ where: { id: rule.id }, data: { hits: { increment: 1 } } }).catch(() => {});
    return NextResponse.redirect(target, rule.status as 301 | 302 | 307 | 308);
  }
  const res = NextResponse.next();
  if (isSitePage(pathname)) res.headers.set("Link", agentLinks(pathname));
  return res;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|media/|brand/|icon\\.png|sitemap\\.xml|robots\\.txt|.*\\.(?:png|jpg|jpeg|webp|avif|gif|svg|ico|css|js|map|txt|woff2?)$).*)"],
};
