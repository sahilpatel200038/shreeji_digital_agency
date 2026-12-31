import Image from "next/image";
import { getBannerMedia } from "@/lib/data/public";
import { getSettings } from "@/lib/settings/get";
import { liveProducts, type Product } from "@/lib/settings/schema";
import { Section, SectionHeading } from "@/components/ui/layout";
import { ButtonLink } from "@/components/ui/button";
import { Icon } from "@/components/ui/icons";
import { Reveal, Stagger, StaggerItem } from "@/components/motion/reveal";
import { cn } from "@/lib/utils";

/**
 * The agency's own products (Admin > Products). They have no pages on this site: every button opens the product's
 * own website in a new tab.
 */

export type ShownProduct = Product & { logo: string | null; wideLogo: string | null };

async function mediaUrl(id: number | null) {
  const m = await getBannerMedia(id).catch(() => null);
  return m ? `/media/${m.id}?v=${m.checksum.slice(0, 8)}` : null;
}

/** Published products with their logo URLs resolved. */
export async function getShownProducts(): Promise<{ settings: Awaited<ReturnType<typeof getSettings>>["products"]; items: ShownProduct[] }> {
  const { products } = await getSettings();
  const items = await Promise.all(
    liveProducts(products).map(async (p) => ({
      ...p,
      logo: (await mediaUrl(p.logoMediaId)) ?? (p.logoSrc || null),
      wideLogo: (await mediaUrl(p.wideLogoMediaId)) ?? (p.wideLogoSrc || null),
    })),
  );
  return { settings: products, items };
}

function initials(name: string) {
  const words = name.split(/\s+/).filter(Boolean);
  return (words.length > 1 ? words[0][0] + words[1][0] : name.slice(0, 2)).toUpperCase();
}

/** Uploaded logo, or the product's initials when none is chosen. */
export function ProductLogo({ product, size = 56, className }: { product: ShownProduct; size?: number; className?: string }) {
  return (
    <span
      className={cn("grid shrink-0 place-items-center overflow-hidden rounded-2xl bg-white font-display font-extrabold text-forest-900", className)}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.36) }}
    >
      {product.logo ? (
        <Image src={product.logo} alt={`${product.name} logo`} width={size} height={size} className="h-[82%] w-[82%] object-contain" />
      ) : (
        <span aria-hidden="true">{initials(product.name)}</span>
      )}
    </span>
  );
}

/** A key point; a trailing "[new]" becomes a NEW tag. */
function FeatureText({ text }: { text: string }) {
  const m = /^(.*?)\s*\[new\]$/i.exec(text);
  if (!m) return <span>{text}</span>;
  return (
    <span>
      {m[1]}
      <span className="ml-2 inline-block rounded-full bg-[#4ade80] px-2 py-0.5 align-[2px] text-[10px] leading-none font-extrabold tracking-wide text-forest-950">NEW</span>
    </span>
  );
}

const visitTitle = (p: Product) => `Visit ${p.name} (opens in a new tab)`;

function ProductCard({ product, reserveNote }: { product: ShownProduct; reserveNote: boolean }) {
  const dark = product.theme === "dark";
  return (
    <article className="flex h-full flex-col overflow-hidden rounded-[var(--radius-card)] border border-line bg-white shadow-sm">
      <div className={cn("flex items-center gap-4 px-6 py-6 text-white md:px-7", dark ? "bg-gradient-to-r from-forest-950 to-forest-800" : "bg-gradient-to-r from-forest-800 to-[#1f8a4c]")}>
        <ProductLogo product={product} />
        <div className="min-w-0 flex-1">
          <h3 className="text-xl leading-tight font-bold !text-white md:text-2xl">{product.name}</h3>
          {product.subtitle && <p className="mt-1 text-sm text-white/80">{product.subtitle}</p>}
        </div>
        {product.tag && <span className="hidden shrink-0 rounded-full border border-white/30 bg-white/15 px-3 py-1 text-xs font-bold sm:inline">{product.tag}</span>}
      </div>
      <div className="flex flex-1 flex-col gap-4 p-6 md:p-7">
        {product.description && <p className="text-[17px] leading-relaxed text-forest-900">{product.description}</p>}
        {product.features.length > 0 && (
          <ul className="space-y-2">
            {product.features.map((f) => (
              <li key={f} className="flex gap-2.5 text-[15px] text-muted">
                <Icon name="check" size={18} className="mt-0.5 shrink-0 text-bronze-700" />
                <FeatureText text={f} />
              </li>
            ))}
          </ul>
        )}
        {/* Same layout on every card: price, then the buttons in one row (main button first). */}
        <div className="mt-auto space-y-4 border-t border-dashed border-line pt-5">
          {product.priceLabel && (
            <p>
              <span className="block font-display text-2xl font-extrabold text-forest-900">{product.priceLabel}</span>
              {product.priceNote && <span className="text-xs text-muted">{product.priceNote}</span>}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <a href={product.url} target="_blank" rel="noopener" title={visitTitle(product)} className="group/btn inline-flex min-h-10 items-center justify-center gap-2 rounded-[var(--radius-field)] bg-forest-900 px-4 text-sm font-semibold whitespace-nowrap text-white transition hover:-translate-y-0.5 hover:bg-forest-800">
              {product.buttonLabel || "Visit our product"}
              <Icon name="arrow-up-right" size={16} />
            </a>
            {product.secondLabel && product.secondUrl && (
              <ButtonLink href={product.secondUrl} external variant="outline" size="sm">
                {product.secondLabel}
              </ButtonLink>
            )}
          </div>
          {/* An empty line of the same height keeps the price rows of side-by-side cards level. */}
          {product.buttonsNote ? <p className="text-sm text-muted">{product.buttonsNote}</p> : reserveNote && <p aria-hidden="true" className="hidden text-sm md:block">&nbsp;</p>}
        </div>
      </div>
    </article>
  );
}

/** Homepage section with one card per product. */
export async function ProductsHomeSection() {
  const { settings, items } = await getShownProducts();
  if (!settings.showOnHome || items.length === 0) return null;
  return (
    <Section tone="paper" id="products" labelledBy="products-title" className="scroll-mt-20">
      <SectionHeading id="products-title" eyebrow={settings.homeEyebrow} title={settings.homeTitle} text={settings.homeText} />
      <Stagger className={cn("grid gap-6 md:gap-8", items.length > 1 && "md:grid-cols-2")}>
        {items.map((p) => (
          <StaggerItem key={p.name}>
            <ProductCard product={p} reserveNote={items.some((i) => i.buttonsNote)} />
          </StaggerItem>
        ))}
      </Stagger>
    </Section>
  );
}

/** Service page: the large band for products tied to this service, then one-line cards. */
export async function ServiceProducts({ slug }: { slug: string }) {
  const { settings, items } = await getShownProducts();
  if (!settings.showOnServices) return null;
  const bands = items.filter((p) => p.bandServices.includes(slug));
  const cards = items.filter((p) => !p.bandServices.includes(slug) && p.cardServices.includes(slug));
  if (bands.length === 0 && cards.length === 0) return null;

  return (
    <section aria-label="Our own products" className="section section--white bg-white py-12 md:py-16">
      <div className="container">
        <div className="row space-y-6">
          {bands.map((p) => (
            <Reveal key={p.name}>
              <div className="grid items-center gap-8 rounded-[var(--radius-card)] bg-gradient-to-br from-forest-950 to-forest-800 p-7 text-white md:p-10 lg:grid-cols-[1.2fr_0.8fr]">
                <div>
                  <p className="text-sm font-semibold tracking-[0.14em] text-gold-300 uppercase">{settings.bandEyebrow}</p>
                  <h2 className="t-h2 mt-3 !text-white">{p.bandTitle || p.name}</h2>
                  <p className="mt-4 text-lg text-white/80">{p.bandText || p.description}</p>
                  {p.features.length > 0 && (
                    <ul className="mt-5 space-y-2">
                      {p.features.map((f) => (
                        <li key={f} className="flex gap-2.5 text-white/90">
                          <Icon name="check" size={18} className="mt-1 shrink-0 text-gold-300" />
                          <FeatureText text={f} />
                        </li>
                      ))}
                    </ul>
                  )}
                  <div className="mt-7 flex flex-wrap gap-3">
                    <ButtonLink href={p.url} external variant="accent">
                      {p.buttonLabel || "Visit our product"}
                      <Icon name="arrow-up-right" size={18} />
                    </ButtonLink>
                    {p.secondLabel && p.secondUrl && (
                      <ButtonLink href={p.secondUrl} external variant="light">
                        {p.secondLabel}
                      </ButtonLink>
                    )}
                  </div>
                  {p.buttonsNote && <p className="mt-3 text-sm text-white/70">{p.buttonsNote}</p>}
                </div>
                <div className="rounded-[var(--radius-card)] bg-white p-6 text-forest-900 shadow-[var(--shadow-lift)]">
                  {p.wideLogo ? (
                    <div>
                      <Image src={p.wideLogo} alt={`${p.name} logo`} width={320} height={140} className="mx-auto h-28 w-auto max-w-full object-contain" />
                      {p.subtitle && <p className="mt-3 text-center text-sm text-muted">{p.subtitle}</p>}
                    </div>
                  ) : (
                    <div className="flex items-center gap-4">
                      <ProductLogo product={p} size={60} className="border border-line" />
                      <div>
                        <p className="font-display text-xl font-extrabold">{p.name}</p>
                        {p.subtitle && <p className="text-sm text-muted">{p.subtitle}</p>}
                      </div>
                    </div>
                  )}
                  {p.priceLabel && (
                    <p className="mt-5 border-t border-dashed border-line pt-4">
                      <span className="font-display text-2xl font-extrabold">{p.priceLabel}</span>
                      {p.priceNote && <span className="ml-2 text-sm text-muted">{p.priceNote}</span>}
                    </p>
                  )}
                </div>
              </div>
            </Reveal>
          ))}
          {cards.map((p) => (
            <Reveal key={p.name}>
              <a
                href={p.url}
                target="_blank"
                rel="noopener"
                title={visitTitle(p)}
                className="group flex flex-wrap items-center gap-4 rounded-[var(--radius-card)] border border-line bg-paper p-5 transition hover:border-bronze-300 hover:shadow-sm sm:flex-nowrap"
              >
                <ProductLogo product={p} size={52} className="border border-line" />
                <span className="min-w-0 flex-1">
                  <span className="block text-xs font-bold tracking-[0.14em] text-bronze-700 uppercase">{settings.cardLabel}</span>
                  <span className="mt-0.5 block font-display text-lg font-extrabold text-forest-900">{p.name}</span>
                  <span className="block text-[15px] text-muted">{p.description}</span>
                </span>
                <span className="inline-flex items-center gap-1.5 font-semibold text-forest-900 group-hover:text-bronze-700">
                  {p.buttonLabel || "Visit our product"}
                  <Icon name="arrow-up-right" size={18} />
                </span>
              </a>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
