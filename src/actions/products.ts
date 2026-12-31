"use server";

import type { z } from "zod";
import { db } from "@/lib/db";
import { AppError, fieldErrorsFrom, revalidateSite, run, type ActionResult } from "@/lib/action";
import { requirePermission } from "@/lib/auth/session";
import { audit } from "@/lib/audit";
import { diffFields } from "@/lib/audit-format";
import { assertEditLocks, lockKey } from "@/lib/edit-lock";
import { MAX_PRODUCTS, productsSchema } from "@/lib/settings/schema";

/** Admin > Products: where the agency's own products appear, and each product's card. */

const str = (fd: FormData, key: string) => String(fd.get(key) ?? "").trim();
const on = (fd: FormData, key: string) => fd.get(key) === "on";

export async function saveProducts(_prev: unknown, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const user = await requirePermission("settings:write");
    await assertEditLocks(user, [lockKey.setting("products")], fd);

    const items: Record<string, unknown>[] = [];
    const errors: Record<string, string[]> = {};
    for (let i = 0; i < MAX_PRODUCTS; i++) {
      const k = (f: string) => `p${i}_${f}`;
      const name = str(fd, k("name"));
      const url = str(fd, k("url"));
      if (!name && !url) continue; // empty slot
      if (!name) errors[k("name")] = ["Enter the product name, or clear its website link to remove it"];
      if (!url) errors[k("url")] = ["Enter the product's website (https://…)"];
      const logo = Number(fd.get(k("logoMediaId")));
      const wide = Number(fd.get(k("wideLogoMediaId")));
      items.push({
        _slot: i,
        name,
        url,
        menuLine: str(fd, k("menuLine")),
        subtitle: str(fd, k("subtitle")),
        tag: str(fd, k("tag")),
        description: str(fd, k("description")),
        features: str(fd, k("features"))
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter(Boolean),
        priceLabel: str(fd, k("priceLabel")),
        priceNote: str(fd, k("priceNote")),
        buttonLabel: str(fd, k("buttonLabel")) || "Visit our product",
        secondLabel: str(fd, k("secondLabel")),
        secondUrl: str(fd, k("secondUrl")),
        buttonsNote: str(fd, k("buttonsNote")),
        logoMediaId: Number.isInteger(logo) && logo > 0 ? logo : null,
        wideLogoMediaId: Number.isInteger(wide) && wide > 0 ? wide : null,
        // Built-in logos stay unless "use the built-in logo" is unticked.
        logoSrc: on(fd, k("keepLogoSrc")) ? str(fd, k("logoSrc")) : "",
        wideLogoSrc: on(fd, k("keepWideLogoSrc")) ? str(fd, k("wideLogoSrc")) : "",
        theme: str(fd, k("theme")) === "dark" ? "dark" : "green",
        bandServices: fd.getAll(k("bandServices")).map(String),
        cardServices: fd.getAll(k("cardServices")).map(String),
        bandTitle: str(fd, k("bandTitle")),
        bandText: str(fd, k("bandText")),
      });
    }

    const logoIds = items.flatMap((p) => [p.logoMediaId, p.wideLogoMediaId]).filter((v): v is number => typeof v === "number");
    if (logoIds.length > 0) {
      const found = await db.media.count({ where: { id: { in: logoIds }, mimeType: { startsWith: "image/" } } });
      if (found !== new Set(logoIds).size) throw new AppError("Choose product logos from the media library.");
    }

    const raw = {
      showInHeader: on(fd, "showInHeader"),
      menuLabel: str(fd, "menuLabel"),
      showOnHome: on(fd, "showOnHome"),
      homeEyebrow: str(fd, "homeEyebrow"),
      homeTitle: str(fd, "homeTitle"),
      homeText: str(fd, "homeText"),
      showInFooter: on(fd, "showInFooter"),
      footerHeading: str(fd, "footerHeading"),
      showOnServices: on(fd, "showOnServices"),
      bandEyebrow: str(fd, "bandEyebrow"),
      cardLabel: str(fd, "cardLabel"),
      items: items.map(({ _slot, ...p }) => (void _slot, p)),
    };
    const parsed = productsSchema.safeParse(raw);
    if (!parsed.success) {
      // Map items.N.field back to the form's pN_field names.
      const flat = fieldErrorsFrom(parsed.error as z.ZodError);
      for (const [path, msgs] of Object.entries(flat)) {
        const m = /^items\.(\d+)\.(\w+)/.exec(path);
        const slot = m ? (items[Number(m[1])]?._slot as number | undefined) : undefined;
        errors[m && slot !== undefined ? `p${slot}_${m[2]}` : path] = msgs;
      }
    }
    if (Object.keys(errors).length > 0 || !parsed.success) throw new AppError("Please fix the highlighted fields.", errors);

    const prev = await db.setting.findUnique({ where: { key: "products" } });
    await db.setting.upsert({
      where: { key: "products" },
      create: { key: "products", value: parsed.data as object, updatedById: user.id },
      update: { value: parsed.data as object, updatedById: user.id },
    });
    const changes = diffFields((prev?.value ?? {}) as Record<string, unknown>, parsed.data as Record<string, unknown>);
    await audit(user.id, "settings.update", "setting", "products", "Updated the products", { before: changes?.before, after: changes?.after });
    revalidateSite();
    return { ok: true, message: "Products saved." };
  });
}
