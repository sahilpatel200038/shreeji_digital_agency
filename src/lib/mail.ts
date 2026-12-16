import nodemailer from "nodemailer";
import { siteUrl } from "@/lib/env";

/**
 * Lead notification e-mails. Configured entirely from the environment so no secret lives in the code:
 *
 *   SMTP_HOST=smtp.gmail.com   SMTP_PORT=465   SMTP_USER=you@gmail.com   SMTP_PASS=<16-letter Gmail app password>
 *   LEAD_NOTIFY_TO=shreejimarketing.info@gmail.com   (comma-separated for several people)
 *
 * When any of these is missing, sending is skipped quietly: leads are always saved in the database first.
 */
function config() {
  const host = process.env.SMTP_HOST?.trim();
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS?.replace(/\s+/g, "");
  const to = process.env.LEAD_NOTIFY_TO?.trim();
  if (!host || !user || !pass || !to) return null;
  const port = Number(process.env.SMTP_PORT) || 465;
  return { host, port, secure: port === 465, auth: { user, pass }, to, from: process.env.SMTP_FROM?.trim() || user };
}

export function mailConfigured() {
  return config() !== null;
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
/** Header-safe single line (no CR/LF), so visitor input can never add e-mail headers. */
const line = (s: string, max = 120) => s.replace(/[\r\n]+/g, " ").trim().slice(0, max);

export type LeadForMail = {
  id: number;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  company: string;
  service: string;
  message: string;
  source: string;
  createdAt: Date;
};

export async function sendLeadNotification(lead: LeadForMail): Promise<void> {
  const c = config();
  if (!c) return;
  const name = line(`${lead.firstName} ${lead.lastName}`);
  const adminUrl = `${siteUrl}/admin/leads/${lead.id}`;
  const when = lead.createdAt.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" });
  const rows: [string, string][] = [
    ["Name", name],
    ["Email", lead.email],
    ["Phone", lead.phone || "—"],
    ["Company", lead.company || "—"],
    ["Service", lead.service || "—"],
    ["Page", lead.source || "—"],
    ["Received", when],
  ];

  const text = `New enquiry from the website\n\n${rows.map(([k, v]) => `${k}: ${v}`).join("\n")}\n\nMessage:\n${lead.message}\n\nOpen in admin: ${adminUrl}\n`;
  const html = `<div style="font-family:Arial,sans-serif;font-size:15px;color:#0b2e1f;max-width:600px">
<h2 style="margin:0 0 12px">New enquiry from the website</h2>
<table cellpadding="6" style="border-collapse:collapse">${rows
    .map(([k, v]) => `<tr><td style="color:#667;vertical-align:top">${k}</td><td><strong>${esc(v)}</strong></td></tr>`)
    .join("")}</table>
<p style="margin:16px 0 6px;color:#667">Message</p>
<div style="white-space:pre-wrap;background:#f6f3ec;border-radius:8px;padding:12px">${esc(lead.message)}</div>
<p style="margin-top:20px"><a href="${esc(adminUrl)}" style="background:#0b3d26;color:#fff;padding:10px 16px;border-radius:8px;text-decoration:none">Open lead in admin</a></p>
</div>`;

  const transport = nodemailer.createTransport({ host: c.host, port: c.port, secure: c.secure, auth: c.auth });
  await transport.sendMail({
    from: { name: "Shreeji Website", address: c.from },
    to: c.to,
    replyTo: { name, address: lead.email },
    subject: line(`New lead: ${name}${lead.service ? ` – ${lead.service}` : ""}`, 150),
    text,
    html,
  });
}
