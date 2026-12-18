/**
 * A small, read-only MCP server (https://modelcontextprotocol.io) for AI agents: Streamable HTTP transport, stateless,
 * plain JSON responses. Everything it returns is already public on the website; it cannot change anything.
 */
import { absoluteUrl } from "@/lib/env";
import { getFaqs, getPosts, getPublishedServices } from "@/lib/data/public";
import { getSettings } from "@/lib/settings/get";
import { markdownForPath } from "@/lib/agent/markdown";

export const MCP_PATH = "/mcp";
export const MCP_SERVER_INFO = { name: "shreeji-digital-agency", title: "Shreeji Digital Agency", version: "1.0.0" } as const;
const PROTOCOL_VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];

type Json = Record<string, unknown>;
type Tool = {
  name: string;
  title: string;
  description: string;
  inputSchema: Json;
  run: (args: Json) => Promise<{ text: string; structured?: Json; isError?: boolean }>;
};

const str = (v: unknown, max = 200) => (typeof v === "string" ? v.trim().slice(0, max) : "");

export const MCP_TOOLS: Tool[] = [
  {
    name: "get_business_info",
    title: "Business details",
    description: "Name, description, phone, email, address and opening hours of Shreeji Digital Agency, a digital marketing and web development agency in Ahmedabad, India.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    async run() {
      const { general, contact, social } = await getSettings();
      const info = {
        name: general.legalName || general.siteName,
        brand: general.siteName,
        tagline: general.tagline,
        description: general.description,
        phone: contact.phone,
        email: contact.email,
        address: contact.address,
        hours: contact.hours || null,
        website: absoluteUrl("/"),
        enquiryForm: absoluteUrl("/contact"),
        social: Object.values(social).filter((v): v is string => typeof v === "string" && /^https:\/\//.test(v)),
      };
      return { text: JSON.stringify(info, null, 2), structured: info };
    },
  },
  {
    name: "list_services",
    title: "List services",
    description: "All services the agency offers, grouped by category, with a one-line summary and page URL. Optionally filter by a search word.",
    inputSchema: { type: "object", properties: { query: { type: "string", description: "Optional word to filter services, e.g. SEO or website." } }, additionalProperties: false },
    async run(args) {
      const q = str(args.query, 80).toLowerCase();
      const services = (await getPublishedServices())
        .filter((s) => !q || `${s.title} ${s.summary} ${s.category.name}`.toLowerCase().includes(q))
        .map((s) => ({ slug: s.slug, title: s.title, category: s.category.name, summary: s.summary, url: absoluteUrl(`/services/${s.slug}`) }));
      return { text: JSON.stringify(services, null, 2), structured: { services } };
    },
  },
  {
    name: "get_service",
    title: "Service details",
    description: "Full details of one service (benefits, what is included, process, FAQ) as Markdown. Use a slug from list_services.",
    inputSchema: { type: "object", properties: { slug: { type: "string", description: "Service slug, e.g. search-engine-optimization." } }, required: ["slug"], additionalProperties: false },
    async run(args) {
      const slug = str(args.slug, 160);
      const md = /^[\w-]+$/.test(slug) ? await markdownForPath(`/services/${slug}`) : null;
      return md ? { text: md } : { text: `No service with slug "${slug}". Call list_services to see valid slugs.`, isError: true };
    },
  },
  {
    name: "search_faqs",
    title: "Search FAQs",
    description: "Frequently asked questions and answers about working with the agency (pricing approach, timelines, process). Optionally filter by a search word.",
    inputSchema: { type: "object", properties: { query: { type: "string", description: "Optional word to search questions and answers." } }, additionalProperties: false },
    async run(args) {
      const q = str(args.query, 80).toLowerCase();
      const faqs = (await getFaqs())
        .filter((f) => !q || `${f.question} ${f.answer}`.toLowerCase().includes(q))
        .map((f) => ({ question: f.question, answer: f.answer, category: f.category }));
      return { text: JSON.stringify(faqs, null, 2), structured: { faqs } };
    },
  },
  {
    name: "list_blog_posts",
    title: "List blog posts",
    description: "Recent blog articles with title, date, summary and URL. Optionally search titles and summaries.",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string", description: "Optional search words." },
        limit: { type: "integer", minimum: 1, maximum: 50, description: "How many posts to return (default 10)." },
      },
      additionalProperties: false,
    },
    async run(args) {
      const limit = Math.min(50, Math.max(1, Number(args.limit) || 10));
      const { items } = await getPosts({ q: str(args.query, 80) || undefined, pageSize: limit });
      const posts = items.map((p) => ({
        title: p.title,
        date: p.publishedAt?.toISOString().slice(0, 10) ?? null,
        summary: p.excerpt ?? "",
        url: absoluteUrl(`/blog/${p.slug}`),
        markdown: absoluteUrl(`/blog/${p.slug}.md`),
      }));
      return { text: JSON.stringify(posts, null, 2), structured: { posts } };
    },
  },
  {
    name: "get_page",
    title: "Read a page",
    description: "Any public page of the website as Markdown, by path, e.g. /, /about, /services, /blog/some-post.",
    inputSchema: { type: "object", properties: { path: { type: "string", description: "Page path starting with /." } }, required: ["path"], additionalProperties: false },
    async run(args) {
      let path = str(args.path, 200) || "/";
      try {
        if (/^https?:\/\//i.test(path)) path = new URL(path).pathname;
      } catch {
        /* keep as is */
      }
      const md = path.startsWith("/") ? await markdownForPath(path.replace(/\.md$/, "")) : null;
      return md ? { text: md } : { text: `No page at "${path}". See ${absoluteUrl("/llms.txt")} for the list of pages.`, isError: true };
    },
  },
];

type RpcRequest = { jsonrpc?: string; id?: string | number | null; method?: string; params?: Json };

const ok = (id: RpcRequest["id"], result: unknown) => ({ jsonrpc: "2.0", id, result });
const fail = (id: RpcRequest["id"], code: number, message: string) => ({ jsonrpc: "2.0", id: id ?? null, error: { code, message } });

/** Handles one JSON-RPC message. Returns null for notifications (no reply). */
export async function handleRpc(msg: RpcRequest): Promise<Json | null> {
  if (!msg || typeof msg !== "object" || msg.jsonrpc !== "2.0" || typeof msg.method !== "string") return fail(msg?.id, -32600, "Invalid request");
  const isNotification = msg.id === undefined;
  if (isNotification) return null;
  const params = (msg.params ?? {}) as Json;
  switch (msg.method) {
    case "initialize": {
      const asked = str(params.protocolVersion, 20);
      const { general } = await getSettings();
      return ok(msg.id, {
        protocolVersion: PROTOCOL_VERSIONS.includes(asked) ? asked : PROTOCOL_VERSIONS[0],
        capabilities: { tools: { listChanged: false } },
        serverInfo: { ...MCP_SERVER_INFO, websiteUrl: absoluteUrl("/") },
        instructions: `Read-only information about ${general.legalName || general.siteName}: ${general.description} To enquire, use the form at ${absoluteUrl("/contact")} or the phone/email from get_business_info.`,
      });
    }
    case "ping":
      return ok(msg.id, {});
    case "tools/list":
      return ok(msg.id, {
        tools: MCP_TOOLS.map(({ name, title, description, inputSchema }) => ({ name, title, description, inputSchema, annotations: { readOnlyHint: true, openWorldHint: false } })),
      });
    case "tools/call": {
      const tool = MCP_TOOLS.find((t) => t.name === params.name);
      if (!tool) return fail(msg.id, -32602, `Unknown tool: ${String(params.name)}`);
      try {
        const r = await tool.run((params.arguments ?? {}) as Json);
        return ok(msg.id, { content: [{ type: "text", text: r.text }], ...(r.structured ? { structuredContent: r.structured } : {}), isError: Boolean(r.isError) });
      } catch (err) {
        console.error(JSON.stringify({ level: "error", msg: "mcp_tool_failed", tool: tool.name, error: String(err) }));
        return ok(msg.id, { content: [{ type: "text", text: "The tool failed. Please try again later." }], isError: true });
      }
    }
    case "resources/list":
      return ok(msg.id, { resources: [] });
    case "prompts/list":
      return ok(msg.id, { prompts: [] });
    default:
      return fail(msg.id, -32601, `Method not found: ${msg.method}`);
  }
}

/** SEP-1649 MCP Server Card, served at /.well-known/mcp/server-card.json. */
export async function serverCard() {
  const { general } = await getSettings();
  return {
    $schema: "https://static.modelcontextprotocol.io/schemas/mcp-server-card/v1.json",
    version: "1.0",
    protocolVersion: PROTOCOL_VERSIONS[0],
    serverInfo: { ...MCP_SERVER_INFO, websiteUrl: absoluteUrl("/") },
    description: `Read-only information about ${general.legalName || general.siteName}: services, FAQs, blog posts, contact details and any page as Markdown.`,
    iconUrl: absoluteUrl("/icon.png"),
    documentationUrl: absoluteUrl("/llms.txt"),
    endpoint: absoluteUrl(MCP_PATH),
    transport: { type: "streamable-http", endpoint: absoluteUrl(MCP_PATH) },
    remotes: [{ type: "streamable-http", url: absoluteUrl(MCP_PATH) }],
    capabilities: { tools: { listChanged: false } },
    authentication: { required: false, schemes: [] },
    tools: MCP_TOOLS.map(({ name, title, description, inputSchema }) => ({ name, title, description, inputSchema })),
    resources: [],
    prompts: [],
  };
}
