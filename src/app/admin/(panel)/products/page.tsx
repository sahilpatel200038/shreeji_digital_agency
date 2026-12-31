import { requirePagePermission } from "@/lib/auth/session";
import { getSettings } from "@/lib/settings/get";
import { getPublishedServices } from "@/lib/data/public";
import { MAX_PRODUCTS } from "@/lib/settings/schema";
import { AdminForm, CheckboxField, CheckboxGroup, SelectField, TextArea, TextInput } from "@/components/admin/admin-form";
import { MediaPicker } from "@/components/admin/media-picker";
import { Card, LinkButton, PageHeader } from "@/components/admin/ui";
import { saveProducts } from "@/actions/products";
import { lockKey } from "@/lib/lock-keys";

export const dynamic = "force-dynamic";

/** Media-library picker, plus the logo file that ships with the site (kept unless unticked). */
function LogoField({ label, mediaName, mediaId, srcName, keepName, src, hint }: { label: string; mediaName: string; mediaId: number | null; srcName: string; keepName: string; src: string; hint: string }) {
  return (
    <div className="space-y-3">
      <MediaPicker name={mediaName} label={label} defaultId={mediaId} hint={hint} />
      {src && (
        <div className="flex items-center gap-3 rounded-[var(--radius-field)] border border-line bg-paper p-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={src} alt="" className="h-12 w-auto max-w-32 rounded bg-white object-contain" />
          <div className="text-sm">
            <input type="hidden" name={srcName} value={src} />
            <CheckboxField label="Use the built-in logo" name={keepName} defaultChecked />
          </div>
        </div>
      )}
    </div>
  );
}

export default async function ProductsAdmin() {
  await requirePagePermission("settings:write");
  const [{ products }, services] = await Promise.all([getSettings(), getPublishedServices().catch(() => [])]);
  const serviceOptions = services.map((s) => ({ value: s.slug, label: s.title }));
  const slots = Array.from({ length: MAX_PRODUCTS }, (_, i) => products.items[i]);

  return (
    <>
      <PageHeader
        title="Products"
        description="Your own products (for example GlobalVendix Connect and GrowVyapar AI). They have no pages on this site: every button and link opens the product's own website in a new tab."
        actions={<LinkButton href="/#products" variant="outline">View live</LinkButton>}
      />
      <AdminForm action={saveProducts} submitLabel="Save products" lock={[lockKey.setting("products")]}>
        <div className="space-y-6">
          <Card title="Where products appear">
            <div className="grid gap-x-8 gap-y-4 md:grid-cols-2">
              <div className="space-y-3">
                <CheckboxField label="Header menu (dropdown on every page)" name="showInHeader" defaultChecked={products.showInHeader} />
                <TextInput label="Menu label" name="menuLabel" defaultValue={products.menuLabel} maxLength={30} hint="Appears right after Services." />
              </div>
              <div className="space-y-3">
                <CheckboxField label="Footer column (every page)" name="showInFooter" defaultChecked={products.showInFooter} />
                <TextInput label="Footer heading" name="footerHeading" defaultValue={products.footerHeading} maxLength={40} />
              </div>
              <div className="space-y-3 md:col-span-2">
                <CheckboxField label="Homepage section (after Services)" name="showOnHome" defaultChecked={products.showOnHome} />
                <div className="grid gap-4 md:grid-cols-2">
                  <TextInput label="Section label" name="homeEyebrow" defaultValue={products.homeEyebrow} maxLength={60} />
                  <TextInput label="Section heading" name="homeTitle" defaultValue={products.homeTitle} maxLength={120} />
                  <TextArea label="Section intro" name="homeText" defaultValue={products.homeText} rows={2} maxLength={300} className="md:col-span-2" />
                </div>
              </div>
              <div className="space-y-3 md:col-span-2">
                <CheckboxField label="Service pages (choose the pages under each product below)" name="showOnServices" defaultChecked={products.showOnServices} />
                <div className="grid gap-4 md:grid-cols-2">
                  <TextInput label="Big band label" name="bandEyebrow" defaultValue={products.bandEyebrow} maxLength={60} />
                  <TextInput label="Small card label" name="cardLabel" defaultValue={products.cardLabel} maxLength={60} />
                </div>
              </div>
            </div>
          </Card>

          {slots.map((p, i) => {
            const k = (f: string) => `p${i}_${f}`;
            return (
              <Card key={i} title={p?.name ? `Product ${i + 1}: ${p.name}` : `Product ${i + 1} (empty)`}>
                {!p && <p className="mb-4 text-sm text-muted">Fill in a name and website to add another product. Leave it empty to keep this slot unused.</p>}
                {p && <p className="mb-4 text-sm text-muted">To remove this product, clear its name and website, then save.</p>}
                <div className="grid gap-4 md:grid-cols-2">
                  <TextInput label="Name" name={k("name")} defaultValue={p?.name} maxLength={60} />
                  <TextInput label="Website" name={k("url")} defaultValue={p?.url} maxLength={300} placeholder="https://…" hint="Every button and link opens this in a new tab." />
                  <TextInput label="Header menu line" name={k("menuLine")} defaultValue={p?.menuLine} maxLength={80} hint="Short line under the name in the Products menu." />
                  <SelectField
                    label="Card colour"
                    name={k("theme")}
                    defaultValue={p?.theme ?? "green"}
                    options={[
                      { value: "green", label: "Green" },
                      { value: "dark", label: "Dark green" },
                    ]}
                  />
                  <TextInput label="Card subtitle" name={k("subtitle")} defaultValue={p?.subtitle} maxLength={90} />
                  <TextInput label="Tag" name={k("tag")} defaultValue={p?.tag} maxLength={24} hint="Small pill on the card, e.g. WhatsApp." />
                  <TextArea label="Description" name={k("description")} defaultValue={p?.description} rows={2} maxLength={240} className="md:col-span-2" />
                  <TextArea label="Key points (one per line, up to 6)" hint="End a line with [new] to show a NEW tag, e.g. AI ready score [new]" name={k("features")} defaultValue={p?.features.join("\n")} rows={4} className="md:col-span-2" />
                  <TextInput label="Price" name={k("priceLabel")} defaultValue={p?.priceLabel} maxLength={24} hint="e.g. ₹1,500. Empty hides the price." />
                  <TextInput label="Price note" name={k("priceNote")} defaultValue={p?.priceNote} maxLength={60} hint="e.g. per month" />
                  <TextInput label="Main button text" name={k("buttonLabel")} defaultValue={p?.buttonLabel ?? "Visit our product"} maxLength={30} />
                  <span className="hidden md:block" />
                  <TextInput label="Second button text (optional)" name={k("secondLabel")} defaultValue={p?.secondLabel} maxLength={30} />
                  <TextInput label="Second button link" name={k("secondUrl")} defaultValue={p?.secondUrl} maxLength={300} placeholder="https://…" />
                  <TextInput label="Small line under the buttons (optional)" name={k("buttonsNote")} defaultValue={p?.buttonsNote} maxLength={120} className="md:col-span-2" hint="e.g. Free AI score of your Google profile in 30 seconds." />
                </div>
                <h3 className="t-h3 mt-6 mb-3 !text-lg">Logos</h3>
                <div className="grid gap-6 md:grid-cols-2">
                  <LogoField
                    label="Square logo (menu, cards)"
                    mediaName={k("logoMediaId")}
                    mediaId={p?.logoMediaId ?? null}
                    srcName={k("logoSrc")}
                    keepName={k("keepLogoSrc")}
                    src={p?.logoSrc ?? ""}
                    hint="Square works best. A logo picked here replaces the built-in one. No logo = the product's initials."
                  />
                  <LogoField
                    label="Wide logo with the name (service page band)"
                    mediaName={k("wideLogoMediaId")}
                    mediaId={p?.wideLogoMediaId ?? null}
                    srcName={k("wideLogoSrc")}
                    keepName={k("keepWideLogoSrc")}
                    src={p?.wideLogoSrc ?? ""}
                    hint="A logo picked here replaces the built-in one. No logo = the square logo and the name."
                  />
                </div>
                <h3 className="t-h3 mt-6 mb-3 !text-lg">On service pages</h3>
                <div className="grid gap-4 md:grid-cols-2">
                  <CheckboxGroup label="Big band on these service pages" name={k("bandServices")} options={serviceOptions} defaultValues={p?.bandServices ?? []} hint="Best on the one service this product powers." />
                  <CheckboxGroup label="Small card on these service pages" name={k("cardServices")} options={serviceOptions} defaultValues={p?.cardServices ?? []} hint="One line with a link. Skipped where the big band is shown." />
                  <TextInput label="Band heading" name={k("bandTitle")} defaultValue={p?.bandTitle} maxLength={120} hint="Empty = the product name." />
                  <TextArea label="Band text" name={k("bandText")} defaultValue={p?.bandText} rows={2} maxLength={300} hint="Empty = the description." />
                </div>
              </Card>
            );
          })}
        </div>
      </AdminForm>
    </>
  );
}
