"use server";

import { db } from "@/lib/db";
import { AppError, revalidateSite, run, type ActionResult } from "@/lib/action";
import { requirePermission } from "@/lib/auth/session";
import { audit } from "@/lib/audit";
import { diffFields } from "@/lib/audit-format";
import { HomeContentError, prepareHomeContentImport } from "@/lib/settings/home-content";

const MAX_FILE_CHARS = 200_000;

/** Applies a homepage content file (statistics, work videos, hidden team members) exported from another copy of the site. */
export async function importHomeContent(text: string): Promise<ActionResult> {
  return run(async () => {
    const user = await requirePermission("settings:write");
    if (typeof text !== "string" || text.length === 0) throw new AppError("Choose a file first.");
    if (text.length > MAX_FILE_CHARS) throw new AppError("This file is too large to be a homepage content export.");

    let prepared;
    try {
      prepared = await prepareHomeContentImport(text);
    } catch (err) {
      if (err instanceof HomeContentError) throw new AppError(err.message);
      throw err;
    }

    await db.setting.upsert({
      where: { key: "home" },
      create: { key: "home", value: prepared.next as object, updatedById: user.id },
      update: { value: prepared.next as object, updatedById: user.id },
    });
    const changes = diffFields(prepared.prev as Record<string, unknown>, prepared.next as Record<string, unknown>);
    await audit(user.id, "settings.update", "setting", "home", "Imported homepage content (statistics and work videos)", { before: changes?.before, after: changes?.after });

    let hidden = 0;
    const notFound: string[] = [];
    for (const name of prepared.hiddenTeamMembers) {
      const r = await db.teamMember.updateMany({ where: { name, status: "PUBLISHED" }, data: { status: "DRAFT" } });
      hidden += r.count;
      if (r.count === 0 && (await db.teamMember.count({ where: { name } })) === 0) notFound.push(name);
    }
    if (hidden > 0) await audit(user.id, "team.update", "team", 0, `Import set ${hidden} team member(s) to Draft: ${prepared.hiddenTeamMembers.join(", ")}`);

    revalidateSite();
    const parts = [
      `Imported ${prepared.next.stats.length} statistics and ${prepared.next.videos.length} work videos.`,
      hidden > 0 ? `Hid ${hidden} team member(s).` : "",
      notFound.length > 0 ? `Not found in Team (nothing changed): ${notFound.join(", ")}.` : "",
    ];
    return { ok: true, message: parts.filter(Boolean).join(" ") };
  });
}
