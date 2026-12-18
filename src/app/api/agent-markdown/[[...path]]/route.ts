import { markdownForPath } from "@/lib/agent/markdown";
import { absoluteUrl } from "@/lib/env";

export const dynamic = "force-dynamic";

/**
 * Markdown version of a public page. Not linked directly: the proxy rewrites `/some/page.md` and requests that send
 * `Accept: text/markdown` here, with the page path after /api/agent-markdown (a rewrite keeps the visitor's original
 * query string, so the path travels in the URL path instead).
 */
export async function GET(_request: Request, ctx: { params: Promise<{ path?: string[] }> }) {
  const segments = (await ctx.params).path ?? [];
  const path = "/" + segments.map((s) => decodeURIComponent(s)).join("/");
  const md = path.length <= 200 ? await markdownForPath(path) : null;
  const headers: Record<string, string> = {
    "Content-Type": "text/markdown; charset=utf-8",
    Vary: "Accept",
    // Never let a CDN keep this under the HTML page's URL and hand it to browsers.
    "Cache-Control": "private, no-store",
  };
  // Search engines should index the HTML page, not this copy.
  if (md) headers.Link = `<${absoluteUrl(path)}>; rel="canonical"`;
  if (!md) return new Response("# Not found\n\nThere is no page at this address.\n", { status: 404, headers });
  return new Response(md, { headers });
}
