"use client";

import { useEffect } from "react";

/**
 * WebMCP (https://webmachinelearning.github.io/webmcp/): lets an AI agent running in the visitor's browser call
 * read-only tools on this page. Each tool forwards to the site's public MCP server at /mcp, so both stay identical.
 * The enquiry form is exposed separately with the declarative `toolname` attributes (see ContactForm).
 * Browsers without WebMCP ignore all of this.
 */
type ModelContext = {
  registerTool: (
    tool: {
      name: string;
      description: string;
      inputSchema: Record<string, unknown>;
      annotations?: Record<string, unknown>;
      execute: (input: Record<string, unknown>) => Promise<string>;
    },
    options?: { signal?: AbortSignal },
  ) => unknown;
};

const TOOLS: { name: string; description: string; inputSchema: Record<string, unknown> }[] = [
  {
    name: "get_business_info",
    description: "Get Shreeji Digital Agency's name, description, phone, email, address and hours.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "list_services",
    description: "List the agency's services (digital marketing, SEO, websites, apps and more) with summaries and links. Optional search word.",
    inputSchema: { type: "object", properties: { query: { type: "string", description: "Optional word to filter services." } } },
  },
  {
    name: "search_faqs",
    description: "Search the agency's frequently asked questions and answers.",
    inputSchema: { type: "object", properties: { query: { type: "string", description: "Optional search word." } } },
  },
  {
    name: "get_page",
    description: "Read any page of this website as Markdown, by path (e.g. /, /about, /services/search-engine-optimization).",
    inputSchema: { type: "object", properties: { path: { type: "string", description: "Page path starting with /." } }, required: ["path"] },
  },
];

let rpcId = 0;
async function callTool(name: string, args: Record<string, unknown>): Promise<string> {
  const res = await fetch("/mcp", {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json, text/event-stream" },
    body: JSON.stringify({ jsonrpc: "2.0", id: ++rpcId, method: "tools/call", params: { name, arguments: args ?? {} } }),
  });
  const data = (await res.json()) as { result?: { content?: { text?: string }[] }; error?: { message: string } };
  if (data.error) throw new Error(data.error.message);
  return data.result?.content?.map((c) => c.text ?? "").join("\n") ?? "";
}

export function WebMcpTools() {
  useEffect(() => {
    const mc = ((document as unknown as { modelContext?: ModelContext }).modelContext ??
      (navigator as unknown as { modelContext?: ModelContext }).modelContext) as ModelContext | undefined;
    if (!mc?.registerTool) return;
    const controller = new AbortController();
    for (const t of TOOLS) {
      try {
        void Promise.resolve(
          mc.registerTool(
            { ...t, annotations: { readOnlyHint: true }, execute: (input) => callTool(t.name, input) },
            { signal: controller.signal },
          ),
        ).catch(() => {});
      } catch {
        // Already registered (e.g. a fast refresh) or an older API shape: the page works without it.
      }
    }
    return () => controller.abort();
  }, []);
  return null;
}
