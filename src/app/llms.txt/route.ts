import { llmsTxt } from "@/lib/agent/markdown";

export const dynamic = "force-dynamic";

/** https://llmstxt.org: a Markdown summary of the business with links to the Markdown version of every key page. */
export async function GET() {
  return new Response(await llmsTxt(), {
    headers: { "Content-Type": "text/markdown; charset=utf-8", "Cache-Control": "public, max-age=0, s-maxage=300" },
  });
}
