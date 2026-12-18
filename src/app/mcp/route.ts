import { NextResponse } from "next/server";
import { handleRpc } from "@/lib/agent/mcp";
import { getClientMeta } from "@/lib/crypto";
import { hitRateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

/** Public, read-only MCP endpoint (Streamable HTTP, stateless, JSON responses). See src/lib/agent/mcp.ts. */
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Accept, Mcp-Session-Id, Mcp-Protocol-Version, Last-Event-ID",
  "Access-Control-Expose-Headers": "Mcp-Session-Id, Mcp-Protocol-Version",
  "Cache-Control": "no-store",
  "X-Robots-Tag": "noindex",
};

const rpcError = (code: number, message: string, status: number) =>
  NextResponse.json({ jsonrpc: "2.0", id: null, error: { code, message } }, { status, headers: CORS });

export function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS });
}

/** This server never pushes messages, so there is no event stream to open. */
export function GET() {
  return new Response("This MCP server accepts JSON-RPC over POST. See /.well-known/mcp/server-card.json", {
    status: 405,
    headers: { ...CORS, Allow: "POST, OPTIONS", "Content-Type": "text/plain; charset=utf-8" },
  });
}

export function DELETE() {
  return new Response(null, { status: 405, headers: { ...CORS, Allow: "POST, OPTIONS" } });
}

export async function POST(request: Request) {
  const meta = await getClientMeta();
  const limit = await hitRateLimit(`mcp:${meta.ipHash}`, 120, 60);
  if (!limit.allowed) return rpcError(-32000, `Too many requests. Try again in ${limit.retryAfterSec}s.`, 429);

  const raw = await request.text();
  if (raw.length > 64_000) return rpcError(-32600, "Request too large", 413);
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return rpcError(-32700, "Parse error", 400);
  }

  const messages = Array.isArray(body) ? body.slice(0, 20) : [body];
  const replies = (await Promise.all(messages.map((m) => handleRpc(m as never)))).filter((r) => r !== null);
  if (replies.length === 0) return new Response(null, { status: 202, headers: CORS });
  return NextResponse.json(Array.isArray(body) ? replies : replies[0], { headers: CORS });
}
