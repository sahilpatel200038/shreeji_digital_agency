/**
 * Markdown versions of the public site, for AI agents (llms.txt, `Accept: text/markdown`, `/page.md` links and the
 * MCP server). Built straight from the database, so it always matches what the HTML pages show.
 */
import { db } from "@/lib/db";
import { absoluteUrl } from "@/lib/env";
import { getFaqs, getPageBySlug, getPostBySlug, getPosts, getPublishedServices, getServiceBySlug, publishedWhere } from "@/lib/data/public";
import { getSettings } from "@/lib/settings/get";
import type { Block } from "@/lib/blocks/schema";

const decode = (s: string) =>
  s
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&amp;/g, "&");

/** Absolute link for site-relative paths, so links still work when the Markdown is read elsewhere. */
const abs = (href: string) => (href.startsWith("/") ? absoluteUrl(href) : href);

/** Small HTML to Markdown converter for the (already sanitised) rich text editor output. */
export function htmlToMarkdown(html: string): string {
  let s = html.replace(/\r?\n/g, " ");
  s = s.replace(/<h([1-6])[^>]*>([\s\S]*?)<\/h\1>/gi, (_, l, t) => `\n\n${"#".repeat(Math.max(2, Number(l)))} ${t.trim()}\n\n`);
  s = s.replace(/<a\s[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi, (_, h, t) => `[${t.trim()}](${abs(decode(h))})`);
  s = s.replace(/<(strong|b)>([\s\S]*?)<\/\1>/gi, "**$2**").replace(/<(em|i)>([\s\S]*?)<\/\1>/gi, "*$2*");
  s = s.replace(/<code>([\s\S]*?)<\/code>/gi, "`$1`");
  s = s.replace(/<img\s[^>]*alt="([^"]*)"[^>]*src="([^"]*)"[^>]*>|<img\s[^>]*src="([^"]*)"[^>]*alt="([^"]*)"[^>]*>/gi, (_, a1, s1, s2, a2) => `![${a1 ?? a2 ?? ""}](${abs(decode(s1 ?? s2))})`);
  s = s.replace(/<ol[^>]*>([\s\S]*?)<\/ol>/gi, (_, inner: string) => {
    let n = 0;
    return `\n\n${inner.replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, (_m, t) => `${++n}. ${t.trim()}\n`)}\n`;
  });
  s = s.replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, (_, t) => `- ${t.trim()}\n`).replace(/<\/?ul[^>]*>/gi, "\n");
  s = s.replace(/<blockquote[^>]*>([\s\S]*?)<\/blockquote>/gi, (_, t) => `\n\n> ${t.replace(/<[^>]+>/g, " ").trim()}\n\n`);
  s = s.replace(/<br\s*\/?>/gi, "  \n").replace(/<\/p>|<\/div>/gi, "\n\n").replace(/<hr\s*\/?>/gi, "\n\n---\n\n");
  s = decode(s.replace(/<[^>]+>/g, ""));
  return s
    .split("\n")
    .map((l) => l.replace(/[ \t]+$/g, (m) => (m.length >= 2 && l.trim() ? "  " : "")).replace(/^[ \t]+/, ""))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Paragraph text may already hold inline Markdown links; make site-relative ones absolute. */
const inline = (t: string) => t.replace(/\]\((\/[^)\s]*)\)/g, (_, p) => `](${absoluteUrl(p)})`);

export async function blocksToMarkdown(blocks: Block[]): Promise<string> {
  const mediaIds = blocks.flatMap((b) => (b.type === "image" ? [b.mediaId] : []));
  const media = mediaIds.length ? await db.media.findMany({ where: { id: { in: mediaIds } }, select: { id: true } }) : [];
  const has = new Set(media.map((m) => m.id));
  const out: string[] = [];
  for (const b of blocks) {
    switch (b.type) {
      case "heading":
        out.push(`${"#".repeat(b.level)} ${b.text}`);
        break;
      case "richtext":
        out.push(htmlToMarkdown(b.html));
        break;
      case "paragraph":
        out.push(inline(b.text));
        break;
      case "list":
        out.push(b.items.map((i, n) => `${b.ordered ? `${n + 1}.` : "-"} ${inline(i)}`).join("\n"));
        break;
      case "image":
        if (has.has(b.mediaId)) out.push(`![${b.alt}](${absoluteUrl(`/media/${b.mediaId}`)})${b.caption ? `\n*${b.caption}*` : ""}`);
        break;
      case "quote":
        out.push(`> ${b.text}${b.cite ? `\n>\n> — ${b.cite}` : ""}`);
        break;
      case "callout":
        out.push(`> ${b.title ? `**${b.title}** ` : ""}${b.text}`);
        break;
      case "cta":
        out.push(`**${b.title}**${b.text ? ` ${b.text}` : ""} [${b.label}](${abs(b.href)})`);
        break;
      case "faq":
        out.push(b.items.map((i) => `**${i.question}**\n\n${i.answer}`).join("\n\n"));
        break;
      case "divider":
        out.push("---");
        break;
    }
  }
  return out.filter(Boolean).join("\n\n");
}

async function contactBlock(): Promise<string> {
  const { contact } = await getSettings();
  return [
    "## Contact",
    `- Phone: ${contact.phone}`,
    `- Email: ${contact.email}`,
    `- Address: ${contact.address}`,
    contact.hours ? `- Hours: ${contact.hours}` : "",
    `- Enquiry form: ${absoluteUrl("/contact")}`,
  ]
    .filter(Boolean)
    .join("\n");
}

const doc = (title: string, url: string, body: string) => `# ${title}\n\nSource: ${absoluteUrl(url)}\n\n${body.trim()}\n`;

async function homeMarkdown(): Promise<string> {
  const { general, home } = await getSettings();
  const [services, faqs] = await Promise.all([getPublishedServices(), getFaqs({ homeOnly: true })]);
  const parts = [`> ${general.description}`];
  if (home.headline) parts.push(`## ${home.headline}\n\n${home.subheadline ?? ""}`.trim());
  if (home.showAbout) parts.push(`## ${home.aboutTitle}\n\n${home.aboutText}`);
  if (home.showStats && home.stats.length)
    parts.push(`## Results\n\n${home.stats.map((s) => `- ${s.prefix ?? ""}${s.value}${s.suffix ?? ""} ${s.label}`).join("\n")}`);
  if (services.length) parts.push(`## Services\n\n${services.map((s) => `- [${s.title}](${absoluteUrl(`/services/${s.slug}`)}): ${s.summary}`).join("\n")}`);
  if (home.showFaq && faqs.length) parts.push(`## FAQ\n\n${faqs.map((f) => `**${f.question}**\n\n${f.answer}`).join("\n\n")}`);
  parts.push(await contactBlock());
  return doc(`${general.siteName}: ${general.tagline}`, "/", parts.join("\n\n"));
}

async function servicesMarkdown(): Promise<string> {
  const services = await getPublishedServices();
  const byCat = new Map<string, typeof services>();
  for (const s of services) byCat.set(s.category.name, [...(byCat.get(s.category.name) ?? []), s]);
  const body = [...byCat]
    .map(([cat, list]) => `## ${cat}\n\n${list.map((s) => `- [${s.title}](${absoluteUrl(`/services/${s.slug}`)}): ${s.summary}`).join("\n")}`)
    .join("\n\n");
  return doc("Services", "/services", `${body}\n\n${await contactBlock()}`);
}

async function serviceMarkdown(slug: string): Promise<string | null> {
  const s = await getServiceBySlug(slug);
  if (!s) return null;
  const parts = [`> ${s.summary}`, `Category: ${s.category.name}`];
  if (s.intro) parts.push(s.intro);
  if (s.benefits.length) parts.push(`## Benefits\n\n${s.benefits.map((b) => `- **${b.title}**: ${b.text}`).join("\n")}`);
  if (s.included.length) parts.push(`## What is included\n\n${s.included.map((i) => `- ${i}`).join("\n")}`);
  if (s.process.length) parts.push(`## How we work\n\n${s.process.map((p, i) => `${i + 1}. **${p.title}**: ${p.text}`).join("\n")}`);
  const blocks = await blocksToMarkdown(s.blocksParsed);
  if (blocks) parts.push(blocks);
  if (s.faqs.length) parts.push(`## FAQ\n\n${s.faqs.map((f) => `**${f.question}**\n\n${f.answer}`).join("\n\n")}`);
  if (s.relatedServices.length) parts.push(`## Related services\n\n${s.relatedServices.map((r) => `- [${r.title}](${absoluteUrl(`/services/${r.slug}`)})`).join("\n")}`);
  parts.push(await contactBlock());
  return doc(s.heroHeading || s.title, `/services/${s.slug}`, parts.join("\n\n"));
}

async function blogMarkdown(): Promise<string> {
  const { items } = await getPosts({ pageSize: 50 });
  const body = items.length
    ? items
        .map((p) => `- [${p.title}](${absoluteUrl(`/blog/${p.slug}`)})${p.publishedAt ? ` (${p.publishedAt.toISOString().slice(0, 10)})` : ""}${p.excerpt ? `: ${p.excerpt}` : ""}`)
        .join("\n")
    : "No posts yet.";
  return doc("Blog", "/blog", body);
}

async function postMarkdown(slug: string): Promise<string | null> {
  const p = await getPostBySlug(slug);
  if (!p) return null;
  const meta = [p.author?.name && `By ${p.author.name}`, p.publishedAt && p.publishedAt.toISOString().slice(0, 10), p.category?.name].filter(Boolean).join(" · ");
  return doc(p.title, `/blog/${p.slug}`, [meta, p.excerpt ? `> ${p.excerpt}` : "", await blocksToMarkdown(p.blocksParsed)].filter(Boolean).join("\n\n"));
}

async function faqMarkdown(): Promise<string> {
  const faqs = await getFaqs();
  const byCat = new Map<string, typeof faqs>();
  for (const f of faqs) byCat.set(f.category, [...(byCat.get(f.category) ?? []), f]);
  return doc(
    "Frequently asked questions",
    "/faq",
    [...byCat].map(([c, list]) => `## ${c}\n\n${list.map((f) => `**${f.question}**\n\n${f.answer}`).join("\n\n")}`).join("\n\n"),
  );
}

async function pageMarkdown(slug: string): Promise<string | null> {
  const p = await getPageBySlug(slug);
  if (!p) return null;
  const parts = [p.excerpt ? `> ${p.excerpt}` : "", await blocksToMarkdown(p.blocksParsed)];
  if (p.template === "CONTACT") {
    const { contact } = await getSettings();
    parts.push(contact.intro, await contactBlock());
  }
  return doc(p.title, `/${p.slug}`, parts.filter(Boolean).join("\n\n"));
}

/** Markdown for a public path, or null when there is no such page. */
export async function markdownForPath(rawPath: string): Promise<string | null> {
  const path = ("/" + rawPath.replace(/^\/+|\/+$/g, "")).replace(/^\/index$/, "/");
  if (path === "/") return homeMarkdown();
  if (path === "/services") return servicesMarkdown();
  if (path === "/blog") return blogMarkdown();
  if (path === "/faq") return faqMarkdown();
  let m = /^\/services\/([\w-]+)$/.exec(path);
  if (m) return serviceMarkdown(m[1]);
  m = /^\/blog\/([\w-]+)$/.exec(path);
  if (m) return postMarkdown(m[1]);
  m = /^\/([\w-]+)$/.exec(path);
  if (m) return pageMarkdown(m[1]);
  return null;
}

/** The /llms.txt summary (https://llmstxt.org): what the business is, and links to every key page. */
export async function llmsTxt(): Promise<string> {
  const { general, contact } = await getSettings();
  const [services, pages, { items: posts }] = await Promise.all([
    getPublishedServices(),
    db.page.findMany({ where: publishedWhere(), select: { slug: true, title: true, excerpt: true }, orderBy: { title: "asc" } }),
    getPosts({ pageSize: 20 }),
  ]);
  const md = (p: string) => absoluteUrl(p === "/" ? "/index.md" : `${p}.md`);
  const line = (title: string, path: string, note?: string | null) => `- [${title}](${md(path)})${note ? `: ${note.replace(/\s+/g, " ").trim()}` : ""}`;
  return [
    `# ${general.legalName || general.siteName}`,
    "",
    `> ${general.description}`,
    "",
    `${general.siteName} (${general.tagline}). Contact: ${contact.phone}, ${contact.email}. Address: ${contact.address}.`,
    "Every page is also available as Markdown: add `.md` to its URL, or request it with `Accept: text/markdown`.",
    `Agents can also use the read-only MCP server at ${absoluteUrl("/mcp")} (see ${absoluteUrl("/.well-known/mcp/server-card.json")}).`,
    "",
    "## Main pages",
    "",
    line("Home", "/", "overview, results, services and FAQ"),
    line("Services", "/services", "all services by category"),
    ...pages.map((p) => line(p.title, `/${p.slug}`, p.excerpt)),
    line("FAQ", "/faq"),
    line("Blog", "/blog"),
    "",
    "## Services",
    "",
    ...services.map((s) => line(s.title, `/services/${s.slug}`, s.summary)),
    ...(posts.length ? ["", "## Blog", "", ...posts.map((p) => line(p.title, `/blog/${p.slug}`, p.excerpt))] : []),
    "",
    "## Optional",
    "",
    `- [Sitemap](${absoluteUrl("/sitemap.xml")})`,
    "",
  ].join("\n");
}
