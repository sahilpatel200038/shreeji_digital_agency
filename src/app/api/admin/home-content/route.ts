import { NextResponse } from "next/server";
import { withApiErrors } from "@/lib/api";
import { getSession } from "@/lib/auth/session";
import { can } from "@/lib/auth/permissions";
import { exportHomeContent } from "@/lib/settings/home-content";

export const dynamic = "force-dynamic";

/** Downloads the homepage statistics, work videos and hidden team members as a JSON file for Import on another copy of the site. */
async function get_() {
  const user = await getSession();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!can(user.role, "settings:write")) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const data = await exportHomeContent();
  const date = new Date().toISOString().slice(0, 10);
  return new NextResponse(JSON.stringify(data, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="homepage-content-${date}.json"`,
      "Cache-Control": "no-store",
    },
  });
}

export const GET = withApiErrors("home_content_export", get_);
