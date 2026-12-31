import { prisma, type Tenant } from "@verity/db";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import nodemailer from "nodemailer";
import { env } from "../config/env.js";
import en from "../locales/email/en.json" with { type: "json" };
import { logger } from "../utils/logger.js";

type Catalog = typeof en;
export type TemplateKey = Exclude<keyof Catalog, "layout">;

const catalogs: Record<string, Catalog> = { en };

const transport = nodemailer.createTransport({
  host: env.SMTP_HOST,
  port: env.SMTP_PORT,
  secure: env.SMTP_SECURE,
  pool: true,
  maxConnections: 5,
  connectionTimeout: 10_000,
  greetingTimeout: 10_000,
  socketTimeout: 15_000,
  auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASSWORD } : undefined,
});

/** Platform emails (sign-in codes, or no company) always carry Talentra branding. */
const PLATFORM_TEMPLATES = new Set<string>(["login_code", "candidate_register_code"]);
const LOGO_CID = "talentra-logo@talentra";
let logoCache: Buffer | null | undefined;
/** The Talentra logo PNG shipped with the portal, embedded inline (CID) so it shows without a public URL. */
function talentraLogo(): Buffer | null {
  if (logoCache !== undefined) return logoCache;
  const here = path.dirname(fileURLToPath(import.meta.url));
  const candidates = [
    path.resolve(here, "../../../candidate-portal/public/talentra-logo.png"),
    path.resolve(process.cwd(), "../candidate-portal/public/talentra-logo.png"),
    path.resolve(process.cwd(), "apps/candidate-portal/public/talentra-logo.png"),
    path.resolve(process.cwd(), "public/talentra-logo.png"),
  ];
  const found = candidates.find((p) => fs.existsSync(p));
  logoCache = found ? fs.readFileSync(found) : null;
  if (!found) logger.warn("talentra-logo.png not found; emails fall back to the text logo");
  return logoCache;
}

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

const fill = (tpl: string, vars: Record<string, unknown>) =>
  tpl.replace(/\{\{(\w+)\}\}/g, (_, k: string) => (vars[k] === undefined || vars[k] === null ? "" : String(vars[k])));

export interface SendOptions {
  to: string;
  template: TemplateKey;
  tenant: Pick<Tenant, "name" | "brandColor" | "slug" | "logoUrl"> | null;
  vars: Record<string, unknown>;
  locale?: string | null;
  /** In-app path for the call-to-action button. */
  path?: string;
  buttonLabel?: string;
  subject?: string;
  heading?: string;
  body?: string;
  attachments?: { filename: string; content: string | Buffer; contentType: string; cid?: string }[];
  throwOnError?: boolean;
  /** The interview round (pipeline position) whose link this email carries, to mark it sent. */
  roundSequence?: number;
}

async function markCandidateLinkSent(
  opts: SendOptions & { applicationId?: string },
  sentAt: Date,
) {
  if (!opts.applicationId) return;

  if (opts.template === "assessment_invited" || opts.template === "shortlisted") {
    const inviteId = /\/assessments\/([^/?#]+)/.exec(opts.path ?? "")?.[1];
    if (inviteId) {
      await prisma.assessmentInvite.updateMany({
        where: { id: decodeURIComponent(inviteId), applicationId: opts.applicationId },
        data: { emailSentAt: sentAt },
      });
    }
    return;
  }

  if (opts.template === "round2_invited") {
    await prisma.technicalProjectAssessment.updateMany({
      where: { applicationId: opts.applicationId },
      data: { inviteSentAt: sentAt },
    });
    return;
  }

  const sequence =
    opts.roundSequence ??
    (opts.template === "interview_invited"
      ? 2
      : opts.template === "round2_passed" || opts.template === "round3_invited"
        ? 3
        : null);
  if (sequence !== null) {
    await prisma.interviewRound.updateMany({
      where: { applicationId: opts.applicationId, sequence },
      data: { emailSentAt: sentAt },
    });
  }
}

export async function sendTemplate(opts: SendOptions): Promise<{ sent: boolean; messageId?: string; error?: string }> {
  const cat = catalogs[opts.locale ?? "en"] ?? en;
  const t = cat[opts.template] as { subject: string; heading: string; body: string; highlight?: string } | undefined;
  const platform = PLATFORM_TEMPLATES.has(opts.template);
  const tenantName =
    platform || !opts.tenant?.name || /brutally/i.test(opts.tenant.name)
      ? "Talentra AI"
      : opts.tenant.name;
  const vars = { ...opts.vars, tenant: tenantName };
  const logo = tenantName === "Talentra AI" ? talentraLogo() : null;
  const brand = opts.tenant?.brandColor ?? "#0F5C46";
  const subject = opts.subject || (t ? fill(t.subject, vars) : `Notification from ${tenantName}`);
  const heading = opts.heading || (t ? fill(t.heading, vars) : `Notification from ${tenantName}`);
  const body = opts.body || (t ? fill(t.body, vars) : "");
  const highlight = t?.highlight ? fill(t.highlight, vars) : null;
  const url = opts.path ? new URL(opts.path.replace(/^\/brutallyhired(\/|$)/i, "/talentra$1"), env.WEB_ORIGIN).toString() : null;

  const isWarningTemplate =
    opts.template === "screening_on_hold" ||
    opts.template === "round2_rejected" ||
    opts.template === "offer_declined" ||
    opts.template === "round_on_hold" ||
    opts.template === "round_rejected" ||
    opts.template === "application_closed";
  const badgeBg = isWarningTemplate ? "#FEF3C7" : "#D6F6F6";
  const badgeColor = isWarningTemplate ? "#B45309" : "#065F46";
  const badgeSymbol = isWarningTemplate ? "!" : "&#10003;";
  const formattedBody = escapeHtml(body)
    .replace(/\b([A-Z]{2,6}-\d{3,6}-[A-Z0-9]{3,8})\b/g, '<strong style="color:#0D2366;font-weight:700">$1</strong>')
    .replace(/\n/g, "<br>");
  const buttonText = opts.buttonLabel || cat.layout.button;
  const footerText = fill(cat.layout.footer, vars).replace(/Brutallyhired/gi, "Talentra AI");

  const html = `<!doctype html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background-color:#EDF5FB;font-family:Inter,'Segoe UI',Roboto,Arial,sans-serif;color:#1E293B">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#EDF5FB" style="background-color:#EDF5FB">
    <tr>
      <td align="center" bgcolor="#EDF5FB" style="background-color:#EDF5FB;padding:32px 16px">
        <table role="presentation" width="600" cellpadding="0" cellspacing="0" bgcolor="#FFFFFF" style="max-width:600px;width:100%;background-color:#FFFFFF;border-radius:12px;border:1px solid #E2E8F0;overflow:hidden">
          <!-- Dark Teal Header -->
          <tr>
            <td align="center" bgcolor="#073B44" style="background-color:#073B44;padding:28px 32px 26px;text-align:center">
              <div style="font-size:20px;font-weight:700;color:#FFFFFF;letter-spacing:-0.01em">Talentra AI</div>
              <div style="margin-top:10px;font-size:22px;font-weight:700;color:#FFFFFF;line-height:1.3">
                ${escapeHtml(heading)}
              </div>
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:12px auto 10px">
                <tr>
                  <td width="40" height="4" bgcolor="#10B981" style="width:40px;height:4px;background-color:#10B981;border-radius:2px;font-size:0;line-height:0">&nbsp;</td>
                </tr>
              </table>
              <div style="font-size:13px;color:#CBD5E1;line-height:1.4">
                Your recruitment journey starts here.
              </div>
            </td>
          </tr>

          <!-- White Body -->
          <tr>
            <td align="left" style="padding:28px 32px 12px;font-size:14.5px;line-height:1.65;color:#334155">
              ${formattedBody}
            </td>
          </tr>

          ${
            highlight
              ? `<tr>
            <td align="center" style="padding:16px 32px 8px">
              <div style="display:inline-block;background:#F2F8FC;border:1.5px solid #45B6E5;border-radius:12px;padding:16px 22px;text-align:center">
                ${
                  /^\d{6}$/.test(highlight.trim())
                    ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 auto">
                        <tr>
                          ${highlight
                            .trim()
                            .split("")
                            .map(
                              (d, idx) =>
                                `<td style="padding:0 ${idx === 2 ? "10px 0 4px" : "4px"}"><div style="width:38px;height:42px;line-height:42px;background:#FFFFFF;border:1px solid #DCE7F2;border-radius:8px;font-size:20px;font-weight:800;color:#073B44;text-align:center">${escapeHtml(d)}</div></td>`,
                            )
                            .join("")}
                        </tr>
                      </table>`
                    : `<div style="min-width:180px;font-size:28px;font-weight:800;letter-spacing:6px;color:#073B44">${escapeHtml(highlight)}</div>`
                }
              </div>
            </td>
          </tr>`
              : ""
          }

          ${
            url
              ? `<tr>
            <td align="center" style="padding:18px 32px 18px">
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 auto">
                <tr>
                  <td align="center" bgcolor="#10B981" style="background-color:#10B981;border-radius:8px;padding:12px 26px">
                    <a href="${escapeHtml(url)}" style="color:#FFFFFF;text-decoration:none;font-weight:700;font-size:14px;font-family:Inter,'Segoe UI',Roboto,Arial,sans-serif;display:inline-block">
                      ${escapeHtml(buttonText)}
                    </a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>`
              : ""
          }

          <tr>
            <td align="left" style="padding:8px 32px 28px;font-size:14px;line-height:1.6;color:#334155">
              <div>Best regards,</div>
              <div style="margin-top:6px;font-weight:700;color:#0F172A">
                ${escapeHtml(tenantName === "Talentra AI" ? "Talentra AI" : tenantName)} Recruitment Team
              </div>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td align="center" bgcolor="#F1F5F9" style="background-color:#F1F5F9;padding:20px 32px;text-align:center;font-size:12px;color:#64748B;line-height:1.7">
              <div>Powered by Talentra AI</div>
              <div style="margin-top:2px">
                <a href="https://talentra.sg/privacy" style="color:#64748B;text-decoration:none">Privacy Policy</a> &middot; <a href="mailto:support@talentra.sg" style="color:#64748B;text-decoration:none">Contact Support</a>
              </div>
              <div style="margin-top:4px">&copy; ${new Date().getFullYear()} Talentra AI. All rights reserved.</div>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
  const text = [heading, "", body, highlight ?? "", url ?? ""].filter(Boolean).join("\n");

  const fromHeader = (env.EMAIL_FROM || '"Talentra AI" <noreply@talentra.sg>').replace(/Brutallyhired/gi, "Talentra AI");
  try {
    const attachments = [
      ...(opts.attachments ?? []),
      ...(logo ? [{ filename: "talentra-logo.png", content: logo, contentType: "image/png", cid: LOGO_CID }] : []),
    ];
    const info = await transport.sendMail({ from: fromHeader, to: opts.to, subject, html, text, attachments });
    return { sent: true, messageId: info?.messageId };
  } catch (err: any) {
    // Email failures must not break the user's action unless throwOnError is requested.
    logger.error({ err, template: opts.template, to: opts.to }, "email send failed");
    if (opts.throwOnError) throw err;
    return { sent: false, error: String(err?.message || err) };
  }
}

/**
 * Sends a templated email with persistent EmailLog tracking and optional deduplication key.
 * Prevents duplicate notifications for the same milestone/decision.
 */
export async function sendTrackedTemplate(
  opts: SendOptions & { tenantId: string; applicationId?: string; dedupKey?: string },
): Promise<{ sent: boolean; skipped?: boolean; error?: string }> {
  if (opts.dedupKey) {
    const existing = await prisma.emailLog.findUnique({ where: { dedupKey: opts.dedupKey } });
    if (existing && existing.status === "SENT") {
      await markCandidateLinkSent(opts, existing.sentAt ?? new Date());
      return { sent: false, skipped: true };
    }
  }

  const cat = catalogs[opts.locale ?? "en"] ?? en;
  const t = cat[opts.template] as { subject: string; heading: string; body: string; highlight?: string } | undefined;
  const tenantName =
    !opts.tenant?.name || /brutally/i.test(opts.tenant.name)
      ? "Talentra AI"
      : opts.tenant.name;
  const vars = { ...opts.vars, tenant: tenantName };
  const subject = opts.subject || (t ? fill(t.subject, vars) : `Notification from ${tenantName}`);

  try {
    await sendTemplate({ ...opts, throwOnError: true });
    await prisma.emailLog.upsert({
      where: opts.dedupKey ? { dedupKey: opts.dedupKey } : { id: `log-${Date.now()}-${Math.random()}` },
      update: { status: "SENT", subject, sentAt: new Date(), error: null },
      create: {
        tenantId: opts.tenantId,
        applicationId: opts.applicationId,
        recipient: opts.to,
        template: opts.template,
        subject,
        status: "SENT",
        dedupKey: opts.dedupKey,
      },
    });
    await markCandidateLinkSent(opts, new Date());
    return { sent: true };
  } catch (err: any) {
    const msg = String(err?.message || err);
    await prisma.emailLog.create({
      data: {
        tenantId: opts.tenantId,
        applicationId: opts.applicationId,
        recipient: opts.to,
        template: opts.template,
        subject,
        status: "FAILED",
        error: msg,
      },
    }).catch(() => {});
    return { sent: false, error: msg };
  }
}
