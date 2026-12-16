import { existsSync } from "node:fs";
import path from "node:path";
import { z } from "zod";
import { db } from "@/lib/db";
import { SETTING_SCHEMAS } from "@/lib/settings/schema";
import { uploadedVideoId } from "@/lib/video";

/**
 * A portable copy of the homepage statistics, work videos and hidden team members, so content prepared on one
 * copy of the site (for example a local one) can be moved to another (the live site) as a single JSON file.
 * Only these fields travel; everything else on the receiving site is left as it is.
 */
export const HOME_CONTENT_TYPE = "shreeji-home-content";

const HOME_KEYS = ["showStats", "stats", "showVideos", "videosEyebrow", "videosTitle", "videosText", "videos"] as const;

const fileSchema = z.object({
  type: z.literal(HOME_CONTENT_TYPE),
  version: z.literal(1),
  home: z.object({
    showStats: z.boolean().optional(),
    stats: z.array(z.unknown()).optional(),
    showVideos: z.boolean().optional(),
    videosEyebrow: z.string().optional(),
    videosTitle: z.string().optional(),
    videosText: z.string().optional(),
    videos: z.array(z.unknown()).optional(),
  }),
  /** Team members (by exact name) to set to Draft so they are hidden on the site. */
  hiddenTeamMembers: z.array(z.string().trim().min(1).max(120)).max(50).default([]),
});

export type HomeContentFile = z.infer<typeof fileSchema>;

export async function exportHomeContent(): Promise<HomeContentFile> {
  const row = await db.setting.findUnique({ where: { key: "home" } });
  const home = SETTING_SCHEMAS.home.parse(row?.value ?? {});
  const drafts = await db.teamMember.findMany({ where: { status: "DRAFT" }, select: { name: true }, orderBy: { sortOrder: "asc" } });
  const picked = Object.fromEntries(HOME_KEYS.map((k) => [k, home[k]])) as HomeContentFile["home"];
  return { type: HOME_CONTENT_TYPE, version: 1, home: picked, hiddenTeamMembers: drafts.map((d) => d.name) };
}

export class HomeContentError extends Error {}

/** Checks a file and works out the new `home` value, without saving anything. */
export async function prepareHomeContentImport(text: string) {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new HomeContentError("This is not a valid JSON file.");
  }
  const file = fileSchema.safeParse(json);
  if (!file.success) throw new HomeContentError("This file is not a homepage content export from this website.");

  const row = await db.setting.findUnique({ where: { key: "home" } });
  const current = SETTING_SCHEMAS.home.parse(row?.value ?? {});
  const incoming = Object.fromEntries(Object.entries(file.data.home).filter(([, v]) => v !== undefined));
  const next = SETTING_SCHEMAS.home.safeParse({ ...current, ...incoming });
  if (!next.success) {
    const first = next.error.issues[0];
    throw new HomeContentError(`The file has an invalid value at "${first.path.join(".")}": ${first.message}`);
  }
  // Videos uploaded in Admin live in that site's own database, so their /media/… links mean nothing elsewhere.
  const foreign = next.data.videos.filter((v) => uploadedVideoId(v.url) !== null && !current.videos.some((c) => c.url === v.url));
  if (foreign.length > 0) {
    throw new HomeContentError(
      `These videos were uploaded on the other site and cannot be copied in a file: ${foreign.map((v) => v.title || v.url).join(", ")}. Put the files in public/images/video instead, or upload them here.`,
    );
  }
  // Files from public/images/video arrive with the code, so they must be deployed before the import.
  const missing = next.data.videos.filter((v) => v.url.startsWith("/images/") && !existsSync(path.join(process.cwd(), "public", ...v.url.split("/"))));
  if (missing.length > 0) {
    throw new HomeContentError(`These video files are not on this server yet: ${missing.map((v) => v.url).join(", ")}. Deploy the latest code first, then import again.`);
  }
  return { prev: row?.value ?? {}, next: next.data, hiddenTeamMembers: file.data.hiddenTeamMembers };
}
