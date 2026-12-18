import { absoluteUrl, allowIndexing } from "@/lib/env";

export const dynamic = "force-dynamic";

/**
 * robots.txt, written by hand (instead of app/robots.ts) so it can carry a Content-Signal line
 * (https://contentsignals.org): search engines and AI answers may use the content, AI training may not.
 */
const CONTENT_SIGNAL = process.env.CONTENT_SIGNAL?.trim() || "search=yes, ai-input=yes, ai-train=no";

export function GET() {
  const body = allowIndexing
    ? [
        "# Content signals: search=yes (search results), ai-input=yes (AI answers may quote and link this site),",
        "# ai-train=no (do not use this content to train AI models).",
        "User-agent: *",
        `Content-Signal: ${CONTENT_SIGNAL}`,
        "Allow: /",
        "Disallow: /admin",
        "Disallow: /api/",
        "",
        `Sitemap: ${absoluteUrl("/sitemap.xml")}`,
        "",
      ].join("\n")
    : "User-agent: *\nDisallow: /\n";
  return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=0, s-maxage=3600" } });
}
