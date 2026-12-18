import { NextResponse } from "next/server";
import { serverCard } from "@/lib/agent/mcp";

export const dynamic = "force-dynamic";

/** MCP Server Card (SEP-1649): tells agents where the MCP server is and what it can do. */
export async function GET() {
  return NextResponse.json(await serverCard(), {
    headers: { "Access-Control-Allow-Origin": "*", "Cache-Control": "public, max-age=0, s-maxage=3600" },
  });
}
