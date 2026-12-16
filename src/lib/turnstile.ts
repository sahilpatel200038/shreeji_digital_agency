/**
 * Cloudflare Turnstile: a free, mostly invisible "are you human?" check on the contact form.
 * Switched on only when both keys are set (from https://dash.cloudflare.com → Turnstile):
 *   TURNSTILE_SITE_KEY=…   (public, shown in the page)
 *   TURNSTILE_SECRET_KEY=… (private, server only)
 * Without them the form keeps its other protections (honeypot, timing, rate limit, link filter).
 */
export function turnstileSiteKey(): string | null {
  return (process.env.TURNSTILE_SITE_KEY?.trim() && process.env.TURNSTILE_SECRET_KEY?.trim()) ? process.env.TURNSTILE_SITE_KEY.trim() : null;
}

/** True when the check is switched off, or when Cloudflare confirms the token. */
export async function verifyTurnstile(token: string, ip?: string): Promise<boolean> {
  const secret = process.env.TURNSTILE_SECRET_KEY?.trim();
  if (!secret || !process.env.TURNSTILE_SITE_KEY?.trim()) return true;
  if (!token || token.length > 2048) return false;
  const body = new URLSearchParams({ secret, response: token });
  if (ip && ip !== "unknown") body.set("remoteip", ip);
  try {
    const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body, signal: AbortSignal.timeout(8000) });
    const data = (await res.json()) as { success?: boolean };
    return data.success === true;
  } catch (err) {
    // If Cloudflare cannot be reached, do not lose a real customer's enquiry: let it through and log it.
    console.error(JSON.stringify({ level: "warn", msg: "turnstile_unreachable", error: String(err) }));
    return true;
  }
}
